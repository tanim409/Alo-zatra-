import asyncio
import json
import logging
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.models.case import ChildCase
from app.models.notification import Notification, NotificationOutbox
from app.models.user import User

logger = logging.getLogger(__name__)

MAX_OUTBOX_ATTEMPTS = 5
POLL_INTERVAL_SECONDS = 2.0

# In-process pub/sub for SSE push (no Redis/Kafka required)
_subscribers: dict[uuid.UUID, set[asyncio.Queue]] = {}
_main_loop: asyncio.AbstractEventLoop | None = None


def set_event_loop(loop: asyncio.AbstractEventLoop) -> None:
    global _main_loop
    _main_loop = loop


def subscribe(user_id: uuid.UUID) -> asyncio.Queue:
    q: asyncio.Queue = asyncio.Queue(maxsize=100)
    _subscribers.setdefault(user_id, set()).add(q)
    return q


def unsubscribe(user_id: uuid.UUID, q: asyncio.Queue) -> None:
    qs = _subscribers.get(user_id)
    if qs:
        qs.discard(q)
        if not qs:
            _subscribers.pop(user_id, None)


def _publish_to_subscribers(user_id: uuid.UUID, payload: dict[str, Any]) -> None:
    qs = list(_subscribers.get(user_id, ()))
    if not qs:
        return

    def _put() -> None:
        for q in qs:
            try:
                q.put_nowait(payload)
            except asyncio.QueueFull:
                pass

    if _main_loop and not _main_loop.is_closed():
        _main_loop.call_soon_threadsafe(_put)
    else:
        _put()


def enqueue_event(
    db: Session,
    event_type: str,
    event_key: str,
    *,
    case_id: uuid.UUID | None = None,
    actor_id: uuid.UUID | None = None,
    payload: dict[str, Any] | None = None,
) -> None:
    """Insert an outbox row in the SAME database transaction as the business change."""
    stmt = (
        pg_insert(NotificationOutbox)
        .values(
            id=uuid.uuid4(),
            event_type=event_type,
            event_key=event_key,
            case_id=case_id,
            actor_id=actor_id,
            payload=payload or {},
            attempts=0,
            created_at=datetime.now(timezone.utc),
        )
        .on_conflict_do_nothing(index_elements=["event_key"])
    )
    db.execute(stmt)


def _safe_uuid(val: Any) -> uuid.UUID | None:
    if not val:
        return None
    if isinstance(val, uuid.UUID):
        return val
    try:
        return uuid.UUID(str(val))
    except Exception:
        return None


def _all_admin_ids(db: Session) -> set[uuid.UUID]:
    return set(db.scalars(select(User.id).where(User.role == "admin", User.status != "suspended")).all())


def resolve_recipients(
    db: Session,
    event_type: str,
    case: ChildCase | None,
    actor_id: uuid.UUID | None,
    payload: dict[str, Any],
) -> set[uuid.UUID]:
    """Return recipient user IDs for an event, NEVER including actor_id."""
    recipients: set[uuid.UUID] = set()
    admins = _all_admin_ids(db)
    family_id = case.submitted_by_id if case else _safe_uuid(payload.get("family_id"))
    supporter_id = _safe_uuid(payload.get("supporter_id")) or (
        case.responsible_supporter_id if case else None
    )

    if event_type in (
        "application_submitted",
        "amount_accepted",
        "amount_declined",
        "proof_submitted",
        "question_asked",
        "report_submitted",
        "unclaimed_7d",
    ):
        recipients.update(admins)
    elif event_type in ("case_verified", "case_rejected"):
        if family_id:
            recipients.add(family_id)
    elif event_type in ("responsibility_requested", "item_pledge", "food_pledge"):
        recipients.update(admins)
        if family_id:
            recipients.add(family_id)
    elif event_type in (
        "responsibility_approved",
        "responsibility_changed",
        "responsibility_rejected",
        "proof_approved",
        "proof_rejected",
    ):
        if supporter_id:
            recipients.add(supporter_id)
        if family_id:
            recipients.add(family_id)
    elif event_type == "attendance_low":
        recipients.update(admins)
        if supporter_id:
            recipients.add(supporter_id)
    elif event_type == "question_replied":
        asker_id = _safe_uuid(payload.get("supporter_id"))
        if asker_id:
            recipients.add(asker_id)
    elif event_type == "report_status_changed":
        reporter_id = _safe_uuid(payload.get("reporter_id"))
        if reporter_id:
            recipients.add(reporter_id)
    elif event_type == "transfer_requested":
        recipients.update(admins)
        if case and case.responsible_supporter_id:
            recipients.add(case.responsible_supporter_id)
    elif event_type == "transfer_decided":
        req_id = _safe_uuid(payload.get("requested_by_id"))
        if req_id:
            recipients.add(req_id)
        if family_id:
            recipients.add(family_id)

    if actor_id:
        recipients.discard(actor_id)
    return recipients


