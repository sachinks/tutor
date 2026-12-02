"""Gemini chat provider for the Tutor AI service, with Gemini or Ollama embeddings.

Embeddings: by default Gemini's own embedding model (gemini-embedding-001, truncated to `dimensions` with Matryoshka
and normalised here, as Google requires below 3072), so a hosted service needs no Ollama. Passing an OllamaProvider
keeps embeddings on a local Ollama instead (developers whose index is already built with it).
Used by the team for development and the hosted demo (D47); any operator may choose it (D48).
"""

import logging
import math
import time
from collections.abc import AsyncIterator

import httpx
from google import genai
from google.genai import types

from .base import (
    EmbeddingKind,
    Message,
    ProviderError,
    ProviderTimeout,
    ProviderUnavailable,
)
from .ollama import OllamaProvider

logger = logging.getLogger("tutor_ai.providers.gemini")

# /health is polled often (Render: every few seconds). Checking Gemini by generating text each time would spend the
# free-tier quota within hours, so the check reads model metadata (no generation) and is cached this long.
HEALTH_CACHE_SECONDS = 300.0
EMBED_BATCH_SIZE = 64  # texts per embed_content call; lessons have a handful of sections, so this is rarely reached
TASK_TYPES = {"document": "RETRIEVAL_DOCUMENT", "query": "RETRIEVAL_QUERY"}


def _now() -> float:
    return time.monotonic()


def _google_status(exc: Exception) -> dict[str, object]:
    """Google's HTTP code and status name (e.g. 400 INVALID_ARGUMENT, 403 PERMISSION_DENIED, 429 RESOURCE_EXHAUSTED)
    for logs and diagnosis. Never the message text or the request, so no key or student content can leak."""
    code = getattr(exc, "code", None)
    code = code() if callable(code) else code
    status = getattr(exc, "status", None)
    return {"error_type": type(exc).__name__, "status_code": code, "google_status": status}


def _unit(vector: list[float]) -> list[float]:
    norm = math.sqrt(sum(v * v for v in vector))
    if norm == 0:
        raise ProviderUnavailable("Gemini returned an empty embedding.", provider="gemini")
    return [v / norm for v in vector]


