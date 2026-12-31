import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.chat.actions import cancel_pending_action, confirm_pending_action
from app.chat.graph import run_chat_turn
from app.chat.guardrails import validate_and_sanitize_input
from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.rate_limit import enforce_rate_limit
from app.models.chat import ChatConversation, ChatMessage, ChatPendingAction
from app.models.user import User

router = APIRouter(prefix="/api/chat", tags=["chat"])


class ChatMessageIn(BaseModel):
    message: str = Field(min_length=1, max_length=1000)
    lang: str = Field(default="bn", pattern="^(bn|en)$")


def _get_or_create_conversation(db: Session, user: User) -> ChatConversation:
    conv = db.scalar(
        select(ChatConversation)
        .where(ChatConversation.user_id == user.id)
        .order_by(ChatConversation.created_at.desc())
    )
    if not conv:
        conv = ChatConversation(user_id=user.id, role=user.role)
        db.add(conv)
        db.flush()
    return conv


@router.get("/messages")
def get_chat_history(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = db.scalar(
        select(ChatConversation)
        .where(ChatConversation.user_id == user.id)
        .order_by(ChatConversation.created_at.desc())
    )
    if not conv:
        return {"conversation_id": None, "messages": [], "pending_actions": []}

    msgs = db.scalars(
        select(ChatMessage)
        .where(ChatMessage.conversation_id == conv.id)
        .order_by(ChatMessage.created_at.asc())
    ).all()
    now = datetime.now(timezone.utc)
    pending = db.scalars(
        select(ChatPendingAction)
        .where(
            ChatPendingAction.conversation_id == conv.id,
            ChatPendingAction.user_id == user.id,
            ChatPendingAction.status == "pending",
            ChatPendingAction.expires_at > now,
        )
        .order_by(ChatPendingAction.created_at.desc())
    ).all()

    return {
        "conversation_id": str(conv.id),
        "messages": [
            {
                "id": str(m.id),
                "sender": m.sender,
                "content": m.content,
                "blocked": m.blocked,
                "created_at": m.created_at.isoformat(),
            }
            for m in msgs
        ],
        "pending_actions": [
            {
                "id": str(p.id),
                "action_type": p.action_type,
                "summary": p.summary,
                "status": p.status,
                "expires_at": p.expires_at.isoformat(),
            }
            for p in pending
        ],
    }


@router.post("/messages")
def post_chat_message(
    req: ChatMessageIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    enforce_rate_limit(
        f"rl:chat:{user.id}",
        limit=10,
        window_seconds=60,
        message_bn="এক মিনিটে সর্বোচ্চ ১০টি বার্তা পাঠানো যাবে। একটু পরে আবার চেষ্টা করুন।",
    )
    masked_input, refusal = validate_and_sanitize_input(
        db, user.id, req.message, role=user.role, lang=req.lang
    )
    conv = _get_or_create_conversation(db, user)

    history_rows = db.scalars(
        select(ChatMessage)
        .where(ChatMessage.conversation_id == conv.id)
        .order_by(ChatMessage.created_at.asc())
    ).all()
    history = [(m.sender, m.content) for m in history_rows]

    user_msg = ChatMessage(
        conversation_id=conv.id,
        user_id=user.id,
        sender="user",
        content=masked_input,
        blocked=False,
    )
    db.add(user_msg)

    if refusal is not None:
        bot_msg = ChatMessage(
            conversation_id=conv.id,
            user_id=user.id,
            sender="assistant",
            content=refusal,
            blocked=True,
        )
        db.add(bot_msg)
        db.commit()
        db.refresh(bot_msg)
        return {
            "conversation_id": str(conv.id),
            "reply": bot_msg.content,
            "blocked": True,
            "pending_actions": [],
        }

    result = run_chat_turn(
        db=db,
        user=user,
        conversation_id=conv.id,
        history=history,
        user_text=masked_input,
        lang=req.lang,
    )
    bot_msg = ChatMessage(
        conversation_id=conv.id,
        user_id=user.id,
        sender="assistant",
        content=result["reply"],
        blocked=result["blocked"],
    )
    db.add(bot_msg)
    db.commit()
    db.refresh(bot_msg)

    return {
        "conversation_id": str(conv.id),
        "reply": bot_msg.content,
        "blocked": result["blocked"],
        "pending_actions": result["pending_actions"],
    }


@router.post("/actions/{action_id}/confirm")
def confirm_action(
    action_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return confirm_pending_action(db, user, action_id)


@router.post("/actions/{action_id}/cancel")
def cancel_action(
    action_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return cancel_pending_action(db, user, action_id)
