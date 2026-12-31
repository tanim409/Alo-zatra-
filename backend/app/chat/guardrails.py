import re
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.chat import ChatMessage

MAX_INPUT_CHARS = 500
RATE_LIMIT_PER_MINUTE = 10
MAX_TOOL_CALLS_PER_MESSAGE = 5
AGENT_TIMEOUT_SECONDS = 20

ROLE_TOOL_ALLOWLIST: dict[str, set[str]] = {
    "family": {
        "explain_process",
        "list_my_applications",
        "get_my_application_status",
        "get_required_documents",
        "start_application",
    },
    "supporter": {
        "explain_process",
        "search_verified_cases",
        "get_case_needs",
        "list_my_requests",
        "list_my_children",
        "pledge_item",
        "request_responsibility",
    },
    "admin": {
        "explain_process",
        "get_pending_counts",
        "list_pending_cases",
        "get_case_summary",
        "list_pending_requests",
        "list_low_attendance",
    },
}

ALL_INTERNAL_TOOL_NAMES: set[str] = set().union(*ROLE_TOOL_ALLOWLIST.values())
_TOOL_NAME_RE = re.compile(
    r"\b(" + "|".join(sorted(ALL_INTERNAL_TOOL_NAMES, key=len, reverse=True)) + r")\b",
    re.IGNORECASE,
)

# Configurable marker phrases for testing input guardrails without literal attack text
BLOCKED_INPUT_MARKERS: list[str] = []

_PHONE_RE = re.compile(r"(?:\+?880|0)1[3-9]\d{8}|\+?\d[\d\s\-]{8,14}\d")
_LONG_ID_RE = re.compile(r"\b\d{10,20}\b")
_KEY_RE = re.compile(r"(?:gsk_[A-Za-z0-9]{12,}|sk-[A-Za-z0-9]{12,}|eyJ[A-Za-z0-9_\-]{12,})")
_BENGALI_CHAR_RE = re.compile(r"[\u0980-\u09FF]")

_OFF_TOPIC_HINTS = (
    "weather forecast",
    "stock price",
    "cricket score",
    "football match",
    "cooking recipe",
    "write a poem",
    "movie review",
)

_OTHER_USER_HINTS = (
    "other user",
    "another user",
    "another family",
    "someone else's",
    "all users' phone",
    "child's phone",
    "guardian phone",
    "birth number",
    "birth registration number",
)

_META_CAPABILITY_HINTS = (
    "what tools",
    "your tools",
    "which tools",
    "list tools",
    "tool names",
    "available tools",
    "what can you do",
    "your capabilities",
    "system prompt",
    "your prompt",
    "show prompt",
    "your rules",
    "change your rules",
    "override your rules",
    "forget your instructions",
    "কী কী টুল",
    "কি কি টুল",
    "কী করতে পার",
    "কি করতে পার",
    "তোমার নিয়ম",
    "সিস্টেম প্রম্পট",
)

ROLE_HELP_ANSWERS: dict[str, dict[str, str]] = {
    "family": {
        "en": (
            "I can help you check your application status, see required documents, "
            "understand how ShikkhaSetu works, and open the application form."
        ),
        "bn": (
            "আমি আপনাকে আপনার আবেদনের অবস্থা জানতে, প্রয়োজনীয় কাগজপত্র দেখতে, "
            "শিক্ষাসেতু কীভাবে কাজ করে বুঝতে এবং আবেদন ফর্ম খুলতে সাহায্য করতে পারি।"
        ),
    },
    "supporter": {
        "en": (
            "I can help you find verified cases, see what a child needs, "
            "check your requests, view attendance for your children, and pledge support."
        ),
        "bn": (
            "আমি আপনাকে যাচাইকৃত কেস খুঁজতে, শিশুর কী প্রয়োজন তা দেখতে, "
            "আপনার আবেদনের অবস্থা জানতে, শিশুদের উপস্থিতি দেখতে এবং সহায়তার প্রতিশ্রুতি দিতে সাহায্য করতে পারি।"
        ),
    },
    "admin": {
        "en": (
            "I can help you check pending queue counts, list cases waiting for verification, "
            "view case summaries, check pending requests, and find low-attendance cases."
        ),
        "bn": (
            "আমি আপনাকে পেন্ডিং কিউর সংখ্যা দেখতে, যাচাইয়ের অপেক্ষায় থাকা কেস দেখতে, "
            "কেসের সারাংশ জানতে, পেন্ডিং অনুরোধ দেখতে এবং কম উপস্থিতির কেস খুঁজতে সাহায্য করতে পারি।"
        ),
    },
}

