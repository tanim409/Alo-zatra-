import time
import uuid
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import case as sa_case, func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, get_optional_user, require_roles
from app.core.rate_limit import enforce_rate_limit
from app.models.case import ChildCase
from app.models.lookup import Barrier, District, NeedType
from app.models.notification import Notification
from app.models.user import User
from app.schemas.case import ActionTaskOut
from app.schemas.features import (
    ActionTaskUpdateRequest,
    AttendanceOut,
    AttendanceReviewRequest,
    BarrierOut,
    ChildReportAssignRequest,
    ChildReportConvertRequest,
    ChildReportCreateRequest,
    ChildReportOut,
    DistrictOut,
    FoodDeliveryOut,
    FoodDeliveryUpdateRequest,
    FoodPledgeCreateRequest,
    FoodPledgeOut,
    ItemPledgeCreateRequest,
    ItemPledgeOut,
    LookupsOut,
    NeedTypeOut,
    NotificationOut,
    PublicStatsOut,
    TransferCreateRequest,
    TransferOut,
    TransferReviewRequest,
)
from app.services import attendance_service, pledge_service, privacy_service, report_service

router = APIRouter(tags=["features"])


_lookups_cache: tuple[float, LookupsOut] | None = None
_LOOKUPS_TTL_SECONDS = 300.0


@router.get("/public/stats", response_model=PublicStatsOut)
def public_stats(db: Session = Depends(get_db)):
    row = db.execute(
        select(
            func.count(
                sa_case(
                    (
                        ChildCase.status.in_(
                            ["verified", "accepted", "admitted", "fees_paid", "completed"]
                        ),
                        1,
                    )
                )
            ).label("verified_count"),
            func.count(sa_case((ChildCase.status == "verified", 1))).label("waiting_count"),
            func.count(
                sa_case((ChildCase.status.in_(["admitted", "fees_paid", "completed"]), 1))
            ).label("admitted_count"),
        )
    ).one()
    return PublicStatsOut(
        verified_count=row.verified_count or 0,
        waiting_count=row.waiting_count or 0,
        admitted_count=row.admitted_count or 0,
    )


@router.get("/public/lookups", response_model=LookupsOut)
def public_lookups(db: Session = Depends(get_db)):
    global _lookups_cache
    now = time.monotonic()
    if _lookups_cache is not None and (now - _lookups_cache[0]) < _LOOKUPS_TTL_SECONDS:
        return _lookups_cache[1]

    districts = [
        DistrictOut.model_validate(d)
        for d in db.scalars(select(District).order_by(District.name_en.asc())).all()
    ]
    barriers = [
        BarrierOut.model_validate(b)
        for b in db.scalars(select(Barrier).order_by(Barrier.id.asc())).all()
    ]
    need_types = [
        NeedTypeOut.model_validate(n)
        for n in db.scalars(select(NeedType).order_by(NeedType.id.asc())).all()
    ]
    result = LookupsOut(districts=districts, barriers=barriers, need_types=need_types)
    _lookups_cache = (now, result)
    return result


