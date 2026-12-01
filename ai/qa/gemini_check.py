"""Ask Gemini one demo question through TUTOR's own provider code (settings from tutor/.env).

Usage (from ai/, AI venv, with TUTOR_GEMINI_API_KEY and TUTOR_AI_PROVIDER=gemini|gateway in .env):
    python qa/gemini_check.py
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
        vectors = await provider.embed(["A dataset is a collection of examples."], kind="query")
        print("\nembedding:", len(vectors[0]), "dimensions via", provider.embedding_model)
        print("health:", await provider.health())
    finally:
        await provider.aclose()
    print("\nGEMINI CHECK: done (see the gateway log lines above: no 'fallback' means Gemini answered)")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
