from datetime import datetime, timedelta, timezone
import uuid

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.case import ChildCase
from app.models.notification import ChildReport, Notification
from app.models.user import User
from app.schemas.case import CaseCreateRequest
from app.schemas.features import (
    ChildReportAssignRequest,
    ChildReportConvertRequest,
    ChildReportCreateRequest,
    ChildReportOut,
)
from app.services.case_service import create_case
from app.services import notification_service


RATE_LIMIT_MAX_REPORTS = 5
RATE_LIMIT_WINDOW_MINUTES = 60


def create_child_report(
    db: Session, user: User, req: ChildReportCreateRequest
) -> ChildReport:
    if user.role == "supporter":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Supporters cannot submit child reports",
        )
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=RATE_LIMIT_WINDOW_MINUTES)
    recent_count = db.scalar(
        select(func.count(ChildReport.id)).where(
            ChildReport.reporter_id == user.id,
            ChildReport.created_at >= cutoff,
        )
    ) or 0
    if recent_count >= RATE_LIMIT_MAX_REPORTS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many reports submitted recently. Please try again later.",
        )

    report = ChildReport(
        reporter_id=user.id,
        district=req.district,
        area=req.area.strip(),
        description=req.description.strip(),
        status="open",
    )
    db.add(report)
    db.flush()
    notification_service.enqueue_event(
        db,
        "report_submitted",
        f"report_submitted:{report.id}",
        case_id=None,
        actor_id=user.id,
        payload={
            "reporter_id": str(user.id),
            "title": f"New child report in {req.district}",
            "message": req.description.strip()[:120],
        },
    )
    db.commit()
    db.refresh(report)
    return report


def _serialize_report(db: Session, r: ChildReport, show_area: bool) -> ChildReportOut:
    reporter = db.get(User, r.reporter_id)
    assignee = db.get(User, r.assigned_to_id) if r.assigned_to_id else None
    conv_case = db.get(ChildCase, r.converted_case_id) if r.converted_case_id else None
    return ChildReportOut(
        id=r.id,
        district=r.district,
        area=r.area if show_area else None,
        description=r.description,
        status=r.status,
        reporter_name=(reporter.organization_name or reporter.full_name) if reporter else None,
        assigned_to_id=r.assigned_to_id,
        assigned_to_name=(assignee.organization_name or assignee.full_name) if assignee else None,
        converted_case_id=r.converted_case_id,
        converted_case_code=conv_case.case_code if conv_case else None,
        created_at=r.created_at,
    )


def list_child_reports(db: Session, user: User) -> list[ChildReportOut]:
    is_verified_org = user.role == "admin" or (
        user.role in ("supporter", "school") and user.status == "verified"
    )
    stmt = select(ChildReport).order_by(ChildReport.created_at.desc())
    if not is_verified_org:
        stmt = stmt.where(ChildReport.reporter_id == user.id)

    rows = list(db.scalars(stmt).all())
    if not rows:
        return []
    user_ids = {r.reporter_id for r in rows if r.reporter_id} | {
        r.assigned_to_id for r in rows if r.assigned_to_id
    }
    case_ids = {r.converted_case_id for r in rows if r.converted_case_id}
    users_map = (
        {u.id: u for u in db.scalars(select(User).where(User.id.in_(user_ids))).all()}
        if user_ids
        else {}
    )
    cases_map = (
        {c.id: c for c in db.scalars(select(ChildCase).where(ChildCase.id.in_(case_ids))).all()}
        if case_ids
        else {}
    )
    out: list[ChildReportOut] = []
    for r in rows:
        reporter = users_map.get(r.reporter_id)
        assignee = users_map.get(r.assigned_to_id) if r.assigned_to_id else None
        conv_case = cases_map.get(r.converted_case_id) if r.converted_case_id else None
        show_area = is_verified_org or r.reporter_id == user.id
        out.append(
            ChildReportOut(
                id=r.id,
                district=r.district,
                area=r.area if show_area else None,
                description=r.description,
                status=r.status,
                reporter_name=(reporter.organization_name or reporter.full_name)
                if reporter
                else None,
                assigned_to_id=r.assigned_to_id,
                assigned_to_name=(assignee.organization_name or assignee.full_name)
                if assignee
                else None,
                converted_case_id=r.converted_case_id,
                converted_case_code=conv_case.case_code if conv_case else None,
                created_at=r.created_at,
            )
        )
    return out


