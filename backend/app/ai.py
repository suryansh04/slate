import json
import logging
from dataclasses import dataclass

from pydantic import ValidationError

from app import groq_client
from app.errors import ApiError, ModelRateLimitedError, RetryableAIError, ai_unavailable_error
from app.prompts import SYSTEM_PROMPT, build_user_prompt
from app.schemas import GeneratedContent, GenerationRequest, TopicSuggestions

logger = logging.getLogger(__name__)

# One try plus one retry, for bad output and for short outages (dropped connection, timeout, 5xx).
# Worst case is MAX_ATTEMPTS x 20 s request timeout = 40 s, well under the frontend's 75 s.
# A rate-limited model answers 429 at once, so moving down the chain adds almost no time.
MAX_ATTEMPTS = 2


@dataclass(frozen=True)
class Completion:
    text: str
    model: str


@dataclass(frozen=True)
class GenerationResult:
    content: GeneratedContent
    model: str


def complete_with_fallback(system_prompt: str, user_prompt: str) -> Completion:
    """Ask the first Groq model that is not rate limited. Other errors stop here and go to the retry loop."""
    for model in groq_client.get_model_names():
        try:
            return Completion(groq_client.request_completion(model, system_prompt, user_prompt), model)
        except ModelRateLimitedError as error:
            logger.warning("%s, trying the next model", error)
    raise ApiError(503, "ai_busy", "The AI service is busy. Try again in a minute.")


def parse_generated_content(raw_text: str, request: GenerationRequest) -> GeneratedContent:
    data = json.loads(raw_text)
    if not isinstance(data, dict):
        raise ValueError("AI output is not a JSON object")

    # Only an explicit false blocks: a model that forgets the flag must not reject a real idea.
    # This is the user's input, not a bad answer, so it is not retried.
    if data.get("topic_is_clear") is False:
        raise ApiError(
            422,
            "topic_unclear",
            "That does not look like a song or film idea. Try one of these, or describe the mood or the story.",
            details=TopicSuggestions(suggestions=data.get("topic_suggestions")).model_dump(),
        )

    # Keep only the sections the client asked for, so extra keys from the model are ignored.
    requested = {section: data.get(section) for section in request.sections}
    missing = [section for section, value in requested.items() if value is None]
    if missing:
        raise ValueError(f"AI output is missing sections: {missing}")
    return GeneratedContent.model_validate(requested)


def generate_content(request: GenerationRequest) -> GenerationResult:
    user_prompt = build_user_prompt(request)
    last_failure_was_outage = False
    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            completion = complete_with_fallback(SYSTEM_PROMPT, user_prompt)
            return GenerationResult(parse_generated_content(completion.text, request), completion.model)
        except RetryableAIError as error:
            last_failure_was_outage = error.is_outage
            logger.warning("AI attempt %d failed: %s", attempt, error)
        except (ValueError, ValidationError) as error:
            # json.JSONDecodeError is a ValueError, so bad JSON also comes here.
            last_failure_was_outage = False
            logger.warning("Bad AI output on attempt %d: %s", attempt, error)

    if last_failure_was_outage:
        raise ai_unavailable_error()
    raise ApiError(502, "ai_bad_output", "The AI gave an unusable answer. Try again.")
