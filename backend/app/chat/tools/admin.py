from datetime import datetime, timezone

from fastapi import HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.chat.tools import ToolDef
from app.models.case import AttendanceRecord, ChildCase
from app.models.user import User
from app.services import attendance_service, case_service


class EmptyInput(BaseModel):
    pass


class LimitInput(BaseModel):
    limit: int = Field(default=10, ge=1, le=50)


class CaseCodeInput(BaseModel):
    case_code: str = Field(description="The case code, e.g. SS-2026-0001")


class ThresholdInput(BaseModel):
    threshold: int = Field(default=75, ge=1, le=100)


def build_admin_tools(db: Session, user: User) -> list[ToolDef]:
    def get_pending_counts() -> dict:
        cases_q = case_service.list_verification_queue(db, user)
        reqs_q = case_service.list_responsibility_requests(db, status_filter="pending")
        confs_q = case_service.list_pending_confirmations_admin(db)
        atts_q = attendance_service.list_pending_attendance_admin(db)
        transfers_q = [
            t for t in attendance_service.list_all_transfers_admin(db) if t.get("status") == "pending"
        ]
        return {
            "case_verification": len(cases_q),
            "responsibility_requests": len(reqs_q),
            "admission_and_fee_proofs": len(confs_q),
            "attendance_submissions": len(atts_q),
            "transfers": len(transfers_q),
            "admin_url": "/admin",
        }

    def list_pending_cases(limit: int = 10) -> list[dict]:
        now = datetime.now(timezone.utc)
        cases_q = case_service.list_verification_queue(db, user)[:limit]
        out = []
        for c in cases_q:
            created = c.created_at
            if created.tzinfo is None:
                created = created.replace(tzinfo=timezone.utc)
            age_days = max(0, (now - created).days)
            out.append(
                {
                    "case_code": c.case_code,
                    "age_days": age_days,
                    "district": c.district,
                    "target_class": c.target_class,
                }
            )
        return out

    def get_case_summary(case_code: str) -> dict:
        try:
            case = case_service.get_case_by_code(
                db, case_code.strip().upper(), viewer=user, enforce_visibility=True
            )
        except HTTPException:
            return {"error": "Case not found"}

        missing = []
        if not case.story:
            missing.append("story")
        if not case.current_situation:
            missing.append("current_situation")
        if not case.family_situation:
            missing.append("family_situation")
        if not case.needs:
            missing.append("needs")
        return {
            "case_code": case.case_code,
            "status": case.status,
            "age": case.age,
            "target_class": case.target_class,
            "district": case.district,
            "primary_barrier": case.primary_barrier,
            "missing_fields": missing,
            "admin_url": "/admin",
        }

    def list_pending_requests(limit: int = 10) -> list[dict]:
        reqs = case_service.list_responsibility_requests(db, status_filter="pending")[:limit]
        return [
            {
                "case_code": r.get("case_code"),
                "support_type": r.get("support_type"),
                "duration_months": r.get("duration_months"),
            }
            for r in reqs
        ]

    def list_low_attendance(threshold: int = 75) -> list[dict]:
        rows = db.execute(
            select(AttendanceRecord, ChildCase.case_code)
            .join(ChildCase, ChildCase.id == AttendanceRecord.case_id)
            .where(AttendanceRecord.status == "approved")
            .order_by(AttendanceRecord.month.desc())
        ).all()
        out = []
        for rec, code in rows:
            if rec.days_open <= 0:
                continue
            pct = round((rec.days_present / rec.days_open) * 100, 1)
            if pct < threshold:
                out.append({"case_code": code, "month": rec.month, "percentage": pct})
        return out[:20]

    return [
        ToolDef(
            name="get_pending_counts",
            description="Get pending counts for each admin queue.",
            args_schema=EmptyInput,
            fn=get_pending_counts,
        ),
        ToolDef(
            name="list_pending_cases",
            description="List submitted cases waiting for verification (case codes and age in days).",
            args_schema=LimitInput,
            fn=list_pending_cases,
        ),
        ToolDef(
            name="get_case_summary",
            description="Get non-identifying summary and missing fields for a case.",
            args_schema=CaseCodeInput,
            fn=get_case_summary,
        ),
        ToolDef(
            name="list_pending_requests",
            description="List pending responsibility requests (case code, support type, months).",
            args_schema=LimitInput,
            fn=list_pending_requests,
        ),
        ToolDef(
            name="list_low_attendance",
            description="List approved attendance records below the given percentage threshold.",
            args_schema=ThresholdInput,
            fn=list_low_attendance,
        ),
    ]
