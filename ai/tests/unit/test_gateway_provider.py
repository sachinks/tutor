"""Tests for LLMGatewayProvider and structured logging observability."""

import asyncio
import logging
from collections.abc import AsyncIterator

import pytest

from tests.conftest import make_settings
from tutor_ai.providers.base import Message, ProviderError, ProviderTimeout, ProviderUnavailable
from tutor_ai.providers.factory import build_provider
from tutor_ai.providers.gateway import LLMGatewayProvider
from tutor_ai.providers.mock import MockProvider


class MockFailingProvider:
    """Mock provider that fails during chat or embed."""

    name = "mock_failing"
    chat_model = "fail-model"
    embedding_model = "fail-embed"
    dimensions = 768

    def __init__(self, fail_after_chunks: int = 0) -> None:
        self.fail_after_chunks = fail_after_chunks
        self.aclose_called = False

    async def chat(
        self,
        messages: list[Message],
        *,
        max_tokens: int,
        temperature: float,
    ) -> AsyncIterator[str]:
        for i in range(self.fail_after_chunks):
            yield f"chunk_{i}"
        raise ProviderUnavailable("Simulated 429 rate limit exceeded", provider=self.name)

    async def embed(self, texts: list[str], *, kind: str = "document") -> list[list[float]]:
        raise ProviderUnavailable("Simulated embed failure", provider=self.name)

    async def health(self) -> bool:
        return False

    async def aclose(self) -> None:
        self.aclose_called = True


def test_gateway_chat_primary_success(caplog: pytest.LogCaptureFixture) -> None:
    """Gateway successfully streams from primary and emits structured logs."""
    primary = MockProvider(dimensions=768)
    fallback = MockProvider(dimensions=768)
    gateway = LLMGatewayProvider(primary=primary, fallback=fallback)

    messages = [Message(role="user", content="Hello tutor")]

    async def _run():
        chunks = []
        with caplog.at_level(logging.INFO, logger="tutor_ai.providers.gateway"):
            async for chunk in gateway.chat(messages, max_tokens=100, temperature=0.7):
                chunks.append(chunk)
        return "".join(chunks)

    result = asyncio.run(_run())
    assert len(result) > 0

    # Verify structured logs captured start, first token, and complete events
    log_records = [r for r in caplog.records if r.name == "tutor_ai.providers.gateway"]
    events = [getattr(r, "event", None) for r in log_records]
    assert "gateway.chat.start" in events
    assert "gateway.chat.first_token" in events
    assert "gateway.chat.complete" in events


def test_gateway_chat_failover_to_fallback(caplog: pytest.LogCaptureFixture) -> None:
    """Gateway catches primary failure before emission and smoothly fails over to fallback."""
    primary = MockFailingProvider(fail_after_chunks=0)
    fallback = MockProvider(dimensions=768)
    gateway = LLMGatewayProvider(primary=primary, fallback=fallback)

    messages = [Message(role="user", content="What is gravity?")]

    async def _run():
        chunks = []
        with caplog.at_level(logging.INFO, logger="tutor_ai.providers.gateway"):
            async for chunk in gateway.chat(messages, max_tokens=100, temperature=0.7):
                chunks.append(chunk)
        return "".join(chunks)

    result = asyncio.run(_run())
    assert len(result) > 0

    log_records = [r for r in caplog.records if r.name == "tutor_ai.providers.gateway"]
    events = [getattr(r, "event", None) for r in log_records]

    # Verify failover was logged
    assert "gateway.chat.fallback" in events
    assert "gateway.chat.complete" in events

    complete_record = next(r for r in log_records if getattr(r, "event", None) == "gateway.chat.complete")
    assert getattr(complete_record, "used_fallback", False) is True
    assert getattr(complete_record, "active_provider", None) == "mock"


def test_gateway_chat_raises_midstream_if_no_fallback() -> None:
    """Gateway raises ProviderUnavailable mid-stream when no fallback is configured."""
    primary = MockFailingProvider(fail_after_chunks=2)
    gateway = LLMGatewayProvider(primary=primary, fallback=None)
    messages = [Message(role="user", content="Tell me a story")]

    async def _run() -> list[str]:
        return [chunk async for chunk in gateway.chat(messages, max_tokens=100, temperature=0.7)]

    with pytest.raises(ProviderUnavailable):
        asyncio.run(_run())


