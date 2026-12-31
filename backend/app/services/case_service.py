import random
import uuid
from datetime import datetime, timezone

from fastapi import HTTPException, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, noload, selectinload

from app.core.security import compute_birth_hmac
from app.core.storage import StorageService
from app.models.case import (
    ActionTask,
    CaseConfirmation,
    CaseNeed,
    CaseQuestion,
    CaseStatusEvent,
    ChildCase,
    IdentityAuditLog,
    ResponsibilityRequest,
)
from app.models.lookup import Barrier, NeedType
from app.models.notification import Notification
from app.models.user import User
from app.schemas.features import ConfirmationReviewRequest
from app.services import notification_service
from app.schemas.case import (
    CaseCreateRequest,
    CaseQuestionCreate,
    CaseQuestionReply,
    CaseUpdateRequest,
    ResponsibilityRequestCreate,
    ResponsibilityRespondRequest,
    ResponsibilityReviewRequest,
    SchoolConfirmRequest,
    VerifyCaseRequest,
)


PUBLIC_VISIBLE_STATUSES = ("verified", "accepted", "admitted", "fees_paid", "completed")

ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    "submitted": {"verified", "rejected", "withdrawn"},
    "verified": {"accepted", "withdrawn"},
    "accepted": {"admitted", "withdrawn"},
    "admitted": {"fees_paid", "completed", "withdrawn"},
    "fees_paid": {"completed", "withdrawn"},
    "completed": set(),
    "rejected": set(),
    "withdrawn": set(),
}


def _generate_case_code(db: Session) -> str:
    year = datetime.now(timezone.utc).year
    count = db.scalar(select(func.count(ChildCase.id))) or 0
    for offset in range(1, 50):
        candidate = f"SS-{year}-{count + offset:04d}"
        exists = db.scalar(select(ChildCase.id).where(ChildCase.case_code == candidate))
        if not exists:
            return candidate
    return f"SS-{year}-{random.randint(10000, 99999)}"


def _generate_temp_id(db: Session) -> str:
    year = datetime.now(timezone.utc).year
    for _ in range(20):
        candidate = f"TMP-{year}-{random.randint(1000, 9999)}"
        exists = db.scalar(select(ChildCase.id).where(ChildCase.temp_id == candidate))
        if not exists:
            return candidate
    return f"TMP-{year}-{uuid.uuid4().hex[:6].upper()}"


def _create_notification(
    db: Session,
    user_id: uuid.UUID,
    case_id: uuid.UUID | None,
    title: str,
    message: str,
    *,
    case_code: str | None = None,
    event_type: str | None = None,
) -> Notification:
    notif = Notification(
        user_id=user_id,
        case_id=case_id,
        case_code=case_code,
        event_type=event_type,
        title=title,
        message=message,
        created_at=func.now(),
    )
    db.add(notif)
    return notif


def _push_notifications_after_commit(db: Session, notifs: list[Notification]) -> None:
    if not notifs:
        return
    try:
        for notif in notifs:
            viewer = db.get(User, notif.user_id)
            if viewer:
                serialized = notification_service.serialize_notification_for_viewer(db, notif, viewer)
                notification_service._publish_to_subscribers(notif.user_id, serialized)
    except Exception:
        pass


def _record_status_event(
    db: Session,
    case: ChildCase,
    from_status: str | None,
    to_status: str,
    actor: User,
    note: str | None = None,
) -> None:
    db.add(
        CaseStatusEvent(
            case_id=case.id,
            from_status=from_status,
            to_status=to_status,
            actor_id=actor.id,
            actor_role=actor.role,
            note=note,
        )
    )


def _transition_status(
    db: Session,
    case: ChildCase,
    target_status: str,
    actor: User,
    note: str | None = None,
) -> None:
    allowed = ALLOWED_TRANSITIONS.get(case.status, set())
    if target_status not in allowed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid status transition from '{case.status}' to '{target_status}'",
        )
    old_status = case.status
    case.status = target_status
    if note is not None:
        case.status_note = note
    _record_status_event(db, case, old_status, target_status, actor, note)


