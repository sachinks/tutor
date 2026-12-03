#!/usr/bin/env bash
# TUTOR setup with Docker (D48): choose the AI setup, start the whole stack, check it, print the logins.
#
#   ./setup.sh                       interactive: asks mock / ollama / gemini (and the Gemini key)
#   ./setup.sh --profile mock        no questions (CI, scripts); also: ollama, gemini (key from docker/local.env)
#   ./setup.sh --fresh               delete the database first and start again from the demo data (asks you to type YES)
#   ./setup.sh --fresh --yes         same without asking (scripts)
#
# Safe to run again: it keeps your data and only changes what you choose. Your choices and keys are stored in
# docker/local.env (git-ignored, readable only by you); docker/tutor.env holds the shared defaults; .env is never used.
set -euo pipefail
cd "$(dirname "$0")"

LOCAL_ENV="${TUTOR_DOCKER_LOCAL_ENV:-docker/local.env}"  # another file only for automated checks (docker-check)
SHARED_ENV="docker/tutor.env"
WEB_PORT="${TUTOR_DOCKER_WEB_PORT:-3000}"; API_PORT="${TUTOR_DOCKER_API_PORT:-8000}"
AI_PORT="${TUTOR_DOCKER_AI_PORT:-8001}";   DB_PORT="${TUTOR_DOCKER_DB_PORT:-5433}"
PROFILE=""; FRESH=0; YES=0
INTERACTIVE=0; [ -t 0 ] && INTERACTIVE=1

say()  { printf '%s\n' "$*"; }
step() { printf '\n== %s\n' "$*"; }
ok()   { printf '  ok    %s\n' "$*"; }
fail() { printf '  FAIL  %s\n' "$*" >&2; exit 1; }
warn() { printf '  note  %s\n' "$*"; }

usage() { sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'; exit "${1:-0}"; }
while [ $# -gt 0 ]; do
  case "$1" in
    --profile) [ $# -ge 2 ] || usage 2; PROFILE="$2"; shift ;;
    --profile=*) PROFILE="${1#*=}" ;;
    --fresh) FRESH=1 ;;
    --yes|-y) YES=1 ;;
    -h|--help) usage 0 ;;
    *) say "Unknown option: $1"; usage 2 ;;
  esac
  shift
done
case "$PROFILE" in ""|mock|ollama|gemini) ;; *) fail "profile must be mock, ollama or gemini (got '$PROFILE')" ;; esac
[ -n "$PROFILE" ] || [ "$INTERACTIVE" -eq 1 ] || fail "no terminal to ask in: pass --profile mock|ollama|gemini"

# --- docker/local.env helpers: values are never printed --------------------------------------------------------
get_value() {  # get_value KEY FILE -> last KEY=value in FILE (empty if none)
  [ -f "$2" ] || return 0
  sed -n "s/^$1=//p" "$2" | tail -n 1
}
set_value() {  # set_value KEY VALUE: replace or add KEY in docker/local.env
  local tmp; tmp="$(mktemp)"
  [ -f "$LOCAL_ENV" ] && grep -v "^$1=" "$LOCAL_ENV" > "$tmp" || true
  printf '%s=%s\n' "$1" "$2" >> "$tmp"
  mv "$tmp" "$LOCAL_ENV"; chmod 600 "$LOCAL_ENV"
}
random_secret() { LC_ALL=C tr -dc 'A-Za-z0-9' < /dev/urandom | head -c "$1"; }
setting() {  # setting KEY -> local override, else shared default
  local v; v="$(get_value "$1" "$LOCAL_ENV")"; [ -n "$v" ] || v="$(get_value "$1" "$SHARED_ENV")"; printf '%s' "$v"
}

# --- 1. Docker -------------------------------------------------------------------------------------------------
step "Checking Docker"
command -v docker >/dev/null || fail "Docker is not installed (https://docs.docker.com/engine/install/)"
docker compose version >/dev/null 2>&1 || fail "the Docker Compose plugin is missing (docker compose version)"
docker info >/dev/null 2>&1 || fail "Docker is installed but not running, or your user can't use it (try: docker info)"
ok "Docker $(docker version --format '{{.Server.Version}}'), $(docker compose version --short 2>/dev/null || echo compose)"

RUNNING="$(docker compose ps --quiet 2>/dev/null || true)"
if [ -z "$RUNNING" ]; then
  busy=""
  for port in "$WEB_PORT" "$API_PORT" "$AI_PORT" "$DB_PORT"; do
    if (exec 3<>"/dev/tcp/127.0.0.1/$port") 2>/dev/null; then busy="$busy $port"; fi
  done
  [ -z "$busy" ] || fail "port(s)$busy already in use (local servers running?). Stop them, or set TUTOR_DOCKER_WEB_PORT / _API_PORT / _AI_PORT / _DB_PORT"
  ok "ports $WEB_PORT, $API_PORT, $AI_PORT, $DB_PORT are free"