def test_gateway_chat_raises_if_primary_fails_midstream() -> None:
    """Gateway will not switch to fallback if tokens were already emitted to client."""
    primary = MockFailingProvider(fail_after_chunks=2)
    fallback = MockProvider(dimensions=768)
    gateway = LLMGatewayProvider(primary=primary, fallback=fallback)

    messages = [Message(role="user", content="Tell me a story")]

    async def _run():
        chunks = []
        async for chunk in gateway.chat(messages, max_tokens=100, temperature=0.7):
            chunks.append(chunk)
        return chunks

    with pytest.raises(ProviderUnavailable):
        asyncio.run(_run())


def test_gateway_embed_falls_back_only_to_the_same_embedding_model(caplog: pytest.LogCaptureFixture) -> None:
    """Embeddings may fail over only to a provider with the same embedding model and size (same vector space)."""

    class SameModelFailing(MockFailingProvider):
        embedding_model = MockProvider.embedding_model

    gateway = LLMGatewayProvider(primary=SameModelFailing(), fallback=MockProvider(dimensions=768))

    async def _run():
        with caplog.at_level(logging.INFO, logger="tutor_ai.providers.gateway"):
            return await gateway.embed(["test passage"], kind="document")

    vectors = asyncio.run(_run())
    assert len(vectors) == 1
    assert len(vectors[0]) == 768
    events = [getattr(r, "event", None) for r in caplog.records if r.name == "tutor_ai.providers.gateway"]
    assert "gateway.embed.fallback" in events


def test_gateway_never_mixes_embedding_models() -> None:
    """Gemini primary + mock fallback: if Gemini can't embed, the mock must not answer with its own vectors."""
    gateway = LLMGatewayProvider(primary=MockFailingProvider(), fallback=MockProvider(dimensions=768))
    with pytest.raises(ProviderUnavailable):
        asyncio.run(gateway.embed(["test passage"], kind="query"))


def test_gateway_health() -> None:
    """Health reports True if primary is healthy, or if fallback is healthy when primary fails."""
    primary_ok = MockProvider(dimensions=768)
    primary_fail = MockFailingProvider()
    fallback = MockProvider(dimensions=768)

    # Primary ok
    gw1 = LLMGatewayProvider(primary=primary_ok, fallback=fallback)
    assert asyncio.run(gw1.health()) is True

    # Primary fail, fallback ok -> still returns True (degraded operational)
    gw2 = LLMGatewayProvider(primary=primary_fail, fallback=fallback)
    assert asyncio.run(gw2.health()) is True

    # Both fail
    gw3 = LLMGatewayProvider(primary=primary_fail, fallback=primary_fail)
    assert asyncio.run(gw3.health()) is False


def test_factory_builds_gateway_provider() -> None:
    """build_provider correctly builds an LLMGatewayProvider from settings."""
    settings = make_settings(
        TUTOR_AI_PROVIDER="gateway",
        TUTOR_GATEWAY_PRIMARY="mock",
        TUTOR_GATEWAY_FALLBACK="mock",
    )
    provider = build_provider(settings)
    assert isinstance(provider, LLMGatewayProvider)
    assert provider.name == "gateway"
    assert provider.primary.name == "mock"
    assert provider.fallback.name == "mock"


class FlakyProvider:
    """Fails the first `failures` calls (before sending anything) with `error`, then answers."""

    name = "flaky"
    chat_model = "flaky-model"
    embedding_model = "flaky-embed"
    dimensions = 768

    def __init__(self, failures: int, error: type[ProviderError] = ProviderUnavailable, chunks_before_error: int = 0):
        self.failures = failures
        self.error = error
        self.chunks_before_error = chunks_before_error
        self.calls = 0

    async def chat(self, messages: list[Message], *, max_tokens: int, temperature: float) -> AsyncIterator[str]:
        self.calls += 1
        if self.calls <= self.failures:
            for i in range(self.chunks_before_error):
                yield f"part{i} "
            raise self.error("simulated", provider=self.name)
        yield "Recovered answer."

    async def embed(self, texts: list[str], *, kind: str = "document") -> list[list[float]]:
        return [[0.0] * self.dimensions for _ in texts]

    async def health(self) -> bool:
        return True

    async def aclose(self) -> None:
        return None