def create_case(db: Session, user: User, req: CaseCreateRequest) -> ChildCase:
    if user.role == "supporter":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Supporters cannot submit child applications",
        )
    birth_hmac: str | None = None
    birth_last4: str | None = None
    temp_id: str | None = None
    possible_duplicate_id: uuid.UUID | None = None

    if req.has_birth_certificate:
        if not req.birth_reg_number or not req.birth_reg_number.strip():
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Birth registration number is required when certificate is selected",
            )
        try:
            birth_hmac, birth_last4 = compute_birth_hmac(req.birth_reg_number)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=str(exc),
            )
        existing = db.scalar(
            select(ChildCase).where(
                ChildCase.birth_reg_hmac == birth_hmac,
                ChildCase.status.notin_(["rejected", "withdrawn"]),
            )
        )
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An active case with this birth registration number already exists.",
            )
    else:
        temp_id = _generate_temp_id(db)
        exact_dup = db.scalar(
            select(ChildCase).where(
                func.lower(ChildCase.child_name) == req.child_name.strip().lower(),
                ChildCase.age == req.age,
                ChildCase.guardian_phone == req.guardian_phone.strip(),
                ChildCase.status.notin_(["rejected", "withdrawn"]),
            )
        )
        if exact_dup:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An active case with the same child name, age, and guardian phone already exists.",
            )
        likely = db.scalar(
            select(ChildCase).where(
                func.lower(ChildCase.child_name) == req.child_name.strip().lower(),
                ChildCase.age == req.age,
                ChildCase.district == req.district,
                ChildCase.status.notin_(["rejected", "withdrawn"]),
            )
        )
        if likely:
            possible_duplicate_id = likely.id

    barrier_list = list(dict.fromkeys([req.primary_barrier, *req.barriers]))
    case_code = _generate_case_code(db)

    case = ChildCase(
        case_code=case_code,
        submitted_by_id=user.id,
        status="submitted",
        child_name=req.child_name.strip(),
        nickname=req.nickname.strip() if req.nickname and req.nickname.strip() else None,
        age=req.age,
        gender=req.gender,
        district=req.district,
        upazila=req.upazila.strip(),
        address=req.address,
        guardian_name=req.guardian_name,
        guardian_phone=req.guardian_phone.strip(),
        in_school=req.in_school,
        school_name=req.school_name,
        workplace_name=req.workplace_name,
        target_class=req.target_class.strip(),
        current_situation=req.current_situation,
        daily_work_type=req.daily_work_type,
        daily_work_hours=req.daily_work_hours,
        family_situation=req.family_situation,
        reason_not_attending=req.reason_not_attending,
        estimated_monthly_cost=req.estimated_monthly_cost,
        story=req.story,
        primary_barrier=req.primary_barrier,
        barriers=barrier_list,
        has_birth_certificate=req.has_birth_certificate,
        birth_reg_hmac=birth_hmac,
        birth_reg_last4=birth_last4,
        temp_id=temp_id,
        possible_duplicate_of_id=possible_duplicate_id,
    )
    db.add(case)
    db.flush()

    need_defaults = {
        nt.code: nt
        for nt in db.scalars(select(NeedType)).all()
    }
    for need in req.needs:
        nt = need_defaults.get(need.need_type)
        amount = need.amount_required
        freq = need.frequency
        if freq is None:
            freq = nt.default_frequency if nt else ("monthly" if need.need_type == "food_support" else "one_time")
        db.add(
            CaseNeed(
                case_id=case.id,
                need_type=need.need_type,
                description=need.description or (nt.label_en if nt else None),
                frequency=freq,
                amount_required=amount,
            )
        )

    # F8: Create barrier-based action tasks from lookup table
    barrier_rows = {
        b.code: b
        for b in db.scalars(select(Barrier).where(Barrier.code.in_(barrier_list))).all()
    }
    for code in barrier_list:
        b = barrier_rows.get(code)
        title = b.default_task_en if b else f"Address barrier: {code}"
        db.add(
            ActionTask(
                case_id=case.id,
                barrier_code=code,
                title=title,
                status="pending",
            )
        )

    _record_status_event(db, case, None, "submitted", user, "Case submitted")
    pending_notifs: list[Notification] = []
    admins = db.scalars(select(User).where(User.role == "admin", User.status != "suspended")).all()
    for admin in admins:
        if admin.id != user.id:
            pending_notifs.append(
                _create_notification(
                    db,
                    admin.id,
                    case.id,
                    "নতুন আবেদন",
                    f"নতুন আবেদন ({case.case_code}) যাচাইয়ের অপেক্ষায় আছে ({case.district})।",
                    case_code=case.case_code,
                    event_type="application_submitted",
                )
            )
    # Notify the submitting family in the same transaction
    pending_notifs.append(
        _create_notification(
            db,
            user.id,
            case.id,
            "আপনার আবেদন জমা হয়েছে",
            f"আপনার আবেদন ({case.case_code}) সফলভাবে জমা হয়েছে এবং যাচাইয়ের অপেক্ষায় আছে।",
            case_code=case.case_code,
            event_type="application_submitted",
        )
    )

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An active case with this birth registration number already exists.",
        )
    db.refresh(case)
    for n in pending_notifs:
        db.refresh(n)
    _push_notifications_after_commit(db, pending_notifs)
    return case


def upload_case_photo(
    db: Session, user: User, case_code: str, file: UploadFile
) -> ChildCase:
    case = get_case_by_code(db, case_code)
    if case.submitted_by_id != user.id and user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed")
    object_path = StorageService().upload_file(case.case_code, file)
    case.photo_path = object_path
    db.commit()
    db.refresh(case)
    return case


def get_case_by_code(
    db: Session, case_code: str, viewer: User | None = None, enforce_visibility: bool = False
) -> ChildCase:
    case = db.scalar(
        select(ChildCase)
        .options(
            selectinload(ChildCase.needs),
            selectinload(ChildCase.status_events),
            selectinload(ChildCase.action_tasks),
        )
        .where(ChildCase.case_code == case_code)
    )
    if not case:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Case not found")
    if enforce_visibility:
        is_admin = viewer is not None and viewer.role == "admin"
        is_owner = viewer is not None and case.submitted_by_id == viewer.id
        is_resp = viewer is not None and case.responsible_supporter_id == viewer.id
        is_verified_supporter = (
            viewer is not None and viewer.role == "supporter" and viewer.status == "verified"
        )
        if viewer is not None and viewer.role == "family" and not is_owner:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Case not found")
        if viewer is not None and viewer.role == "supporter":
            can_view_unverified = is_verified_supporter and case.status == "submitted"
            if case.status not in PUBLIC_VISIBLE_STATUSES and not is_owner and not can_view_unverified:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Case not found")
            if case.responsible_supporter_id is not None and not is_resp and not is_owner:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Case not found")
        if case.status not in PUBLIC_VISIBLE_STATUSES and not (
            is_admin or is_owner or (is_verified_supporter and case.status == "submitted")
        ):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Case not found")
    return case


def update_case(
    db: Session, user: User, case_code: str, req: CaseUpdateRequest
) -> ChildCase:
    case = get_case_by_code(db, case_code)
    if case.submitted_by_id != user.id and user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed")
    if case.status != "submitted" and user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only submitted cases can be edited by the submitter",
        )
    for field, val in req.model_dump(exclude_unset=True).items():
        setattr(case, field, val)
    db.commit()
    db.refresh(case)
    return case


def list_cases(
    db: Session,
    viewer: User | None,
    district: str | None = None,
    barrier: str | None = None,
    status_filter: str | None = None,
    mine: bool = False,
) -> list[ChildCase]:
    load_opts = (
        [
            selectinload(ChildCase.needs),
            selectinload(ChildCase.status_events),
            selectinload(ChildCase.action_tasks),
        ]
        if mine
        else [
            selectinload(ChildCase.needs),
            noload(ChildCase.status_events),
            noload(ChildCase.action_tasks),
        ]
    )
    stmt = (
        select(ChildCase)
        .options(*load_opts)
        .order_by(ChildCase.created_at.desc())
    )

    if mine:
        if not viewer:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Login required")
        if viewer.role == "family":
            stmt = stmt.where(ChildCase.submitted_by_id == viewer.id)
        elif viewer.role == "supporter":
            stmt = stmt.where(ChildCase.responsible_supporter_id == viewer.id)
        elif viewer.role == "school":
            stmt = stmt.where(ChildCase.linked_school_id == viewer.id)
    else:
        if viewer is None:
            stmt = stmt.where(ChildCase.status.in_(PUBLIC_VISIBLE_STATUSES))
        elif viewer.role == "family":
            stmt = stmt.where(ChildCase.submitted_by_id == viewer.id)
        elif viewer.role == "supporter":
            stmt = stmt.where(
                ChildCase.status == "verified",
                ChildCase.responsible_supporter_id.is_(None),
            )
        elif viewer.role != "admin":
            stmt = stmt.where(ChildCase.status.in_(PUBLIC_VISIBLE_STATUSES))

    if district:
        stmt = stmt.where(ChildCase.district == district)
    if barrier:
        stmt = stmt.where(ChildCase.primary_barrier == barrier)
    if status_filter:
        stmt = stmt.where(ChildCase.status == status_filter)

    return list(db.scalars(stmt).unique().all())


