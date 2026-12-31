import concurrent.futures
import json
import operator
from typing import Annotated, Any, TypedDict

from groq import Groq
from langgraph.graph import END, StateGraph
from sqlalchemy.orm import Session

from app.chat.guardrails import (
    AGENT_TIMEOUT_SECONDS,
    MAX_TOOL_CALLS_PER_MESSAGE,
    detect_reply_language,
    is_tool_allowed,
    sanitize_output,
)
from app.chat.prompts import build_system_prompt
from app.chat.tools import ToolDef, get_tools_for_role
from app.core.config import get_settings
from app.models.chat import ChatToolLog
from app.models.user import User


class AgentState(TypedDict):
    messages: Annotated[list[dict[str, Any]], operator.add]
    tool_calls_used: int


class GroqLangGraphClient:
    """Thin wrapper around the official Groq SDK for LangGraph nodes."""

    def __init__(self, api_key: str, model: str):
        self._client = Groq(api_key=api_key, timeout=AGENT_TIMEOUT_SECONDS)
        self._model = model

    def invoke(self, messages: list[dict[str, Any]], tools: list[dict[str, Any]]) -> dict[str, Any]:
        resp = self._client.chat.completions.create(
            model=self._model,
            messages=messages,
            tools=tools if tools else None,
            tool_choice="auto" if tools else None,
            temperature=0.1,
        )
        msg = resp.choices[0].message
        tool_calls = []
        for tc in getattr(msg, "tool_calls", None) or []:
            try:
                args = json.loads(tc.function.arguments or "{}")
            except Exception:
                args = {}
            tool_calls.append(
                {
                    "id": tc.id,
                    "name": tc.function.name,
                    "args": args,
                }
            )
        out: dict[str, Any] = {
            "role": "assistant",
            "content": msg.content or "",
        }
        if tool_calls:
            out["tool_calls"] = [
                {
                    "id": tc["id"],
                    "type": "function",
                    "function": {
                        "name": tc["name"],
                        "arguments": json.dumps(tc["args"]),
                    },
                }
                for tc in tool_calls
            ]
            out["_parsed_tool_calls"] = tool_calls
        return out


def get_llm() -> GroqLangGraphClient:
    settings = get_settings()
    if not settings.LLM_API_KEY.strip():
        raise RuntimeError("LLM_API_KEY is not configured")
    return GroqLangGraphClient(api_key=settings.LLM_API_KEY, model=settings.LLM_MODEL)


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
    tools: list[ToolDef] = get_tools_for_role(
        db,
        user,
        pending_actions_out=pending_actions,
        conversation_id=conversation_id,
    )
    tool_map: dict[str, ToolDef] = {t.name: t for t in tools}
    groq_tools = [t.to_groq_tool() for t in tools]

    try:
        llm = llm_override if llm_override is not None else get_llm()
    except Exception:
        return {
            "reply": (
                "The assistant is temporarily unavailable. You can still use the Dashboard and all ShikkhaSetu pages."
            ),
            "pending_actions": [],
            "blocked": False,
        }

    def agent_node(state: AgentState) -> dict:
        # Strip internal _parsed_tool_calls key before sending history to Groq
        wire_messages = [
            {k: v for k, v in m.items() if k != "_parsed_tool_calls"}
            for m in state["messages"]
        ]
        assistant_msg = llm.invoke(wire_messages, groq_tools)
        return {"messages": [assistant_msg]}

    def tools_node(state: AgentState) -> dict:
        last_msg = state["messages"][-1]
        tool_calls = last_msg.get("_parsed_tool_calls") or []
        if not tool_calls and last_msg.get("tool_calls"):
            for tc in last_msg["tool_calls"]:
                fn = tc.get("function", {})
                try:
                    parsed_args = json.loads(fn.get("arguments") or "{}")
                except Exception:
                    parsed_args = {}
                tool_calls.append(
                    {
                        "id": tc.get("id") or fn.get("name", "call"),
                        "name": fn.get("name", ""),
                        "args": parsed_args,
                    }
                )

        used = state.get("tool_calls_used", 0)
        outputs: list[dict[str, Any]] = []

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
                    {
                        "role": "tool",
                        "tool_call_id": call_id,
                        "content": '<data>{"error": "Tool call limit reached for this message."}</data>',
                    }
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
                    {
                        "role": "tool",
                        "tool_call_id": call_id,
                        "content": '<data>{"error": "Tool not permitted for your role."}</data>',
                    }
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
                    {
                        "role": "tool",
                        "tool_call_id": call_id,
                        "content": f"<data>{serialized}</data>",
                    }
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
                    {
                        "role": "tool",
                        "tool_call_id": call_id,
                        "content": '<data>{"error": "Tool validation or execution failed."}</data>',
                    }
                )

        return {"messages": outputs, "tool_calls_used": used}

    def should_continue(state: AgentState) -> str:
        last = state["messages"][-1]
        has_calls = bool(last.get("_parsed_tool_calls") or last.get("tool_calls"))
        if last.get("role") == "assistant" and has_calls:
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
    initial_messages: list[dict[str, Any]] = [
        {"role": "system", "content": build_system_prompt(user.role, reply_lang)}
    ]
    for sender, content in history[-8:]:
        initial_messages.append(
            {"role": "user" if sender == "user" else "assistant", "content": content}
        )
    initial_messages.append({"role": "user", "content": user_text})

    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
            fut = pool.submit(
                compiled.invoke,
                {"messages": initial_messages, "tool_calls_used": 0},
            )
            result = fut.result(timeout=AGENT_TIMEOUT_SECONDS)
        last_msg = result["messages"][-1]
        raw_reply = str(last_msg.get("content") or "")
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
