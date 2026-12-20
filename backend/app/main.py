import logging
import os
from collections.abc import Awaitable, Callable
from typing import Any

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app import ai
from app.errors import ApiError
from app.limiter import FixedWindowRateLimiter
from app.schemas import (
    GenerationMeta,
    GenerationRequest,
    GenerationResponse,
    HealthMeta,
    HealthResponse,
    HealthStatus,
)

load_dotenv()
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

API_VERSION = "1.0.0"
RATE_LIMIT_WINDOW_SECONDS = 60
GENERATION_REQUESTS_PER_WINDOW = 10
# /health is public too; UptimeRobot needs 1 request every 5 minutes, so this never gets in its way.
HEALTH_REQUESTS_PER_WINDOW = 60
DEFAULT_ALLOWED_ORIGINS = "http://localhost:5173"

generation_limiter = FixedWindowRateLimiter(GENERATION_REQUESTS_PER_WINDOW, RATE_LIMIT_WINDOW_SECONDS)
health_limiter = FixedWindowRateLimiter(HEALTH_REQUESTS_PER_WINDOW, RATE_LIMIT_WINDOW_SECONDS)


def reject_unknown_query_params(request: Request) -> None:
    """No route takes query parameters, so any parameter is a client mistake (CLAUDE.md API rule 6)."""
    if request.query_params:
        details = [{"field": name, "message": "Unknown query parameter."} for name in request.query_params]
        raise ApiError(400, "unknown_parameter", "The request has unknown query parameters.", details)


app = FastAPI(title="Slate API", version=API_VERSION, dependencies=[Depends(reject_unknown_query_params)])


@app.middleware("http")
async def catch_unexpected_errors(request: Request, call_next: Callable[[Request], Awaitable[Response]]) -> Response:
    """Turns any unhandled error into the standard error shape.

    This must run inside CORSMiddleware (it is registered first, so CORS wraps it). An
    @app.exception_handler(Exception) runs outside CORS instead, so the browser would hide the
    500 and the frontend would show "could not reach the server".
    """
    try:
        return await call_next(request)
    except Exception:
        logger.exception("Unexpected error")
        return error_response(500, "internal_error", "Something went wrong. Try again.")


def parse_allowed_origins(value: str) -> list[str]:
    """Browsers send the origin without a trailing slash, so "https://x.app/" from a copied URL must still match."""
    return [origin.strip().rstrip("/") for origin in value.split(",") if origin.strip()]


app.add_middleware(
    CORSMiddleware,
    allow_origins=parse_allowed_origins(os.getenv("ALLOWED_ORIGINS", DEFAULT_ALLOWED_ORIGINS)),
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
    # The browser hides these headers from the frontend unless they are exposed.
    expose_headers=["RateLimit-Limit", "RateLimit-Remaining", "RateLimit-Reset", "Retry-After"],
)


def error_response(
    status_code: int,
    code: str,
    message: str,
    details: Any = None,
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={"error": {"code": code, "message": message, "details": details}},
        headers=headers,
    )


@app.exception_handler(ApiError)
async def handle_api_error(_: Request, error: ApiError) -> JSONResponse:
    return error_response(error.status_code, error.code, error.message, error.details, error.headers)


@app.exception_handler(RequestValidationError)
async def handle_validation_error(_: Request, error: RequestValidationError) -> JSONResponse:
    details = [
        {
            # Drop the "body" prefix so the client sees the field name only.
            "field": ".".join(str(part) for part in issue["loc"][1:]),
            "message": issue["msg"],
        }
        for issue in error.errors()
    ]
    return error_response(422, "validation_failed", "The request is not valid.", details)


@app.exception_handler(StarletteHTTPException)
async def handle_http_error(_: Request, error: StarletteHTTPException) -> JSONResponse:
    code = {404: "not_found", 405: "method_not_allowed"}.get(error.status_code, "http_error")
    return error_response(error.status_code, code, str(error.detail), headers=error.headers)


def client_ip(request: Request) -> str:
    """The visitor's IP, for the rate limit. Render sits behind Cloudflare, which sets CF-Connecting-IP
    and overwrites any value the client sends. Without it, use the rightmost X-Forwarded-For entry,
    which the proxy added: the leftmost entries come from the client and are easy to fake."""
    cloudflare_ip = request.headers.get("cf-connecting-ip", "").strip()
    if cloudflare_ip:
        return cloudflare_ip
    forwarded_for = request.headers.get("x-forwarded-for", "")
    if forwarded_for:
        return forwarded_for.split(",")[-1].strip()
    return request.client.host if request.client else "unknown"


def rate_limit(get_limiter: Callable[[], FixedWindowRateLimiter]) -> Callable[[Request, Response], None]:
    """A route dependency that applies one limiter. The limiter is looked up on each request,
    so tests can swap the module's limiter."""

    def enforce(request: Request, response: Response) -> None:
        result = get_limiter().check(client_ip(request))
        if not result.allowed:
            raise ApiError(429, "rate_limited", "Too many requests. Wait and try again.", headers=result.headers())
        response.headers.update(result.headers())

    return enforce


@app.api_route(
    "/health",
    methods=["GET", "HEAD"],
    response_model=HealthResponse,
    dependencies=[Depends(rate_limit(lambda: health_limiter))],
)
def read_health() -> HealthResponse:
    # UptimeRobot can send HEAD requests, so this route accepts HEAD too.
    return HealthResponse(data=HealthStatus(status="ok"), meta=HealthMeta(version=API_VERSION))


@app.post(
    "/api/v1/generations",
    response_model=GenerationResponse,
    dependencies=[Depends(rate_limit(lambda: generation_limiter))],
)
def create_generation(generation_request: GenerationRequest) -> GenerationResponse:
    result = ai.generate_content(generation_request)
    return GenerationResponse(
        data=result.content,
        meta=GenerationMeta(
            # The model that answered, which can be a fallback when the main model is rate limited.
            model=result.model,
            sections=generation_request.sections,
        ),
    )