def _ask(gateway: LLMGatewayProvider) -> str:
    async def run() -> str:
        messages = [Message(role="user", content="What is a dataset?")]
        return "".join([c async for c in gateway.chat(messages, max_tokens=50, temperature=0.3)])

    return asyncio.run(run())


def _events(caplog: pytest.LogCaptureFixture) -> list[str]:
    return [getattr(r, "event", "") for r in caplog.records if r.name == "tutor_ai.providers.gateway"]


def test_gateway_retries_a_temporarily_unavailable_primary(caplog: pytest.LogCaptureFixture) -> None:
    primary = FlakyProvider(failures=1)
    gateway = LLMGatewayProvider(primary=primary, fallback=MockProvider(dimensions=768), retry_backoff_seconds=0)
    with caplog.at_level(logging.INFO, logger="tutor_ai.providers.gateway"):
        assert _ask(gateway) == "Recovered answer."
    assert primary.calls == 2
    assert "gateway.chat.retry" in _events(caplog)
    assert "gateway.chat.fallback" not in _events(caplog)


def test_gateway_falls_back_once_retries_are_used_up(caplog: pytest.LogCaptureFixture) -> None:
    primary = FlakyProvider(failures=5)
    gateway = LLMGatewayProvider(
        primary=primary, fallback=MockProvider(dimensions=768), max_retries=2, retry_backoff_seconds=0
    )
    with caplog.at_level(logging.INFO, logger="tutor_ai.providers.gateway"):
        assert _ask(gateway)
    assert primary.calls == 3  # first try + 2 retries
    assert _events(caplog).count("gateway.chat.retry") == 2
    assert "gateway.chat.fallback" in _events(caplog)


def test_gateway_does_not_retry_a_timeout() -> None:
    primary = FlakyProvider(failures=1, error=ProviderTimeout)
    gateway = LLMGatewayProvider(primary=primary, fallback=MockProvider(dimensions=768), retry_backoff_seconds=0)
    assert _ask(gateway)  # answered by the fallback
    assert primary.calls == 1


def test_gateway_never_retries_after_text_was_sent() -> None:
    primary = FlakyProvider(failures=1, chunks_before_error=2)
    gateway = LLMGatewayProvider(primary=primary, fallback=None, retry_backoff_seconds=0)
    with pytest.raises(ProviderUnavailable):
        _ask(gateway)
    assert primary.calls == 1


def test_gateway_with_retries_off_goes_straight_to_fallback() -> None:
    primary = FlakyProvider(failures=1)
    gateway = LLMGatewayProvider(primary=primary, fallback=MockProvider(dimensions=768), max_retries=0)
    assert _ask(gateway)
    assert primary.calls == 1


def test_factory_passes_retry_settings_to_the_gateway() -> None:
    settings = make_settings(
        TUTOR_AI_PROVIDER="gateway",
        TUTOR_GATEWAY_PRIMARY="mock",
        TUTOR_GATEWAY_FALLBACK="none",
        TUTOR_GATEWAY_MAX_RETRIES="3",
        TUTOR_GATEWAY_RETRY_BACKOFF_SECONDS="0.25",
    )
    gateway = build_provider(settings)
    assert isinstance(gateway, LLMGatewayProvider)
    assert (gateway.max_retries, gateway.retry_backoff_seconds) == (3, 0.25)
    assert gateway.fallback is None


def test_gateway_health_remembers_which_side_is_healthy() -> None:
    gateway = LLMGatewayProvider(primary=MockFailingProvider(), fallback=MockProvider(dimensions=768))
    assert asyncio.run(gateway.health()) is True  # the fallback answers...
    assert (gateway.primary_ok, gateway.fallback_ok) == (False, True)  # ...but /health can tell the primary is down

    healthy = LLMGatewayProvider(primary=MockProvider(dimensions=768), fallback=MockProvider(dimensions=768))
    asyncio.run(healthy.health())
    assert (healthy.primary_ok, healthy.fallback_ok) == (True, None)
