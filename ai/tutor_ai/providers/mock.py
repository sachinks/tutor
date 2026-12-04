"""Deterministic provider for tests, CI and the hosted demo: no network, no key, instant (design §4).

Embeddings are *hashed bag-of-words* vectors: each word is hashed to a position (and a sign) in the vector, and the
result is normalised to unit length. Texts that share words therefore get similar vectors, so retrieval, off-topic
detection and citations behave realistically without a model. The same text always gives the same vector.

Chat is rule-based: it finds the passage sentence that best answers the student's message and, by mode, explains it
(that sentence plus the next one from the same passage), asks about it (guide) or only points to it (hint), citing the
passage label. Matching ignores simple plurals ("datasets" = "dataset"), and for "what is X" questions a sentence that
defines X ("… is called a dataset", "A dataset is …") wins over one that merely mentions it. Replies are clearly marked
as demo replies and only ever quote the lesson.
"""

import asyncio
import hashlib
import json
import math
import re
from collections.abc import AsyncIterator

from .base import EmbeddingKind, Message

_WORD = re.compile(r"[^\W_]+", re.UNICODE)
_SENTENCE = re.compile(r"(?<=[.!?])\s+")
STOPWORDS = frozenset(
    "a an and are as at be by for from has have how i in is it its of on or that the this to was what when where which "
    "who why will with you your do does did can".split()
)
DEMO_PREFIX = "(Demo tutor) "
# The prompt builder labels passages "[P1] heading\n text"; the mock reads only those blocks when present, so it
# never quotes the tutor's own rules back to the student.
_PASSAGE_BLOCK = re.compile(r"^\[(P\d+)\][^\n]*\n(.*?)(?=\n\n\[P\d+\]|\Z)", re.MULTILINE | re.DOTALL)


def tokens(text: str) -> list[str]:
    return [w for w in (m.group(0).lower() for m in _WORD.finditer(text)) if w not in STOPWORDS and len(w) > 1]


def _stem(word: str) -> str:
    """Crude singular form, only for matching: datasets → dataset, classes → class, leaves → leave."""
    if len(word) > 4 and word.endswith("ies"):
        return word[:-3] + "y"
    if len(word) > 4 and word.endswith(("ses", "xes", "ches", "shes")):
        return word[:-2]
    if len(word) > 3 and word.endswith("s") and not word.endswith("ss"):
        return word[:-1]
    return word


def _match_words(text: str) -> set[str]:
    return {_stem(w) for w in tokens(text)}


_DEFINITION_QUESTION = re.compile(
    r"^\s*(?:what\s+(?:is|are)\s+(?:a|an|the)?\s*|define\s+|meaning\s+of\s+|what\s+does\s+)(?P<term>[\w\s-]+?)"
    r"(?:\s+mean)?\s*\??\s*$",
    re.IGNORECASE,
)


def _defined_term(question: str) -> str | None:
    """'What is a dataset?' → 'dataset'; None when the question isn't asking for a definition."""
    match = _DEFINITION_QUESTION.match(question)
    return match.group("term").strip().lower() if match else None


def _defines(sentence: str, term: str) -> bool:
    plain = re.sub(r"[*_`]", "", sentence).lower()
    t = re.escape(term)
    forms = rf"{t}|{t}s|{t}es"
    patterns = (
        rf"\b(?:called|known as|named)\s+(?:a|an|the)?\s*(?:{forms})\b",
        rf"^(?:a|an|the)?\s*(?:{forms})\s+(?:is|are|means|refers to)\b",
        rf"\b(?:{forms})\s+(?:is|are)\s+(?:a|an|the)\b",
    )
    return any(re.search(pattern, plain) for pattern in patterns)


def _score(question: str, sentence: str) -> int:
    score = len(_match_words(question) & _match_words(sentence))
    term = _defined_term(question)
    if score and term and _defines(sentence, term):
        score += 3  # a definition answers "what is X" better than a sentence that only mentions X
    return score


def hashed_embedding(text: str, dimensions: int) -> list[float]:
    vector = [0.0] * dimensions
    for word in (_stem(w) for w in tokens(text)):
        digest = hashlib.blake2b(word.encode(), digest_size=8).digest()
        index = int.from_bytes(digest[:4], "big") % dimensions
        sign = 1.0 if digest[4] & 1 else -1.0
        vector[index] += sign
    norm = math.sqrt(sum(v * v for v in vector))
    if norm == 0:  # no content words: a fixed unit vector keeps the maths well-defined
        vector[0] = 1.0
        return vector
    return [v / norm for v in vector]


def _sentences(text: str) -> list[str]:
    return [s.strip() for s in _SENTENCE.split(text) if s.strip()]


def best_sentence(question: str, context: str) -> str | None:
    best, best_score = None, 0
    for sentence in _sentences(context):
        score = _score(question, sentence)
        if score > best_score:
            best, best_score = sentence, score
    return best


