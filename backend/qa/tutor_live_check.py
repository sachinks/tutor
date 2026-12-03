"""TC-AIT-01 on the hosted demo: an enrolled demo student asks the AI tutor one question.

Usage (from backend/, platform venv):  python qa/tutor_live_check.py [base URL, default: hosted demo]
Locally the demo password is TUTOR_DEMO_PASSWORD from .env; on the hosted demo it's the Render secret.
The demo password is asked for at the prompt and never stored or printed; scripts (./setup.sh) pass it in the
environment variable TUTOR_CHECK_PASSWORD instead.
"""

import getpass
import json
import os
import sys

import httpx

# Hosted by default; pass a base URL for local, e.g.  python tutor_live_check.py http://127.0.0.1:8000
BASE = sys.argv[1].rstrip("/") if len(sys.argv) > 1 else "https://tutor-platform-ovlg.onrender.com"
API = BASE + "/api/v1"
STUDENT = "esha@test.tutor"  # Esha Enrolled: Class 8 CBSE, enrolled in AI Foundations (docs/testing/demo-data.md)
QUESTION = "What is a dataset?"


def main() -> int:
    password = os.environ.get("TUTOR_CHECK_PASSWORD") or getpass.getpass(f"Demo password for {STUDENT}: ")
    with httpx.Client(timeout=httpx.Timeout(180, connect=60), follow_redirects=True) as s:
        s.get(API + "/auth/csrf")
        headers = {"X-CSRFToken": s.cookies.get("csrftoken", ""), "Referer": BASE}
        r = s.post(API + "/auth/login", json={"identifier": STUDENT, "password": password}, headers=headers)
        print("login:", r.status_code)
        if r.status_code != 200:
            print(r.text[:300])
            return 1
        headers["X-CSRFToken"] = s.cookies.get("csrftoken", "")  # rotated at login

        today = s.get(API + "/student/today").json()
        lesson = today.get("next_lesson") or {}
        print("lesson:", lesson.get("title"), "|", lesson.get("course_title"))
        if not lesson:
            print("no next lesson for this student:", json.dumps(today)[:300])
            return 1

        r = s.post(API + "/tutor/conversations", json={"lesson_id": lesson["id"]}, headers=headers)
        print("start conversation:", r.status_code)
        if r.status_code != 201:
            print(r.text[:300])
            return 1
        conversation = r.json()["id"]

        events = []
        with s.stream(
            "POST", f"{API}/tutor/conversations/{conversation}/messages", json={"message": QUESTION}, headers=headers
        ) as resp:
            print("send message:", resp.status_code, resp.headers.get("content-type"))
            if resp.status_code != 200:
                print(resp.read().decode()[:300])
                return 1
            name = None
            for line in resp.iter_lines():
                if line.startswith("event: "):
                    name = line[7:]
                elif line.startswith("data: ") and name:
                    events.append((name, json.loads(line[6:])))
        print("events:", [e for e, _ in events])
        final = next((d for e, d in events if e == "final"), None)
        error = next((d for e, d in events if e == "error"), None)
        if error:
            print("ERROR event:", error)
            return 1
        if final is None:
            print("no final event")
            return 1
        print("\nreply:", (final.get("text") or "")[:600])
        print("citations:", final.get("citations"))
        print("usage:", final.get("usage"))
        ok = "delta" in [e for e, _ in events] and bool(final.get("text"))
        print("\nTC-AIT-01:", "PASS" if ok else "CHECK OUTPUT")
        return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