def list_unverified_minimal(db: Session, user: User) -> list[dict]:
    if user.role not in ("supporter", "admin"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed")
    rows = db.scalars(
        select(ChildCase)
        .where(ChildCase.status == "submitted")
        .order_by(ChildCase.created_at.desc())
    ).all()
    return [
        {
            "id": str(c.id),
            "case_code": c.case_code,
            "status": c.status,
            "district": c.district,
            "target_class": c.target_class,
            "primary_barrier": c.primary_barrier,
        }
        for c in rows
    ]


def list_verification_queue(db: Session, user: User) -> list[ChildCase]:
    if user.role not in ("supporter", "admin"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed")
    if user.role != "admin" and user.status != "verified":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only verified organisations or admins can access the verification queue",
        )
    stmt = (
        select(ChildCase)
        .options(
            selectinload(ChildCase.needs),
            selectinload(ChildCase.status_events),
            selectinload(ChildCase.action_tasks),
        )
        .where(
            ChildCase.status == "submitted",
            ChildCase.submitted_by_id != user.id,
        )
        .order_by(ChildCase.created_at.asc())
    )
    return list(db.scalars(stmt).unique().all())


def verify_case(
    db: Session, user: User, case_code: str, req: VerifyCaseRequest
) -> ChildCase:
    if user.role not in ("supporter", "admin"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed")
    if user.role != "admin" and user.status != "verified":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account must be verified to verify cases",
        )
    case = get_case_by_code(db, case_code)
    if case.submitted_by_id == user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You cannot verify your own submitted case",
        )

    target = "verified" if req.decision == "verify" else "rejected"
    if target == "verified" and not req.story_pii_checked:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Verifier must confirm story contains no identifying details before publishing",
        )
    if req.sanitized_story is not None:
        case.story = req.sanitized_story
    if req.edited_needs is not None:
        case.needs.clear()
        db.flush()
        need_defaults = {nt.code: nt for nt in db.scalars(select(NeedType)).all()}
        for need in req.edited_needs:
            nt = need_defaults.get(need.need_type)
            amount = need.amount_required if need.amount_required is not None else (nt.default_amount if nt else 1000)
            freq = need.frequency if need.frequency is not None else (nt.default_frequency if nt else "one_time")
            db.add(
                CaseNeed(
                    case_id=case.id,
                    need_type=need.need_type,
                    description=need.description,
                    frequency=freq,
                    amount_required=amount,
                )
            )
    _transition_status(db, case, target, user, req.note)
    if target == "verified":
        case.verified_by_id = user.id
        case.verified_at = datetime.now(timezone.utc)

    verify_notif = _create_notification(
        db,
        case.submitted_by_id,
        case.id,
        "আবেদন যাচাই হয়েছে" if target == "verified" else "আবেদন প্রত্যাখ্যান করা হয়েছে",
        f"আপনার আবেদন ({case.case_code}) {'যাচাই হয়েছে' if target == 'verified' else 'প্রত্যাখ্যান করা হয়েছে'}: {req.note}",
        case_code=case.case_code,
        event_type="case_verified" if target == "verified" else "case_rejected",
    )
    db.commit()
    db.refresh(case)
    db.refresh(verify_notif)
    _push_notifications_after_commit(db, [verify_notif])
    return case


def request_responsibility(
    db: Session, user: User, case_code: str, req: ResponsibilityRequestCreate
) -> ResponsibilityRequest:
    if user.role != "supporter" or user.status != "verified":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only verified supporters can request full responsibility",
        )
    if not req.privacy_consent:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Privacy consent is required before submitting a responsibility request",
        )
    case = get_case_by_code(db, case_code)
    if case.status == "submitted" and user.role == "supporter":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Actions are not allowed on unverified cases",
        )
    if case.status != "verified":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Case must be in 'verified' status to request responsibility",
        )
    if case.responsible_supporter_id is not None and case.responsibility_status == "approved":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Case already has an approved responsible supporter",
        )

    existing_pending = db.scalar(
        select(ResponsibilityRequest).where(
            ResponsibilityRequest.case_id == case.id,
            ResponsibilityRequest.supporter_id == user.id,
            ResponsibilityRequest.status.in_(["pending", "proposed"]),
        )
    )
    if existing_pending:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You already have a pending responsibility request for this case",
        )

    offered_monthly = req.offered_monthly_amount or 0
    offered_one_time = req.offered_one_time_amount or 0
    if offered_monthly <= 0 and offered_one_time <= 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Please offer a monthly amount and/or a one-time amount (at least one is required)",
        )
    total_offered = offered_one_time + (offered_monthly * req.duration_months)

    offer_parts = []
    if offered_monthly > 0:
        offer_parts.append(f"৳{offered_monthly:,}/mo × {req.duration_months} mo")
    if offered_one_time > 0:
        offer_parts.append(f"৳{offered_one_time:,} one-time")
    offer_label = " + ".join(offer_parts)

    rr = ResponsibilityRequest(
        case_id=case.id,
        supporter_id=user.id,
        status="pending",
        full_name=req.full_name.strip(),
        phone=req.phone.strip(),
        occupation_or_org=req.occupation_or_org.strip(),
        support_type=req.support_type,
        selected_need_ids=req.selected_need_ids,
        duration_months=req.duration_months,
        monthly_cost=offered_monthly if offered_monthly > 0 else None,
        total_cost=total_offered,
        offered_monthly_amount=offered_monthly if offered_monthly > 0 else None,
        offered_one_time_amount=offered_one_time if offered_one_time > 0 else None,
        offered_amount=total_offered,
        privacy_consent=req.privacy_consent,
        note=req.note,
        created_at=func.now(),
    )
    db.add(rr)
    case.responsibility_status = "requested"
    _record_status_event(
        db,
        case,
        case.status,
        case.status,
        user,
        f"Supporter {req.full_name.strip()} requested responsibility (offer: {offer_label})",
    )

    pending_notifs: list[Notification] = []
    admins = db.scalars(select(User).where(User.role == "admin", User.status != "suspended")).all()
    for admin in admins:
        pending_notifs.append(
            _create_notification(
                db,
                admin.id,
                case.id,
                "নতুন অনুরোধ",
                f"{req.full_name} ({req.occupation_or_org}) • {case.case_code}: {offer_label}",
                case_code=case.case_code,
                event_type="responsibility_requested",
            )
        )
    # Notify the supporter in the same transaction
    pending_notifs.append(
        _create_notification(
            db,
            user.id,
            case.id,
            "আপনার অনুরোধ জমা হয়েছে",
            f"{case.case_code}-এর জন্য আপনার দায়িত্বের অনুরোধ ({offer_label}) জমা হয়েছে। অ্যাডমিন পর্যালোচনার অপেক্ষায়।",
            case_code=case.case_code,
            event_type="responsibility_requested",
        )
    )
    # Notify the family in the same transaction
    pending_notifs.append(
        _create_notification(
            db,
            case.submitted_by_id,
            case.id,
            "নতুন অনুরোধ",
            f"একজন যাচাইকৃত সহায়তাকারী {case.case_code}-এর দায়িত্ব নিতে আবেদন করেছেন ({offer_label})।",
            case_code=case.case_code,
            event_type="responsibility_requested",
        )
    )

    db.commit()
    db.refresh(rr)
    for n in pending_notifs:
        db.refresh(n)
    _push_notifications_after_commit(db, pending_notifs)
    return _enrich_resp_req(db, rr)


