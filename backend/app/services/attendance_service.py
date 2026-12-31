from datetime import datetime, timezone
from decimal import Decimal
import uuid

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.case import (
    ActionTask,
    AttendanceRecord,
    CaseStatusEvent,
    CaseTransfer,
    ChildCase,
)
from app.models.notification import Notification
from app.models.user import User
from app.schemas.features import (
    AttendanceCreateRequest,
    TransferCreateRequest,
    TransferReviewRequest,
)
from app.services.case_service import get_case_by_code


def record_attendance(
    db: Session, user: User, case_code: str, req: AttendanceCreateRequest
) -> AttendanceRecord:
    case = get_case_by_code(db, case_code)
    if user.role == "school":
        if user.status != "verified":
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="School not verified")
        if case.linked_school_id != user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only the school linked to this case can enter attendance",
            )
    elif user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed")

    if req.days_present > req.days_open:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="days_present cannot exceed days_open",
        )

    pct = (Decimal(req.days_present) / Decimal(req.days_open)) * Decimal("100")
    pct = pct.quantize(Decimal("0.01"))
    alert_triggered = pct < Decimal("75.00")

    record = AttendanceRecord(
        case_id=case.id,
        school_id=case.linked_school_id or user.id,
        month=req.month,
        days_open=req.days_open,
        days_present=req.days_present,
        percentage=pct,
        alert_triggered=alert_triggered,
    )
    db.add(record)

    if alert_triggered:
        # Alert responsible supporter and all admins
        if case.responsible_supporter_id:
            db.add(
                Notification(
                    user_id=case.responsible_supporter_id,
                    case_id=case.id,
                    title=f"Low Attendance Alert: {case.case_code}",
                    message=f"Attendance for {req.month} was {pct}% (below 75%). Please follow up.",
                )
            )
        admins = db.scalars(select(User).where(User.role == "admin")).all()
        for admin in admins:
            db.add(
                Notification(
                    user_id=admin.id,
                    case_id=case.id,
                    title=f"Low Attendance Alert: {case.case_code}",
                    message=f"Attendance for {req.month} was {pct}% (below 75%).",
                )
            )
        # F9: For child_working cases, create a follow-up task; never stop food support automatically
        barriers = case.barriers or []
        if case.primary_barrier == "child_working" or "child_working" in barriers:
            db.add(
                ActionTask(
                    case_id=case.id,
                    barrier_code="child_working",
                    title=f"Low attendance follow-up (<75% in {req.month})",
                    assignee_id=case.responsible_supporter_id,
                    status="pending",
                    note=f"Attendance dropped to {pct}% in {req.month}. Food support remains active.",
                )
            )

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Attendance for {req.month} is already recorded for this case",
        )
    db.refresh(record)
    return record


def list_attendance(db: Session, case_code: str) -> list[AttendanceRecord]:
    case = get_case_by_code(db, case_code)
    return list(
        db.scalars(
            select(AttendanceRecord)
            .where(AttendanceRecord.case_id == case.id)
            .order_by(AttendanceRecord.month.asc())
        ).all()
    )


def create_transfer(
    db: Session, user: User, case_code: str, req: TransferCreateRequest
) -> CaseTransfer:
    case = get_case_by_code(db, case_code)
    is_approved_supporter = (
        case.responsible_supporter_id == user.id
        and case.responsibility_status == "approved"
    )
    is_linked_school = (
        user.role == "school"
        and user.status == "verified"
        and case.linked_school_id == user.id
    )
    allowed = (
        user.role == "admin"
        or case.submitted_by_id == user.id
        or is_approved_supporter
        or is_linked_school
    )
    if not allowed:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed")

    if req.to_district == case.district:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="New district must be different from the current district",
        )

    existing_pending = db.scalar(
        select(CaseTransfer).where(
            CaseTransfer.case_id == case.id,
            CaseTransfer.status == "pending",
        )
    )
    if existing_pending:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A pending transfer request already exists for this case",
        )

    transfer = CaseTransfer(
        case_id=case.id,
        requested_by_id=user.id,
        from_district=case.district,
        to_district=req.to_district,
        from_school_id=case.linked_school_id,
        to_school_id=req.to_school_id,
        from_supporter_id=case.responsible_supporter_id,
        to_supporter_id=req.to_supporter_id,
        reason=req.reason,
        expected_date=req.expected_date,
        status="pending",
    )
    db.add(transfer)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A pending transfer request already exists for this case",
        )
    db.refresh(transfer)
    return transfer


def list_transfers(db: Session, case_code: str) -> list[CaseTransfer]:
    case = get_case_by_code(db, case_code)
    return list(
        db.scalars(
            select(CaseTransfer)
            .where(CaseTransfer.case_id == case.id)
            .order_by(CaseTransfer.created_at.desc())
        ).all()
    )


def list_all_transfers_admin(db: Session) -> list[CaseTransfer]:
    return list(
        db.scalars(
            select(CaseTransfer).order_by(CaseTransfer.created_at.desc()).limit(100)
        ).all()
    )


def review_transfer(
    db: Session, admin: User, transfer_id: uuid.UUID, req: TransferReviewRequest
) -> CaseTransfer:
    transfer = db.get(CaseTransfer, transfer_id)
    if not transfer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transfer not found")
    if transfer.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Transfer has already been reviewed",
        )
    case = db.get(ChildCase, transfer.case_id)
    if not case:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Case not found")

    now = datetime.now(timezone.utc)
    transfer.approved_by_id = admin.id
    transfer.approved_at = now

    if req.decision == "approve":
        transfer.status = "approved"
        case.district = transfer.to_district
        # Old access ends when transfer is approved
        if transfer.to_school_id is not None or transfer.from_school_id is not None:
            case.linked_school_id = transfer.to_school_id
            if transfer.to_school_id:
                new_school = db.get(User, transfer.to_school_id)
                if new_school:
                    case.school_name = new_school.organization_name or new_school.full_name
        if transfer.to_supporter_id is not None or transfer.from_supporter_id is not None:
            case.responsible_supporter_id = transfer.to_supporter_id
            case.responsibility_status = "approved" if transfer.to_supporter_id else "none"

        db.add(
            CaseStatusEvent(
                case_id=case.id,
                from_status=case.status,
                to_status=case.status,
                actor_id=admin.id,
                actor_role=admin.role,
                note=f"Education passport transfer approved to {transfer.to_district}: {transfer.reason}",
            )
        )
    else:
        transfer.status = "rejected"

    db.commit()
    db.refresh(transfer)
    return transfer
