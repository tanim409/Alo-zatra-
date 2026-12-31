from datetime import datetime, timezone
import uuid

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.case import (
    ActionTask,
    CaseNeed,
    CaseStatusEvent,
    ChildCase,
    FoodDelivery,
    FoodPledge,
    ItemPledge,
)
from app.models.notification import Notification
from app.models.user import User
from app.schemas.features import (
    ActionTaskUpdateRequest,
    FoodDeliveryUpdateRequest,
    FoodPledgeCreateRequest,
    ItemPledgeCreateRequest,
)
from app.services.case_service import get_case_by_code


def update_action_task(
    db: Session, user: User, task_id: uuid.UUID, req: ActionTaskUpdateRequest
) -> ActionTask:
    task = db.get(ActionTask, task_id)
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    case = db.get(ChildCase, task.case_id)
    if not case:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Case not found")

    allowed = (
        user.role == "admin"
        or case.submitted_by_id == user.id
        or (user.status == "verified" and case.responsible_supporter_id == user.id)
        or (user.status == "verified" and case.linked_school_id == user.id)
    )
    if not allowed:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed")

    task.status = req.status
    if req.note is not None:
        task.note = req.note
    if task.assignee_id is None:
        task.assignee_id = user.id
    db.commit()
    db.refresh(task)
    return task


def create_item_pledge(
    db: Session, user: User, case_code: str, req: ItemPledgeCreateRequest
) -> ItemPledge:
    case = get_case_by_code(db, case_code)
    if case.status == "submitted" and user.role == "supporter":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Actions are not allowed on unverified cases",
        )
    if case.status in ("submitted", "rejected", "withdrawn"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot pledge to an unverified or closed case",
        )

    # Row-level lock on CaseNeed to prevent over-pledging under concurrent requests
    need = db.scalar(
        select(CaseNeed)
        .where(CaseNeed.id == req.need_id, CaseNeed.case_id == case.id)
        .with_for_update()
    )
    if not need:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Need item not found")

    remaining = need.amount_required - need.amount_pledged
    if req.amount > remaining:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Pledge amount exceeds remaining need ({remaining})",
        )

    need.amount_pledged = need.amount_pledged + req.amount
    note_val = req.note
    if not note_val and req.months:
        note_val = f"{req.months} months"
    pledge = ItemPledge(
        case_id=case.id,
        need_id=need.id,
        supporter_id=user.id,
        amount=req.amount,
        note=note_val,
        status="pledged",
    )
    db.add(pledge)
    db.add(
        CaseStatusEvent(
            case_id=case.id,
            from_status=case.status,
            to_status=case.status,
            actor_id=user.id,
            actor_role=user.role,
            note=f"Item pledge: ৳{req.amount} for {need.need_type}",
        )
    )

    notify_ids = {case.submitted_by_id}
    if case.responsible_supporter_id:
        notify_ids.add(case.responsible_supporter_id)
    for adm in db.scalars(select(User).where(User.role == "admin")).all():
        notify_ids.add(adm.id)
    notify_ids.discard(user.id)

    for uid in notify_ids:
        db.add(
            Notification(
                user_id=uid,
                case_id=case.id,
                title=f"New item pledge on {case.case_code}",
                message=f"Pledged ৳{req.amount} towards {need.need_type}.",
            )
        )
    db.commit()
    db.refresh(pledge)
    return pledge


def _next_month_label(start: datetime, offset: int) -> str:
    total_months = start.year * 12 + (start.month - 1) + offset
    year = total_months // 12
    month = (total_months % 12) + 1
    return f"{year:04d}-{month:02d}"


def create_food_pledge(
    db: Session, user: User, case_code: str, req: FoodPledgeCreateRequest
) -> FoodPledge:
    if user.role not in ("supporter", "admin"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Supporter or admin required")
    if user.role == "supporter" and user.status != "verified":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Verified supporter account required",
        )
    case = get_case_by_code(db, case_code)
    if case.status == "submitted" and user.role == "supporter":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Actions are not allowed on unverified cases",
        )
    if case.status in ("submitted", "rejected", "withdrawn"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot pledge food support to an unverified or closed case",
        )
    barriers = case.barriers or []
    if case.primary_barrier != "child_working" and "child_working" not in barriers:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Food support pledges are for child_working cases",
        )

    existing_active = db.scalar(
        select(FoodPledge).where(
            FoodPledge.case_id == case.id,
            FoodPledge.status == "active",
        )
    )
    if existing_active:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An active food support pledge already exists for this case",
        )

    now = datetime.now(timezone.utc)
    pledge = FoodPledge(
        case_id=case.id,
        supporter_id=user.id,
        items_description=req.items_description,
        months_count=req.months_count,
        status="active",
    )
    db.add(pledge)
    db.flush()

    for i in range(req.months_count):
        db.add(
            FoodDelivery(
                pledge_id=pledge.id,
                month_number=i + 1,
                month_label=_next_month_label(now, i),
                status="pending",
            )
        )

    db.add(
        CaseStatusEvent(
            case_id=case.id,
            from_status=case.status,
            to_status=case.status,
            actor_id=user.id,
            actor_role=user.role,
            note=f"Monthly food support pledged ({req.months_count} months): {req.items_description}",
        )
    )
    notify_ids = {case.submitted_by_id}
    for adm in db.scalars(select(User).where(User.role == "admin")).all():
        notify_ids.add(adm.id)
    notify_ids.discard(user.id)
    for uid in notify_ids:
        db.add(
            Notification(
                user_id=uid,
                case_id=case.id,
                title=f"Food support pledged on {case.case_code}",
                message=f"Monthly food support pledged for {req.months_count} months.",
            )
        )

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An active food support pledge already exists for this case",
        )
    db.refresh(pledge)
    return pledge


def list_food_pledges(db: Session, case_code: str) -> list[FoodPledge]:
    case = get_case_by_code(db, case_code)
    return list(
        db.scalars(
            select(FoodPledge)
            .where(FoodPledge.case_id == case.id)
            .order_by(FoodPledge.created_at.desc())
        ).all()
    )


def update_food_delivery(
    db: Session, user: User, delivery_id: uuid.UUID, req: FoodDeliveryUpdateRequest
) -> FoodDelivery:
    delivery = db.get(FoodDelivery, delivery_id)
    if not delivery:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Delivery not found")
    pledge = db.get(FoodPledge, delivery.pledge_id)
    if not pledge:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pledge not found")
    case = db.get(ChildCase, pledge.case_id)
    is_approved_responsible = (
        case is not None
        and case.responsible_supporter_id == user.id
        and case.responsibility_status == "approved"
    )
    if user.role != "admin" and pledge.supporter_id != user.id and not is_approved_responsible:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed")

    delivery.status = req.status
    delivery.note = req.note
    if req.status == "delivered":
        delivery.delivered_at = datetime.now(timezone.utc)
    else:
        delivery.delivered_at = None

    db.commit()
    db.refresh(delivery)
    return delivery
