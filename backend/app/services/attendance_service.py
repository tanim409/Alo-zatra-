from datetime import datetime, timezone
from decimal import Decimal
import uuid

from fastapi import HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.storage import StorageService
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
    AttendanceReviewRequest,
    TransferCreateRequest,
    TransferReviewRequest,
)
from app.services.case_service import get_case_by_code
from app.services import notification_service


def _enrich_attendance(db: Session, rec: AttendanceRecord) -> dict:
    case = db.get(ChildCase, rec.case_id)
    proof_url = None
    if rec.proof_path:
        try:
            proof_url = StorageService().create_signed_url(rec.proof_path)
        except Exception:
            proof_url = None
    return {
        "id": rec.id,
        "case_id": rec.case_id,
        "case_code": case.case_code if case else None,
        "school_id": rec.school_id,
        "submitted_by_id": rec.submitted_by_id,
        "month": rec.month,
        "days_open": rec.days_open,
        "days_present": rec.days_present,
        "percentage": rec.percentage,
        "alert_triggered": rec.alert_triggered,
        "proof_url": proof_url,
        "status": rec.status,
        "decision_note": rec.decision_note,
        "created_at": rec.created_at,
    }


def record_attendance(
    db: Session,
    user: User,
    case_code: str,
    month: str,
    days_open: int,
    days_present: int,
    file: UploadFile | None = None,
) -> dict:
    case = get_case_by_code(db, case_code)
    is_approved_supporter = (
        user.role == "supporter"
        and user.status == "verified"
        and case.responsible_supporter_id == user.id
        and case.responsibility_status == "approved"
    )
    if user.role != "admin" and not is_approved_supporter:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the approved responsible supporter or admin can submit attendance",
        )

    import re

    if not re.match(r"^\d{4}-(0[1-9]|1[0-2])$", month):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="মাসের ফরম্যাট YYYY-MM হতে হবে।",
        )
    current_month = datetime.now(timezone.utc).strftime("%Y-%m")
    if month > current_month:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="ভবিষ্যতের মাসের উপস্থিতি জমা দেওয়া যাবে না।",
        )

    if days_open <= 0 or days_open > 31 or days_present < 0 or days_present > days_open:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="days_present cannot exceed days_open",
        )

    proof_path: str | None = None
    if file and file.filename:
        try:
            proof_path = StorageService().upload_file(case.case_code, file)
        except Exception:
            proof_path = f"{case.case_code}/{file.filename}"

    pct = (Decimal(days_present) / Decimal(days_open)) * Decimal("100")
    pct = pct.quantize(Decimal("0.01"))

    record = AttendanceRecord(
        case_id=case.id,
        submitted_by_id=user.id,
        month=month,
        days_open=days_open,
        days_present=days_present,
        percentage=pct,
        alert_triggered=False,
        proof_path=proof_path,
        status="pending",
    )
    db.add(record)
    db.flush()
    notification_service.enqueue_event(
        db,
        "proof_submitted",
        f"attendance_submitted:{record.id}",
        case_id=case.id,
        actor_id=user.id,
        payload={
            "case_code": case.case_code,
            "supporter_id": str(user.id),
            "note": f"Attendance for {month} ({days_present}/{days_open}) is awaiting admin approval.",
        },
    )

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Attendance for {month} is already recorded for this case",
        )
    db.refresh(record)
    return _enrich_attendance(db, record)


def review_attendance(
    db: Session, admin: User, attendance_id: uuid.UUID, req: AttendanceReviewRequest
) -> dict:
    rec = db.get(AttendanceRecord, attendance_id)
    if not rec:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attendance record not found")
    if rec.status != "pending":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Already reviewed")
    case = db.get(ChildCase, rec.case_id)
    if not case:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Case not found")

    rec.reviewed_by_id = admin.id
    rec.reviewed_at = datetime.now(timezone.utc)
    rec.decision_note = req.note

    if req.decision == "approve":
        rec.status = "approved"
        alert_triggered = rec.percentage < Decimal("75.00")
        rec.alert_triggered = alert_triggered

        db.add(
            CaseStatusEvent(
                case_id=case.id,
                from_status=case.status,
                to_status=case.status,
                actor_id=admin.id,
                actor_role=admin.role,
                note=f"Attendance approved for {rec.month}: {rec.percentage}% ({rec.days_present}/{rec.days_open} days)",
            )
        )

        if alert_triggered:
            notification_service.enqueue_event(
                db,
                "attendance_low",
                f"attendance_low:{rec.id}",
                case_id=case.id,
                actor_id=admin.id,
                payload={
                    "case_code": case.case_code,
                    "supporter_id": str(case.responsible_supporter_id) if case.responsible_supporter_id else None,
                    "note": f"Attendance for {rec.month} was {rec.percentage}% (below 75%). Please follow up.",
                },
            )
            barriers = case.barriers or []
            if case.primary_barrier == "child_working" or "child_working" in barriers:
                db.add(
                    ActionTask(
                        case_id=case.id,
                        barrier_code="child_working",
                        title=f"Low attendance follow-up (<75% in {rec.month})",
                        assignee_id=case.responsible_supporter_id,
                        status="pending",
                        note=f"Attendance dropped to {rec.percentage}% in {rec.month}. Food support remains active.",
                    )
                )
        else:
            notification_service.enqueue_event(
                db,
                "proof_approved",
                f"attendance_approved:{rec.id}",
                case_id=case.id,
                actor_id=admin.id,
                payload={
                    "case_code": case.case_code,
                    "supporter_id": str(rec.submitted_by_id or case.responsible_supporter_id) if (rec.submitted_by_id or case.responsible_supporter_id) else None,
                    "note": f"Attendance for {rec.month} was approved ({rec.percentage}%).",
                },
            )
    else:
        rec.status = "rejected"
        notification_service.enqueue_event(
            db,
            "proof_rejected",
            f"attendance_rejected:{rec.id}",
            case_id=case.id,
            actor_id=admin.id,
            payload={
                "case_code": case.case_code,
                "supporter_id": str(rec.submitted_by_id or case.responsible_supporter_id) if (rec.submitted_by_id or case.responsible_supporter_id) else None,
                "note": req.note or f"Attendance submission for {rec.month} was rejected.",
            },
        )

    db.commit()
    db.refresh(rec)
    return _enrich_attendance(db, rec)


