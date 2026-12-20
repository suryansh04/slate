from typing import Any


class ApiError(Exception):
    """An error that the API returns to the client in the standard error shape."""

    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        details: Any = None,
        headers: dict[str, str] | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.details = details
        self.headers = headers


class RetryableAIError(Exception):
    """One attempt failed in a way that a second attempt can fix.

    is_outage is False when the model answered but its output was bad, so the final error can say which it was.
    """

    def __init__(self, message: str, *, is_outage: bool = True) -> None:
        super().__init__(message)
        self.is_outage = is_outage


class ModelRateLimitedError(Exception):
    """This model is over its quota. The next model in the fallback chain can still answer."""


def ai_unavailable_error() -> ApiError:
    return ApiError(502, "ai_unavailable", "The AI service did not answer. Try again.")
