import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class ChildCase(Base):
    __tablename__ = "cases"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    case_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    submitted_by_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True
    )
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="submitted", index=True
    )
    status_note: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Child identity & location
    child_name: Mapped[str] = mapped_column(String(160), nullable=False)
    nickname: Mapped[str | None] = mapped_column(String(80), nullable=True)
    age: Mapped[int] = mapped_column(Integer, nullable=False)
    gender: Mapped[str] = mapped_column(String(24), nullable=False)
    district: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    upazila: Mapped[str] = mapped_column(String(120), nullable=False)
    address: Mapped[str | None] = mapped_column(Text, nullable=True)
    guardian_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    guardian_phone: Mapped[str] = mapped_column(String(40), nullable=False)
    photo_path: Mapped[str | None] = mapped_column(String(500), nullable=True)

    # School & situation
    in_school: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    school_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    workplace_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    target_class: Mapped[str] = mapped_column(String(40), nullable=False)
    current_situation: Mapped[str | None] = mapped_column(Text, nullable=True)
    daily_work_type: Mapped[str | None] = mapped_column(String(160), nullable=True)
    daily_work_hours: Mapped[int | None] = mapped_column(Integer, nullable=True)
    family_situation: Mapped[str | None] = mapped_column(Text, nullable=True)
    reason_not_attending: Mapped[str | None] = mapped_column(Text, nullable=True)
    estimated_monthly_cost: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    story: Mapped[str | None] = mapped_column(Text, nullable=True)
    primary_barrier: Mapped[str] = mapped_column(String(64), nullable=False)
    barriers: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)

    # Birth registration & duplicate detection (F3)
    has_birth_certificate: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    birth_reg_hmac: Mapped[str | None] = mapped_column(String(128), nullable=True)
    birth_reg_last4: Mapped[str | None] = mapped_column(String(8), nullable=True)
    temp_id: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    possible_duplicate_of_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cases.id"), nullable=True
    )

    # Responsibility & School link (F5)
    responsible_supporter_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True, index=True
    )
    responsibility_status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="none"
    )  # none, requested, approved
    linked_school_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True, index=True
    )
    admission_confirmed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    fee_receipt_confirmed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    verified_by_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    unclaimed_alerted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    needs: Mapped[list["CaseNeed"]] = relationship(
        back_populates="case", cascade="all, delete-orphan"
    )
    status_events: Mapped[list["CaseStatusEvent"]] = relationship(
        back_populates="case", cascade="all, delete-orphan", order_by="CaseStatusEvent.created_at"
    )
    action_tasks: Mapped[list["ActionTask"]] = relationship(
        back_populates="case", cascade="all, delete-orphan"
    )

    __table_args__ = (
        CheckConstraint("age >= 3 AND age <= 18", name="ck_cases_age_range"),
        Index(
            "uq_cases_active_birth_reg_hmac",
            "birth_reg_hmac",
            unique=True,
            postgresql_where=text(
                "birth_reg_hmac IS NOT NULL AND status NOT IN ('rejected', 'withdrawn')"
            ),
        ),
    )


class CaseNeed(Base):
    __tablename__ = "case_needs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    case_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cases.id", ondelete="CASCADE"), nullable=False, index=True
    )
    need_type: Mapped[str] = mapped_column(String(64), nullable=False)
    description: Mapped[str | None] = mapped_column(String(255), nullable=True)
    frequency: Mapped[str] = mapped_column(
        String(24), nullable=False, default="one_time", server_default="one_time"
    )
    amount_required: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    amount_pledged: Mapped[Decimal] = mapped_column(
        Numeric(10, 2), nullable=False, default=Decimal("0.00")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )

    case: Mapped["ChildCase"] = relationship(back_populates="needs")

    __table_args__ = (
        CheckConstraint("amount_pledged >= 0", name="ck_case_needs_pledged_nonneg"),
    )


class ItemPledge(Base):
    __tablename__ = "item_pledges"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    case_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cases.id", ondelete="CASCADE"), nullable=False, index=True
    )
    need_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("case_needs.id", ondelete="CASCADE"), nullable=False
    )
    supporter_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True
    )
    amount: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="pledged")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )

    __table_args__ = (CheckConstraint("amount > 0", name="ck_item_pledges_amount_pos"),)


class ResponsibilityRequest(Base):
    __tablename__ = "responsibility_requests"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    case_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cases.id", ondelete="CASCADE"), nullable=False, index=True
    )
    supporter_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True
    )
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="pending"
    )  # pending, approved, rejected, cancelled
    full_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    occupation_or_org: Mapped[str | None] = mapped_column(String(200), nullable=True)
    support_type: Mapped[str] = mapped_column(
        String(32), nullable=False, default="full", server_default="full"
    )  # full, selected_needs
    selected_need_ids: Mapped[list[str]] = mapped_column(
        JSONB, nullable=False, default=list, server_default="[]"
    )
    duration_months: Mapped[int] = mapped_column(
        Integer, nullable=False, default=12, server_default="12"
    )
    monthly_cost: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    total_cost: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    offered_monthly_amount: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    offered_one_time_amount: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    offered_amount: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    proposed_monthly_amount: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    proposed_one_time_amount: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    proposed_amount: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    proposal_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    approved_monthly_amount: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    approved_one_time_amount: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    approved_amount: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    privacy_consent: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    decision_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_by_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc), server_default=text("now()")
    )

    __table_args__ = (
        Index(
            "uq_resp_req_one_pending_per_supporter_case",
            "case_id",
            "supporter_id",
            unique=True,
            postgresql_where=text("status = 'pending'"),
        ),
    )


