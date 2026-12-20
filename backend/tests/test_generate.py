import json

import groq
import httpx
import pytest
from fastapi.testclient import TestClient

from app import ai, groq_client, main
from app.errors import ApiError
from app.limiter import FixedWindowRateLimiter
from app.schemas import GenerationRequest, tidy_text

VALID_AI_OUTPUT = {
    "titles": [f"Title number {index}" for index in range(1, 9)],
    "description": "A hook line that pulls the viewer in.\n" + "More words about the film. " * 5,
    "hashtags": ["#shortfilm", "#aifilm", "sci fi", "##cinema"],
}

VALID_REQUEST = {"topic": "A robot learns to paint", "kind": "film", "tone": "cinematic"}


class FakeGroq:
    """Returns the given answers in order and counts the calls."""

    def __init__(self, *answers: str) -> None:
        self.answers = list(answers)
        self.calls = 0
        self.last_user_prompt = ""

    def __call__(self, system_prompt: str, user_prompt: str) -> str:
        self.calls += 1
        self.last_user_prompt = user_prompt
        return self.answers.pop(0)


@pytest.fixture
def client(monkeypatch: pytest.MonkeyPatch) -> TestClient:
    # A new limiter for each test, so tests do not share request counts.
    monkeypatch.setattr(main, "generation_limiter", FixedWindowRateLimiter(10, 60))
    return TestClient(main.app)


def use_fake_groq(monkeypatch: pytest.MonkeyPatch, *answers: str) -> FakeGroq:
    fake = FakeGroq(*answers)
    monkeypatch.setattr(
        ai, "complete_with_fallback", lambda system, user: ai.Completion(fake(system, user), "fake-model")
    )
    return fake


def test_health_returns_ok_for_get_and_head(client: TestClient) -> None:
    assert client.get("/health").json()["data"] == {"status": "ok"}
    assert client.head("/health").status_code == 200


