import logging
import os
from functools import lru_cache
from typing import Any

import groq

from app.errors import ApiError, ModelRateLimitedError, RetryableAIError, ai_unavailable_error

logger = logging.getLogger(__name__)

DEFAULT_MODEL = "openai/gpt-oss-120b"
# Tried in order when the models before them are rate limited. Each Groq model has its own quota.
# qwen comes first: in our tests gpt-oss-20b often sent JSON that Groq rejected (json_validate_failed).
FALLBACK_MODELS = ("qwen/qwen3.8-27b", "openai/gpt-oss-20b")
REQUEST_TIMEOUT_SECONDS = 20
TRANSIENT_ERRORS = (groq.APIConnectionError, groq.InternalServerError)  # APITimeoutError is a connection error


def get_model_names() -> list[str]:
    # "or" also covers an empty GROQ_MODEL= line in .env. dict.fromkeys drops a fallback that is also the main model.
    return list(dict.fromkeys([os.getenv("GROQ_MODEL") or DEFAULT_MODEL, *FALLBACK_MODELS]))


@lru_cache(maxsize=1)
def get_client(api_key: str) -> groq.Groq:
    """One client per key, so requests reuse its connection pool.

    The SDK's own retries are off: it would also retry 429s after sleeping up to 60 s, which no timeout covers.
    """
    return groq.Groq(api_key=api_key, timeout=REQUEST_TIMEOUT_SECONDS, max_retries=0)


def is_json_validation_error(error: groq.BadRequestError) -> bool:
    """In JSON mode Groq checks the model's JSON itself and answers 400 json_validate_failed."""
    body = error.body if isinstance(error.body, dict) else {}
    details = body.get("error", body)
    return (isinstance(details, dict) and details.get("code") == "json_validate_failed") or (
        "json_validate_failed" in str(error)
    )


def completion_text(completion: Any) -> str:
    """The answer text, or "" when the model returned no choice (handled like any bad output)."""
    if not completion.choices:
        return ""
    return completion.choices[0].message.content or ""


def request_completion(model: str, system_prompt: str, user_prompt: str) -> str:
    """Send one chat request to Groq and return the raw text of the answer."""
    api_key = os.getenv("GROQ_API_KEY")
    if not api_key:
        logger.error("GROQ_API_KEY is not set")
        raise ApiError(500, "server_misconfigured", "The server is not configured.")

    try:
        completion = get_client(api_key).chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            response_format={"type": "json_object"},
            temperature=0.9,
        )
    except groq.RateLimitError as error:
        raise ModelRateLimitedError(f"Groq {model} is rate limited") from error
    except groq.BadRequestError as error:
        if is_json_validation_error(error):
            raise RetryableAIError("Groq rejected the model's JSON", is_outage=False) from error
        logger.exception("Groq rejected the request")
        raise ai_unavailable_error() from error
    except TRANSIENT_ERRORS as error:
        raise RetryableAIError(f"Groq request failed: {type(error).__name__}") from error
    except groq.APIError as error:
        logger.exception("Groq request failed")
        raise ai_unavailable_error() from error

    return completion_text(completion)