def get_my_responsibility_request(
    db: Session, user: User, case_code: str
) -> dict | None:
    case = get_case_by_code(db, case_code)
    rr = db.scalar(
        select(ResponsibilityRequest)
        .where(
            ResponsibilityRequest.case_id == case.id,
            ResponsibilityRequest.supporter_id == user.id,
            ResponsibilityRequest.status != "cancelled",
        )
        .order_by(ResponsibilityRequest.created_at.desc())
        .limit(1)
    )
    return _enrich_resp_req(db, rr) if rr else None


def cancel_responsibility_request(
    db: Session, user: User, case_code: str
) -> ResponsibilityRequest:
    case = get_case_by_code(db, case_code)
    rr = db.scalar(
        select(ResponsibilityRequest).where(
            ResponsibilityRequest.case_id == case.id,
            ResponsibilityRequest.supporter_id == user.id,
            ResponsibilityRequest.status.in_(["pending", "proposed"]),
        )
    )
    if not rr:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No pending responsibility request found to cancel",
        )
    rr.status = "cancelled"
    other_pending = db.scalar(
        select(ResponsibilityRequest).where(
            ResponsibilityRequest.case_id == case.id,
            ResponsibilityRequest.id != rr.id,
            ResponsibilityRequest.status.in_(["pending", "proposed"]),
        )
    )
    if not other_pending and case.responsibility_status == "requested":
        case.responsibility_status = "none"
    _record_status_event(
        db,
        case,
        case.status,
        case.status,
        user,
        "Supporter cancelled responsibility request",
    )
    db.commit()
    db.refresh(rr)
    return _enrich_resp_req(db, rr)


def get_approved_responsibility_summary(db: Session, user: User, case_code: str) -> dict | None:
    case = get_case_by_code(db, case_code, viewer=user, enforce_visibility=True)
    is_allowed = (
        user.role == "admin"
        or case.submitted_by_id == user.id
        or case.responsible_supporter_id == user.id
    )
    if not is_allowed:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed")
    rr = db.scalar(
        select(ResponsibilityRequest)
        .where(
            ResponsibilityRequest.case_id == case.id,
            ResponsibilityRequest.status == "approved",
        )
        .order_by(ResponsibilityRequest.reviewed_at.desc())
        .limit(1)
    )
    if not rr:
        return None
    sup = db.get(User, rr.supporter_id)
    return {
        "supporter_name": (sup.organization_name or sup.full_name) if sup else rr.full_name,
        "duration_months": rr.duration_months,
        "offered_monthly_amount": rr.offered_monthly_amount,
        "offered_one_time_amount": rr.offered_one_time_amount,
        "offered_amount": rr.offered_amount,
        "approved_monthly_amount": rr.approved_monthly_amount,
        "approved_one_time_amount": rr.approved_one_time_amount,
        "approved_amount": rr.approved_amount,
    }


def _enrich_resp_req(db: Session, rr: ResponsibilityRequest) -> dict:
    case = db.get(ChildCase, rr.case_id)
    sup = db.get(User, rr.supporter_id)
    return {
        **{c.name: getattr(rr, c.name) for c in rr.__table__.columns},
        "case_code": case.case_code if case else None,
        "supporter_name": (sup.organization_name or sup.full_name) if sup else None,
    }


def list_my_responsibility_requests(db: Session, user: User) -> list[dict]:
    stmt = (
        select(ResponsibilityRequest)
        .where(ResponsibilityRequest.supporter_id == user.id)
        .order_by(ResponsibilityRequest.created_at.desc())
    )
    return [_enrich_resp_req(db, rr) for rr in db.scalars(stmt).all()]


def list_responsibility_requests(db: Session, status_filter: str | None = "pending") -> list[dict]:
    stmt = select(ResponsibilityRequest).order_by(ResponsibilityRequest.created_at.desc())
    if status_filter:
        stmt = stmt.where(ResponsibilityRequest.status == status_filter)
    return [_enrich_resp_req(db, rr) for rr in db.scalars(stmt).all()]


