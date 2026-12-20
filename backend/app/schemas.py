import re
import unicodedata
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

ContentKind = Literal["song", "film"]
Tone = Literal["cinematic", "viral", "lofi"]
Section = Literal["titles", "description", "hashtags"]

ALL_SECTIONS: list[Section] = ["titles", "description", "hashtags"]

MAX_TITLES = 10
MAX_HASHTAGS = 20
MAX_SUGGESTIONS = 3
# Fits the topic input in one line on a phone.
MAX_SUGGESTION_LENGTH = 80

ZERO_WIDTH_JOINER = "\u200d"
# Parts that only exist to build an emoji: variation selectors, the keycap mark, skin-tone modifiers.
EMOJI_PARTS = {"\ufe0e", "\ufe0f", "\u20e3", *map(chr, range(0x1F3FB, 0x1F400))}
# "Other symbol" characters that are plain text in credits and specs, not emoji.
TEXT_SYMBOLS = {"°", "©", "®", "℗", "™"}


def is_emoji_char(char: str) -> bool:
    """Emoji, pictographs, arrows, dingbats and flags are Unicode category "So". Matching the category,
    not a hand-made list of ranges, also catches symbols such as ▶ ⏰ ↗ ⬇."""
    return char in EMOJI_PARTS or (unicodedata.category(char) == "So" and char not in TEXT_SYMBOLS)


def remove_emoji(text: str) -> str:
    kept: list[str] = []
    for index, char in enumerate(text):
        previous_char = text[index - 1] if index > 0 else ""
        next_char = text[index + 1] if index + 1 < len(text) else ""
        if is_emoji_char(char):
            continue
        # A joiner is dropped only inside an emoji sequence; Sinhala and Devanagari need it to shape letters.
        if char == ZERO_WIDTH_JOINER and (is_emoji_char(previous_char or " ") or is_emoji_char(next_char or " ")):
            continue
        # The "1" in a keycap emoji (1, variation selector, keycap mark) is part of the emoji.
        if char in "0123456789#*" and next_char in EMOJI_PARTS:
            continue
        kept.append(char)
    return "".join(kept)


def tidy_text(text: str) -> str:
    """Removes emojis (the prompt forbids them, but models still add some), extra spaces on each line,
    runs of blank lines, and blank lines at the start and end."""
    lines = [re.sub(r"[ \t]{2,}", " ", line).strip() for line in remove_emoji(text).split("\n")]
    return re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()


def clean_hashtag(tag: str) -> str:
    """YouTube hashtags are one word: keep letters, combining marks and digits in any script,
    drop spaces, punctuation and symbols ("#sci-fi" -> "#scifi", "#बारिश" stays as it is)."""
    body = "".join(char for char in tidy_text(tag) if unicodedata.category(char)[0] in "LMN" or char == "_")
    return f"#{body}" if body else ""


class GenerationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    topic: str = Field(min_length=3, max_length=300)
    kind: ContentKind
    tone: Tone
    # Lets the client regenerate one part and keep the others.
    sections: list[Section] = Field(default_factory=lambda: list(ALL_SECTIONS), min_length=1)

    @field_validator("topic")
    @classmethod
    def collapse_topic_whitespace(cls, topic: str) -> str:
        # The topic goes into the prompt as one line; line breaks would let it pose as extra instructions.
        return " ".join(topic.split())

    @field_validator("sections")
    @classmethod
    def remove_duplicate_sections(cls, sections: list[Section]) -> list[Section]:
        return list(dict.fromkeys(sections))


class GeneratedContent(BaseModel):
    """The AI output. A section is null when the client did not ask for it.

    Extra items are trimmed rather than rejected, so a model that writes 12 titles
    still gives a usable answer instead of a retry.
    """

    titles: list[str] | None = Field(default=None, min_length=5)
    description: str | None = Field(default=None, min_length=50)
    hashtags: list[str] | None = Field(default=None, min_length=3)

    @field_validator("titles")
    @classmethod
    def clean_titles(cls, titles: list[str] | None) -> list[str] | None:
        if titles is None:
            return None
        cleaned = [title for title in map(tidy_text, titles) if title]
        if len(cleaned) < 5:
            raise ValueError("expected at least 5 non-empty titles")
        return cleaned[:MAX_TITLES]

    @field_validator("description")
    @classmethod
    def clean_description(cls, description: str | None) -> str | None:
        return None if description is None else tidy_text(description)

    @field_validator("hashtags")
    @classmethod
    def normalize_hashtags(cls, hashtags: list[str] | None) -> list[str] | None:
        if hashtags is None:
            return None
        unique = list(dict.fromkeys(tag for tag in map(clean_hashtag, hashtags) if tag))
        if len(unique) < 3:
            raise ValueError("expected at least 3 valid hashtags")
        return unique[:MAX_HASHTAGS]


class TopicSuggestions(BaseModel):
    """Ideas the AI offers when the topic is gibberish. They are a bonus, so bad items are dropped, not retried."""

    suggestions: list[str] = Field(default_factory=list)

    @field_validator("suggestions", mode="before")
    @classmethod
    def clean_suggestions(cls, suggestions: Any) -> list[str]:
        if not isinstance(suggestions, list):
            return []
        cleaned = (" ".join(tidy_text(item).split()) for item in suggestions if isinstance(item, str))
        unique = dict.fromkeys(item for item in cleaned if 3 <= len(item) <= MAX_SUGGESTION_LENGTH)
        return list(unique)[:MAX_SUGGESTIONS]


class GenerationMeta(BaseModel):
    model: str
    sections: list[Section]


class GenerationResponse(BaseModel):
    data: GeneratedContent
    meta: GenerationMeta


class HealthStatus(BaseModel):
    status: Literal["ok"]


class HealthMeta(BaseModel):
    version: str


class HealthResponse(BaseModel):
    data: HealthStatus
    meta: HealthMeta
