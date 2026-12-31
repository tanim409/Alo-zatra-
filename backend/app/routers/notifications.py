import asyncio
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from app.core.database import SessionLocal, get_db
from app.core.deps import bearer_scheme, get_current_user
from app.core.security import decode_access_token
from app.models.user import User
from app.services import notification_service

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


@router.get("")
def list_notifications(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    since: str | None = Query(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    since_dt: datetime | None = None
    if since:
        try:
            parsed = datetime.fromisoformat(since.replace("Z", "+00:00"))
            since_dt = parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Invalid 'since' timestamp",
            )
    return notification_service.list_notifications_paginated(
        db, user, limit=limit, offset=offset, since=since_dt
    )


@router.get("/unread-count")
def unread_count(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return {"unread_count": notification_service.get_unread_count(db, user)}


@router.post("/read-all")
def mark_all_notifications_read(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    updated = notification_service.mark_all_read(db, user)
    return {"updated": updated, "unread_count": 0}


@router.post("/{notification_id}/read")
def mark_notification_read(
    notification_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    res = notification_service.mark_read(db, user, notification_id)
    if res is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found")
    return res


@router.get("/stream")
async def stream_notifications(
    request: Request,
    since: str | None = Query(default=None),
    last_event_id: str | None = Header(default=None, alias="Last-Event-ID"),
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
):
    """SSE stream authenticated via Authorization: Bearer <jwt> header.

    Authenticates with a short-lived DB session so the connection is released
    immediately instead of being held open for the lifetime of the SSE stream.
    """
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )
    try:
        payload = decode_access_token(credentials.credentials)
        user_id = uuid.UUID(payload["sub"])
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        )
    auth_db = SessionLocal()
    try:
        user = auth_db.get(User, user_id)
        if not user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="User not found",
            )
        if user.status == "suspended":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Account is suspended",
            )
    finally:
        auth_db.close()

    q = notification_service.subscribe(user_id)

    async def event_generator():
        try:
            # Push any missed notifications on reconnect
            if since or last_event_id:
                since_dt: datetime | None = None
                if since:
                    try:
                        parsed = datetime.fromisoformat(since.replace("Z", "+00:00"))
                        since_dt = parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)
                    except ValueError:
                        since_dt = None
                if since_dt is not None:
                    db = SessionLocal()
                    try:
                        viewer = db.get(User, user_id)
                        if viewer:
                            missed = notification_service.list_notifications_paginated(
                                db, viewer, limit=50, offset=0, since=since_dt
                            )["items"]
                            for item in reversed(missed):
                                yield notification_service.format_sse(
                                    item, event="notification", event_id=item["id"]
                                )
                    finally:
                        db.close()

            yield ": connected\n\n"
            while True:
                if await request.is_disconnected():
                    break
                try:
                    item = await asyncio.wait_for(q.get(), timeout=15.0)
                    yield notification_service.format_sse(
                        item, event="notification", event_id=item.get("id")
                    )
                except asyncio.TimeoutError:
                    yield ": keepalive\n\n"
        finally:
            notification_service.unsubscribe(user_id, q)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
