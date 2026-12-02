from unittest.mock import AsyncMock, MagicMock

import pytest

from tutor_ai.providers.base import (
    Message,
    ProviderTimeout,
    ProviderUnavailable,
)
from tutor_ai.providers.gemini import GeminiProvider


@pytest.fixture
def ollama():
    provider = MagicMock()
    provider.embedding_model = "nomic-embed-text"
    provider.dimensions = 768
    provider.embed = AsyncMock(return_value=[[0.1] * 768])
    provider.health = AsyncMock(return_value=True)
    provider.embedding_health = AsyncMock(return_value=True)
    provider.aclose = AsyncMock()
    return provider


@pytest.fixture
def gemini(ollama):
    provider = GeminiProvider(
        api_key="test-api-key",
        chat_model="test-model",
        ollama=ollama,
    )
    return provider


def test_provider_configuration(gemini):
    assert gemini.name == "gemini"
    assert gemini.chat_model == "test-model"
    assert gemini.embedding_model == "nomic-embed-text"
    assert gemini.dimensions == 768


def test_message_conversion(gemini):
    messages = [
        Message(role="system", content="You are a tutor."),
        Message(role="user", content="Explain photosynthesis."),
        Message(role="assistant", content="Plants make food."),
    ]

    system_instruction, contents = gemini._convert_messages(messages)

    assert system_instruction == "You are a tutor."
    assert len(contents) == 2
    assert contents[0].role == "user"
    assert contents[1].role == "model"


@pytest.mark.anyio
async def test_embeddings_delegate_to_ollama(gemini, ollama):
    messages = ["Photosynthesis"]

    result = await gemini.embed(messages, kind="query")

    ollama.embed.assert_awaited_once_with(messages, kind="query")
    assert len(result) == 1
    assert len(result[0]) == 768


@pytest.mark.anyio
async def test_health_checks_ollama_first(gemini, ollama):
    ollama.embedding_health.return_value = False
    gemini._client.aio.models.get = AsyncMock()

    result = await gemini.health()

    assert result is False
    gemini._client.aio.models.get.assert_not_awaited()


@pytest.mark.anyio
async def test_health_never_generates_text_and_is_cached(gemini):
    gemini._client.aio.models.get = AsyncMock(return_value=MagicMock())
    gemini._client.aio.models.generate_content = AsyncMock()

    assert await gemini.health() is True
    assert await gemini.health() is True  # within the cache window: no second call to Gemini

    gemini._client.aio.models.get.assert_awaited_once_with(model="test-model")
    gemini._client.aio.models.generate_content.assert_not_awaited()


@pytest.mark.anyio
async def test_health_rechecks_after_the_cache_window(gemini, monkeypatch):
    gemini._client.aio.models.get = AsyncMock(return_value=MagicMock())
    clock = iter([1000.0, 1000.0 + 301])
    monkeypatch.setattr("tutor_ai.providers.gemini._now", lambda: next(clock))

    await gemini.health()
    await gemini.health()

    assert gemini._client.aio.models.get.await_count == 2


@pytest.mark.anyio
async def test_health_is_false_when_gemini_rejects_the_key(gemini):
    gemini._client.aio.models.get = AsyncMock(side_effect=RuntimeError("401"))

    assert await gemini.health() is False


@pytest.mark.anyio
async def test_close_closes_both_clients(gemini, ollama):
    gemini._client.aio.aclose = AsyncMock()

    await gemini.aclose()

    gemini._client.aio.aclose.assert_awaited_once()
    ollama.aclose.assert_awaited_once()


@pytest.mark.anyio
async def test_timeout_error_mapping(gemini):
    # Verify timeout errors are converted into Tutor provider errors.
    import httpx

    async def fake_stream(*args, **kwargs):
        raise httpx.TimeoutException("timeout")

    gemini._client.aio.models.generate_content_stream = fake_stream

    messages = [Message(role="user", content="Hello")]

    with pytest.raises(ProviderTimeout):
        async for _ in gemini.chat(
            messages,
            max_tokens=100,
            temperature=0.2,
        ):
            pass


@pytest.mark.anyio
async def test_rate_limit_error_mapping(gemini):
    class FakeError(Exception):
        code = 429

    async def fake_stream(*args, **kwargs):
        raise FakeError("Rate limit")

    gemini._client.aio.models.generate_content_stream = fake_stream

    messages = [Message(role="user", content="Hello")]

    with pytest.raises(ProviderUnavailable):
        async for _ in gemini.chat(
            messages,
            max_tokens=100,
            temperature=0.2,
        ):
            pass


# --- Gemini embeddings (no Ollama) ---------------------------------------------------------------------------------


