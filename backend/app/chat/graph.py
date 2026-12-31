import concurrent.futures
import json
from typing import Annotated, Any, TypedDict

from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage, ToolMessage
from langchain_groq import ChatGroq
from langgraph.graph import END, StateGraph
from langgraph.graph.message import add_messages
from sqlalchemy.orm import Session

from app.chat.guardrails import (
    AGENT_TIMEOUT_SECONDS,
    MAX_TOOL_CALLS_PER_MESSAGE,
    detect_reply_language,
    is_tool_allowed,
    sanitize_output,
)
from app.chat.prompts import build_system_prompt
from app.chat.tools import get_tools_for_role
from app.core.config import get_settings
from app.models.chat import ChatToolLog
from app.models.user import User


class AgentState(TypedDict):
    messages: Annotated[list[BaseMessage], add_messages]
    tool_calls_used: int


def get_llm():
    settings = get_settings()
    if not settings.LLM_API_KEY.strip():
        raise RuntimeError("LLM_API_KEY is not configured")
    return ChatGroq(
        model=settings.LLM_MODEL,
        api_key=settings.LLM_API_KEY,
        temperature=0.1,
        timeout=AGENT_TIMEOUT_SECONDS,
    )


def run_chat_turn(
    db: Session,
    user: User,
    conversation_id,
    history: list[tuple[str, str]],
    user_text: str,
    lang: str = "bn",
    llm_override: Any = None,
) -> dict:
    pending_actions: list[dict] = []
    tools = get_tools_for_role(
        db,
        user,
        pending_actions_out=pending_actions,
        conversation_id=conversation_id,
    )
    tool_map = {t.name: t for t in tools}

    try:
        llm = llm_override if llm_override is not None else get_llm()
        bound_llm = llm.bind_tools(tools) if hasattr(llm, "bind_tools") else llm
    except Exception:
        return {
            "reply": (
                "The assistant is temporarily unavailable. You can still use the Dashboard and all ShikkhaSetu pages."
            ),
            "pending_actions": [],
            "blocked": False,
        }

    def agent_node(state: AgentState) -> dict:
        resp = bound_llm.invoke(state["messages"])
        return {"messages": [resp]}

    def tools_node(state: AgentState) -> dict:
        last_msg = state["messages"][-1]
        tool_calls = getattr(last_msg, "tool_calls", None) or []
        used = state.get("tool_calls_used", 0)
        outputs: list[ToolMessage] = []

        for tc in tool_calls:
            name = tc.get("name", "")
            args = tc.get("args") or {}
            call_id = tc.get("id") or name

            if used >= MAX_TOOL_CALLS_PER_MESSAGE:
                db.add(
                    ChatToolLog(
                        conversation_id=conversation_id,
                        user_id=user.id,
                        role=user.role,
                        tool_name=name,
                        arguments=args,
                        allowed=False,
                        result_summary="Tool call limit exceeded",
                    )
                )
                outputs.append(
                    ToolMessage(
                        content="<data>{\"error\": \"Tool call limit reached for this message.\"}</data>",
                        tool_call_id=call_id,
                    )
                )
                continue

            if not is_tool_allowed(user.role, name) or name not in tool_map:
                db.add(
                    ChatToolLog(
                        conversation_id=conversation_id,
                        user_id=user.id,
                        role=user.role,
                        tool_name=name,
                        arguments=args,
                        allowed=False,
                        result_summary="Tool not allowed for role",
                    )
                )
                outputs.append(
                    ToolMessage(
                        content="<data>{\"error\": \"Tool not permitted for your role.\"}</data>",
                        tool_call_id=call_id,
                    )
                )
                continue

            used += 1
            try:
                res = tool_map[name].invoke(args)
                serialized = json.dumps(res, default=str, ensure_ascii=False)
                db.add(
                    ChatToolLog(
                        conversation_id=conversation_id,
                        user_id=user.id,
                        role=user.role,
                        tool_name=name,
                        arguments=args,
                        allowed=True,
                        result_summary=serialized[:500],
                    )
                )
                outputs.append(
                    ToolMessage(
                        content=f"<data>{serialized}</data>",
                        tool_call_id=call_id,
                    )
                )
            except Exception as exc:
                db.add(
                    ChatToolLog(
                        conversation_id=conversation_id,
                        user_id=user.id,
                        role=user.role,
                        tool_name=name,
                        arguments=args,
                        allowed=True,
                        result_summary=f"error: {str(exc)[:200]}",
                    )
                )
                outputs.append(
                    ToolMessage(
                        content=f"<data>{{\"error\": \"Tool validation or execution failed.\"}}</data>",
                        tool_call_id=call_id,
                    )
                )

        return {"messages": outputs, "tool_calls_used": used}

    def should_continue(state: AgentState) -> str:
        last = state["messages"][-1]
        if isinstance(last, AIMessage) and getattr(last, "tool_calls", None):
            if state.get("tool_calls_used", 0) >= MAX_TOOL_CALLS_PER_MESSAGE:
                return END
            return "tools"
        return END

    graph = StateGraph(AgentState)
    graph.add_node("agent", agent_node)
    graph.add_node("tools", tools_node)
    graph.set_entry_point("agent")
    graph.add_conditional_edges("agent", should_continue, {"tools": "tools", END: END})
    graph.add_edge("tools", "agent")
    compiled = graph.compile()

    reply_lang = detect_reply_language(user_text, lang)
    lc_messages: list[BaseMessage] = [SystemMessage(content=build_system_prompt(user.role, reply_lang))]
    for sender, content in history[-8:]:
        if sender == "user":
            lc_messages.append(HumanMessage(content=content))
        else:
            lc_messages.append(AIMessage(content=content))
    lc_messages.append(HumanMessage(content=user_text))

    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
            fut = pool.submit(
                compiled.invoke,
                {"messages": lc_messages, "tool_calls_used": 0},
            )
            result = fut.result(timeout=AGENT_TIMEOUT_SECONDS)
        last_msg = result["messages"][-1]
        raw_reply = (
            last_msg.content
            if isinstance(last_msg.content, str)
            else str(last_msg.content)
        )
    except Exception:
        return {
            "reply": (
                "The assistant could not complete this request right now. Please try again or use the page directly."
            ),
            "pending_actions": pending_actions,
            "blocked": False,
        }

    clean_reply, blocked = sanitize_output(raw_reply, lang=reply_lang, role=user.role)
    return {
        "reply": clean_reply,
        "pending_actions": pending_actions,
        "blocked": blocked,
    }