def _best_passage_sentence(question: str, system: str) -> tuple[str | None, str | None, str | None]:
    """(label, best sentence, the sentence after it in the same passage) for the best-scoring passage sentence."""
    blocks: list[tuple[str | None, str]] = list(_PASSAGE_BLOCK.findall(system)) or [(None, system)]
    best: tuple[str | None, str | None, str | None] = (None, None, None)
    best_score = 0
    for label, text in blocks:
        sentences = _sentences(text)
        for i, sentence in enumerate(sentences):
            score = _score(question, sentence)
            if score > best_score:
                following = sentences[i + 1] if i + 1 < len(sentences) else None
                if i > 0 and _REFERS_BACK.match(re.sub(r"[*_`]", "", sentence)):
                    # "A table of such records …" only makes sense after the sentence it refers to
                    sentence, following = f"{sentences[i - 1]} {sentence}", None
                best, best_score = (label, sentence, following), score
    return best


_REFERS_BACK = re.compile(r"^(?:\S+\s+){0,4}(?:such|this|these|those|it|they)\b", re.IGNORECASE)


def _mode(system: str) -> str:
    if "Mode: hint." in system:
        return "hint"
    if "Mode: guide." in system:
        return "socratic"
    return "explain"


# Questions that only ask what the lesson is about share no words with its passages; they get its opening passage.
OVERVIEW_WORDS = frozenset(
    "lesson about topic chapter explain summary summarise summarize overview learn learning teach tell me main idea "
    "start begin please give brief quick whole".split()
)


def _opening_sentence(system: str) -> tuple[str | None, str | None, str | None]:
    blocks: list[tuple[str | None, str]] = list(_PASSAGE_BLOCK.findall(system))
    if not blocks:
        return None, None, None
    label, text = blocks[0]
    sentences = _sentences(text)
    if not sentences:
        return label, None, None
    return label, sentences[0], sentences[1] if len(sentences) > 1 else None


EXAMPLE_OFFER = "Would you like an example?"
_PASSAGE_WITH_HEADING = re.compile(r"^\[(P\d+)\]\s*([^\n]*)\n(.*?)(?=\n\n\[P\d+\]|\Z)", re.MULTILINE | re.DOTALL)
_YES = frozenset("yes yeah yep yup sure ok okay please go on more y ya haan".split())
_EXAMPLE_HEADING = re.compile(r"\b(?:example|try it|activity|practice)\b", re.IGNORECASE)
_EXAMPLE_SENTENCE = re.compile(
    r"\b(?:for example|for instance|e\.g\.|such as|imagine|suppose|look at)\b", re.IGNORECASE
)


def _wants_example(question: str, previous_reply: str) -> bool:
    """'give me an example', or a plain 'yes' right after the tutor offered one."""
    words = {w.lower() for w in _WORD.findall(question)}
    if words & {"example", "examples", "instance"}:
        return True
    return bool(words) and words <= _YES and previous_reply.rstrip().endswith(EXAMPLE_OFFER)


def _example(system: str, previous_reply: str) -> tuple[str | None, str | None]:
    """(label, example text) from the lesson: a worked-example or 'Try it' passage first, then a sentence that gives
    an example ("such as", "for example") — from the passage the previous answer cited when possible."""
    passages = _PASSAGE_WITH_HEADING.findall(system)
    if not passages:
        return None, None
    cited = set(re.findall(r"\[(P\d+)\]", previous_reply))
    ordered = sorted(passages, key=lambda p: p[0] not in cited)  # the cited passage first, otherwise lesson order
    for label, heading, text in passages:
        if _EXAMPLE_HEADING.search(heading):
            return label, " ".join(_sentences(text)[:2])
    for label, _heading, text in ordered:
        for sentence in _sentences(text):
            if _EXAMPLE_SENTENCE.search(sentence):
                return label, sentence
    return None, None


ASSIST_MARK = "You help a TUTOR teacher write one section of a lesson"
REPORT_MARK = "You write a short weekly note to a parent"


def _report_note(messages: list[Message]) -> str:
    """A predictable weekly note built only from the facts (D66), so parents' reports work without a model."""
    user = next((m.content for m in reversed(messages) if m.role == "user"), "")
    start = user.find("{")
    try:
        facts = json.loads(user[start : user.rfind("}") + 1]) if start >= 0 else {}
    except ValueError:
        facts = {}
    lessons = facts.get("lessons_finished") or []
    days = facts.get("active_days", 0)
    first = (
        f"This week [child] studied on {days} day{'s' if days != 1 else ''} and finished "
        f"{len(lessons)} lesson{'s' if len(lessons) != 1 else ''}" + (f", including {lessons[0]}." if lessons else ".")
    )
    if facts.get("quizzes"):
        first += f" They took {facts['quizzes']} quiz{'zes' if facts['quizzes'] != 1 else ''}"
        first += f", averaging {facts['average_percent']}%." if facts.get("average_percent") is not None else "."
    good = facts.get("newly_mastered") or []
    second = (
        f"Going well: [child] has now mastered a new skill ({good[0]})."
        if good
        else "Every short session builds the habit."
    )
    if facts.get("tutor_questions"):
        second += f" They asked the AI tutor {facts['tutor_questions']} questions."
    weak = facts.get("needs_practice") or []
    third = (
        f"Next: one skill needs practice ({weak[0]}). Ask [child] to teach it to you in their own words."
        if weak
        else "Next: a 15-minute lesson three times this week keeps things moving."
    )
    return f"{DEMO_PREFIX.replace('tutor', 'report')}{first}\n\n{second}\n\n{third}"