@router.patch("/tasks/{task_id}", response_model=ActionTaskOut)
def update_task(
    task_id: uuid.UUID,
    req: ActionTaskUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return pledge_service.update_action_task(db, user, task_id, req)


@router.post("/cases/{case_code}/pledges", response_model=ItemPledgeOut, status_code=201)
def create_item_pledge(
    case_code: str,
    req: ItemPledgeCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return pledge_service.create_item_pledge(db, user, case_code, req)


@router.post("/cases/{case_code}/food-pledges", response_model=FoodPledgeOut, status_code=201)
def create_food_pledge(
    case_code: str,
    req: FoodPledgeCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return pledge_service.create_food_pledge(db, user, case_code, req)


@router.get("/cases/{case_code}/food-pledges", response_model=list[FoodPledgeOut])
def list_food_pledges(
    case_code: str,
    _viewer: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    return pledge_service.list_food_pledges(db, case_code)


@router.patch("/food-deliveries/{delivery_id}", response_model=FoodDeliveryOut)
def update_food_delivery(
    delivery_id: uuid.UUID,
    req: FoodDeliveryUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return pledge_service.update_food_delivery(db, user, delivery_id, req)


@router.post("/cases/{case_code}/transfers", response_model=TransferOut, status_code=201)
def create_transfer(
    case_code: str,
    req: TransferCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return attendance_service.create_transfer(db, user, case_code, req)


@router.get("/cases/{case_code}/transfers", response_model=list[TransferOut])
def list_transfers(
    case_code: str,
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return attendance_service.list_transfers(db, case_code)


@router.get("/admin/transfers", response_model=list[TransferOut])
def list_all_transfers_admin(
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return attendance_service.list_all_transfers_admin(db)


@router.post("/admin/transfers/{transfer_id}/review", response_model=TransferOut)
def review_transfer(
    transfer_id: uuid.UUID,
    req: TransferReviewRequest,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return attendance_service.review_transfer(db, admin, transfer_id, req)


@router.post("/cases/{case_code}/attendance", response_model=AttendanceOut, status_code=201)
def record_attendance(
    case_code: str,
    month: str = Form(...),
    days_open: int = Form(...),
    days_present: int = Form(...),
    file: UploadFile | None = File(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return attendance_service.record_attendance(
        db, user, case_code, month, days_open, days_present, file
    )


@router.get("/cases/{case_code}/attendance", response_model=list[AttendanceOut])
def list_attendance(
    case_code: str,
    viewer: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    return attendance_service.list_attendance(db, case_code, viewer=viewer)


@router.get("/admin/attendance", response_model=list[AttendanceOut])
def list_pending_attendance_admin(
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return attendance_service.list_pending_attendance_admin(db)


@router.post("/admin/attendance/{attendance_id}/review", response_model=AttendanceOut)
def review_attendance(
    attendance_id: uuid.UUID,
    req: AttendanceReviewRequest,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return attendance_service.review_attendance(db, admin, attendance_id, req)


@router.post("/reports", response_model=ChildReportOut, status_code=201)
def create_report(
    req: ChildReportCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    enforce_rate_limit(
        f"rl:report:{user.id}",
        limit=5,
        window_seconds=3600,
        message_bn="এক ঘণ্টায় সর্বোচ্চ ৫টি রিপোর্ট জমা দেওয়া যাবে। পরে আবার চেষ্টা করুন।",
    )
    r = report_service.create_child_report(db, user, req)
    return ChildReportOut(
        id=r.id,
        district=r.district,
        area=r.area,
        description=r.description,
        status=r.status,
        converted_case_id=r.converted_case_id,
        created_at=r.created_at,
    )


@router.get("/reports", response_model=list[ChildReportOut])
def list_reports(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return report_service.list_child_reports(db, user)


@router.post("/reports/{report_id}/assign", response_model=ChildReportOut)
def assign_report(
    report_id: uuid.UUID,
    req: ChildReportAssignRequest,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return report_service.assign_report(db, admin, report_id, req)


@router.post("/reports/{report_id}/close", response_model=ChildReportOut)
def close_report(
    report_id: uuid.UUID,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return report_service.close_report(db, admin, report_id)


@router.post("/reports/{report_id}/convert")
def convert_report(
    report_id: uuid.UUID,
    req: ChildReportConvertRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = report_service.convert_report_to_case(db, user, report_id, req)
    return privacy_service.serialize_case_for_viewer(db, case, user, log_identity_view=False)


@router.get("/admin/unclaimed-cases")
def unclaimed_cases(
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    cases = report_service.check_unclaimed_cases(db)
    return [
        privacy_service.serialize_case_for_viewer(db, c, admin, log_identity_view=False)
        for c in cases
    ]


@router.get("/notifications", response_model=list[NotificationOut])
def list_notifications(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return list(
        db.scalars(
            select(Notification)
            .where(Notification.user_id == user.id)
            .order_by(Notification.created_at.desc())
            .limit(50)
        ).all()
    )


@router.post("/notifications/{notification_id}/read", response_model=NotificationOut)
def mark_notification_read(
    notification_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    n = db.get(Notification, notification_id)
    if not n or n.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found")
    n.is_read = True
    db.commit()
    db.refresh(n)
    return n