def _build_default_text(event_type: str, case_code: str | None, payload: dict[str, Any]) -> tuple[str, str]:
    """Store privacy-safe text (no child name or street address) in notifications table."""
    if payload.get("title") and payload.get("message"):
        return str(payload["title"])[:200], str(payload["message"])
    code_ref = case_code or "case"
    templates = {
        "application_submitted": (f"New application: {code_ref}", f"A new application ({code_ref}) is waiting for verification."),
        "case_verified": (f"Case verified: {code_ref}", f"Your application ({code_ref}) has been verified."),
        "case_rejected": (f"Case rejected: {code_ref}", str(payload.get("note") or f"Your application ({code_ref}) was rejected.")),
        "responsibility_requested": (f"Responsibility requested: {code_ref}", str(payload.get("note") or f"A supporter applied to take responsibility for {code_ref}.")),
        "responsibility_approved": (f"Responsibility approved: {code_ref}", str(payload.get("note") or f"Responsibility has been approved for {code_ref}.")),
        "responsibility_changed": (f"Amount proposal: {code_ref}", str(payload.get("note") or f"Admin proposed a different amount for {code_ref}.")),
        "responsibility_rejected": (f"Responsibility declined: {code_ref}", str(payload.get("note") or f"Responsibility request was declined for {code_ref}.")),
        "amount_accepted": (f"Proposal accepted: {code_ref}", str(payload.get("note") or f"Supporter accepted the proposed amount for {code_ref}.")),
        "amount_declined": (f"Proposal declined: {code_ref}", str(payload.get("note") or f"Supporter declined the proposed amount for {code_ref}.")),
        "item_pledge": (f"New pledge: {code_ref}", str(payload.get("note") or f"A pledge was recorded on {code_ref}.")),
        "food_pledge": (f"Food support pledged: {code_ref}", str(payload.get("note") or f"Monthly food support was pledged on {code_ref}.")),
        "proof_submitted": (f"Proof submitted: {code_ref}", str(payload.get("note") or f"A new proof was submitted for {code_ref}.")),
        "proof_approved": (f"Proof approved: {code_ref}", str(payload.get("note") or f"A proof was approved for {code_ref}.")),
        "proof_rejected": (f"Proof rejected: {code_ref}", str(payload.get("note") or f"A proof was rejected for {code_ref}.")),
        "attendance_low": (f"Low Attendance Alert: {code_ref}", str(payload.get("note") or f"Attendance fell below 75% on {code_ref}.")),
        "question_asked": (f"New question: {code_ref}", str(payload.get("note") or f"A supporter asked a question about {code_ref}.")),
        "question_replied": (f"Admin replied: {code_ref}", str(payload.get("note") or f"Admin replied to your question on {code_ref}.")),
        "report_submitted": ("New child report", str(payload.get("note") or "A new child report was submitted.")),
        "report_status_changed": ("Report updated", str(payload.get("note") or "Your child report status was updated.")),
        "transfer_requested": (f"Transfer requested: {code_ref}", str(payload.get("note") or f"A transfer was requested for {code_ref}.")),
        "transfer_decided": (f"Transfer updated: {code_ref}", str(payload.get("note") or f"A transfer decision was made for {code_ref}.")),
        "unclaimed_7d": (f"Unclaimed case (7+ days): {code_ref}", f"Verified case {code_ref} has no responsible supporter after 7 days."),
    }
    return templates.get(event_type, (f"Update: {code_ref}", str(payload.get("note") or f"Update on {code_ref}.")))


