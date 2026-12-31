from sqlalchemy.orm import Session

from app.chat.tools.admin import build_admin_tools
from app.chat.tools.common import build_common_tools
from app.chat.tools.family import build_family_tools
from app.chat.tools.supporter import build_supporter_tools
from app.models.user import User


def get_tools_for_role(
    db: Session,
    user: User,
    pending_actions_out: list[dict],
    conversation_id=None,
) -> list:
    tools = list(build_common_tools(db))
    if user.role == "family":
        tools.extend(build_family_tools(db, user))
    elif user.role == "supporter":
        tools.extend(build_supporter_tools(db, user, pending_actions_out, conversation_id=conversation_id))
    elif user.role == "admin":
        tools.extend(build_admin_tools(db, user))
    return tools
