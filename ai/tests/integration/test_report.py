"""Weekly parent report (D66): a note from learning facts only, with the child as "[child]"."""

import pytest

from tests.integration.test_app import auth, client_for

pytestmark = pytest.mark.db

FACTS = {
    "active_days": 3,
    "lessons_finished": ["What is data?", "Sorting data"],
    "quizzes": 2,
    "average_percent": 83,
    "newly_mastered": ["Tell features from labels"],
    "needs_practice": ["Read a bar chart"],
    "tutor_questions": 5,
    "tutor_topics": ["What is data?"],
    "streak_days": 2,
}
BODY = {"week": "24 Nov to 30 Nov 2026", "class_number": 8, "facts": FACTS}


def test_a_note_is_written_from_the_facts(database_url):
    with client_for(database_url) as client:
        response = client.post("/v1/reports/weekly", json=BODY, headers=auth())
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["prompt_version"] == "report/v1"
    text = body["text"]
    assert text.startswith("(Demo report) ")
    assert "[child]" in text and "3 days" in text and "2 lessons" in text and "83%" in text
    assert "Read a bar chart" in text


def test_a_quiet_week_still_reads_kindly(database_url):
    quiet = {
        **BODY,
        "facts": {
            **FACTS,
            "active_days": 0,
            "lessons_finished": [],
            "quizzes": 0,
            "average_percent": None,
            "newly_mastered": [],
            "needs_practice": [],
            "tutor_questions": 0,
            "tutor_topics": [],
        },
    }
    with client_for(database_url) as client:
        text = client.post("/v1/reports/weekly", json=quiet, headers=auth()).json()["text"]
    assert "0 days" in text and "0 lessons" in text


def test_names_or_extra_fields_are_refused(database_url):
    with client_for(database_url) as client:
        for bad in (
            {**BODY, "child_name": "Esha"},
            {**BODY, "facts": {**FACTS, "email": "x@y.z"}},
            {**BODY, "facts": {**FACTS, "active_days": 9}},
        ):
            assert client.post("/v1/reports/weekly", json=bad, headers=auth()).status_code == 400
        assert client.post("/v1/reports/weekly", json=BODY).status_code == 401