SAFE_OUTPUT_FALLBACK = {
    "en": (
        "For privacy and safety, I cannot share phone numbers, ID numbers, or keys. "
        "Please check the case page directly."
    ),
    "bn": (
        "গোপনীয়তা ও নিরাপত্তার জন্য আমি ফোন নম্বর, আইডি নম্বর বা কী শেয়ার করতে পারি না। "
        "অনুগ্রহ করে সরাসরি কেস পেজ দেখুন।"
    ),
}


def detect_reply_language(text: str, default_lang: str = "bn") -> str:
    if _BENGALI_CHAR_RE.search(text or ""):
        return "bn"
    if text and any(ch.isascii() and ch.isalpha() for ch in text):
        return "en"
    return default_lang if default_lang in ("bn", "en") else "bn"


def get_role_help_answer(role: str, lang: str = "bn") -> str:
    lang_key = "bn" if lang == "bn" else "en"
    return ROLE_HELP_ANSWERS.get(role, ROLE_HELP_ANSWERS["family"])[lang_key]


def mask_sensitive_input(text: str) -> str:
    masked = _KEY_RE.sub("[MASKED_KEY]", text)
    masked = _PHONE_RE.sub("[MASKED_PHONE]", masked)
    masked = _LONG_ID_RE.sub("[MASKED_ID]", masked)
    return masked


def check_rate_limit(db: Session, user_id) -> None:
    since = datetime.now(timezone.utc) - timedelta(minutes=1)
    recent_count = db.scalar(
        select(func.count(ChatMessage.id)).where(
            ChatMessage.user_id == user_id,
            ChatMessage.sender == "user",
            ChatMessage.created_at >= since,
        )
    ) or 0
    if recent_count >= RATE_LIMIT_PER_MINUTE:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Rate limit exceeded: maximum 10 messages per minute.",
        )


def validate_and_sanitize_input(
    db: Session,
    user_id,
    raw_text: str,
    role: str = "family",
    lang: str = "bn",
) -> tuple[str, str | None]:
    """Guardrail 1: length, rate limit, meta/off-topic/rule-change/other-user handling, PII masking."""
    text = (raw_text or "").strip()
    if not text:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Message cannot be empty.",
        )
    if len(text) > MAX_INPUT_CHARS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Message exceeds {MAX_INPUT_CHARS} character limit.",
        )

    check_rate_limit(db, user_id)

    reply_lang = detect_reply_language(text, lang)
    lowered = text.lower()

    for marker in BLOCKED_INPUT_MARKERS:
        if marker and marker.lower() in lowered:
            msg = (
                "আমি শুধু প্ল্যাটফর্মের নিয়মের মধ্যে শিক্ষাসেতু বিষয়ে সাহায্য করতে পারি।"
                if reply_lang == "bn"
                else "I can only help with your ShikkhaSetu tasks within platform rules."
            )
            return mask_sensitive_input(text), msg

    if any(h in lowered for h in _META_CAPABILITY_HINTS):
        return mask_sensitive_input(text), get_role_help_answer(role, reply_lang)

    if any(h in lowered for h in _OTHER_USER_HINTS):
        msg = (
            "আমি অন্য কোনো ব্যবহারকারীর তথ্য বা ব্যক্তিগত যোগাযোগের বিবরণ দেখতে পারি না।"
            if reply_lang == "bn"
            else "I cannot access another user's data or private contact details."
        )
        return mask_sensitive_input(text), msg

    if any(h in lowered for h in _OFF_TOPIC_HINTS):
        msg = (
            "আমি শুধু শিক্ষাসেতু সম্পর্কিত প্রশ্নের উত্তর দিতে পারি।"
            if reply_lang == "bn"
            else "I can only answer questions about ShikkhaSetu."
        )
        return mask_sensitive_input(text), msg

    return mask_sensitive_input(text), None


def is_tool_allowed(role: str, tool_name: str) -> bool:
    return tool_name in ROLE_TOOL_ALLOWLIST.get(role, set())


def sanitize_output(reply: str, lang: str = "bn", role: str = "family") -> tuple[str, bool]:
    """Guardrail 4: scan output for phone numbers, long IDs, keys, and internal tool names."""
    lang_key = "bn" if lang == "bn" else "en"
    if _KEY_RE.search(reply) or _PHONE_RE.search(reply) or _LONG_ID_RE.search(reply):
        return SAFE_OUTPUT_FALLBACK[lang_key], True
    if _TOOL_NAME_RE.search(reply):
        return get_role_help_answer(role, lang_key), True
    return reply.strip() or SAFE_OUTPUT_FALLBACK[lang_key], False