else
  ok "the TUTOR stack is already running; it will be updated"
fi

# --- 2. Choose the AI setup -----------------------------------------------------------------------------------
step "AI setup"
current="$(get_value TUTOR_AI_PROFILE "$LOCAL_ENV")"; current="${current:-mock}"
if [ -z "$PROFILE" ]; then
  say "  1) mock    no AI model, works offline (rule-based answers from the lesson)"
  say "  2) ollama  your own Ollama on this machine (free, slow on a CPU)"
  say "  3) gemini  Gemini with your own API key (fast; free key from Google AI Studio)"
  case "$current" in mock) d=1 ;; ollama) d=2 ;; gemini) d=3 ;; esac
  read -r -p "  Choose 1-3 [$d]: " choice
  case "${choice:-$d}" in 1|mock) PROFILE=mock ;; 2|ollama) PROFILE=ollama ;; 3|gemini) PROFILE=gemini ;;
    *) fail "please answer 1, 2 or 3" ;; esac
fi
ok "profile: $PROFILE"

if [ "$PROFILE" = "ollama" ]; then
  chat="$(setting TUTOR_OLLAMA_CHAT_MODEL)"; chat="${chat:-llama3.2}"
  embed="$(setting TUTOR_OLLAMA_EMBED_MODEL)"; embed="${embed:-nomic-embed-text}"
  tags="$(curl -fsS -m 5 http://127.0.0.1:11434/api/tags 2>/dev/null)" \
    || fail "Ollama doesn't answer on this machine (http://127.0.0.1:11434). Install and start it: https://ollama.com"
  for model in "$chat" "$embed"; do
    if printf '%s' "$tags" | grep -q "\"name\":\"$model\(:latest\)\{0,1\}\""; then ok "Ollama has $model"; continue; fi
    if [ "$INTERACTIVE" -eq 1 ] && command -v ollama >/dev/null; then
      read -r -p "  Ollama model $model is missing. Download it now? [Y/n]: " a
      case "${a:-y}" in y|Y) ollama pull "$model" ;; *) fail "the ollama profile needs $model (ollama pull $model)" ;; esac
    else
      fail "Ollama model $model is missing: run  ollama pull $model"
    fi
  done
fi

if [ "$PROFILE" = "gemini" ]; then
  key="$(get_value TUTOR_GEMINI_API_KEY "$LOCAL_ENV")"
  if [ -n "$key" ] && [ "$INTERACTIVE" -eq 1 ]; then
    read -r -p "  A Gemini key is already saved in $LOCAL_ENV. Keep it? [Y/n]: " a
    case "${a:-y}" in y|Y) ;; *) key="" ;; esac
  fi
  if [ -z "$key" ]; then
    [ "$INTERACTIVE" -eq 1 ] || fail "no TUTOR_GEMINI_API_KEY in $LOCAL_ENV (run ./setup.sh in a terminal to enter it)"
    say "  Your own key from Google AI Studio. It is stored only in $LOCAL_ENV (git-ignored), never shown."
    read -r -s -p "  Gemini API key: " key; say ""
    [ -n "$key" ] || fail "no key entered"
  fi
  # One cheap call (model metadata, no generation) with the key in a header, so it never appears in a URL or log.
  body="$(mktemp)"; trap 'rm -f "$body"' EXIT
  chat_model="$(setting TUTOR_GEMINI_CHAT_MODEL)"; chat_model="${chat_model:-gemini-3.5-flash-lite}"
  code="$(curl -s -m 20 -o "$body" -w '%{http_code}' -H "x-goog-api-key: $key" \
    "https://generativelanguage.googleapis.com/v1beta/models/$chat_model" || echo 000)"
  case "$code" in
    200) ok "the Gemini key works ($chat_model)" ;;
    000) fail "couldn't reach Google (no internet, or a proxy blocks generativelanguage.googleapis.com)" ;;
    429) fail "the key works but its quota is used up for now; try again later" ;;
    *)
      if grep -q "API_KEY_INVALID\|API key not valid" "$body"; then fail "Google says this key is not valid; check it in Google AI Studio"
      elif grep -q "FAILED_PRECONDITION\|location is not supported" "$body"; then fail "Google refuses requests from your region for this key"
      elif grep -q "PERMISSION_DENIED" "$body"; then fail "the key isn't allowed to use the Gemini API (check its restrictions in Google AI Studio)"
      elif [ "$code" = "404" ]; then fail "Google doesn't know the model '$chat_model' (TUTOR_GEMINI_CHAT_MODEL)"
      else fail "Google answered HTTP $code; check the key in Google AI Studio"; fi ;;
  esac
  set_value TUTOR_GEMINI_API_KEY "$key"
  unset key