class CaseStatusEvent(Base):
    __tablename__ = "case_status_events"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    case_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cases.id", ondelete="CASCADE"), nullable=False, index=True
    )
    from_status: Mapped[str | None] = mapped_column(String(32), nullable=True)
    to_status: Mapped[str] = mapped_column(String(32), nullable=False)
    actor_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    actor_role: Mapped[str] = mapped_column(String(32), nullable=False)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )

    case: Mapped["ChildCase"] = relationship(back_populates="status_events")


class IdentityAuditLog(Base):
    __tablename__ = "identity_audit_logs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    viewer_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True
    )
    viewer_role: Mapped[str] = mapped_column(String(32), nullable=False)
    case_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cases.id", ondelete="CASCADE"), nullable=False, index=True
    )
    viewed_fields: Mapped[str] = mapped_column(String(255), nullable=False)
    viewed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )


class ActionTask(Base):
    __tablename__ = "action_tasks"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    case_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cases.id", ondelete="CASCADE"), nullable=False, index=True
    )
    barrier_code: Mapped[str] = mapped_column(String(64), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    assignee_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="pending"
    )  # pending, in_progress, completed
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    case: Mapped["ChildCase"] = relationship(back_populates="action_tasks")


class FoodPledge(Base):
    __tablename__ = "food_pledges"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    case_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cases.id", ondelete="CASCADE"), nullable=False, index=True
    )
    supporter_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True
    )
    items_description: Mapped[str] = mapped_column(Text, nullable=False)
    months_count: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="active"
    )  # active, completed (never auto-stopped on low attendance)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )

    deliveries: Mapped[list["FoodDelivery"]] = relationship(
        back_populates="pledge", cascade="all, delete-orphan", order_by="FoodDelivery.month_number"
    )

    __table_args__ = (
        CheckConstraint("months_count >= 1 AND months_count <= 24", name="ck_food_months"),
        Index(
            "uq_food_pledges_one_active_per_case",
            "case_id",
            unique=True,
            postgresql_where=text("status = 'active'"),
        ),
    )


class FoodDelivery(Base):
    __tablename__ = "food_deliveries"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    pledge_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("food_pledges.id", ondelete="CASCADE"), nullable=False, index=True
    )
    month_number: Mapped[int] = mapped_column(Integer, nullable=False)
    month_label: Mapped[str] = mapped_column(String(32), nullable=False)
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="pending"
    )  # pending, delivered
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)

    pledge: Mapped["FoodPledge"] = relationship(back_populates="deliveries")


class CaseTransfer(Base):
    __tablename__ = "case_transfers"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    case_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cases.id", ondelete="CASCADE"), nullable=False, index=True
    )
    requested_by_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    from_district: Mapped[str] = mapped_column(String(64), nullable=False)
    to_district: Mapped[str] = mapped_column(String(64), nullable=False)
    from_school_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    to_school_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    from_supporter_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    to_supporter_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    expected_date: Mapped[str | None] = mapped_column(String(20), nullable=True)
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="pending"
    )  # pending, approved, rejected
    approved_by_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )

    __table_args__ = (
        Index(
            "uq_case_transfers_one_pending_per_case",
            "case_id",
            unique=True,
            postgresql_where=text("status = 'pending'"),
        ),
    )


class AttendanceRecord(Base):
    __tablename__ = "attendance_records"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    case_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cases.id", ondelete="CASCADE"), nullable=False, index=True
    )
    school_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    submitted_by_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    month: Mapped[str] = mapped_column(String(7), nullable=False)  # YYYY-MM
    days_open: Mapped[int] = mapped_column(Integer, nullable=False)
    days_present: Mapped[int] = mapped_column(Integer, nullable=False)
    percentage: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    alert_triggered: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    proof_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="pending", server_default="approved"
    )  # pending, approved, rejected
    decision_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_by_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )

    __table_args__ = (
        CheckConstraint("days_open > 0", name="ck_attendance_days_open_pos"),
        CheckConstraint("days_present >= 0", name="ck_attendance_days_present_nonneg"),
        CheckConstraint("days_present <= days_open", name="ck_attendance_present_le_open"),
        UniqueConstraint("case_id", "month", name="uq_attendance_case_month"),
    )


class CaseConfirmation(Base):
    __tablename__ = "case_confirmations"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    case_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cases.id", ondelete="CASCADE"), nullable=False, index=True
    )
    supporter_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True
    )
    confirmation_type: Mapped[str] = mapped_column(
        String(32), nullable=False
    )  # admission, fee_receipt
    school_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    proof_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="pending"
    )  # pending, approved, rejected
    decision_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_by_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )


class CaseQuestion(Base):
    __tablename__ = "case_questions"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    case_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cases.id", ondelete="CASCADE"), nullable=False, index=True
    )
    supporter_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True
    )
    message: Mapped[str] = mapped_column(Text, nullable=False)
    admin_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    admin_reply: Mapped[str | None] = mapped_column(Text, nullable=True)
    replied_by_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    replied_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc), server_default=text("now()")
    )
