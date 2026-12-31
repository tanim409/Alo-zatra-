from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.chat.tools import ToolDef
from app.models.lookup import Barrier, NeedType


class ExplainProcessInput(BaseModel):
    topic: str = Field(
        description="Topic to explain, e.g. 'apply', 'verification', 'responsibility', 'pledge', 'attendance', 'privacy'."
    )


def build_common_tools(db: Session) -> list[ToolDef]:
    def explain_process(topic: str) -> dict:
        key = topic.strip().lower()
        need_count = len(list(db.scalars(select(NeedType)).all()))
        barrier_count = len(list(db.scalars(select(Barrier)).all()))

        guides = {
            "apply": (
                "Families or helpers submit an application in 4 steps from the Dashboard (/dashboard?tab=apply). "
                "New applications start as Unverified until an admin checks them."
            ),
            "verification": (
                "Admins review submitted applications and confirm the story has no identifying details "
                "before publishing them to verified supporters."
            ),
            "responsibility": (
                "Verified supporters can request full responsibility on a case page. "
                "Admin approval is required before private details become visible."
            ),
            "pledge": (
                "Supporters can pledge toward specific item needs (books, uniform, tuition) or monthly food support. "
                "Pledges record commitments only; no real money is processed."
            ),
            "attendance": (
                "Approved responsible supporters submit school admission proof, fee receipts, and monthly attendance with proof. "
                "Admins review each submission; approved attendance below 75% triggers a follow-up alert."
            ),
            "privacy": (
                "Child name, photo, address, phone, and birth registration number are hidden until admin approves responsibility, "
                "and every identity view is audit-logged."
            ),
        }
        matched = next((v for k, v in guides.items() if k in key), None)
        if not matched:
            matched = (
                "ShikkhaSetu connects out-of-school children with verified supporters in 5 stages: "
                "Apply -> Admin Verification -> Supporter Responsibility -> Admission & Fees -> Monthly Attendance."
            )
        return {
            "topic": topic,
            "explanation": matched,
            "catalog_counts": {"need_types": need_count, "barriers": barrier_count},
        }

    return [
        ToolDef(
            name="explain_process",
            description="Explain how a ShikkhaSetu process works using approved database information.",
            args_schema=ExplainProcessInput,
            fn=explain_process,
        )
    ]