def _assist_field(text: str, label: str) -> str:
    match = re.search(rf"^{label}: (.*)$", text, re.MULTILINE)
    return match.group(1).strip() if match else ""


def _assist_draft(messages: list[Message]) -> str:
    """A predictable section draft for local development and tests (D62): built from the teacher's own notes, so the
    studio flow can be shown without a model. Real providers write properly."""
    user = next((m.content for m in reversed(messages) if m.role == "user"), "")
    heading = _assist_field(user, "Section heading") or "this idea"
    notes = _assist_field(user, "Teacher's notes for this section").rstrip(".") or f"what {heading.lower()} means"
    prefix = DEMO_PREFIX.replace("tutor", "draft")  # "(Demo draft) ": nobody mistakes it for a real model's text
    return (
        f"{prefix}In this part we look at **{heading.lower()}**. "
        f"{notes[0].upper()}{notes[1:]}."
        "\n\nThink of a cricket match: the scorer writes down every ball, and those records help the team plan the "
        "next game. Look for the same idea around you today."
    )


class MockProvider:
    name = "mock"
    chat_model = "mock-tutor-v1"
    # v2: words are singularised before hashing ("features" = "feature"). A new name makes Django re-index every lesson
    # (sync_ai_index compares the embedding model), so old v1 vectors are never compared with v2 queries.
    embedding_model = "mock-hashed-bow-v2"

    def __init__(self, dimensions: int = 768, word_delay_seconds: float = 0.0) -> None:
        self.dimensions = dimensions
        # A pause between words, so local development shows a reply arriving word by word like a real model
        # (TUTOR_MOCK_WORD_DELAY_MS). 0 = instant, which tests and the hosted demo use.
        self.word_delay_seconds = word_delay_seconds

    async def chat(self, messages: list[Message], *, max_tokens: int, temperature: float) -> AsyncIterator[str]:
        if any(m.role == "system" and REPORT_MARK in m.content for m in messages):
            for i, word in enumerate(_report_note(messages).split(" ")):
                yield word if i == 0 else " " + word
            return
        if any(m.role == "system" and ASSIST_MARK in m.content for m in messages):
            for i, word in enumerate(_assist_draft(messages).split(" ")):
                yield word if i == 0 else " " + word
            return
        question = next((m.content for m in reversed(messages) if m.role == "user"), "")
        previous_reply = next((m.content for m in reversed(messages) if m.role == "assistant"), "")
        system = "\n".join(m.content for m in messages if m.role == "system")
        asked = set(tokens(question))
        if asked and asked <= OVERVIEW_WORDS:  # "what is this lesson about?": the lesson's opening, not a word match
            label, found, following = _opening_sentence(system)
        else:
            label, found, following = _best_passage_sentence(question, system)
        cite = f" [{label}]" if label else ""
        mode = _mode(system)
        example_label, example = (None, None)
        if mode != "hint" and _wants_example(question, previous_reply):
            example_label, example = _example(system, previous_reply)
        if example:
            reply = f"{DEMO_PREFIX}Here's an example from the lesson: {example} [{example_label}] What do you notice?"
        elif not found:
            reply = f"{DEMO_PREFIX}That isn't covered in this lesson. Shall we go back to what the lesson is about?"
        elif mode == "hint":
            reply = (
                f"{DEMO_PREFIX}Hint: look again at this part of the lesson{cite}. Which idea in it fits your question?"
            )
        elif mode == "socratic":
            reply = (
                f'{DEMO_PREFIX}Read this line from the lesson: "{found}"{cite} '
                "What does it tell you about your question?"
            )
        else:
            more = f" {following}" if following else ""
            reply = f"{DEMO_PREFIX}{found}{more}{cite} {EXAMPLE_OFFER}"
        words = reply.split(" ")
        for i, word in enumerate(words[: max(max_tokens, 1)]):
            if i and self.word_delay_seconds:
                await asyncio.sleep(self.word_delay_seconds)
            yield word if i == 0 else " " + word

    async def embed(self, texts: list[str], *, kind: EmbeddingKind) -> list[list[float]]:
        return [hashed_embedding(t, self.dimensions) for t in texts]

    async def health(self) -> bool:
        return True

    async def aclose(self) -> None:
        return None
