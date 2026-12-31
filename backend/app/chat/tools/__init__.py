from dataclasses import dataclass
from typing import Any, Callable

from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.models.user import User


@dataclass
class ToolDef:
    name: str
    description: str
    args_schema: type[BaseModel]
    fn: Callable[..., Any]

    def to_groq_tool(self) -> dict:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": self.description,
                "parameters": self.args_schema.model_json_schema(),
            },
        }

    def invoke(self, args: dict | None = None) -> Any:
        validated = self.args_schema(**(args or {}))
        return self.fn(**validated.model_dump())


def get_tools_for_role(
    db: Session,
    user: User,
    pending_actions_out: list[dict],
    conversation_id=None,
) -> list[ToolDef]:
    from app.chat.tools.admin import build_admin_tools
    from app.chat.tools.common import build_common_tools
    from app.chat.tools.family import build_family_tools
    from app.chat.tools.supporter import build_supporter_tools

    tools = list(build_common_tools(db))
    if user.role == "family":
        tools.extend(build_family_tools(db, user))
    elif user.role == "supporter":
        tools.extend(
            build_supporter_tools(
                db, user, pending_actions_out, conversation_id=conversation_id
            )
        )
    elif user.role == "admin":
        tools.extend(build_admin_tools(db, user))
    return tools
