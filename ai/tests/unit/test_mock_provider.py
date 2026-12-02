import asyncio
import math

import pytest

from tutor_ai.providers import Message, ModelProvider
from tutor_ai.providers.mock import DEMO_PREFIX, MockProvider, best_sentence, hashed_embedding, tokens

LESSON = (
    "Every time you write down a measurement you create data. A table of such records is called a dataset. "
    "Features are things we can observe, like colour and weight. The label is the answer we want to predict."
)


def run(coro):
    return asyncio.run(coro)


async def collect(stream):
    return "".join([part async for part in stream])


def cosine(a, b):
    return sum(x * y for x, y in zip(a, b, strict=True))


def test_mock_satisfies_the_provider_interface():
    assert isinstance(MockProvider(), ModelProvider)


def test_tokens_drop_stopwords_and_punctuation():
    assert tokens("What is the LABEL, in a dataset?") == ["label", "dataset"]


def test_embeddings_are_unit_length_and_deterministic():
    a = hashed_embedding("features and labels", 768)
    assert len(a) == 768
    assert math.isclose(math.sqrt(sum(v * v for v in a)), 1.0, rel_tol=1e-9)
    assert a == hashed_embedding("features and labels", 768)


def test_shared_words_mean_similar_vectors():
    query = hashed_embedding("what is a label in a dataset", 768)
    related = hashed_embedding("The label is the answer we want to predict from the dataset", 768)
    unrelated = hashed_embedding("Photosynthesis happens in the chloroplasts of green leaves", 768)
    assert cosine(query, related) > cosine(query, unrelated) + 0.2


def test_text_without_content_words_still_gives_a_unit_vector():
    vector = hashed_embedding("the of and", 64)
    assert vector[0] == 1.0 and sum(abs(v) for v in vector) == 1.0


def test_embed_keeps_order_and_dimensions():
    provider = MockProvider(dimensions=128)
    vectors = run(provider.embed(["one text", "another text"], kind="document"))
    assert [len(v) for v in vectors] == [128, 128]
    assert vectors[0] == hashed_embedding("one text", 128)


def test_best_sentence_picks_the_most_overlapping_sentence():
    assert best_sentence("what is the label", LESSON) == "The label is the answer we want to predict."
    assert best_sentence("cricket scores", LESSON) is None


def test_chat_quotes_the_lesson_and_asks_a_question():
    messages = [Message("system", LESSON), Message("user", "What is a dataset?")]
    reply = run(collect(MockProvider().chat(messages, max_tokens=200, temperature=0.2)))
    assert reply.startswith(DEMO_PREFIX)
    assert "A table of such records is called a dataset." in reply
    assert reply.endswith("?")


def test_chat_redirects_off_topic_questions():
    messages = [Message("system", LESSON), Message("user", "Who won the cricket world cup?")]
    reply = run(collect(MockProvider().chat(messages, max_tokens=200, temperature=0.2)))
    assert "isn't covered in this lesson" in reply


def test_chat_respects_max_tokens():
    messages = [Message("system", LESSON), Message("user", "What is a dataset?")]
    reply = run(collect(MockProvider().chat(messages, max_tokens=3, temperature=0.2)))
    assert len(reply.split(" ")) == 3


def test_health_and_close():
    provider = MockProvider()
    assert run(provider.health()) is True
    assert run(provider.aclose()) is None


@pytest.mark.parametrize("dimensions", [64, 768, 1536])
def test_any_configured_dimension(dimensions):
    assert len(hashed_embedding("x y z", dimensions)) == dimensions


def test_overview_questions_get_the_opening_passage():
    system = "Rules.\n\n[P1] Units\nSI units are the standard units of measurement. The metre measures length.\n\n[P2] Mass\nMass is in kilograms."
    for question in ("What is this lesson about?", "Explain the main idea", "summarise please"):
        reply = run(
            collect(
                MockProvider().chat(
                    [Message("system", system), Message("user", question)], max_tokens=200, temperature=0.2
                )
            )
        )
        assert "SI units are the standard units of measurement. The metre measures length. [P1]" in reply, question
    off_topic = run(
        collect(
            MockProvider().chat(
                [Message("system", system), Message("user", "Who won the cricket match?")],
                max_tokens=200,
                temperature=0.2,
            )
        )
    )
    assert "isn't covered in this lesson" in off_topic
    no_passages = run(
        collect(
            MockProvider().chat(
                [Message("system", "Rules only."), Message("user", "What is this lesson about?")],
                max_tokens=200,
                temperature=0.2,
            )
        )
    )
    assert "isn't covered in this lesson" in no_passages


def ask(system, question, mode=""):
    messages = [Message("system", system + mode), Message("user", question)]
    return run(collect(MockProvider().chat(messages, max_tokens=200, temperature=0.2)))


