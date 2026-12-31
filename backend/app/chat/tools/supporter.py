from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.chat.tools import ToolDef
from app.models.chat import ChatPendingAction
from app.models.user import User
from app.services import attendance_service, case_service


class EmptyInput(BaseModel):
    pass


class SearchVerifiedInput(BaseModel):
    district: str | None = Field(default=None, description="Optional district code, e.g. dhaka")
    barrier: str | None = Field(default=None, description="Optional barrier code, e.g. cost")
    max_cost: float | None = Field(default=None, description="Optional maximum total remaining cost")


class CaseCodeInput(BaseModel):
    case_code: str = Field(description="The case code, e.g. SS-2026-0001")


class PledgeItemInput(BaseModel):
    case_code: str = Field(description="The case code, e.g. SS-2026-0001")
    need_id: str = Field(description="UUID of the need item from get_case_needs")
    amount: float = Field(gt=0, description="Amount in BDT to pledge")


def build_supporter_tools(
    db: Session,
    user: User,
    pending_actions_out: list[dict],
    conversation_id=None,
) -> list[ToolDef]:
    def search_verified_cases(
        district: str | None = None,
        barrier: str | None = None,
        max_cost: float | None = None,
    ) -> list[dict]:
        cases = case_service.list_cases(
            db,
            user,
            district=district.strip().lower() if district else None,
            barrier=barrier.strip().lower() if barrier else None,
            status_filter="verified",
        )
        results = []
        for c in cases:
            if c.responsible_supporter_id is not None:
                continue
            total_remaining = sum(
                max(0.0, float(n.amount_required) - float(n.amount_pledged))
                for n in c.needs
            )
            if max_cost is not None and total_remaining > max_cost:
                continue
            results.append(
                {
                    "case_code": c.case_code,
                    "status": c.status,
                    "age": c.age,
                    "target_class": c.target_class,
                    "district": c.district,
                    "primary_barrier": c.primary_barrier,
                    "total_remaining": total_remaining,
                    "link": f"/cases/{c.case_code}",
                }
            )
        return results[:10]

    def get_case_needs(case_code: str) -> dict:
        try:
            case = case_service.get_case_by_code(
                db, case_code.strip().upper(), viewer=user, enforce_visibility=True
            )
        except HTTPException:
            return {"error": "Case not found"}

        return {
            "case_code": case.case_code,
            "status": case.status,
            "needs": [
                {
                    "need_id": str(n.id),
                    "need_type": n.need_type,
                    "frequency": n.frequency,
                    "amount_required": float(n.amount_required),
                    "amount_pledged": float(n.amount_pledged),
                    "remaining": max(0.0, float(n.amount_required) - float(n.amount_pledged)),
                }
                for n in case.needs
            ],
        }

    def list_my_requests() -> list[dict]:
        reqs = case_service.list_my_responsibility_requests(db, user)
        return [
            {
                "case_code": r.get("case_code"),
                "status": r.get("status"),
                "support_type": r.get("support_type"),
                "duration_months": r.get("duration_months"),
                "decision_reason": r.get("decision_reason"),
            }
            for r in reqs
        ]

    def list_my_children() -> list[dict]:
        cases = case_service.list_cases(db, user, mine=True)
        out = []
        for c in cases:
            att_rows = attendance_service.list_attendance(db, c.case_code)
            out.append(
                {
                    "case_code": c.case_code,
                    "status": c.status,
                    "attendance": [
                        {
                            "month": a["month"],
                            "percentage": round(
                                (a["days_present"] / a["days_open"]) * 100, 1
                            )
                            if a["days_open"] > 0
                            else 0.0,
                            "status": a["status"],
                        }
                        for a in att_rows
                    ],
                }
            )
        return out

    def pledge_item(case_code: str, need_id: str, amount: float) -> dict:
        code = case_code.strip().upper()
        try:
            case = case_service.get_case_by_code(
                db, code, viewer=user, enforce_visibility=True
            )
        except HTTPException:
            return {"error": "Case not found"}

        if case.status not in case_service.PUBLIC_VISIBLE_STATUSES:
            return {"error": "Cannot pledge on an unverified case."}

        need = next((n for n in case.needs if str(n.id) == need_id.strip()), None)
        if not need:
            return {"error": "Need item not found on this case."}

        remaining = max(0.0, float(need.amount_required) - float(need.amount_pledged))
        if amount <= 0 or amount > remaining:
            return {"error": f"Amount must be between 1 and {remaining}."}

        summary = (
            f"Pledge ৳{amount:,.0f} toward {need.need_type} on case {case.case_code}."
        )
        pending = ChatPendingAction(
            conversation_id=conversation_id,
            user_id=user.id,
            action_type="pledge_item",
            payload={
                "case_code": case.case_code,
                "need_id": str(need.id),
                "amount": float(amount),
            },
            summary=summary,
            status="pending",
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=5),
        )
        db.add(pending)
        db.flush()
        action_dict = {
            "id": str(pending.id),
            "action_type": pending.action_type,
            "summary": pending.summary,
            "status": pending.status,
            "expires_at": pending.expires_at.isoformat(),
        }
        pending_actions_out.append(action_dict)
        return {
            "pending_confirmation": True,
            "action_id": str(pending.id),
            "summary": summary,
            "message": "Ask the user to click Confirm on the confirmation card to complete this pledge.",
        }

    def request_responsibility(case_code: str) -> dict:
        code = case_code.strip().upper()
        return {
            "url": f"/cases/{code}",
            "note": "Open the case page to fill out the responsibility request form with consent and phone.",
        }

    return [
        ToolDef(
            name="search_verified_cases",
            description="Search anonymous verified cases waiting for support.",
            args_schema=SearchVerifiedInput,
            fn=search_verified_cases,
        ),
        ToolDef(
            name="get_case_needs",
            description="Get allow-listed item needs, amounts, and remaining balances for a verified case.",
            args_schema=CaseCodeInput,
            fn=get_case_needs,
        ),
        ToolDef(
            name="list_my_requests",
            description="List the current supporter's responsibility request statuses.",
            args_schema=EmptyInput,
            fn=list_my_requests,
        ),
        ToolDef(
            name="list_my_children",
            description="List approved cases for this supporter: status and attendance only (no private identity).",
            args_schema=EmptyInput,
            fn=list_my_children,
        ),
        ToolDef(
            name="pledge_item",
            description="Prepare a pending item pledge action that requires user confirmation button click.",
            args_schema=PledgeItemInput,
            fn=pledge_item,
        ),
        ToolDef(
            name="request_responsibility",
            description="Return a link to the existing responsibility request form (consent and phone are entered there).",
            args_schema=CaseCodeInput,
            fn=request_responsibility,
        ),
    ]