def _approve_responsibility_record(
    db: Session,
    case: ChildCase,
    rr: ResponsibilityRequest,
    actor: User,
    approved_monthly,
    approved_one_time,
    approved_total,
    note: str | None,
    linked_school_id: uuid.UUID | None = None,
) -> None:
    if case.responsible_supporter_id is not None and case.responsibility_status == "approved":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Case already has an approved responsible supporter",
        )
    now = datetime.now(timezone.utc)
    rr.status = "approved"
    rr.approved_monthly_amount = approved_monthly
    rr.approved_one_time_amount = approved_one_time
    rr.approved_amount = approved_total
    rr.reviewed_at = now
    case.responsible_supporter_id = rr.supporter_id
    case.responsibility_status = "approved"
    if linked_school_id:
        case.linked_school_id = linked_school_id
    parts = []
    if approved_monthly:
        parts.append(f"৳{int(approved_monthly):,}/mo × {rr.duration_months} mo")
    if approved_one_time:
        parts.append(f"৳{int(approved_one_time):,} one-time")
    amt_text = " + ".join(parts) if parts else f"৳{int(approved_total or 0):,}"
    if case.status != "accepted":
        _transition_status(
            db,
            case,
            "accepted",
            actor,
            note or f"Responsibility approved ({amt_text})",
        )
    else:
        _record_status_event(
            db,
            case,
            case.status,
            case.status,
            actor,
            note or f"Responsibility approved ({amt_text})",
        )
    # Reject other pending or proposed requests for this case
    others = db.scalars(
        select(ResponsibilityRequest).where(
            ResponsibilityRequest.case_id == case.id,
            ResponsibilityRequest.id != rr.id,
            ResponsibilityRequest.status.in_(["pending", "proposed"]),
        )
    ).all()
    for other in others:
        other.status = "rejected"
        other.reviewed_by_id = actor.id
        other.reviewed_at = now

    return [
        _create_notification(
            db,
            rr.supporter_id,
            case.id,
            "দায়িত্ব অনুমোদিত হয়েছে",
            f"{case.case_code}-এর জন্য আপনার দায়িত্বের অনুরোধ অনুমোদিত হয়েছে ({amt_text})।",
            case_code=case.case_code,
            event_type="responsibility_approved",
        ),
        _create_notification(
            db,
            case.submitted_by_id,
            case.id,
            "সহায়তাকারী নির্ধারিত হয়েছে",
            f"একজন যাচাইকৃত সহায়তাকারী {case.case_code}-এর দায়িত্ব নিয়েছেন ({amt_text})।",
            case_code=case.case_code,
            event_type="responsibility_approved",
        ),
    ]


def review_responsibility(
    db: Session, admin: User, request_id: uuid.UUID, req: ResponsibilityReviewRequest
) -> ResponsibilityRequest:
    rr = db.get(ResponsibilityRequest, request_id)
    if not rr:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Request not found")
    if rr.status != "pending":
        if (rr.status == "approved" and req.decision == "approve") or (
            rr.status == "rejected" and req.decision == "reject"
        ):
            return _enrich_resp_req(db, rr)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Request has already been reviewed",
        )
    case = db.get(ChildCase, rr.case_id)
    if not case:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Case not found")

    now = datetime.now(timezone.utc)
    rr.reviewed_by_id = admin.id
    rr.reviewed_at = now
    rr.decision_reason = req.note

    pending_notifs: list[Notification] = []
    if req.decision == "approve":
        pending_notifs = _approve_responsibility_record(
            db,
            case,
            rr,
            admin,
            approved_monthly=rr.offered_monthly_amount,
            approved_one_time=rr.offered_one_time_amount,
            approved_total=rr.offered_amount or rr.total_cost,
            note=req.note,
            linked_school_id=req.linked_school_id,
        ) or []
    elif req.decision == "propose":
        pm = req.proposed_monthly_amount or 0
        po = req.proposed_one_time_amount or 0
        if pm <= 0 and po <= 0:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Please provide a proposed monthly or one-time amount",
            )
        if not req.note or not req.note.strip():
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Please include a note explaining the proposed amount",
            )
        pt = po + (pm * rr.duration_months)
        rr.status = "proposed"
        rr.proposed_monthly_amount = pm if pm > 0 else None
        rr.proposed_one_time_amount = po if po > 0 else None
        rr.proposed_amount = pt
        rr.proposal_note = req.note.strip()
        parts = []
        if pm > 0:
            parts.append(f"৳{pm:,}/mo × {rr.duration_months} mo")
        if po > 0:
            parts.append(f"৳{po:,} one-time")
        prop_text = " + ".join(parts)
        _record_status_event(
            db,
            case,
            case.status,
            case.status,
            admin,
            f"Admin proposed different responsibility amount ({prop_text}): {req.note.strip()}",
        )
        _create_notification(
            db,
            rr.supporter_id,
            case.id,
            f"Amount proposal: {case.case_code}",
            f"Admin proposed {prop_text}. {req.note.strip()} Please accept or decline.",
        )
    else:
        rr.status = "rejected"
        if case.responsibility_status == "requested":
            other_pending = db.scalar(
                select(ResponsibilityRequest).where(
                    ResponsibilityRequest.case_id == case.id,
                    ResponsibilityRequest.id != rr.id,
                    ResponsibilityRequest.status.in_(["pending", "proposed"]),
                )
            )
            if not other_pending:
                case.responsibility_status = "none"
        _record_status_event(
            db,
            case,
            case.status,
            case.status,
            admin,
            f"Responsibility request declined: {req.note or 'No reason provided'}",
        )
        pending_notifs.append(
            _create_notification(
                db,
                rr.supporter_id,
                case.id,
                "অনুরোধ প্রত্যাখ্যান করা হয়েছে",
                req.note or f"{case.case_code}-এর জন্য আপনার দায়িত্বের অনুরোধ প্রত্যাখ্যান করা হয়েছে।",
                case_code=case.case_code,
                event_type="responsibility_rejected",
            )
        )
        pending_notifs.append(
            _create_notification(
                db,
                case.submitted_by_id,
                case.id,
                "অনুরোধ প্রত্যাখ্যান করা হয়েছে",
                req.note or f"{case.case_code}-এর দায়িত্বের একটি অনুরোধ অ্যাডমিন প্রত্যাখ্যান করেছেন।",
                case_code=case.case_code,
                event_type="responsibility_rejected",
            )
        )

    db.commit()
    db.refresh(rr)
    for n in pending_notifs:
        db.refresh(n)
    _push_notifications_after_commit(db, pending_notifs)
    return _enrich_resp_req(db, rr)


