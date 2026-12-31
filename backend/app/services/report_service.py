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
    ChildReportConvertRequest,
    ChildReportCreateRequest,
    ChildReportOut,
)
from app.services.case_service import create_case


RATE_LIMIT_MAX_REPORTS = 5
RATE_LIMIT_WINDOW_MINUTES = 60


def create_child_report(
    db: Session, user: User, req: ChildReportCreateRequest
) -> ChildReport:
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
    db.commit()
    db.refresh(report)
    return report


def list_child_reports(db: Session, user: User) -> list[ChildReportOut]:
    is_verified_org = user.role == "admin" or (
        user.role in ("supporter", "school") and user.status == "verified"
    )
    stmt = select(ChildReport).order_by(ChildReport.created_at.desc())
    if not is_verified_org:
        stmt = stmt.where(ChildReport.reporter_id == user.id)

    rows = db.scalars(stmt).all()
    result: list[ChildReportOut] = []
    for r in rows:
        # Exact location (area) visible only to verified organisations/admin or the reporter themselves
        show_area = is_verified_org or r.reporter_id == user.id
        result.append(
            ChildReportOut(
                id=r.id,
                district=r.district,
                area=r.area if show_area else None,
                description=r.description,
                status=r.status,
                converted_case_id=r.converted_case_id,
                created_at=r.created_at,
            )
        )
    return result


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
    if report.status != "open":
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
            for admin in admins:
                db.add(
                    Notification(
                        user_id=admin.id,
                        case_id=case.id,
                        title=f"Unclaimed case (>7 days): {case.case_code}",
                        message=f"Verified case {case.case_code} in {case.district} has had no responsible supporter for 7+ days.",
                    )
                )
    if dirty:
        db.commit()
    return cases