FRUITS = (
    "Rules.\n\n[P1] Data\nEvery time you record a score you create **data**. "
    "A table of such records is called a **dataset**. Each row is one example.\n\n"
    "[P4] Features and labels\nIn a dataset about fruits, *colour* and *weight* are **features**. "
    "The **label** is the answer we want to predict."
)


def test_a_definition_beats_a_sentence_that_only_mentions_the_word():
    reply = ask(FRUITS, "What is a dataset?")
    assert "is called a **dataset**" in reply and "[P1]" in reply
    assert "fruits" not in reply


def test_a_sentence_that_refers_back_comes_with_the_one_before_it():
    reply = ask(FRUITS, "What is a dataset?")
    assert "Every time you record a score you create **data**. A table of such records" in reply


def test_plurals_match_singulars():
    assert "is called a **dataset**" in ask(FRUITS, "define datasets")


def test_explain_mode_adds_the_next_sentence_and_offers_an_example():
    reply = ask(FRUITS, "What are features?")
    assert reply.startswith(DEMO_PREFIX)
    assert "are **features**. The **label** is the answer we want to predict. [P4]" in reply
    assert reply.endswith("Would you like an example?")


def test_overview_question_uses_the_opening_even_when_a_word_matches_later():
    # "about" also appears in P4 ("a dataset about fruits"); an overview question still starts at the beginning.
    assert "[P1]" in ask(FRUITS, "What is this lesson about?")


def test_guide_and_hint_modes_are_unchanged():
    assert 'Read this line from the lesson: "' in ask(FRUITS, "What is a dataset?", "\nMode: guide.")
    assert ask(FRUITS, "What is a dataset?", "\nMode: hint.").startswith(DEMO_PREFIX + "Hint:")


def test_no_pause_between_words_by_default(monkeypatch):
    sleeps = []

    async def fake_sleep(seconds):
        sleeps.append(seconds)

    monkeypatch.setattr("tutor_ai.providers.mock.asyncio.sleep", fake_sleep)
    run(collect(MockProvider().chat([Message("user", "What is a dataset?")], max_tokens=50, temperature=0)))
    assert sleeps == []


def test_word_delay_pauses_between_words_only(monkeypatch):
    sleeps = []

    async def fake_sleep(seconds):
        sleeps.append(seconds)

    monkeypatch.setattr("tutor_ai.providers.mock.asyncio.sleep", fake_sleep)
    provider = MockProvider(word_delay_seconds=0.05)
    parts = run(_parts(provider.chat([Message("user", "What is a dataset?")], max_tokens=50, temperature=0)))
    assert len(parts) > 1
    assert sleeps == [0.05] * (len(parts) - 1)  # none before the first word


async def _parts(stream):
    return [part async for part in stream]


PASSAGES = (
    "Rules for the tutor.\n\n"
    "[P1] Data is recorded observations\nEvery time you write down a measurement you create data. "
    "A table of such records is called a dataset.\n\n"
    "[P2] Features and labels\nColour and weight are features. The fruit's name is the label.\n\n"
    "[P3] Try it\nLook at a cricket scorecard. Which columns would be features?"
)


def test_yes_after_an_offer_gets_an_example():
    messages = [
        Message("system", PASSAGES),
        Message("user", "What is a dataset?"),
        Message(
            "assistant", "(Demo tutor) A table of such records is called a dataset. [P1] Would you like an example?"
        ),
        Message("user", "yes"),
    ]
    reply = run(collect(MockProvider().chat(messages, max_tokens=200, temperature=0.2)))
    assert "cricket scorecard" in reply
    assert "[P3]" in reply
    assert "isn't covered" not in reply


def test_asking_for_an_example_works_without_an_offer():
    messages = [Message("system", PASSAGES), Message("user", "give me an example")]
    reply = run(collect(MockProvider().chat(messages, max_tokens=200, temperature=0.2)))
    assert "cricket scorecard" in reply


def test_a_sentence_with_such_as_is_the_fallback_example():
    system = "[P1] Patterns\nThe model learns rules. It finds patterns, such as heavier yellow fruits are bananas."
    reply = run(
        collect(
            MockProvider().chat(
                [Message("system", system), Message("user", "example please")], max_tokens=200, temperature=0
            )
        )
    )
    assert "such as heavier yellow fruits" in reply


def test_yes_without_an_offer_is_not_an_example_request():
    messages = [
        Message("system", PASSAGES),
        Message("assistant", "(Demo tutor) That isn't covered in this lesson."),
        Message("user", "yes"),
    ]
    reply = run(collect(MockProvider().chat(messages, max_tokens=200, temperature=0.2)))
    assert "cricket" not in reply


def test_singular_and_plural_embed_the_same():
    # "What is a feature?" must find a passage about "features" (it was refused as off-topic before v2)
    assert hashed_embedding("feature", 64) == hashed_embedding("features", 64)
    assert MockProvider.embedding_model == "mock-hashed-bow-v2"