def respond_to_proposal(
    db: Session, user: User, case_code: str, req: ResponsibilityRespondRequest
) -> dict:
    case = get_case_by_code(db, case_code)
    rr = db.scalar(
        select(ResponsibilityRequest).where(
            ResponsibilityRequest.case_id == case.id,
            ResponsibilityRequest.supporter_id == user.id,
            ResponsibilityRequest.status == "proposed",
        )
    )
    if not rr:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No amount proposal waiting for your response",
        )
    if req.decision == "accept":
        _approve_responsibility_record(
            db,
            case,
            rr,
            user,
            approved_monthly=rr.proposed_monthly_amount,
            approved_one_time=rr.proposed_one_time_amount,
            approved_total=rr.proposed_amount,
            note=req.note or "Supporter accepted admin's proposed amount",
        )
        for admin in db.scalars(select(User).where(User.role == "admin")).all():
            _create_notification(
                db,
                admin.id,
                case.id,
                f"Proposal accepted: {case.case_code}",
                f"{rr.full_name or user.full_name} accepted the proposed amount for {case.case_code}.",
            )
    else:
        rr.status = "declined"
        rr.decision_reason = req.note or "Supporter declined proposed amount"
        other_pending = db.scalar(
            select(ResponsibilityRequest).where(
                ResponsibilityRequest.case_id == case.id,
                ResponsibilityRequest.id != rr.id,
                ResponsibilityRequest.status.in_(["pending", "proposed"]),
            )
        )
        if not other_pending and case.responsibility_status == "requested":
            case.responsibility_status = "none"
        _record_status_event(
            db,
            case,
            case.status,
            case.status,
            user,
            f"Supporter declined proposed amount: {req.note or 'No reason provided'}",
        )
        for admin in db.scalars(select(User).where(User.role == "admin")).all():
            _create_notification(
                db,
                admin.id,
                case.id,
                f"Proposal declined: {case.case_code}",
                f"{rr.full_name or user.full_name} declined the proposed amount for {case.case_code}.",
            )
    db.commit()
    db.refresh(rr)
    return _enrich_resp_req(db, rr)


def school_confirm(
    db: Session, user: User, case_code: str, req: SchoolConfirmRequest
) -> ChildCase:
    case = get_case_by_code(db, case_code)
    if user.role == "school":
        if user.status != "verified":
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="School not verified")
        if case.linked_school_id and case.linked_school_id != user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This case is linked to another school",
            )
        if not case.linked_school_id:
            case.linked_school_id = user.id
    elif user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed")

    if req.school_name:
        case.school_name = req.school_name

    if req.action == "confirm_admission":
        case.admission_confirmed = True
        case.in_school = True
        _transition_status(db, case, "admitted", user, req.note or "Admission confirmed by school")
    elif req.action == "confirm_fees":
        case.fee_receipt_confirmed = True
        _transition_status(db, case, "fees_paid", user, req.note or "Fee receipt confirmed")
    elif req.action == "complete":
        _transition_status(db, case, "completed", user, req.note or "Case completed")

    if case.responsible_supporter_id:
        _create_notification(
            db,
            case.responsible_supporter_id,
            case.id,
            f"Case {case.case_code} updated: {case.status}",
            req.note or f"Case status updated to {case.status}.",
        )
    _create_notification(
        db,
        case.submitted_by_id,
        case.id,
        f"Case {case.case_code} updated: {case.status}",
        req.note or f"Case status updated to {case.status}.",
    )
    admins = db.scalars(select(User).where(User.role == "admin")).all()
    for admin in admins:
        if admin.id != user.id:
            _create_notification(
                db,
                admin.id,
                case.id,
                f"Case {case.case_code} updated: {case.status}",
                req.note or f"School confirmed {case.status} for {case.case_code}.",
            )

    db.commit()
    db.refresh(case)
    return case


def withdraw_case(db: Session, user: User, case_code: str, note: str | None = None) -> ChildCase:
    case = get_case_by_code(db, case_code)
    if case.submitted_by_id != user.id and user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed")
    _transition_status(db, case, "withdrawn", user, note or "Case withdrawn")
    db.commit()
    db.refresh(case)
    return case


def list_identity_audit_logs(db: Session, case_code: str | None = None) -> list[dict]:
    stmt = select(IdentityAuditLog).order_by(IdentityAuditLog.viewed_at.desc())
    if case_code:
        case = get_case_by_code(db, case_code)
        stmt = stmt.where(IdentityAuditLog.case_id == case.id)
    rows = list(db.scalars(stmt.limit(200)).all())
    if not rows:
        return []
    case_ids = {r.case_id for r in rows if r.case_id}
    viewer_ids = {r.viewer_id for r in rows if r.viewer_id}
    cases_map = (
        {c.id: c for c in db.scalars(select(ChildCase).where(ChildCase.id.in_(case_ids))).all()}
        if case_ids
        else {}
    )
    users_map = (
        {u.id: u for u in db.scalars(select(User).where(User.id.in_(viewer_ids))).all()}
        if viewer_ids
        else {}
    )
    result = []
    for log in rows:
        case = cases_map.get(log.case_id)
        viewer = users_map.get(log.viewer_id)
        result.append(
            {
                "id": log.id,
                "viewer_id": log.viewer_id,
                "viewer_name": (viewer.organization_name or viewer.full_name) if viewer else None,
                "viewer_role": log.viewer_role,
                "case_id": log.case_id,
                "case_code": case.case_code if case else None,
                "viewed_fields": log.viewed_fields,
                "viewed_at": log.viewed_at,
            }
        )
    return result


def _enrich_question(db: Session, q: CaseQuestion) -> dict:
    case = db.get(ChildCase, q.case_id)
    sup = db.get(User, q.supporter_id)
    return {
        "id": q.id,
        "case_id": q.case_id,
        "case_code": case.case_code if case else None,
        "supporter_id": q.supporter_id,
        "supporter_name": (sup.organization_name or sup.full_name) if sup else None,
        "message": q.message,
        "admin_seen_at": q.admin_seen_at,
        "admin_reply": q.admin_reply,
        "replied_at": q.replied_at,
        "created_at": q.created_at,
    }


