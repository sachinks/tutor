import pytest
from pydantic import ValidationError

from tests.conftest import PREVIOUS_TOKEN, TOKEN, make_settings


def test_defaults_are_safe_for_tests_and_ci():
    settings = make_settings()
    assert settings.provider == "mock"
    assert settings.embedding_dimensions == 768
    assert settings.ollama_chat_model == "llama3.2"


@pytest.mark.parametrize(
    "given",
    ["postgres://u:p@h:5432/db", "postgresql://u:p@h:5432/db", "postgresql+psycopg://u:p@h:5432/db"],
)
def test_database_url_uses_the_async_psycopg_driver(given):
    assert make_settings(AI_DATABASE_URL=given).database_url.get_secret_value() == "postgresql+psycopg://u:p@h:5432/db"


def test_non_postgres_url_is_refused():
    with pytest.raises(ValidationError):
        make_settings(AI_DATABASE_URL="mysql://u:p@h/db")


def test_short_tokens_are_refused():
    with pytest.raises(ValidationError):
        make_settings(TUTOR_AI_SERVICE_TOKEN="short")
    with pytest.raises(ValidationError):
        make_settings(TUTOR_AI_SERVICE_TOKEN_PREVIOUS="short")


def test_token_rotation_accepts_both_tokens():
    assert make_settings().accepted_tokens == [TOKEN]
    assert make_settings(TUTOR_AI_SERVICE_TOKEN_PREVIOUS=PREVIOUS_TOKEN).accepted_tokens == [TOKEN, PREVIOUS_TOKEN]


def test_secrets_are_not_printed():
    text = repr(make_settings())
    assert TOKEN not in text
    assert "pass@" not in text


@pytest.mark.parametrize(
    ("environment", "provider"), [("hosted", "ollama"), ("production", "ollama"), ("production", "mock")]
)
def test_unsafe_provider_for_environment_is_refused(environment, provider):
    with pytest.raises(ValidationError):
        make_settings(TUTOR_ENV=environment, TUTOR_AI_PROVIDER=provider)


KEY = "test-gemini-key"


def test_production_requires_the_operator_to_choose_a_real_provider():
    """D48: no default provider in production; the mock (the default) can never answer students."""
    with pytest.raises(ValidationError, match="TUTOR_AI_PROVIDER"):
        make_settings(TUTOR_ENV="production", TUTOR_AI_PROVIDER="mock")
    with pytest.raises(ValidationError, match="mock"):
        make_settings(
            TUTOR_ENV="production",
            TUTOR_AI_PROVIDER="gateway",
            TUTOR_GATEWAY_PRIMARY="gemini",
            TUTOR_GATEWAY_FALLBACK="mock",
            TUTOR_GEMINI_API_KEY=KEY,
        )


def test_the_operator_may_choose_any_real_provider_for_production():
    """D48: provider-agnostic; the operator is responsible for choosing one suitable for their audience."""
    settings = make_settings(TUTOR_ENV="production", TUTOR_AI_PROVIDER="gemini", TUTOR_GEMINI_API_KEY=KEY)
    assert settings.providers_in_use == {"gemini"}


@pytest.mark.parametrize("environment", ["local", "test", "hosted"])
def test_gemini_is_allowed_for_development_and_demo(environment):
    settings = make_settings(
        TUTOR_ENV=environment,
        TUTOR_AI_PROVIDER="gateway",
        TUTOR_GATEWAY_PRIMARY="gemini",
        TUTOR_GATEWAY_FALLBACK="mock",
        TUTOR_GEMINI_API_KEY=KEY,
    )
    assert settings.providers_in_use == {"gemini", "mock"}


def test_gemini_needs_a_key():
    with pytest.raises(ValidationError, match="TUTOR_GEMINI_API_KEY"):
        make_settings(TUTOR_AI_PROVIDER="gemini")


def test_hosted_gateway_cannot_fall_back_to_a_laptop_ollama():
    with pytest.raises(ValidationError, match="Ollama"):
        make_settings(
            TUTOR_ENV="hosted",
            TUTOR_AI_PROVIDER="gateway",
            TUTOR_GATEWAY_PRIMARY="gemini",
            TUTOR_GATEWAY_FALLBACK="ollama",
            TUTOR_GEMINI_API_KEY=KEY,
        )


def test_hosted_gemini_must_embed_with_gemini_not_a_laptop_ollama():
    with pytest.raises(ValidationError, match="Ollama"):
        make_settings(
            TUTOR_ENV="hosted",
            TUTOR_AI_PROVIDER="gemini",
            TUTOR_GEMINI_API_KEY=KEY,
            TUTOR_GEMINI_EMBEDDINGS="ollama",
        )
    hosted = make_settings(TUTOR_ENV="hosted", TUTOR_AI_PROVIDER="gemini", TUTOR_GEMINI_API_KEY=KEY)
    assert hosted.gemini_embeddings == "gemini"


def test_hosted_demo_with_mock_is_allowed():
    assert make_settings(TUTOR_ENV="hosted", TUTOR_AI_PROVIDER="mock").provider == "mock"


