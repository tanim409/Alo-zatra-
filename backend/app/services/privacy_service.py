import re

from sqlalchemy import select
from sqlalchemy.orm import Session

# Mask BD/international phone numbers and long ID numbers (English + Bengali digits)
_PHONE_RE = re.compile(r"(?:\+?880|0|\+?৮৮০|০)[\s\-]?1[3-9][\d০-৯\s\-]{7,11}|\+?[\d০-৯][\d০-৯\s\-]{9,14}[\d০-৯]")
_ID_RE = re.compile(r"\b[\d০-৯]{7,20}\b")


def _mask_pii_in_story(story: str | None) -> str | None:
    if not story:
        return story
    masked = _PHONE_RE.sub("[ফোন নম্বর গোপন]", story)
    masked = _ID_RE.sub("[নম্বর গোপন]", masked)
    return masked

from app.core.storage import StorageService
from app.models.case import ChildCase, IdentityAuditLog
from app.models.user import User
from app.schemas.case import (
    ActionTaskOut,
    CaseApprovedOut,
    CaseNeedOut,
    CasePublicOut,
    CaseSchoolOut,
    CaseVerifiedSupporterOut,
    StatusEventOut,
)


def _log_identity_view(
    db: Session,
    viewer: User,
    case: ChildCase,
    viewed_fields: str,
) -> None:
    log = IdentityAuditLog(
        viewer_id=viewer.id,
        viewer_role=viewer.role,
        case_id=case.id,
        viewed_fields=viewed_fields,
    )
    db.add(log)
    db.commit()