def create_case_question(
    db: Session, user: User, case_code: str, req: CaseQuestionCreate
) -> dict:
    case = get_case_by_code(db, case_code, viewer=user, enforce_visibility=True)
    q = CaseQuestion(
        case_id=case.id,
        supporter_id=user.id,
        message=req.message.strip(),
        created_at=func.now(),
    )
    db.add(q)
    _record_status_event(
        db, case, case.status, case.status, user, f"Message sent by {user.full_name}"
    )
    pending_notifs: list[Notification] = []
    admins = db.scalars(select(User).where(User.role == "admin", User.status != "suspended")).all()
    for admin in admins:
        pending_notifs.append(
            _create_notification(
                db,
                admin.id,
                case.id,
                "নতুন বার্তা",
                f"{user.full_name} ({case.case_code}): {req.message.strip()[:120]}",
                case_code=case.case_code,
                event_type="question_asked",
            )
        )
    db.commit()
    db.refresh(q)
    for n in pending_notifs:
        db.refresh(n)
    _push_notifications_after_commit(db, pending_notifs)
    return _enrich_question(db, q)


def _enrich_confirmation(db: Session, c: CaseConfirmation) -> dict:
    case = db.get(ChildCase, c.case_id)
    sup = db.get(User, c.supporter_id)
    proof_url = None
    if c.proof_path:
        try:
            proof_url = StorageService().create_signed_url(c.proof_path)
        except Exception:
            proof_url = None
    return {
        "id": c.id,
        "case_id": c.case_id,
        "case_code": case.case_code if case else None,
        "supporter_id": c.supporter_id,
        "supporter_name": (sup.organization_name or sup.full_name) if sup else None,
        "confirmation_type": c.confirmation_type,
        "school_name": c.school_name,
        "proof_url": proof_url,
        "note": c.note,
        "status": c.status,
        "decision_note": c.decision_note,
        "created_at": c.created_at,
    }


def submit_case_confirmation(
    db: Session,
    user: User,
    case_code: str,
    confirmation_type: str,
    school_name: str | None,
    note: str | None,
    file: UploadFile | None,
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
            detail="Only the approved responsible supporter or admin can submit admission or fee proofs",
        )
    if confirmation_type not in ("admission", "fee_receipt"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="confirmation_type must be 'admission' or 'fee_receipt'",
        )

    proof_path: str | None = None
    if file and file.filename:
        try:
            proof_path = StorageService().upload_file(case.case_code, file)
        except Exception:
            proof_path = f"{case.case_code}/{file.filename}"

    sub = CaseConfirmation(
        case_id=case.id,
        supporter_id=user.id,
        confirmation_type=confirmation_type,
        school_name=school_name,
        proof_path=proof_path,
        note=note,
        status="pending",
    )
    db.add(sub)
    for adm in db.scalars(select(User).where(User.role == "admin")).all():
        if adm.id != user.id:
            _create_notification(
                db,
                adm.id,
                case.id,
                f"Proof submitted on {case.case_code}",
                f"{user.full_name} submitted {confirmation_type} proof for admin approval.",
            )
    db.commit()
    db.refresh(sub)
    return _enrich_confirmation(db, sub)


def list_case_confirmations(db: Session, case_code: str) -> list[dict]:
    case = get_case_by_code(db, case_code)
    rows = db.scalars(
        select(CaseConfirmation)
        .where(CaseConfirmation.case_id == case.id)
        .order_by(CaseConfirmation.created_at.desc())
    ).all()
    return [_enrich_confirmation(db, c) for c in rows]


def list_pending_confirmations_admin(db: Session) -> list[dict]:
    rows = db.scalars(
        select(CaseConfirmation)
        .where(CaseConfirmation.status == "pending")
        .order_by(CaseConfirmation.created_at.asc())
    ).all()
    return [_enrich_confirmation(db, c) for c in rows]


def review_case_confirmation(
    db: Session, admin: User, confirmation_id: uuid.UUID, req: ConfirmationReviewRequest
) -> dict:
    sub = db.get(CaseConfirmation, confirmation_id)
    if not sub:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Confirmation not found")
    if sub.status != "pending":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Already reviewed")
    case = db.get(ChildCase, sub.case_id)
    if not case:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Case not found")

    sub.reviewed_by_id = admin.id
    sub.reviewed_at = datetime.now(timezone.utc)
    sub.decision_note = req.note

    if req.decision == "approve":
        sub.status = "approved"
        if sub.school_name:
            case.school_name = sub.school_name
        if sub.confirmation_type == "admission":
            case.admission_confirmed = True
            case.in_school = True
            _transition_status(
                db,
                case,
                "admitted",
                admin,
                req.note or f"Admission approved ({case.school_name or 'school'})",
            )
        elif sub.confirmation_type == "fee_receipt":
            case.fee_receipt_confirmed = True
            _transition_status(
                db,
                case,
                "fees_paid",
                admin,
                req.note or "Fee receipt approved by admin",
            )
    else:
        sub.status = "rejected"
        _record_status_event(
            db,
            case,
            case.status,
            case.status,
            admin,
            f"{sub.confirmation_type} proof rejected: {req.note or 'No reason provided'}",
        )

    for uid in {sub.supporter_id, case.submitted_by_id}:
        if uid != admin.id:
            _create_notification(
                db,
                uid,
                case.id,
                f"{sub.confirmation_type} {sub.status}: {case.case_code}",
                req.note or f"Your {sub.confirmation_type} submission was {sub.status}.",
            )

    db.commit()
    db.refresh(sub)
    return _enrich_confirmation(db, sub)


def list_case_questions(db: Session, user: User, case_code: str) -> list[dict]:
    case = get_case_by_code(db, case_code)
    stmt = select(CaseQuestion).where(CaseQuestion.case_id == case.id)
    if user.role != "admin":
        stmt = stmt.where(CaseQuestion.supporter_id == user.id)
    return [_enrich_question(db, q) for q in db.scalars(stmt.order_by(CaseQuestion.created_at.desc())).all()]


def list_all_questions_admin(db: Session) -> list[dict]:
    return [
        _enrich_question(db, q)
        for q in db.scalars(select(CaseQuestion).order_by(CaseQuestion.created_at.desc()).limit(100)).all()
    ]


def mark_question_seen(db: Session, question_id: uuid.UUID) -> dict:
    q = db.get(CaseQuestion, question_id)
    if not q:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question not found")
    if q.admin_seen_at is None:
        q.admin_seen_at = func.now()
        db.commit()
        db.refresh(q)
    return _enrich_question(db, q)