@pytest.fixture
def gemini_embed():
    return GeminiProvider(
        api_key="test-api-key", chat_model="test-model", embed_model="gemini-embedding-001", dimensions=4
    )


def _embedding_result(*vectors):
    return MagicMock(embeddings=[MagicMock(values=list(v)) for v in vectors])


def test_gemini_embeddings_name_includes_the_size(gemini_embed):
    assert gemini_embed.embedding_model == "gemini-embedding-001@4"
    assert gemini_embed.dimensions == 4


@pytest.mark.anyio
async def test_gemini_embeddings_use_the_task_type_and_size_and_are_normalised(gemini_embed):
    gemini_embed._client.aio.models.embed_content = AsyncMock(
        return_value=_embedding_result([3, 4, 0, 0], [0, 0, 0, 2])
    )

    vectors = await gemini_embed.embed(["passage one", "passage two"], kind="document")

    assert vectors == [[0.6, 0.8, 0.0, 0.0], [0.0, 0.0, 0.0, 1.0]]
    call = gemini_embed._client.aio.models.embed_content.await_args.kwargs
    assert call["model"] == "gemini-embedding-001"
    assert call["contents"] == ["passage one", "passage two"]
    assert call["config"].task_type == "RETRIEVAL_DOCUMENT"
    assert call["config"].output_dimensionality == 4


@pytest.mark.anyio
async def test_gemini_query_embeddings_use_the_query_task_type(gemini_embed):
    gemini_embed._client.aio.models.embed_content = AsyncMock(return_value=_embedding_result([1, 0, 0, 0]))
    await gemini_embed.embed(["What is a dataset?"], kind="query")
    assert gemini_embed._client.aio.models.embed_content.await_args.kwargs["config"].task_type == "RETRIEVAL_QUERY"


@pytest.mark.anyio
async def test_gemini_embeddings_are_sent_in_batches(gemini_embed, monkeypatch):
    monkeypatch.setattr("tutor_ai.providers.gemini.EMBED_BATCH_SIZE", 2)
    gemini_embed._client.aio.models.embed_content = AsyncMock(
        side_effect=[_embedding_result([1, 0, 0, 0], [0, 1, 0, 0]), _embedding_result([0, 0, 1, 0])]
    )
    vectors = await gemini_embed.embed(["a", "b", "c"], kind="document")
    assert len(vectors) == 3
    assert gemini_embed._client.aio.models.embed_content.await_count == 2


@pytest.mark.anyio
@pytest.mark.parametrize(
    "result",
    [_embedding_result([1, 0, 0]), _embedding_result(), _embedding_result([0, 0, 0, 0])],
    ids=["wrong size", "missing", "all zeros"],
)
async def test_bad_gemini_embeddings_are_refused(gemini_embed, result):
    gemini_embed._client.aio.models.embed_content = AsyncMock(return_value=result)
    with pytest.raises(ProviderUnavailable):
        await gemini_embed.embed(["passage"], kind="document")


@pytest.mark.anyio
async def test_gemini_embedding_quota_is_a_provider_error(gemini_embed):
    error = RuntimeError("quota")
    error.code = 429
    gemini_embed._client.aio.models.embed_content = AsyncMock(side_effect=error)
    with pytest.raises(ProviderUnavailable, match="rate limit"):
        await gemini_embed.embed(["passage"], kind="query")


@pytest.mark.anyio
async def test_health_checks_both_gemini_models_without_ollama(gemini_embed):
    gemini_embed._client.aio.models.get = AsyncMock(return_value=MagicMock())
    assert await gemini_embed.health() is True
    models = [c.kwargs["model"] for c in gemini_embed._client.aio.models.get.await_args_list]
    assert models == ["test-model", "gemini-embedding-001"]


@pytest.mark.anyio
async def test_close_without_ollama(gemini_embed):
    gemini_embed._client.aio.aclose = AsyncMock()
    await gemini_embed.aclose()
    gemini_embed._client.aio.aclose.assert_awaited_once()


@pytest.mark.anyio
async def test_failures_are_logged_with_googles_status_but_never_the_message(gemini_embed, caplog):
    error = RuntimeError("API key not valid: secret-looking-text")
    error.code = 400
    error.status = "INVALID_ARGUMENT"
    gemini_embed._client.aio.models.get = AsyncMock(side_effect=error)
    with caplog.at_level("WARNING", logger="tutor_ai.providers.gemini"):
        assert await gemini_embed.health() is False
    record = next(r for r in caplog.records if r.getMessage() == "Gemini health check failed")
    assert (record.status_code, record.google_status) == (400, "INVALID_ARGUMENT")
    assert "secret-looking-text" not in caplog.text
