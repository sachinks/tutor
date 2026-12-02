"""Ask Gemini one demo question through TUTOR's own provider code (settings from tutor/.env).

Usage (from ai/, AI venv, with TUTOR_GEMINI_API_KEY in .env):
    TUTOR_AI_PROVIDER=gemini python qa/gemini_check.py     # or set TUTOR_AI_PROVIDER=gemini|gateway in .env
Checks chat, Gemini embeddings (size, unit length, a related passage scores higher than an unrelated one) and health.
Sends only a fixed demo question (no personal data). Never prints the API key.
"""

import asyncio
import logging
import os
import sys
import time

sys.path.insert(0, os.getcwd())  # run from tutor/ai so tutor_ai is importable

from tutor_ai.logging_config import configure_logging
from tutor_ai.providers.base import Message
from tutor_ai.providers.factory import build_provider
from tutor_ai.settings import Settings


async def main() -> int:
    settings = Settings()
    configure_logging("WARNING")
    logging.getLogger("tutor_ai.providers.gateway").setLevel(logging.INFO)
    print(
        "environment:",
        settings.environment,
        "| provider:",
        settings.provider,
        "| primary:",
        settings.gateway_primary,
        "| fallback:",
        settings.gateway_fallback,
        "| gemini model:",
        settings.gemini_chat_model,
        "| key set:",
        settings.gemini_api_key is not None,
    )
    provider = build_provider(settings)
    try:
        messages = [
            Message(role="system", content="You are a friendly tutor for a Class 8 student. Answer in 2 sentences."),
            Message(role="user", content="What is a dataset?"),
        ]
        started = time.perf_counter()
        chunks = [c async for c in provider.chat(messages, max_tokens=120, temperature=0.3)]
        print(f"\nchat: {len(chunks)} chunks in {time.perf_counter() - started:.1f}s")
        print("reply:", "".join(chunks).strip()[:500])
        documents = [
            "A table of recorded observations is called a dataset.",
            "Photosynthesis is how plants make food from sunlight.",
        ]
        started = time.perf_counter()
        doc_vectors = await provider.embed(documents, kind="document")
        (query,) = await provider.embed(["What is a dataset?"], kind="query")
        elapsed = time.perf_counter() - started
        size_ok = all(len(v) == settings.embedding_dimensions for v in [*doc_vectors, query])
        unit_ok = all(abs(sum(x * x for x in v) - 1) < 1e-3 for v in [*doc_vectors, query])
        related, unrelated = (sum(a * b for a, b in zip(query, d, strict=True)) for d in doc_vectors)
        print(f"\nembeddings via {provider.embedding_model}: {len(query)} dimensions in {elapsed:.1f}s")
        print(f"  right size: {size_ok} | unit length: {unit_ok}")
        print(f"  similarity: related {related:.3f} > unrelated {unrelated:.3f}")
        healthy = await provider.health()
        print("health:", healthy)
    finally:
        await provider.aclose()
    ok = bool(chunks) and size_ok and unit_ok and related > unrelated and healthy
    print("\nGEMINI CHECK:", "PASS" if ok else "FAIL", "(gateway log lines above: no 'fallback' means Gemini answered)")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