def process_outbox_batch(db: Session, limit: int = 25) -> list[Notification]:
    """Read unprocessed outbox rows using FOR UPDATE SKIP LOCKED and fan out notifications."""
    now = datetime.now(timezone.utc)
    rows = list(
        db.scalars(
            select(NotificationOutbox)
            .where(
                NotificationOutbox.processed_at.is_(None),
                NotificationOutbox.attempts < MAX_OUTBOX_ATTEMPTS,
                (
                    NotificationOutbox.next_retry_at.is_(None)
                    | (NotificationOutbox.next_retry_at <= now)
                ),
            )
            .order_by(NotificationOutbox.created_at.asc())
            .limit(limit)
            .with_for_update(skip_locked=True)
        ).all()
    )
    if not rows:
        return []

    created_notifs: list[Notification] = []
    for row in rows:
        try:
            case = db.get(ChildCase, row.case_id) if row.case_id else None
            payload = row.payload or {}
            recipients = resolve_recipients(db, row.event_type, case, row.actor_id, payload)
            case_code = case.case_code if case else payload.get("case_code")
            title, message = _build_default_text(row.event_type, case_code, payload)

            for uid in recipients:
                stmt = (
                    pg_insert(Notification)
                    .values(
                        id=uuid.uuid4(),
                        user_id=uid,
                        case_id=row.case_id,
                        case_code=case_code,
                        event_type=row.event_type,
                        event_key=row.event_key,
                        title=title,
                        message=message,
                        is_read=False,
                        created_at=now,
                    )
                    .on_conflict_do_nothing(
                        constraint="uq_notifications_event_key_user_id"
                    )
                    .returning(Notification.id)
                )
                inserted_id = db.execute(stmt).scalar_one_or_none()
                if inserted_id:
                    notif = db.get(Notification, inserted_id)
                    if notif:
                        created_notifs.append(notif)

            row.processed_at = now
            row.last_error = None
        except Exception as exc:
            row.attempts += 1
            row.last_error = str(exc)[:500]
            backoff_seconds = min(60, 2 ** row.attempts)
            row.next_retry_at = now + timedelta(seconds=backoff_seconds)
            logger.exception("Failed to dispatch outbox event %s", row.event_key)

    db.commit()

    # Push live updates over SSE after commit
    for notif in created_notifs:
        user = db.get(User, notif.user_id)
        if user:
            serialized = serialize_notification_for_viewer(db, notif, user)
            _publish_to_subscribers(notif.user_id, serialized)

    return created_notifs


def _viewer_can_see_identity(viewer: User, case: ChildCase | None) -> bool:
    if not case:
        return False
    if viewer.role == "admin":
        return True
    if case.submitted_by_id == viewer.id:
        return True
    if (
        viewer.role == "supporter"
        and viewer.status == "verified"
        and case.responsible_supporter_id == viewer.id
        and case.responsibility_status == "approved"
    ):
        return True
    return False


def _friendly_case_label(case: ChildCase, viewer: User) -> str:
    if _viewer_can_see_identity(viewer, case):
        area = case.address or case.upazila or case.district
        if viewer.role == "family":
            return f"{case.child_name}-এর আবেদন"
        return f"{case.child_name} • {area}"
    area = case.upazila or case.district
    if case.nickname:
        return f"{case.nickname}, {area}"
    gender_bn = "মেয়ে" if case.gender == "girl" else "ছেলে"
    return f"{area}-এর {case.age} বছরের {gender_bn}, {case.target_class}"