def test_generation_returns_all_sections(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    use_fake_groq(monkeypatch, json.dumps(VALID_AI_OUTPUT))

    response = client.post("/api/v1/generations", json=VALID_REQUEST)

    assert response.status_code == 200
    body = response.json()
    assert len(body["data"]["titles"]) == 8
    assert body["data"]["hashtags"] == ["#shortfilm", "#aifilm", "#scifi", "#cinema"]
    assert body["meta"]["sections"] == ["titles", "description", "hashtags"]
    assert body["meta"]["model"] == "fake-model"
    assert response.headers["RateLimit-Remaining"] == "9"


def test_generation_returns_only_requested_sections(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    fake = use_fake_groq(monkeypatch, json.dumps(VALID_AI_OUTPUT))

    response = client.post("/api/v1/generations", json={**VALID_REQUEST, "sections": ["hashtags"]})

    assert response.status_code == 200
    data = response.json()["data"]
    assert data["titles"] is None
    assert data["description"] is None
    assert data["hashtags"] is not None
    assert '"titles"' not in fake.last_user_prompt


def test_bad_json_is_retried_once(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    fake = use_fake_groq(monkeypatch, "not json", json.dumps(VALID_AI_OUTPUT))

    response = client.post("/api/v1/generations", json=VALID_REQUEST)

    assert response.status_code == 200
    assert fake.calls == 2


def test_bad_output_twice_returns_502(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    missing_titles = json.dumps({"description": VALID_AI_OUTPUT["description"]})
    fake = use_fake_groq(monkeypatch, "not json", missing_titles)

    response = client.post("/api/v1/generations", json=VALID_REQUEST)

    assert response.status_code == 502
    assert response.json()["error"]["code"] == "ai_bad_output"
    assert fake.calls == 2


@pytest.mark.parametrize(
    "bad_request",
    [
        {**VALID_REQUEST, "topic": "ab"},
        {**VALID_REQUEST, "kind": "podcast"},
        {**VALID_REQUEST, "sections": []},
        {**VALID_REQUEST, "unknown": "field"},
        {"kind": "song", "tone": "viral"},
    ],
)
def test_invalid_request_returns_422(client: TestClient, bad_request: dict) -> None:
    response = client.post("/api/v1/generations", json=bad_request)

    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_failed"
    assert error["details"]


def test_rate_limit_returns_429_with_retry_after(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(main, "generation_limiter", FixedWindowRateLimiter(1, 60))
    use_fake_groq(monkeypatch, json.dumps(VALID_AI_OUTPUT))

    assert client.post("/api/v1/generations", json=VALID_REQUEST).status_code == 200
    response = client.post("/api/v1/generations", json=VALID_REQUEST)

    assert response.status_code == 429
    assert response.json()["error"]["code"] == "rate_limited"
    assert response.headers["Retry-After"] == "60"
    assert response.headers["RateLimit-Remaining"] == "0"


def test_unknown_route_uses_error_shape(client: TestClient) -> None:
    response = client.get("/nope")

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


def test_limiter_opens_a_new_window_after_reset() -> None:
    now = [0.0]
    limiter = FixedWindowRateLimiter(2, 60, clock=lambda: now[0])

    assert limiter.check("ip").allowed
    assert limiter.check("ip").allowed
    blocked = limiter.check("ip")
    assert not blocked.allowed
    assert blocked.reset_seconds == 60

    now[0] = 60.0
    assert limiter.check("ip").allowed


def test_emojis_are_removed_from_ai_output(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    output_with_emoji = {
        "titles": ["🚀 Launch Night 🔥", *VALID_AI_OUTPUT["titles"][1:]],
        "description": "🎬 Dive into the story.\n" + VALID_AI_OUTPUT["description"],
        "hashtags": ["#film🎥", *VALID_AI_OUTPUT["hashtags"]],
    }
    use_fake_groq(monkeypatch, json.dumps(output_with_emoji))

    data = client.post("/api/v1/generations", json=VALID_REQUEST).json()["data"]

    assert data["titles"][0] == "Launch Night"
    assert data["description"].startswith("Dive into the story.")
    assert data["hashtags"][0] == "#film"


def test_unexpected_error_returns_json_500_with_cors(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    def crash(_: object) -> None:
        raise RuntimeError("boom")

    monkeypatch.setattr(ai, "generate_content", crash)

    response = client.post("/api/v1/generations", json=VALID_REQUEST, headers={"Origin": "http://localhost:5173"})

    assert response.status_code == 500
    assert response.json()["error"]["code"] == "internal_error"
    assert "boom" not in response.text
    # Without this header the browser hides the error and shows a network failure instead.
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"


def test_extra_titles_and_hashtags_are_trimmed(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    long_output = {
        "titles": [f"Title number {index}" for index in range(1, 15)],
        "description": VALID_AI_OUTPUT["description"],
        "hashtags": [f"#tag{index}" for index in range(1, 30)],
    }
    use_fake_groq(monkeypatch, json.dumps(long_output))

    data = client.post("/api/v1/generations", json=VALID_REQUEST).json()["data"]

    assert len(data["titles"]) == 10
    assert len(data["hashtags"]) == 20


def test_hashtags_lose_punctuation_but_keep_non_latin_letters(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    output = {**VALID_AI_OUTPUT, "hashtags": ["#sci-fi", "#rock'n'roll", "#बारिश", "#lo fi!"]}
    use_fake_groq(monkeypatch, json.dumps(output))

    data = client.post("/api/v1/generations", json=VALID_REQUEST).json()["data"]

    assert data["hashtags"] == ["#scifi", "#rocknroll", "#बारिश", "#lofi"]


def test_description_loses_leading_blank_lines(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    output = {**VALID_AI_OUTPUT, "description": "\n\n  " + VALID_AI_OUTPUT["description"] + "\n\n\n\nEnd line.\n"}
    use_fake_groq(monkeypatch, json.dumps(output))

    description = client.post("/api/v1/generations", json=VALID_REQUEST).json()["data"]["description"]

    assert description.startswith("A hook line")
    assert "\n\n\n" not in description
    assert description.endswith("End line.")


def test_topic_line_breaks_are_collapsed(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    fake = use_fake_groq(monkeypatch, json.dumps(VALID_AI_OUTPUT))

    client.post("/api/v1/generations", json={**VALID_REQUEST, "topic": "A robot\n\nlearns   to paint"})

    assert "Topic: A robot learns to paint\n" in fake.last_user_prompt


def test_empty_choices_are_retried_as_bad_output() -> None:
    empty_completion = type("Completion", (), {"choices": ()})()

    assert groq_client.completion_text(empty_completion) == ""


# --- Groq error handling: drive generate_content through a fake SDK client.


class FakeCompletions:
    """Raises or returns the queued results in order, like the SDK's chat.completions."""

    def __init__(self, *results: object) -> None:
        self.results = list(results)
        self.calls = 0

    def create(self, **_: object) -> object:
        self.calls += 1
        result = self.results.pop(0)
        if isinstance(result, Exception):
            raise result
        return result


def make_completion(text: str) -> object:
    message = type("Message", (), {"content": text})()
    choice = type("Choice", (), {"message": message})()
    return type("Completion", (), {"choices": [choice]})()


def make_status_error(error_class: type, status: int, code: str) -> Exception:
    request = httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions")
    response = httpx.Response(status, request=request)
    return error_class(code, response=response, body={"error": {"code": code}})


def use_fake_client(monkeypatch: pytest.MonkeyPatch, *results: object) -> FakeCompletions:
    completions = FakeCompletions(*results)
    client = type("Client", (), {"chat": type("Chat", (), {"completions": completions})()})()
    monkeypatch.setenv("GROQ_API_KEY", "test-key")
    monkeypatch.delenv("GROQ_MODEL", raising=False)
    monkeypatch.setattr(groq_client, "get_client", lambda _api_key: client)
    return completions


def test_groq_json_validation_failure_is_retried(monkeypatch: pytest.MonkeyPatch) -> None:
    completions = use_fake_client(
        monkeypatch,
        make_status_error(groq.BadRequestError, 400, "json_validate_failed"),
        make_completion(json.dumps(VALID_AI_OUTPUT)),
    )

    result = ai.generate_content(GenerationRequest.model_validate(VALID_REQUEST))

    assert result.content.titles is not None
    assert completions.calls == 2


def test_transient_groq_error_is_retried_once(monkeypatch: pytest.MonkeyPatch) -> None:
    completions = use_fake_client(
        monkeypatch,
        make_status_error(groq.InternalServerError, 503, "service_unavailable"),
        make_completion(json.dumps(VALID_AI_OUTPUT)),
    )

    ai.generate_content(GenerationRequest.model_validate(VALID_REQUEST))

    assert completions.calls == 2


def rate_limited() -> Exception:
    return make_status_error(groq.RateLimitError, 429, "rate_limit_exceeded")


def test_rate_limited_model_falls_back_to_the_next_groq_model(monkeypatch: pytest.MonkeyPatch) -> None:
    completions = use_fake_client(monkeypatch, rate_limited(), make_completion(json.dumps(VALID_AI_OUTPUT)))

    result = ai.generate_content(GenerationRequest.model_validate(VALID_REQUEST))

    assert result.model == "qwen/qwen3.8-27b"
    assert completions.calls == 2


def test_all_models_rate_limited_fails_fast_without_retry(monkeypatch: pytest.MonkeyPatch) -> None:
    completions = use_fake_client(monkeypatch, rate_limited(), rate_limited(), rate_limited())

    with pytest.raises(ApiError) as raised:
        ai.generate_content(GenerationRequest.model_validate(VALID_REQUEST))

    assert raised.value.code == "ai_busy"
    assert completions.calls == 3


def test_sdk_client_does_not_retry_on_its_own() -> None:
    groq_client.get_client.cache_clear()
    assert groq_client.get_client("test-key").max_retries == 0
    groq_client.get_client.cache_clear()


# --- Text cleaning


def test_emoji_like_symbols_are_removed_but_text_symbols_stay() -> None:
    assert tidy_text("▶ Listen now ⏰ tonight ↗ ⬇ 🎬") == "Listen now tonight"
    assert tidy_text("Shot at -5° in 4K. ℗ © 2026 Slate Records™") == "Shot at -5° in 4K. ℗ © 2026 Slate Records™"
    assert tidy_text("👨\u200d👩\u200d👧 Family 1\ufe0f\u20e3 first 👍🏽") == "Family first"


def test_zero_width_joiner_in_indic_text_is_kept() -> None:
    sinhala = "ශ්\u200dරී"
    assert tidy_text(f"{sinhala} Lanka") == f"{sinhala} Lanka"


# --- Client IP for the rate limit


def test_rate_limit_ignores_spoofed_forwarded_for(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(main, "generation_limiter", FixedWindowRateLimiter(1, 60))
    use_fake_groq(monkeypatch, json.dumps(VALID_AI_OUTPUT))

    first = client.post("/api/v1/generations", json=VALID_REQUEST, headers={"X-Forwarded-For": "1.1.1.1, 9.9.9.9"})
    spoofed = client.post("/api/v1/generations", json=VALID_REQUEST, headers={"X-Forwarded-For": "2.2.2.2, 9.9.9.9"})

    assert first.status_code == 200
    # Only the leftmost entry changed; the proxy-added rightmost entry is the same client.
    assert spoofed.status_code == 429


def test_rate_limit_prefers_cloudflare_client_ip(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(main, "generation_limiter", FixedWindowRateLimiter(1, 60))
    use_fake_groq(monkeypatch, json.dumps(VALID_AI_OUTPUT), json.dumps(VALID_AI_OUTPUT))

    first = client.post("/api/v1/generations", json=VALID_REQUEST, headers={"CF-Connecting-IP": "3.3.3.3"})
    other_user = client.post("/api/v1/generations", json=VALID_REQUEST, headers={"CF-Connecting-IP": "4.4.4.4"})

    assert first.status_code == 200
    assert other_user.status_code == 200


# --- CLAUDE.md API rules


def test_unknown_query_parameter_returns_400(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    use_fake_groq(monkeypatch, json.dumps(VALID_AI_OUTPUT))

    response = client.post("/api/v1/generations?debug=1", json=VALID_REQUEST)

    assert response.status_code == 400
    error = response.json()["error"]
    assert error["code"] == "unknown_parameter"
    assert error["details"] == [{"field": "debug", "message": "Unknown query parameter."}]


def test_health_uses_the_standard_shape_and_is_rate_limited(client: TestClient) -> None:
    response = client.get("/health")

    assert response.json() == {"data": {"status": "ok"}, "meta": {"version": "1.0.0"}}
    assert "RateLimit-Remaining" in response.headers


# --- Gibberish topics: the model flags them in the same call, and the API asks for a real idea


def test_gibberish_topic_returns_422_and_is_not_retried(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    fake = use_fake_groq(monkeypatch, json.dumps({**VALID_AI_OUTPUT, "topic_is_clear": False}))

    response = client.post("/api/v1/generations", json={**VALID_REQUEST, "topic": "afsdsaf"})

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "topic_unclear"
    assert fake.calls == 1


def test_gibberish_topic_returns_clean_suggestions(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    suggestions = [" A song about   rain ", "A song about rain", "x", 42, "A heist film \U0001f3ac", "Lullaby", "More"]
    use_fake_groq(monkeypatch, json.dumps({"topic_is_clear": False, "topic_suggestions": suggestions}))

    response = client.post("/api/v1/generations", json={**VALID_REQUEST, "topic": "afsdsaf"})

    # Spaces and emojis are cleaned, duplicates, short items and non-strings are dropped, and only 3 are kept.
    assert response.json()["error"]["details"] == {"suggestions": ["A song about rain", "A heist film", "Lullaby"]}


def test_gibberish_topic_without_suggestions_still_returns_422(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    use_fake_groq(monkeypatch, json.dumps({"topic_is_clear": False, "topic_suggestions": "not a list"}))

    response = client.post("/api/v1/generations", json={**VALID_REQUEST, "topic": "afsdsaf"})

    assert response.status_code == 422
    assert response.json()["error"]["details"] == {"suggestions": []}


def test_clear_or_unflagged_topic_is_accepted(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    use_fake_groq(
        monkeypatch,
        json.dumps({**VALID_AI_OUTPUT, "topic_is_clear": True}),
        json.dumps(VALID_AI_OUTPUT),
    )

    assert client.post("/api/v1/generations", json=VALID_REQUEST).status_code == 200
    # A model that forgets the flag must not block a real idea.
    assert client.post("/api/v1/generations", json=VALID_REQUEST).status_code == 200


def test_prompt_asks_the_model_to_judge_the_topic(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    fake = use_fake_groq(monkeypatch, json.dumps(VALID_AI_OUTPUT))

    client.post("/api/v1/generations", json=VALID_REQUEST)

    assert '"topic_is_clear"' in fake.last_user_prompt
    assert '"topic_suggestions"' in fake.last_user_prompt


def test_allowed_origins_ignore_spaces_and_trailing_slashes() -> None:
    assert main.parse_allowed_origins(" https://slate.app/ , http://localhost:5173,") == [
        "https://slate.app",
        "http://localhost:5173",
    ]
