"""Content-studio assist (D62): draft one lesson section for a teacher. Called only by Django, which has checked the
teacher's author role; the draft is labelled "AI draft" there and must pass review before anyone sees it."""

import logging
from typing import Annotated

from fastapi import APIRouter, Request
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from ..prompts import PromptRegistry
from ..providers.base import Message, ProviderError
from .deps import Provider

logger = logging.getLogger("tutor_ai.api.assist")

router = APIRouter(tags=["assist"])


class SectionIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    lesson_title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=150)]
    heading: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=150)]
    notes: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] = ""
    class_number: int | None = Field(None, ge=1, le=12)


class SectionOut(BaseModel):
    text: str
    model: str
    provider: str
    prompt_version: str


@router.post("/assist/section", response_model=SectionOut)
async def draft_section(body: SectionIn, request: Request, provider: Provider) -> SectionOut:
    prompts: PromptRegistry = request.app.state.prompts
    prompt = prompts.active("assist")
    class_label = f"Class {body.class_number}" if body.class_number else "school"
    messages = [
        Message("system", prompt.render("system", class_label=class_label, words="150")),
        Message(
            "user",
            prompt.render("draft", lesson_title=body.lesson_title, heading=body.heading, notes=body.notes or "(none)"),
        ),
    ]
    try:
        parts = [part async for part in provider.chat(messages, max_tokens=400, temperature=0.4)]
    except ProviderError as error:
        logger.warning("assist draft failed: %s", error)
        raise
    return SectionOut(
        text="".join(parts).strip(), model=provider.chat_model, provider=provider.name, prompt_version=prompt.ref
    )
