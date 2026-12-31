import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal
from pydantic import BaseModel, Field


CaseStatus = Literal[
    "submitted",
    "verified",
    "accepted",
    "admitted",
    "fees_paid",
    "completed",
    "rejected",
    "withdrawn",
]


class CaseNeedCreate(BaseModel):
    need_type: str = Field(min_length=1, max_length=64)
    description: str | None = Field(default=None, max_length=255)
    frequency: Literal["one_time", "monthly"] | None = None
    amount_required: Decimal | None = Field(default=None, gt=0, max_digits=10, decimal_places=2)


class CaseNeedOut(BaseModel):
    id: uuid.UUID
    need_type: str
    description: str | None = None
    frequency: str = "one_time"
    amount_required: Decimal | None = None
    amount_pledged: Decimal

    model_config = {"from_attributes": True}


class StatusEventOut(BaseModel):
    id: uuid.UUID
    from_status: str | None = None
    to_status: str
    actor_role: str
    note: str | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class ActionTaskOut(BaseModel):
    id: uuid.UUID
    case_id: uuid.UUID
    barrier_code: str
    title: str
    assignee_id: uuid.UUID | None = None
    status: Literal["pending", "in_progress", "completed"]
    note: str | None = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class CaseCreateRequest(BaseModel):
    child_name: str = Field(min_length=2, max_length=160)
    nickname: str | None = Field(default=None, max_length=80)
    age: int = Field(ge=3, le=18)
    gender: Literal["boy", "girl", "other"]
    district: str = Field(min_length=1, max_length=64)
    upazila: str = Field(min_length=1, max_length=120)
    address: str | None = Field(default=None, max_length=500)
    guardian_name: str | None = Field(default=None, max_length=160)
    guardian_phone: str = Field(min_length=6, max_length=40)
    in_school: bool = False
    school_name: str | None = Field(default=None, max_length=200)
    workplace_name: str | None = Field(default=None, max_length=200)
    target_class: str = Field(min_length=1, max_length=40)
    current_situation: str | None = Field(default=None, max_length=1000)
    daily_work_type: str | None = Field(default=None, max_length=160)
    daily_work_hours: int | None = Field(default=None, ge=0, le=18)
    family_situation: str | None = Field(default=None, max_length=1000)
    reason_not_attending: str | None = Field(default=None, max_length=1000)
    estimated_monthly_cost: Decimal | None = Field(default=None, ge=0, max_digits=10, decimal_places=2)
    story: str | None = Field(default=None, max_length=2000)
    primary_barrier: str = Field(min_length=1, max_length=64)
    barriers: list[str] = Field(default_factory=list)
    has_birth_certificate: bool = False
    birth_reg_number: str | None = Field(default=None, max_length=64)
    needs: list[CaseNeedCreate] = Field(default_factory=list)


class CaseUpdateRequest(BaseModel):
    child_name: str | None = Field(default=None, min_length=2, max_length=160)
    nickname: str | None = Field(default=None, max_length=80)
    age: int | None = Field(default=None, ge=3, le=18)
    district: str | None = Field(default=None, min_length=1, max_length=64)
    upazila: str | None = Field(default=None, min_length=1, max_length=120)
    address: str | None = Field(default=None, max_length=500)
    guardian_name: str | None = Field(default=None, max_length=160)
    guardian_phone: str | None = Field(default=None, min_length=6, max_length=40)
    in_school: bool | None = None
    school_name: str | None = Field(default=None, max_length=200)
    workplace_name: str | None = Field(default=None, max_length=200)
    target_class: str | None = Field(default=None, min_length=1, max_length=40)
    current_situation: str | None = Field(default=None, max_length=1000)
    daily_work_type: str | None = Field(default=None, max_length=160)
    daily_work_hours: int | None = Field(default=None, ge=0, le=18)
    family_situation: str | None = Field(default=None, max_length=1000)
    reason_not_attending: str | None = Field(default=None, max_length=1000)
    estimated_monthly_cost: Decimal | None = Field(default=None, ge=0, max_digits=10, decimal_places=2)
    story: str | None = Field(default=None, max_length=2000)
    primary_barrier: str | None = None
    barriers: list[str] | None = None


# --- Privacy-tier response schemas (F7) ---

class CasePublicOut(BaseModel):
    """Public / unverified supporter: case code, age, class, district, needs."""
    visibility_level: Literal["public"] = "public"
    id: uuid.UUID
    case_code: str
    status: CaseStatus
    age: int
    gender: str
    target_class: str
    district: str
    primary_barrier: str
    barriers: list[str]
    needs: list[CaseNeedOut] = []
    created_at: datetime


class CaseVerifiedSupporterOut(CasePublicOut):
    """Verified supporter before approval: above + nickname/area (upazila), barrier, story, timeline."""
    visibility_level: Literal["verified_supporter"] = "verified_supporter"  # type: ignore[assignment]
    nickname: str | None = None
    upazila: str
    current_situation: str | None = None
    daily_work_type: str | None = None
    daily_work_hours: int | None = None
    family_situation: str | None = None
    reason_not_attending: str | None = None
    estimated_monthly_cost: Decimal | None = None
    verified_by_label: str | None = None
    verified_at: datetime | None = None
    story: str | None = None
    has_birth_certificate: bool
    temp_id: str | None = None
    responsibility_status: str
    status_events: list[StatusEventOut] = []
    action_tasks: list[ActionTaskOut] = []


