import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal
from pydantic import BaseModel, Field


class ActionTaskUpdateRequest(BaseModel):
    status: Literal["pending", "in_progress", "completed"]
    note: str | None = Field(default=None, max_length=500)


class FoodPledgeCreateRequest(BaseModel):
    items_description: str = Field(min_length=3, max_length=500)
    months_count: int = Field(ge=1, le=24)


class FoodDeliveryOut(BaseModel):
    id: uuid.UUID
    month_number: int
    month_label: str
    status: str
    delivered_at: datetime | None = None
    note: str | None = None

    model_config = {"from_attributes": True}


class FoodPledgeOut(BaseModel):
    id: uuid.UUID
    case_id: uuid.UUID
    supporter_id: uuid.UUID
    items_description: str
    months_count: int
    status: str
    created_at: datetime
    deliveries: list[FoodDeliveryOut] = []

    model_config = {"from_attributes": True}


class FoodDeliveryUpdateRequest(BaseModel):
    status: Literal["pending", "delivered"]
    note: str | None = Field(default=None, max_length=500)


class TransferCreateRequest(BaseModel):
    to_district: str = Field(min_length=1, max_length=64)
    to_school_id: uuid.UUID | None = None
    to_supporter_id: uuid.UUID | None = None
    reason: str = Field(min_length=3, max_length=500)
    expected_date: str | None = Field(default=None, max_length=20)


class TransferReviewRequest(BaseModel):
    decision: Literal["approve", "reject"]


class TransferOut(BaseModel):
    id: uuid.UUID
    case_id: uuid.UUID
    case_code: str | None = None
    requested_by_id: uuid.UUID
    requested_by_name: str | None = None
    from_district: str
    to_district: str
    from_school_id: uuid.UUID | None = None
    to_school_id: uuid.UUID | None = None
    from_supporter_id: uuid.UUID | None = None
    to_supporter_id: uuid.UUID | None = None
    reason: str
    expected_date: str | None = None
    status: str
    approved_at: datetime | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class AttendanceCreateRequest(BaseModel):
    month: str = Field(pattern=r"^\d{4}-\d{2}$")
    days_open: int = Field(gt=0, le=31)
    days_present: int = Field(ge=0, le=31)


class AttendanceOut(BaseModel):
    id: uuid.UUID
    case_id: uuid.UUID
    case_code: str | None = None
    school_id: uuid.UUID | None = None
    submitted_by_id: uuid.UUID | None = None
    month: str
    days_open: int
    days_present: int
    percentage: Decimal
    alert_triggered: bool
    proof_url: str | None = None
    status: str = "approved"
    decision_note: str | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class AttendanceReviewRequest(BaseModel):
    decision: Literal["approve", "reject"]
    note: str | None = Field(default=None, max_length=500)


class CaseConfirmationOut(BaseModel):
    id: uuid.UUID
    case_id: uuid.UUID
    case_code: str | None = None
    supporter_id: uuid.UUID
    supporter_name: str | None = None
    confirmation_type: str
    school_name: str | None = None
    proof_url: str | None = None
    note: str | None = None
    status: str
    decision_note: str | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class ConfirmationReviewRequest(BaseModel):
    decision: Literal["approve", "reject"]
    note: str | None = Field(default=None, max_length=500)


class ItemPledgeCreateRequest(BaseModel):
    need_id: uuid.UUID
    amount: int = Field(ge=1, le=10_000_000)
    months: int | None = Field(default=None, ge=1, le=24)
    note: str | None = Field(default=None, max_length=500)


class ItemPledgeOut(BaseModel):
    id: uuid.UUID
    case_id: uuid.UUID
    need_id: uuid.UUID
    supporter_id: uuid.UUID
    amount: Decimal
    note: str | None = None
    status: str
    created_at: datetime

    model_config = {"from_attributes": True}


class ChildReportCreateRequest(BaseModel):
    district: str = Field(min_length=1, max_length=64)
    area: str = Field(min_length=2, max_length=200)
    description: str = Field(min_length=5, max_length=2000)


class ChildReportOut(BaseModel):
    id: uuid.UUID
    district: str
    area: str | None = None  # Hidden unless verified org or admin!
    description: str
    status: str
    reporter_name: str | None = None
    assigned_to_id: uuid.UUID | None = None
    assigned_to_name: str | None = None
    converted_case_id: uuid.UUID | None = None
    converted_case_code: str | None = None
    created_at: datetime


class ChildReportAssignRequest(BaseModel):
    assigned_to_id: uuid.UUID | None = None


class ChildReportConvertRequest(BaseModel):
    child_name: str = Field(min_length=2, max_length=160)
    age: int = Field(ge=3, le=18)
    gender: Literal["boy", "girl", "other"]
    upazila: str = Field(min_length=1, max_length=120)
    guardian_phone: str = Field(min_length=6, max_length=40)
    target_class: str = Field(min_length=1, max_length=40)
    primary_barrier: str = Field(min_length=1, max_length=64)


class NotificationOut(BaseModel):
    id: uuid.UUID
    case_id: uuid.UUID | None = None
    title: str
    message: str
    is_read: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class PublicStatsOut(BaseModel):
    verified_count: int
    waiting_count: int
    admitted_count: int


class DistrictOut(BaseModel):
    code: str
    name_en: str
    name_bn: str

    model_config = {"from_attributes": True}


class BarrierOut(BaseModel):
    code: str
    label_en: str
    label_bn: str
    default_task_en: str
    default_task_bn: str

    model_config = {"from_attributes": True}


class NeedTypeOut(BaseModel):
    code: str
    label_en: str
    label_bn: str
    default_amount: Decimal = Decimal("1000.00")
    default_frequency: str = "one_time"

    model_config = {"from_attributes": True}


class LookupsOut(BaseModel):
    districts: list[DistrictOut]
    barriers: list[BarrierOut]
    need_types: list[NeedTypeOut]