def list_attendance(db: Session, case_code: str, viewer: User | None = None) -> list[dict]:
    case = get_case_by_code(db, case_code)
    can_see_pending = viewer is not None and (
        viewer.role == "admin"
        or viewer.id == case.submitted_by_id
        or (viewer.id == case.responsible_supporter_id and case.responsibility_status == "approved")
    )
    stmt = select(AttendanceRecord).where(AttendanceRecord.case_id == case.id)
    if not can_see_pending:
        stmt = stmt.where(AttendanceRecord.status == "approved")
    rows = db.scalars(stmt.order_by(AttendanceRecord.month.asc())).all()
    return [_enrich_attendance(db, r) for r in rows]


def list_pending_attendance_admin(db: Session) -> list[dict]:
    rows = db.scalars(
        select(AttendanceRecord)
        .where(AttendanceRecord.status == "pending")
        .order_by(AttendanceRecord.created_at.asc())
    ).all()
    return [_enrich_attendance(db, r) for r in rows]


def _enrich_transfer(db: Session, tr: CaseTransfer) -> dict:
    case = db.get(ChildCase, tr.case_id)
    req_user = db.get(User, tr.requested_by_id)
    return {
        **{c.name: getattr(tr, c.name) for c in tr.__table__.columns},
        "case_code": case.case_code if case else None,
        "requested_by_name": (req_user.organization_name or req_user.full_name) if req_user else None,
    }


def create_transfer(
    db: Session, user: User, case_code: str, req: TransferCreateRequest
) -> dict:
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
    db.add(
        CaseStatusEvent(
            case_id=case.id,
            from_status=case.status,
            to_status=case.status,
            actor_id=user.id,
            actor_role=user.role,
            note=f"Transfer requested to {req.to_district}: {req.reason}",
        )
    )
    db.flush()
    notification_service.enqueue_event(
        db,
        "transfer_requested",
        f"transfer_requested:{transfer.id}",
        case_id=case.id,
        actor_id=user.id,
        payload={
            "case_code": case.case_code,
            "note": f"Transfer requested from {case.district} to {req.to_district}.",
        },
    )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A pending transfer request already exists for this case",
        )
    db.refresh(transfer)
    return _enrich_transfer(db, transfer)


def list_transfers(db: Session, case_code: str) -> list[dict]:
    case = get_case_by_code(db, case_code)
    rows = db.scalars(
        select(CaseTransfer)
        .where(CaseTransfer.case_id == case.id)
        .order_by(CaseTransfer.created_at.desc())
    ).all()
    return [_enrich_transfer(db, tr) for tr in rows]


def list_all_transfers_admin(db: Session) -> list[dict]:
    rows = db.scalars(
        select(CaseTransfer).order_by(CaseTransfer.created_at.desc()).limit(100)
    ).all()
    return [_enrich_transfer(db, tr) for tr in rows]


def review_transfer(
    db: Session, admin: User, transfer_id: uuid.UUID, req: TransferReviewRequest
) -> dict:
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
        db.add(
            CaseStatusEvent(
                case_id=case.id,
                from_status=case.status,
                to_status=case.status,
                actor_id=admin.id,
                actor_role=admin.role,
                note=f"Transfer request to {transfer.to_district} rejected",
            )
        )

    for uid in {transfer.requested_by_id, case.submitted_by_id}:
        if uid != admin.id:
            db.add(
                Notification(
                    user_id=uid,
                    case_id=case.id,
                    title=f"Transfer {transfer.status}: {case.case_code}",
                    message=f"Transfer to {transfer.to_district} was {transfer.status}.",
                )
            )

    db.commit()
    db.refresh(transfer)
    return _enrich_transfer(db, transfer)
