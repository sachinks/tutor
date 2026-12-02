"""Does a tutor reply stream, or arrive all at once? Measures one tutor turn per base URL, event by event.

Usage (from backend/, platform venv):
    python qa/stream_check.py http://127.0.0.1:8000 http://localhost:3000
The first URL is Django directly (the baseline), the next ones go through a proxy (the Next.js web app, Render).
For a meaningful local result run the AI service with TUTOR_AI_PROVIDER=mock and TUTOR_MOCK_WORD_DELAY_MS=100, so
the reply takes a few seconds. The demo password is asked for at the prompt and never stored or printed.
Each run uses one of the student's daily tutor messages per URL.
"""

import getpass
import json
import sys
import time

import httpx

STUDENT = "esha@test.tutor"  # enrolled in AI Foundations (docs/testing/demo-data.md)
QUESTION = "What is a dataset?"


def measure(base: str, password: str) -> dict:
    api = base.rstrip("/") + "/api/v1"
    with httpx.Client(timeout=httpx.Timeout(300, connect=60), follow_redirects=True) as s:
        s.get(api + "/auth/csrf")
        headers = {"X-CSRFToken": s.cookies.get("csrftoken", ""), "Referer": base}
        r = s.post(api + "/auth/login", json={"identifier": STUDENT, "password": password}, headers=headers)
        if r.status_code != 200:
            return {"error": f"login {r.status_code}: {r.text[:200]}"}
        headers["X-CSRFToken"] = s.cookies.get("csrftoken", "")  # rotated at login
        lesson = (s.get(api + "/student/today").json().get("next_lesson")) or {}
        if not lesson:
            return {"error": "no next lesson for this student"}
        r = s.post(api + "/tutor/conversations", json={"lesson_id": lesson["id"]}, headers=headers)
        if r.status_code != 201:
            return {"error": f"start conversation {r.status_code}: {r.text[:200]}"}
        url = f"{api}/tutor/conversations/{r.json()['id']}/messages"

        start = time.perf_counter()
        times: dict[str, list[float]] = {}
        with s.stream("POST", url, json={"message": QUESTION}, headers=headers) as resp:
            headers_at = time.perf_counter() - start
            if resp.status_code != 200:
                return {"error": f"send {resp.status_code}: {resp.read().decode()[:200]}"}
            encoding = resp.headers.get("content-encoding", "none")
            for line in resp.iter_lines():
                if line.startswith("event: "):
                    times.setdefault(line[7:], []).append(time.perf_counter() - start)
                elif line.startswith("data: ") and "error" in times and len(times["error"]) == 1:
                    return {"error": f"error event: {json.loads(line[6:])}"}
        deltas = times.get("delta", [])
        final = (times.get("final") or [time.perf_counter() - start])[0]
        return {"headers": headers_at, "encoding": encoding, "deltas": deltas, "final": final}


def verdict(m: dict) -> str:
    deltas = m["deltas"]
    if len(deltas) < 2:
        return "TOO FEW DELTAS (use the mock word delay)"
    if m["final"] < 1:
        return "TOO FAST TO TELL (set TUTOR_MOCK_WORD_DELAY_MS=100)"
    # Streaming: the first words arrive early and the rest are spread out. Buffered: everything lands at the end.
    return "STREAMS" if deltas[0] < 0.5 * m["final"] and deltas[-1] - deltas[0] > 0.3 * m["final"] else "BUFFERED"


def main() -> int:
    bases = sys.argv[1:]
    if not bases:
        print(__doc__)
        return 2
    password = getpass.getpass(f"Demo password for {STUDENT}: ")
    worst = 0
    for base in bases:
        m = measure(base, password)
        print(f"\n{base}")
        if "error" in m:
            print("  ERROR:", m["error"])
            worst = 1
            continue
        d = m["deltas"]
        print(f"  response headers after {m['headers']:.2f} s, content-encoding: {m['encoding']}")
        if d:
            print(f"  {len(d)} deltas: first at {d[0]:.2f} s, last at {d[-1]:.2f} s; final at {m['final']:.2f} s")
        result = verdict(m)
        print("  ->", result)
        worst = max(worst, 0 if result == "STREAMS" else 1)
    return worst


if __name__ == "__main__":
    sys.exit(main())