def serialize_notification_for_viewer(
    db: Session,
    notif: Notification,
    viewer: User,
    cases_map: dict[uuid.UUID, ChildCase] | None = None,
) -> dict[str, Any]:
    """Read-time privacy check: only include child name/address when viewer is authorized."""
    case: ChildCase | None = None
    if notif.case_id:
        case = cases_map.get(notif.case_id) if cases_map is not None else db.get(ChildCase, notif.case_id)

    title = notif.title
    message = notif.message
    case_code = notif.case_code or (case.case_code if case else None)
    case_label: str | None = None
    if case:
        case_label = _friendly_case_label(case, viewer)
        if case_code and case_code in title:
            title = title.replace(case_code, case_label)
        if case_code and case_code in message:
            message = message.replace(case_code, case_label)

    return {
        "id": str(notif.id),
        "user_id": str(notif.user_id),
        "case_id": str(notif.case_id) if notif.case_id else None,
        "case_code": case_code,
        "case_label": case_label,
        "event_type": notif.event_type,
        "title": title,
        "message": message,
        "is_read": notif.is_read,
        "created_at": notif.created_at.isoformat(),
    }


def list_notifications_paginated(
    db: Session,
    viewer: User,
    limit: int = 20,
    offset: int = 0,
    since: datetime | None = None,
) -> dict[str, Any]:
    base_stmt = select(Notification).where(Notification.user_id == viewer.id)
    if since is not None:
        base_stmt = base_stmt.where(Notification.created_at > since)

    total = db.scalar(select(func.count()).select_from(base_stmt.subquery())) or 0
    unread_count = (
        db.scalar(
            select(func.count(Notification.id)).where(
                Notification.user_id == viewer.id,
                Notification.is_read.is_(False),
            )
        )
        or 0
    )
    rows = list(
        db.scalars(
            base_stmt.order_by(Notification.created_at.desc())
            .offset(offset)
            .limit(limit)
        ).all()
    )
    case_ids = {r.case_id for r in rows if r.case_id}
    cases_map = (
        {c.id: c for c in db.scalars(select(ChildCase).where(ChildCase.id.in_(case_ids))).all()}
        if case_ids
        else {}
    )
    items = [serialize_notification_for_viewer(db, r, viewer, cases_map=cases_map) for r in rows]
    return {
        "items": items,
        "total": total,
        "unread_count": unread_count,
        "has_more": offset + len(items) < total,
    }


def get_unread_count(db: Session, viewer: User) -> int:
    return (
        db.scalar(
            select(func.count(Notification.id)).where(
                Notification.user_id == viewer.id,
                Notification.is_read.is_(False),
            )
        )
        or 0
    )


def mark_read(db: Session, viewer: User, notification_id: uuid.UUID) -> dict[str, Any] | None:
    notif = db.get(Notification, notification_id)
    if not notif or notif.user_id != viewer.id:
        return None
    if not notif.is_read:
        notif.is_read = True
        db.commit()
        db.refresh(notif)
    return serialize_notification_for_viewer(db, notif, viewer)


def mark_all_read(db: Session, viewer: User) -> int:
    rows = list(
        db.scalars(
            select(Notification).where(
                Notification.user_id == viewer.id,
                Notification.is_read.is_(False),
            )
        ).all()
    )
    for r in rows:
        r.is_read = True
    if rows:
        db.commit()
    return len(rows)


async def outbox_worker_loop(stop_event: asyncio.Event) -> None:
    """Poll notification_outbox every 2 seconds in the background."""
    while not stop_event.is_set():
        try:
            def _run_once() -> None:
                db = SessionLocal()
                try:
                    process_outbox_batch(db)
                finally:
                    db.close()

            await asyncio.to_thread(_run_once)
        except Exception:
            logger.exception("Outbox worker iteration failed")
        try:
            await asyncio.wait_for(stop_event.wait(), timeout=POLL_INTERVAL_SECONDS)
        except asyncio.TimeoutError:
            pass


def format_sse(data: dict[str, Any], event: str = "notification", event_id: str | None = None) -> str:
    lines = []
    if event_id:
        lines.append(f"id: {event_id}")
    lines.append(f"event: {event}")
    lines.append(f"data: {json.dumps(data, ensure_ascii=False)}")
    return "\n".join(lines) + "\n\n"