def test_unknown_provider_is_refused():
    with pytest.raises(ValidationError):
        make_settings(TUTOR_AI_PROVIDER="gpt")


# D48: TUTOR_AI_PROFILE picks a whole AI setup; explicitly set settings always win.
PROFILE_SETTINGS = (
    "TUTOR_AI_PROVIDER",
    "TUTOR_GATEWAY_PRIMARY",
    "TUTOR_GATEWAY_FALLBACK",
    "TUTOR_GEMINI_EMBEDDINGS",
)


@pytest.fixture
def no_ai_env(monkeypatch):
    """CI sets TUTOR_AI_PROVIDER in the environment; profile tests need it unset to see the profile's effect."""
    for name in (*PROFILE_SETTINGS, "TUTOR_AI_PROFILE"):
        monkeypatch.delenv(name, raising=False)


def profile_settings(profile, **overrides):
    return make_settings(TUTOR_AI_PROVIDER=None, TUTOR_AI_PROFILE=profile, **overrides)


@pytest.mark.parametrize(
    ("profile", "provider", "used"),
    [("mock", "mock", {"mock"}), ("ollama", "ollama", {"ollama"}), ("gemini", "gateway", {"gemini", "mock"})],
)
def test_each_profile_selects_a_whole_setup(no_ai_env, profile, provider, used):
    settings = profile_settings(profile, TUTOR_GEMINI_API_KEY=KEY)
    assert settings.provider == provider
    assert settings.providers_in_use == used


def test_gemini_profile_answers_and_embeds_with_gemini_and_falls_back_to_the_mock(no_ai_env):
    settings = profile_settings("gemini", TUTOR_GEMINI_API_KEY=KEY)
    assert (settings.gateway_primary, settings.gateway_fallback) == ("gemini", "mock")
    assert settings.gemini_embeddings == "gemini"


def test_explicit_settings_win_over_the_profile(no_ai_env):
    settings = profile_settings(
        "gemini", TUTOR_GEMINI_API_KEY=KEY, TUTOR_GATEWAY_FALLBACK="ollama", TUTOR_GEMINI_EMBEDDINGS="ollama"
    )
    assert settings.gateway_fallback == "ollama"
    assert settings.gemini_embeddings == "ollama"
    assert settings.gateway_primary == "gemini"  # not set explicitly: from the profile
    assert make_settings(TUTOR_AI_PROFILE="gemini", TUTOR_AI_PROVIDER="mock").provider == "mock"


def test_without_a_profile_nothing_changes(no_ai_env):
    """Existing configurations (no TUTOR_AI_PROFILE) keep the old defaults."""
    settings = make_settings(TUTOR_AI_PROVIDER=None)
    assert settings.profile is None
    assert settings.provider == "mock"
    assert (settings.gateway_primary, settings.gateway_fallback) == ("gemini", "ollama")


def test_profile_comes_from_the_environment(no_ai_env, monkeypatch):
    monkeypatch.setenv("TUTOR_AI_PROFILE", "gemini")
    monkeypatch.setenv("TUTOR_GEMINI_API_KEY", KEY)
    assert make_settings(TUTOR_AI_PROVIDER=None).providers_in_use == {"gemini", "mock"}


def test_unknown_profile_is_refused(no_ai_env):
    with pytest.raises(ValidationError):
        profile_settings("openai")


def test_profiles_still_obey_the_environment_rules(no_ai_env):
    with pytest.raises(ValidationError, match="TUTOR_GEMINI_API_KEY"):
        profile_settings("gemini")
    with pytest.raises(ValidationError, match="Ollama"):
        profile_settings("ollama", TUTOR_ENV="hosted")
    with pytest.raises(ValidationError, match="TUTOR_AI_PROFILE"):
        profile_settings("mock", TUTOR_ENV="production")
    with pytest.raises(ValidationError, match="TUTOR_GATEWAY_FALLBACK"):  # the gemini profile falls back to the mock
        profile_settings("gemini", TUTOR_ENV="production", TUTOR_GEMINI_API_KEY=KEY)
    production = profile_settings(
        "gemini", TUTOR_ENV="production", TUTOR_GEMINI_API_KEY=KEY, TUTOR_GATEWAY_FALLBACK="none"
    )
    assert production.providers_in_use == {"gemini"}
    hosted = profile_settings("gemini", TUTOR_ENV="hosted", TUTOR_GEMINI_API_KEY=KEY)
    assert hosted.providers_in_use == {"gemini", "mock"}


def test_provider_terms_notes_name_each_real_provider_without_judging_it():
    settings = make_settings(TUTOR_ENV="production", TUTOR_AI_PROVIDER="gemini", TUTOR_GEMINI_API_KEY=KEY)
    [note] = settings.provider_terms_notes
    assert "'gemini'" in note and "under 18" in note and "https://ai.google.dev/gemini-api/terms" in note
    assert make_settings().provider_terms_notes == []  # the mock has no terms to check