fi

# Your own internal secrets instead of the shared defaults (created once, kept on later runs).
[ -n "$(get_value DJANGO_SECRET_KEY "$LOCAL_ENV")" ] || set_value DJANGO_SECRET_KEY "$(random_secret 50)"
[ -n "$(get_value TUTOR_AI_SERVICE_TOKEN "$LOCAL_ENV")" ] || set_value TUTOR_AI_SERVICE_TOKEN "$(random_secret 48)"
set_value TUTOR_AI_PROFILE "$PROFILE"
ok "saved in $LOCAL_ENV"

# --- 3. Fresh start (optional) ---------------------------------------------------------------------------------
if [ "$FRESH" -eq 1 ]; then
  step "Fresh start"
  if [ "$YES" -ne 1 ]; then
    [ "$INTERACTIVE" -eq 1 ] || fail "--fresh deletes the database; add --yes to confirm when not in a terminal"
    say "  This deletes the TUTOR database: every account, attempt, chat and edited lesson in this Docker stack."
    read -r -p "  Type YES to delete it: " a
    [ "$a" = "YES" ] || fail "not confirmed; nothing was deleted"
  fi
  docker compose down -v
  ok "database deleted"
fi

# --- 4. Build and start ----------------------------------------------------------------------------------------
step "Building and starting (the first time takes several minutes)"
if ! docker compose up -d --build --wait --wait-timeout 900; then
  docker compose logs --no-color --tail 60 || true
  fail "the stack didn't become healthy; see the logs above (docker compose logs)"
fi
ok "database, AI service, Django and web app are running"

if [ "$INTERACTIVE" -eq 1 ] && [ "$YES" -ne 1 ]; then
  read -r -p "  Create your own admin (superuser) account now? [y/N]: " a
  case "${a:-n}" in y|Y) docker compose exec django python manage.py createsuperuser || warn "superuser not created" ;; esac
fi

# --- 5. Health check -------------------------------------------------------------------------------------------
step "Checking every layer"
curl -fsS -m 10 "http://127.0.0.1:$API_PORT/api/v1/health" | grep -q '"db": true' \
  && ok "Django and its database" || fail "Django health check failed (docker compose logs django)"
ai_health="$(curl -sS -m 30 "http://127.0.0.1:$AI_PORT/health" || true)"
if printf '%s' "$ai_health" | grep -q '"primary_ok":false'; then
  fail "AI service: $PROFILE itself is unhealthy (only the fallback works): ${ai_health} (docker compose logs ai)"
elif printf '%s' "$ai_health" | grep -q '"provider_ok":true'; then
  ok "AI service ($PROFILE)"
else
  [ "$PROFILE" = "ollama" ] && warn "the AI container can't reach Ollama. Ollama must listen beyond localhost: set OLLAMA_HOST=0.0.0.0 for the Ollama service and restart it, then run ./setup.sh again"
  fail "AI service health: ${ai_health:-no answer} (docker compose logs ai)"
fi
curl -fsS -m 10 "http://localhost:$WEB_PORT/api/v1/health" >/dev/null \
  && ok "web app, forwarding /api to Django" || fail "web app check failed (docker compose logs web)"
# One real tutor turn as the demo student; the demo password is read inside the container, never printed here.
turn="$(docker compose exec -T django sh -c 'TUTOR_CHECK_PASSWORD="$TUTOR_DEMO_PASSWORD" python qa/tutor_live_check.py http://127.0.0.1:8000' 2>&1 || true)"
if printf '%s' "$turn" | grep -q "TC-AIT-01: PASS"; then
  if [ "$PROFILE" != "mock" ] && printf '%s' "$turn" | grep -q "^reply: (Demo tutor)"; then
    warn "the tutor answered with the offline fallback, not $PROFILE: check docker compose logs ai"
  else
    ok "tutor turn: $(printf '%s' "$turn" | sed -n 's/^reply: //p' | head -c 100)…"
  fi
else
  printf '%s\n' "$turn" | tail -n 15
  fail "the tutor check failed (see above)"
fi

# --- 6. Done ---------------------------------------------------------------------------------------------------
demo_password="$(setting TUTOR_DEMO_PASSWORD)"
step "TUTOR is ready: http://localhost:$WEB_PORT"
cat <<EOF
  Demo logins (password for all: $demo_password; every account: docs/testing/demo-data.md)
    esha@test.tutor      student, enrolled in AI Foundations (tutor available)
    parent@test.tutor    parent of Asha, Esha and Kabir
    vikram@test.tutor    teacher (Maths Class 8 author)
    ananya@test.tutor    super admin (also http://localhost:$API_PORT/admin/)
  AI setup: $PROFILE.  Switch: ./setup.sh again.  Stop: docker compose down (keeps data).
EOF
