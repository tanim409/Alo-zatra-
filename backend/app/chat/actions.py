import uuid
from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.chat import ChatPendingAction
from app.models.user import User
from app.schemas.features import ItemPledgeCreateRequest
from app.services import pledge_service


def _ensure_tz(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def confirm_pending_action(db: Session, user: User, action_id: uuid.UUID) -> dict:
    action = db.get(ChatPendingAction, action_id)
    if not action:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Action not found")
    if action.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed")
    if action.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Action is already {action.status}",
        )

    now = datetime.now(timezone.utc)
    if now > _ensure_tz(action.expires_at):
        action.status = "expired"
        action.resolved_at = now
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Action expired (5-minute confirmation window elapsed).",
        )

    if action.action_type == "pledge_item":
        payload = action.payload or {}
        case_code = str(payload.get("case_code", ""))
        need_id = uuid.UUID(str(payload.get("need_id")))
        amount = float(payload.get("amount", 0))
        pledge = pledge_service.create_item_pledge(
            db,
            user,
            case_code,
            ItemPledgeCreateRequest(need_id=need_id, amount=amount),
        )
        action.status = "confirmed"
        action.resolved_at = now
        db.commit()
        db.refresh(action)
        return {
            "id": str(action.id),
            "status": action.status,
            "summary": action.summary,
            "pledge_id": str(pledge.id),
        }

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Unsupported action type",
    )


def cancel_pending_action(db: Session, user: User, action_id: uuid.UUID) -> dict:
    action = db.get(ChatPendingAction, action_id)
    if not action:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Action not found")
    if action.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed")
    if action.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Action is already {action.status}",
        )

    action.status = "cancelled"
    action.resolved_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(action)
    return {
        "id": str(action.id),
        "status": action.status,
        "summary": action.summary,
    }
