"""Weekly parent report (D66): a short note written from one child's learning facts. Called only by Django, which
collects the facts from the learner record and writes the child's name in for "[child]"; no name or contact detail
is ever sent here."""

import json
import logging
from typing import Annotated

from fastapi import APIRouter, Request
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from ..prompts import PromptRegistry
from ..providers.base import Message, ProviderError
from .deps import Provider

logger = logging.getLogger("tutor_ai.api.report")

router = APIRouter(tags=["reports"])

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=150)]


class WeekFacts(BaseModel):
    model_config = ConfigDict(extra="forbid")

    active_days: int = Field(ge=0, le=7)
    lessons_finished: list[Name] = Field(default_factory=list, max_length=50)
    quizzes: int = Field(ge=0, le=500)
    average_percent: int | None = Field(None, ge=0, le=100)
    newly_mastered: list[Name] = Field(default_factory=list, max_length=50)
    needs_practice: list[Name] = Field(default_factory=list, max_length=50)
    tutor_questions: int = Field(ge=0, le=5000)
    tutor_topics: list[Name] = Field(default_factory=list, max_length=50)
    streak_days: int = Field(ge=0, le=3650)


class WeeklyIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    week: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
    class_number: int | None = Field(None, ge=1, le=12)
    facts: WeekFacts


class WeeklyOut(BaseModel):
    text: str
    model: str
    provider: str
    prompt_version: str


@router.post("/reports/weekly", response_model=WeeklyOut)
async def weekly_report(body: WeeklyIn, request: Request, provider: Provider) -> WeeklyOut:
    prompts: PromptRegistry = request.app.state.prompts
    prompt = prompts.active("report")
    class_label = f"Class {body.class_number}" if body.class_number else "school"
    facts = json.dumps(body.facts.model_dump(), ensure_ascii=False, indent=1)
    messages = [
        Message("system", prompt.render("system", class_label=class_label, words="120")),
        Message("user", prompt.render("week", week=body.week, facts=facts)),
    ]
    try:
        parts = [part async for part in provider.chat(messages, max_tokens=400, temperature=0.3)]
    except ProviderError as error:
        logger.warning("weekly report failed: %s", error)
        raise
    return WeeklyOut(
        text="".join(parts).strip(), model=provider.chat_model, provider=provider.name, prompt_version=prompt.ref
    )
