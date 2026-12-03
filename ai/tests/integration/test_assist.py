"""Content-studio assist (D62): a section draft for a teacher, with the service token only."""

import pytest

from tests.integration.test_app import auth, client_for

pytestmark = pytest.mark.db

BODY = {
    "lesson_title": "What is data?",
    "heading": "Features and labels",
    "notes": "a label is the answer",
    "class_number": 8,
}


def test_a_section_draft_comes_back_with_its_prompt_version(database_url):
    with client_for(database_url) as client:
        response = client.post("/v1/assist/section", json=BODY, headers=auth())
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["prompt_version"] == "assist/v1"
    assert body["provider"] == "mock"
    assert "**features and labels**" in body["text"]
    assert "A label is the answer." in body["text"]
    assert body["text"].startswith("(Demo draft) ")


def test_the_service_token_is_required(database_url):
    with client_for(database_url) as client:
        assert client.post("/v1/assist/section", json=BODY).status_code == 401


def test_bad_input_is_refused(database_url):
    with client_for(database_url) as client:
        for bad in ({**BODY, "heading": ""}, {**BODY, "class_number": 13}, {**BODY, "extra": 1}):
            assert client.post("/v1/assist/section", json=bad, headers=auth()).status_code == 400