def assign_report(
    db: Session, admin: User, report_id: uuid.UUID, req: ChildReportAssignRequest
) -> ChildReportOut:
    report = db.get(ChildReport, report_id)
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")
    assignee_id = req.assigned_to_id or admin.id
    report.assigned_to_id = assignee_id
    report.status = "assigned"
    report.handled_by_id = admin.id
    db.add(
        Notification(
            user_id=report.reporter_id,
            case_id=None,
            title=f"Child report assigned ({report.district})",
            message="Your report has been assigned for field follow-up.",
        )
    )
    if assignee_id != admin.id:
        db.add(
            Notification(
                user_id=assignee_id,
                case_id=None,
                title=f"Report assigned to you ({report.district})",
                message=report.description[:120],
            )
        )
    db.commit()
    db.refresh(report)
    return _serialize_report(db, report, show_area=True)


def close_report(db: Session, admin: User, report_id: uuid.UUID) -> ChildReportOut:
    report = db.get(ChildReport, report_id)
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")
    report.status = "closed"
    report.handled_by_id = admin.id
    db.add(
        Notification(
            user_id=report.reporter_id,
            case_id=None,
            title=f"Child report closed ({report.district})",
            message="Your report has been reviewed and closed.",
        )
    )
    db.commit()
    db.refresh(report)
    return _serialize_report(db, report, show_area=True)


def convert_report_to_case(
    db: Session, user: User, report_id: uuid.UUID, req: ChildReportConvertRequest
) -> ChildCase:
    is_verified_org = user.role == "admin" or (
        user.role in ("supporter", "school") and user.status == "verified"
    )
    if not is_verified_org:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only verified organisations or admins can convert reports into cases",
        )
    report = db.get(ChildReport, report_id)
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")
    if report.status not in ("open", "assigned"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Report is already handled",
        )

    case_req = CaseCreateRequest(
        child_name=req.child_name,
        age=req.age,
        gender=req.gender,
        district=report.district,
        upazila=req.upazila,
        address=report.area,
        guardian_phone=req.guardian_phone,
        target_class=req.target_class,
        story=report.description,
        primary_barrier=req.primary_barrier,
        barriers=[req.primary_barrier],
        has_birth_certificate=False,
    )
    case = create_case(db, user, case_req)
    report.status = "converted"
    report.converted_case_id = case.id
    report.handled_by_id = user.id
    db.add(
        Notification(
            user_id=report.reporter_id,
            case_id=case.id,
            title=f"Report converted to case {case.case_code}",
            message=f"Your report in {report.district} was converted to case {case.case_code}.",
        )
    )
    db.commit()
    db.refresh(case)
    return case


def check_unclaimed_cases(db: Session) -> list[ChildCase]:
    """F14: Verified cases with no responsible supporter for 7+ days; idempotent alert."""
    cutoff = datetime.now(timezone.utc) - timedelta(days=7)
    cases = list(
        db.scalars(
            select(ChildCase)
            .where(
                ChildCase.status == "verified",
                ChildCase.responsible_supporter_id.is_(None),
                func.coalesce(ChildCase.verified_at, ChildCase.created_at) <= cutoff,
            )
            .order_by(ChildCase.created_at.asc())
        ).all()
    )

    admins = list(db.scalars(select(User).where(User.role == "admin")).all())
    now = datetime.now(timezone.utc)
    dirty = False
    for case in cases:
        if case.unclaimed_alerted_at is None:
            case.unclaimed_alerted_at = now
            dirty = True
            notification_service.enqueue_event(
                db,
                "unclaimed_7d",
                f"unclaimed_7d:{case.id}",
                case_id=case.id,
                actor_id=None,
                payload={
                    "case_code": case.case_code,
                    "note": f"Verified case {case.case_code} in {case.district} has had no responsible supporter for 7+ days.",
                },
            )
    if dirty:
        db.commit()
    return cases
