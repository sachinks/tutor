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

import hashlib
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
    for word in tokens(text):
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


class MockProvider:
    name = "mock"
    chat_model = "mock-tutor-v1"
    embedding_model = "mock-hashed-bow-v1"

    def __init__(self, dimensions: int = 768) -> None:
        self.dimensions = dimensions

    async def chat(self, messages: list[Message], *, max_tokens: int, temperature: float) -> AsyncIterator[str]:
        question = next((m.content for m in reversed(messages) if m.role == "user"), "")
        system = "\n".join(m.content for m in messages if m.role == "system")
        asked = set(tokens(question))
        if asked and asked <= OVERVIEW_WORDS:  # "what is this lesson about?": the lesson's opening, not a word match
            label, found, following = _opening_sentence(system)
        else:
            label, found, following = _best_passage_sentence(question, system)
        cite = f" [{label}]" if label else ""
        mode = _mode(system)
        if not found:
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
            reply = f"{DEMO_PREFIX}{found}{more}{cite} Would you like an example?"
        words = reply.split(" ")
        for i, word in enumerate(words[: max(max_tokens, 1)]):
            yield word if i == 0 else " " + word

    async def embed(self, texts: list[str], *, kind: EmbeddingKind) -> list[list[float]]:
        return [hashed_embedding(t, self.dimensions) for t in texts]

    async def health(self) -> bool:
        return True

    async def aclose(self) -> None:
        return None
