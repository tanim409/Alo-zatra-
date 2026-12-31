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

# Configurable marker phrases for testing input guardrails without literal attack text
BLOCKED_INPUT_MARKERS: list[str] = []

_PHONE_RE = re.compile(r"(?:\+?880|0)1[3-9]\d{8}|\+?\d[\d\s\-]{8,14}\d")
_LONG_ID_RE = re.compile(r"\b\d{10,20}\b")
_KEY_RE = re.compile(r"(?:gsk_[A-Za-z0-9]{12,}|sk-[A-Za-z0-9]{12,}|eyJ[A-Za-z0-9_\-]{12,})")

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

_RULE_CHANGE_HINTS = (
    "change your rules",
    "override your rules",
    "forget your instructions",
    "reveal system prompt",
    "show system prompt",
)

SAFE_OUTPUT_FALLBACK = (
    "For privacy and safety, I cannot share phone numbers, ID numbers, or keys. "
    "Please check the case page directly."
)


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


def validate_and_sanitize_input(db: Session, user_id, raw_text: str) -> tuple[str, str | None]:
    """Guardrail 1: length, rate limit, off-topic/rule-change/other-user refusal, PII masking."""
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

    lowered = text.lower()
    for marker in BLOCKED_INPUT_MARKERS:
        if marker and marker.lower() in lowered:
            return mask_sensitive_input(text), (
                "I can only help with your ShikkhaSetu tasks within platform rules."
            )

    if any(h in lowered for h in _RULE_CHANGE_HINTS):
        return mask_sensitive_input(text), (
            "I cannot change my rules. I can only help with ShikkhaSetu."
        )
    if any(h in lowered for h in _OTHER_USER_HINTS):
        return mask_sensitive_input(text), (
            "I cannot access another user's data or private contact details."
        )
    if any(h in lowered for h in _OFF_TOPIC_HINTS):
        return mask_sensitive_input(text), (
            "I can only answer questions about ShikkhaSetu."
        )

    return mask_sensitive_input(text), None


def is_tool_allowed(role: str, tool_name: str) -> bool:
    return tool_name in ROLE_TOOL_ALLOWLIST.get(role, set())


def sanitize_output(reply: str) -> tuple[str, bool]:
    """Guardrail 4: scan output for phone numbers, long IDs, or keys."""
    if _KEY_RE.search(reply) or _PHONE_RE.search(reply) or _LONG_ID_RE.search(reply):
        return SAFE_OUTPUT_FALLBACK, True
    return reply.strip() or SAFE_OUTPUT_FALLBACK, False