class GeminiProvider:
    """Gemini for chat; Gemini (default) or a local Ollama for embeddings."""

    name = "gemini"

    def __init__(
        self,
        *,
        api_key: str,
        chat_model: str,
        ollama: OllamaProvider | None = None,
        embed_model: str = "gemini-embedding-001",
        dimensions: int = 768,
        timeout_seconds: float = 120.0,
    ) -> None:
        self.chat_model = chat_model
        self._ollama = ollama
        self._embed_model = embed_model

        self._client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(
                timeout=int(timeout_seconds * 1000),
            ),
        )

        if ollama is not None:
            self.embedding_model = ollama.embedding_model
            self.dimensions = ollama.dimensions
        else:
            # The dimension is part of the name: vectors of another size are a different index (Django re-indexes
            # every lesson when this name changes, and search only compares vectors of the same model).
            self.embedding_model = f"{embed_model}@{dimensions}"
            self.dimensions = dimensions
        self._health_checked_at: float | None = None
        self._health_ok = False

    def _convert_messages(
        self,
        messages: list[Message],
    ) -> tuple[str | None, list[types.Content]]:
        """Convert Tutor AI messages into Gemini's content format."""

        system_parts: list[str] = []
        contents: list[types.Content] = []

        for message in messages:
            if message.role == "system":
                system_parts.append(message.content)
                continue

            role = "model" if message.role == "assistant" else "user"

            contents.append(
                types.Content(
                    role=role,
                    parts=[types.Part(text=message.content)],
                )
            )

        system_instruction = "\n\n".join(system_parts) if system_parts else None

        return system_instruction, contents

    async def chat(
        self,
        messages: list[Message],
        *,
        max_tokens: int,
        temperature: float,
    ) -> AsyncIterator[str]:
        """Stream generated text from Gemini."""

        started = time.perf_counter()
        first_text_logged = False
        system_instruction, contents = self._convert_messages(messages)

        config = types.GenerateContentConfig(
            system_instruction=system_instruction,
            max_output_tokens=max_tokens,
            temperature=temperature,
        )

        try:
            request_started = time.perf_counter()
            stream = await self._client.aio.models.generate_content_stream(
                model=self.chat_model,
                contents=contents,
                config=config,
            )
            logger.info(
                "Gemini stream opened",
                extra={"open_duration_ms": round((time.perf_counter() - request_started) * 1000, 1)},
            )

            async for chunk in stream:
                text = chunk.text

                if text:
                    if not first_text_logged:
                        first_text_logged = True
                        logger.info(
                            "Gemini first text received",
                            extra={"time_to_first_text_ms": round((time.perf_counter() - started) * 1000, 1)},
                        )
                    yield text
            logger.info(
                "Gemini stream completed",
                extra={
                    "duration_ms": round((time.perf_counter() - started) * 1000, 1),
                    "received_text": first_text_logged,
                },
            )

        except Exception as exc:
            raise self._provider_error(exc, "request") from exc

    def _provider_error(self, exc: Exception, what: str) -> ProviderError:
        """Map any Gemini or network failure to our provider errors, without exposing keys or raw auth details."""
        if isinstance(exc, ProviderError):
            return exc
        details = _google_status(exc)
        logger.warning(f"Gemini {what} failed", extra=details)
        status_code = details["status_code"]
        if isinstance(exc, TimeoutError | httpx.TimeoutException):
            return ProviderTimeout(f"Gemini {what} timed out.", provider=self.name)
        if status_code == 429:
            return ProviderUnavailable("Gemini rate limit or quota reached.", provider=self.name)
        if status_code in (401, 403):
            return ProviderUnavailable("Gemini authentication failed or access was denied.", provider=self.name)
        return ProviderUnavailable(
            f"Gemini {what} failed. Check the model, API key, network connection, and provider quota.",
            provider=self.name,
        )

    async def embed(
        self,
        texts: list[str],
        *,
        kind: EmbeddingKind,
    ) -> list[list[float]]:
        """Unit-length vectors of `dimensions` floats, in order (Ollama when configured, else Gemini)."""
        if self._ollama is not None:
            return await self._ollama.embed(texts, kind=kind)
        vectors: list[list[float]] = []
        for start in range(0, len(texts), EMBED_BATCH_SIZE):
            batch = texts[start : start + EMBED_BATCH_SIZE]
            try:
                result = await self._client.aio.models.embed_content(
                    model=self._embed_model,
                    contents=batch,
                    config=types.EmbedContentConfig(task_type=TASK_TYPES[kind], output_dimensionality=self.dimensions),
                )
            except Exception as exc:
                raise self._provider_error(exc, "embedding") from exc
            embeddings = result.embeddings or []
            if len(embeddings) != len(batch):
                raise ProviderUnavailable("Gemini returned the wrong number of embeddings.", provider=self.name)
            for embedding in embeddings:
                values = list(embedding.values or [])
                if len(values) != self.dimensions:
                    raise ProviderUnavailable("Gemini returned an embedding of the wrong size.", provider=self.name)
                vectors.append(_unit(values))  # Google: truncated (non-3072) vectors must be normalised by the caller
        return vectors

    async def health(self) -> bool:
        """The embedding side works (Ollama, or the Gemini embedding model exists) and the Gemini chat model exists for
        this key. The Gemini part reads model metadata (no text generated, no quota used) and is re-checked at most
        every HEALTH_CACHE_SECONDS."""
        if self._ollama is not None and not await self._ollama.embedding_health():
            return False
        now = _now()
        if self._health_checked_at is not None and now - self._health_checked_at < HEALTH_CACHE_SECONDS:
            return self._health_ok
        try:
            await self._client.aio.models.get(model=self.chat_model)
            if self._ollama is None:
                await self._client.aio.models.get(model=self._embed_model)
            ok = True
        except Exception as exc:  # any failure means "not healthy"; the reason is logged, never the key
            logger.warning("Gemini health check failed", extra=_google_status(exc))
            ok = False
        self._health_checked_at, self._health_ok = now, ok
        return ok

    async def aclose(self) -> None:
        """Close both provider clients."""

        try:
            await self._client.aio.aclose()
        finally:
            if self._ollama is not None:
                await self._ollama.aclose()
