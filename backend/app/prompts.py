from app.schemas import GenerationRequest, Section

SYSTEM_PROMPT = """You are a YouTube release strategist for an AI film and music studio.
You write metadata that gets clicks without lying about the content.
Never use emojis, emoticons or decorative symbols anywhere in your answer.
Always answer with one JSON object and nothing else."""

KIND_LABELS = {
    "song": "a new song / music video",
    "film": "a new short film",
}

TONE_GUIDES = {
    "cinematic": "Epic, atmospheric and emotional. Use vivid imagery. No slang.",
    "viral": "Punchy, curiosity-driven and bold. Short hooks.",
    "lofi": "Calm, cozy and nostalgic. Lowercase is fine. Soft, intimate wording.",
}

SECTION_RULES: dict[Section, str] = {
    "titles": (
        '"titles": an array of 8 different YouTube titles. Each title is under 70 characters '
        "so YouTube does not cut it off. Mix the styles: keyword-first, curiosity, emotional, "
        "and one that names the genre or format."
    ),
    "description": (
        '"description": one YouTube description of 120-220 words. The first 2 lines are a hook, '
        'because YouTube shows only these lines before "more". Then a short paragraph about the '
        "work. Then a credits block with placeholders like [Director], [Composer], [Vocals]. "
        "Then a links block with placeholders like [Spotify link]. Use line breaks (\\n)."
    ),
    "hashtags": (
        '"hashtags": an array of 12 hashtags, each starting with "#", no spaces. Put the 3 most '
        "important first, because YouTube shows the first 3 above the title. Mix broad and niche tags."
    ),
}


# Checked in the same call as the generation, so a gibberish check adds no extra request or wait.
TOPIC_CHECK_RULE = (
    '"topic_is_clear": true if the topic describes a song or film idea in any language, even in one or two '
    'words (for example "heartbreak" or "rain at night"). false if it is random letters, keyboard mashing, '
    "or has no meaning. When it is false, the other keys can be empty."
)
TOPIC_SUGGESTIONS_RULE = (
    '"topic_suggestions": when "topic_is_clear" is false, an array of 3 different, specific ideas for this '
    "release type and tone that the user could write instead, each under 60 characters, no quotes. "
    "When it is true, an empty array."
)


def build_user_prompt(request: GenerationRequest) -> str:
    rules = "\n".join(f"- {SECTION_RULES[section]}" for section in request.sections)
    keys = ", ".join(f'"{key}"' for key in ["topic_is_clear", "topic_suggestions", *request.sections])
    return f"""Release: {KIND_LABELS[request.kind]}
Topic: {request.topic}
Tone: {TONE_GUIDES[request.tone]}

Return a JSON object with exactly these keys: {keys}.
- {TOPIC_CHECK_RULE}
- {TOPIC_SUGGESTIONS_RULE}
{rules}"""
