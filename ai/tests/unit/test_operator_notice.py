"""D48: in production the AI service reminds the operator to check each real provider's terms; nowhere else."""

import logging

import pytest
from fastapi.testclient import TestClient

from tests.conftest import make_settings
from tutor_ai import main
from tutor_ai.main import create_app
from tutor_ai.providers.mock import MockProvider

UNREACHABLE_DB = "postgresql://nobody:nothing@127.0.0.1:1/none"  # start-up continues without a database


GEMINI = {"TUTOR_AI_PROVIDER": "gemini", "TUTOR_GEMINI_API_KEY": "k"}


def start(caplog, monkeypatch, **settings):
    monkeypatch.setattr(main, "configure_logging", lambda level: None)  # keep pytest's log capture
    app = create_app(make_settings(AI_DATABASE_URL=UNREACHABLE_DB, **settings), provider=MockProvider())
    with caplog.at_level(logging.WARNING, logger="tutor_ai"), TestClient(app):
        pass
    return [r.getMessage() for r in caplog.records if r.name == "tutor_ai" and "under 18" in r.getMessage()]


def test_production_start_up_warns_the_operator_about_provider_terms(caplog, monkeypatch):
    notes = start(caplog, monkeypatch, TUTOR_ENV="production", **GEMINI)
    assert len(notes) == 1
    assert "gemini" in notes[0]


@pytest.mark.parametrize("environment", ["local", "test", "hosted"])
def test_other_environments_start_without_the_notice(caplog, monkeypatch, environment):
    assert start(caplog, monkeypatch, TUTOR_ENV=environment, **GEMINI) == []