class CaseSchoolOut(BaseModel):
    """School linked to the case: name, class, birth number check, attendance."""
    visibility_level: Literal["linked_school"] = "linked_school"
    id: uuid.UUID
    case_code: str
    status: CaseStatus
    child_name: str
    age: int
    gender: str
    target_class: str
    district: str
    upazila: str
    school_name: str | None = None
    linked_school_id: uuid.UUID | None = None
    has_birth_certificate: bool
    birth_reg_last4: str | None = None
    temp_id: str | None = None
    admission_confirmed: bool
    fee_receipt_confirmed: bool
    primary_barrier: str
    barriers: list[str]
    needs: list[CaseNeedOut] = []
    status_events: list[StatusEventOut] = []
    action_tasks: list[ActionTaskOut] = []
    created_at: datetime


class CaseApprovedOut(CaseVerifiedSupporterOut):
    """Approved responsible supporter / submitter / admin: full identity."""
    visibility_level: Literal["approved_identity"] = "approved_identity"  # type: ignore[assignment]
    child_name: str
    photo_url: str | None = None
    address: str | None = None
    guardian_name: str | None = None
    guardian_phone: str
    school_name: str | None = None
    workplace_name: str | None = None
    linked_school_id: uuid.UUID | None = None
    responsible_supporter_id: uuid.UUID | None = None
    admission_confirmed: bool
    fee_receipt_confirmed: bool
    birth_reg_last4: str | None = None
    possible_duplicate_of_id: uuid.UUID | None = None
    status_note: str | None = None


class VerifyCaseRequest(BaseModel):
    decision: Literal["verify", "reject"]
    note: str = Field(min_length=2, max_length=500)
    story_pii_checked: bool = True
    sanitized_story: str | None = Field(default=None, max_length=2000)
    edited_needs: list[CaseNeedCreate] | None = None


class ResponsibilityRequestCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    phone: str = Field(min_length=6, max_length=40)
    occupation_or_org: str = Field(min_length=2, max_length=200)
    support_type: Literal["full", "selected_needs"] = "full"
    selected_need_ids: list[str] = Field(default_factory=list)
    duration_months: int = Field(ge=1, le=36, default=12)
    offered_monthly_amount: int | None = Field(default=None, ge=1, le=100_000)
    offered_one_time_amount: int | None = Field(default=None, ge=1, le=100_000)
    note: str | None = Field(default=None, max_length=500)
    privacy_consent: bool


class ResponsibilityReviewRequest(BaseModel):
    decision: Literal["approve", "propose", "reject"]
    linked_school_id: uuid.UUID | None = None
    proposed_monthly_amount: int | None = Field(default=None, ge=1, le=100_000)
    proposed_one_time_amount: int | None = Field(default=None, ge=1, le=100_000)
    note: str | None = Field(default=None, max_length=500)


class ResponsibilityRespondRequest(BaseModel):
    decision: Literal["accept", "decline"]
    note: str | None = Field(default=None, max_length=500)


class ResponsibilityRequestOut(BaseModel):
    id: uuid.UUID
    case_id: uuid.UUID
    case_code: str | None = None
    supporter_id: uuid.UUID
    supporter_name: str | None = None
    status: str
    full_name: str | None = None
    phone: str | None = None
    occupation_or_org: str | None = None
    support_type: str = "full"
    selected_need_ids: list[str] = []
    duration_months: int = 12
    monthly_cost: Decimal | None = None
    total_cost: Decimal | None = None
    offered_monthly_amount: Decimal | None = None
    offered_one_time_amount: Decimal | None = None
    offered_amount: Decimal | None = None
    proposed_monthly_amount: Decimal | None = None
    proposed_one_time_amount: Decimal | None = None
    proposed_amount: Decimal | None = None
    proposal_note: str | None = None
    approved_monthly_amount: Decimal | None = None
    approved_one_time_amount: Decimal | None = None
    approved_amount: Decimal | None = None
    privacy_consent: bool = False
    note: str | None = None
    decision_reason: str | None = None
    reviewed_at: datetime | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class ApprovedResponsibilitySummaryOut(BaseModel):
    supporter_name: str | None = None
    duration_months: int = 12
    offered_monthly_amount: Decimal | None = None
    offered_one_time_amount: Decimal | None = None
    offered_amount: Decimal | None = None
    approved_monthly_amount: Decimal | None = None
    approved_one_time_amount: Decimal | None = None
    approved_amount: Decimal | None = None


class CaseQuestionCreate(BaseModel):
    message: str = Field(min_length=3, max_length=1000)


class CaseQuestionReply(BaseModel):
    reply: str = Field(min_length=2, max_length=1000)


class CaseQuestionOut(BaseModel):
    id: uuid.UUID
    case_id: uuid.UUID
    case_code: str | None = None
    supporter_id: uuid.UUID
    supporter_name: str | None = None
    message: str
    admin_seen_at: datetime | None = None
    admin_reply: str | None = None
    replied_at: datetime | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class SchoolConfirmRequest(BaseModel):
    action: Literal["confirm_admission", "confirm_fees", "complete"]
    school_name: str | None = Field(default=None, max_length=200)
    note: str | None = Field(default=None, max_length=500)


class IdentityAuditLogOut(BaseModel):
    id: uuid.UUID
    viewer_id: uuid.UUID
    viewer_name: str | None = None
    viewer_role: str
    case_id: uuid.UUID
    case_code: str | None = None
    viewed_fields: str
    viewed_at: datetime

    model_config = {"from_attributes": True}
