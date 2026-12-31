from fastapi import HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.chat.tools import ToolDef
from app.models.lookup import Barrier
from app.models.user import User
from app.services import case_service


class EmptyInput(BaseModel):
    pass


class CaseStatusInput(BaseModel):
    case_code: str = Field(description="The case code, e.g. SS-2026-0001")


class RequiredDocsInput(BaseModel):
    barrier: str = Field(
        default="cost",
        description="Barrier code such as cost, no_certificate, child_working, school_far, family_unwilling, other",
    )


def build_family_tools(db: Session, user: User) -> list[ToolDef]:
    def list_my_applications() -> list[dict]:
        cases = case_service.list_cases(db, user, mine=True)
        return [
            {
                "case_code": c.case_code,
                "status": c.status,
                "target_class": c.target_class,
                "district": c.district,
            }
            for c in cases
        ]

    def get_my_application_status(case_code: str) -> dict:
        try:
            case = case_service.get_case_by_code(
                db, case_code.strip().upper(), viewer=user, enforce_visibility=True
            )
        except HTTPException:
            return {"error": "Case not found"}
        if case.submitted_by_id != user.id:
            return {"error": "Case not found"}

        next_steps = {
            "submitted": "Waiting for admin verification.",
            "verified": "Verified and visible to supporters.",
            "accepted": "A supporter is approved; awaiting school admission proof.",
            "admitted": "Admitted to school; fee receipt and monthly attendance tracking active.",
            "fees_paid": "Fees paid; monthly attendance tracking active.",
            "completed": "Completed.",
            "rejected": "Application was rejected by admin.",
            "withdrawn": "Application was withdrawn.",
        }
        return {
            "case_code": case.case_code,
            "status": case.status,
            "next_step": next_steps.get(case.status, "Check case page."),
            "rejection_reason": case.status_note if case.status == "rejected" else None,
            "link": f"/cases/{case.case_code}",
        }

    def get_required_documents(barrier: str = "cost") -> dict:
        b = db.scalar(select(Barrier).where(Barrier.code == barrier.strip().lower()))
        if not b:
            b = db.scalar(select(Barrier).where(Barrier.code == "cost"))
        docs = [
            "Guardian phone number for verification",
            "District and upazila location",
        ]
        if b and b.code == "no_certificate":
            docs.append("No birth certificate needed now (a temporary ID is created automatically)")
        else:
            docs.append("Birth registration number (if available)")
        return {
            "barrier": b.code if b else barrier,
            "label_en": b.label_en if b else barrier,
            "label_bn": b.label_bn if b else barrier,
            "recommended_action": b.default_task_en if b else None,
            "documents": docs,
        }

    def start_application() -> dict:
        return {
            "url": "/dashboard?tab=apply",
            "note": "Please open the application form using this link. Do not type private child details in chat.",
        }

    return [
        ToolDef(
            name="list_my_applications",
            description="List only the current family user's own applications (case codes and status).",
            args_schema=EmptyInput,
            fn=list_my_applications,
        ),
        ToolDef(
            name="get_my_application_status",
            description="Get status, next step, and rejection reason for one of the current user's own applications.",
            args_schema=CaseStatusInput,
            fn=get_my_application_status,
        ),
        ToolDef(
            name="get_required_documents",
            description="Get the document checklist from the database for a barrier.",
            args_schema=RequiredDocsInput,
            fn=get_required_documents,
        ),
        ToolDef(
            name="start_application",
            description="Return a link that opens the application form. Chat never collects child details.",
            args_schema=EmptyInput,
            fn=start_application,
        ),
    ]