def serialize_case_for_viewer(
    db: Session,
    case: ChildCase,
    viewer: User | None,
    log_identity_view: bool = True,
    verifier_map: dict | None = None,
) -> CasePublicOut | CaseVerifiedSupporterOut | CaseSchoolOut | CaseApprovedOut:
    needs = [CaseNeedOut.model_validate(n) for n in case.needs]
    events = [StatusEventOut.model_validate(e) for e in case.status_events]
    tasks = [ActionTaskOut.model_validate(t) for t in case.action_tasks]

    verified_by_label: str | None = None
    if case.verified_by_id:
        verifier = (
            verifier_map.get(case.verified_by_id)
            if verifier_map is not None
            else db.get(User, case.verified_by_id)
        )
        if verifier:
            verified_by_label = verifier.organization_name or verifier.full_name

    # 1. Approved responsible supporter, case submitter, or admin -> Full identity
    is_owner = viewer is not None and case.submitted_by_id == viewer.id
    is_admin = viewer is not None and viewer.role == "admin"
    is_approved_supporter = (
        viewer is not None
        and viewer.role == "supporter"
        and viewer.status == "verified"
        and case.responsible_supporter_id == viewer.id
        and case.responsibility_status == "approved"
    )

    if is_owner or is_admin or is_approved_supporter:
        if log_identity_view and viewer is not None:
            _log_identity_view(
                db,
                viewer,
                case,
                "child_name,photo,address,guardian_phone,birth_reg_last4",
            )
        photo_url = None
        if case.photo_path:
            try:
                photo_url = StorageService().create_signed_url(case.photo_path)
            except Exception:
                photo_url = None
        return CaseApprovedOut(
            id=case.id,
            case_code=case.case_code,
            status=case.status,  # type: ignore[arg-type]
            age=case.age,
            gender=case.gender,
            target_class=case.target_class,
            district=case.district,
            primary_barrier=case.primary_barrier,
            barriers=case.barriers or [],
            needs=needs,
            created_at=case.created_at,
            nickname=case.nickname,
            upazila=case.upazila,
            current_situation=case.current_situation,
            daily_work_type=case.daily_work_type,
            daily_work_hours=case.daily_work_hours,
            family_situation=case.family_situation,
            reason_not_attending=case.reason_not_attending,
            estimated_monthly_cost=case.estimated_monthly_cost,
            verified_by_label=verified_by_label,
            verified_at=case.verified_at,
            story=case.story,
            has_birth_certificate=case.has_birth_certificate,
            temp_id=case.temp_id,
            responsibility_status=case.responsibility_status,
            status_events=events,
            action_tasks=tasks,
            child_name=case.child_name,
            photo_url=photo_url,
            address=case.address,
            guardian_name=case.guardian_name,
            guardian_phone=case.guardian_phone,
            school_name=case.school_name,
            workplace_name=case.workplace_name,
            linked_school_id=case.linked_school_id,
            responsible_supporter_id=case.responsible_supporter_id,
            admission_confirmed=case.admission_confirmed,
            fee_receipt_confirmed=case.fee_receipt_confirmed,
            birth_reg_last4=case.birth_reg_last4,
            possible_duplicate_of_id=case.possible_duplicate_of_id,
            status_note=case.status_note,
        )

    # 2. School linked to the case -> name, class, birth number check, attendance
    is_linked_school = (
        viewer is not None
        and viewer.role == "school"
        and viewer.status == "verified"
        and case.linked_school_id == viewer.id
    )
    if is_linked_school and viewer is not None:
        if log_identity_view:
            _log_identity_view(
                db,
                viewer,
                case,
                "child_name,target_class,birth_reg_last4",
            )
        return CaseSchoolOut(
            id=case.id,
            case_code=case.case_code,
            status=case.status,  # type: ignore[arg-type]
            child_name=case.child_name,
            age=case.age,
            gender=case.gender,
            target_class=case.target_class,
            district=case.district,
            upazila=case.upazila,
            school_name=case.school_name,
            linked_school_id=case.linked_school_id,
            has_birth_certificate=case.has_birth_certificate,
            birth_reg_last4=case.birth_reg_last4,
            temp_id=case.temp_id,
            admission_confirmed=case.admission_confirmed,
            fee_receipt_confirmed=case.fee_receipt_confirmed,
            primary_barrier=case.primary_barrier,
            barriers=case.barriers or [],
            needs=needs,
            status_events=events,
            action_tasks=tasks,
            created_at=case.created_at,
        )

    # 3. Verified supporter before approval (or verified school reviewing queue) -> upazila + barrier
    is_verified_supporter_or_school = (
        viewer is not None
        and viewer.role in ("supporter", "school")
        and viewer.status == "verified"
    )
    if is_verified_supporter_or_school:
        return CaseVerifiedSupporterOut(
            id=case.id,
            case_code=case.case_code,
            status=case.status,  # type: ignore[arg-type]
            age=case.age,
            gender=case.gender,
            target_class=case.target_class,
            district=case.district,
            primary_barrier=case.primary_barrier,
            barriers=case.barriers or [],
            needs=needs,
            created_at=case.created_at,
            nickname=case.nickname,
            upazila=case.upazila,
            current_situation=case.current_situation,
            daily_work_type=case.daily_work_type,
            daily_work_hours=case.daily_work_hours,
            family_situation=case.family_situation,
            reason_not_attending=case.reason_not_attending,
            estimated_monthly_cost=case.estimated_monthly_cost,
            verified_by_label=verified_by_label,
            verified_at=case.verified_at,
            story=_mask_pii_in_story(case.story) if case.status == "submitted" else case.story,
            has_birth_certificate=case.has_birth_certificate,
            temp_id=case.temp_id,
            responsibility_status=case.responsibility_status,
            status_events=events,
            action_tasks=tasks,
        )

    # 4. Public / unverified supporter / other family -> case code, age, class, district, needs
    return CasePublicOut(
        id=case.id,
        case_code=case.case_code,
        status=case.status,  # type: ignore[arg-type]
        age=case.age,
        gender=case.gender,
        target_class=case.target_class,
        district=case.district,
        primary_barrier=case.primary_barrier,
        barriers=case.barriers or [],
        needs=needs,
        created_at=case.created_at,
    )


def serialize_cases_for_viewer(
    db: Session,
    cases: list[ChildCase],
    viewer: User | None,
    log_identity_view: bool = False,
) -> list[CasePublicOut | CaseVerifiedSupporterOut | CaseSchoolOut | CaseApprovedOut]:
    verifier_ids = {c.verified_by_id for c in cases if c.verified_by_id}
    verifier_map = (
        {u.id: u for u in db.scalars(select(User).where(User.id.in_(verifier_ids))).all()}
        if verifier_ids
        else {}
    )
    return [
        serialize_case_for_viewer(
            db, c, viewer, log_identity_view=log_identity_view, verifier_map=verifier_map
        )
        for c in cases
    ]