def mark_case_questions_seen(db: Session, case_code: str) -> list[dict]:
    case = get_case_by_code(db, case_code)
    rows = list(
        db.scalars(
            select(CaseQuestion).where(
                CaseQuestion.case_id == case.id,
                CaseQuestion.admin_seen_at.is_(None),
            )
        ).all()
    )
    for q in rows:
        q.admin_seen_at = func.now()
    if rows:
        db.commit()
    return [
        _enrich_question(db, q)
        for q in db.scalars(
            select(CaseQuestion)
            .where(CaseQuestion.case_id == case.id)
            .order_by(CaseQuestion.created_at.desc())
        ).all()
    ]


def reply_case_question(
    db: Session, admin: User, question_id: uuid.UUID, req: CaseQuestionReply
) -> dict:
    q = db.get(CaseQuestion, question_id)
    if not q:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question not found")
    if q.admin_seen_at is None:
        q.admin_seen_at = func.now()
    q.admin_reply = req.reply.strip()
    q.replied_by_id = admin.id
    q.replied_at = func.now()
    case = db.get(ChildCase, q.case_id)
    code = case.case_code if case else "case"
    if case:
        _record_status_event(
            db, case, case.status, case.status, admin, f"Admin replied to message on {code}"
        )
    notif = _create_notification(
        db,
        q.supporter_id,
        q.case_id,
        "বার্তার উত্তর এসেছে",
        f"অ্যাডমিন আপনার বার্তার ({code}) উত্তর দিয়েছেন: {req.reply.strip()[:120]}",
        case_code=code,
        event_type="question_replied",
    )
    db.commit()
    db.refresh(q)
    db.refresh(notif)
    _push_notifications_after_commit(db, [notif])
    return _enrich_question(db, q)


def _enrich_confirmation(db: Session, c: CaseConfirmation) -> dict:
    case = db.get(ChildCase, c.case_id)
    sup = db.get(User, c.supporter_id)
    proof_url = None
    if c.proof_path:
        try:
            proof_url = StorageService().create_signed_url(c.proof_path)
        except Exception:
            proof_url = None
    return {
        "id": c.id,
        "case_id": c.case_id,
        "case_code": case.case_code if case else None,
        "supporter_id": c.supporter_id,
        "supporter_name": (sup.organization_name or sup.full_name) if sup else None,
        "confirmation_type": c.confirmation_type,
        "school_name": c.school_name,
        "proof_url": proof_url,
        "note": c.note,
        "status": c.status,
        "decision_note": c.decision_note,
        "created_at": c.created_at,
    }


def submit_case_confirmation(
    db: Session,
    user: User,
    case_code: str,
    confirmation_type: str,
    school_name: str | None,
    note: str | None,
    file: UploadFile | None,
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
            detail="Only the approved responsible supporter or admin can submit admission or fee proofs",
        )
    if confirmation_type not in ("admission", "fee_receipt"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="confirmation_type must be 'admission' or 'fee_receipt'",
        )

    proof_path: str | None = None
    if file and file.filename:
        try:
            proof_path = StorageService().upload_file(case.case_code, file)
        except Exception:
            proof_path = f"{case.case_code}/{file.filename}"

    sub = CaseConfirmation(
        case_id=case.id,
        supporter_id=user.id,
        confirmation_type=confirmation_type,
        school_name=school_name,
        proof_path=proof_path,
        note=note,
        status="pending",
    )
    db.add(sub)
    for adm in db.scalars(select(User).where(User.role == "admin")).all():
        if adm.id != user.id:
            _create_notification(
                db,
                adm.id,
                case.id,
                f"Proof submitted on {case.case_code}",
                f"{user.full_name} submitted {confirmation_type} proof for admin approval.",
            )
    db.commit()
    db.refresh(sub)
    return _enrich_confirmation(db, sub)


def list_case_confirmations(db: Session, case_code: str) -> list[dict]:
    case = get_case_by_code(db, case_code)
    rows = db.scalars(
        select(CaseConfirmation)
        .where(CaseConfirmation.case_id == case.id)
        .order_by(CaseConfirmation.created_at.desc())
    ).all()
    return [_enrich_confirmation(db, c) for c in rows]


def list_pending_confirmations_admin(db: Session) -> list[dict]:
    rows = db.scalars(
        select(CaseConfirmation)
        .where(CaseConfirmation.status == "pending")
        .order_by(CaseConfirmation.created_at.asc())
    ).all()
    return [_enrich_confirmation(db, c) for c in rows]


def review_case_confirmation(
    db: Session, admin: User, confirmation_id: uuid.UUID, req: ConfirmationReviewRequest
) -> dict:
    sub = db.get(CaseConfirmation, confirmation_id)
    if not sub:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Confirmation not found")
    if sub.status != "pending":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Already reviewed")
    case = db.get(ChildCase, sub.case_id)
    if not case:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Case not found")

    sub.reviewed_by_id = admin.id
    sub.reviewed_at = datetime.now(timezone.utc)
    sub.decision_note = req.note

    if req.decision == "approve":
        sub.status = "approved"
        if sub.school_name:
            case.school_name = sub.school_name
        if sub.confirmation_type == "admission":
            case.admission_confirmed = True
            case.in_school = True
            _transition_status(
                db,
                case,
                "admitted",
                admin,
                req.note or f"Admission approved ({case.school_name or 'school'})",
            )
        elif sub.confirmation_type == "fee_receipt":
            case.fee_receipt_confirmed = True
            _transition_status(
                db,
                case,
                "fees_paid",
                admin,
                req.note or "Fee receipt approved by admin",
            )
    else:
        sub.status = "rejected"
        _record_status_event(
            db,
            case,
            case.status,
            case.status,
            admin,
            f"{sub.confirmation_type} proof rejected: {req.note or 'No reason provided'}",
        )

    for uid in {sub.supporter_id, case.submitted_by_id}:
        if uid != admin.id:
            _create_notification(
                db,
                uid,
                case.id,
                f"{sub.confirmation_type} {sub.status}: {case.case_code}",
                req.note or f"Your {sub.confirmation_type} submission was {sub.status}.",
            )

    db.commit()
    db.refresh(sub)
    return _enrich_confirmation(db, sub)
