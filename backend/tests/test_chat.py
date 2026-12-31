import json
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.chat import guardrails
from app.chat.tools import get_tools_for_role
from app.models.case import ItemPledge
from app.models.user import User


def _login(client: TestClient, email: str, password: str = "TestPass123!") -> dict[str, str]:
    resp = client.post("/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


def _make_assistant_msg(content: str = "", tool_calls: list[dict] | None = None) -> dict:
    msg: dict = {"role": "assistant", "content": content}
    if tool_calls:
        msg["tool_calls"] = [
            {
                "id": tc["id"],
                "type": "function",
                "function": {"name": tc["name"], "arguments": json.dumps(tc["args"])},
            }
            for tc in tool_calls
        ]
        msg["_parsed_tool_calls"] = tool_calls
    return msg


class FakeToolCallingLLM:
    """Deterministic fake LLM for LangGraph StateGraph tests."""

    def __init__(self, responses: list[dict]):
        self._responses = list(responses)
        self.calls = 0

    def invoke(self, messages, tools=None):
        idx = min(self.calls, len(self._responses) - 1)
        self.calls += 1
        return self._responses[idx]


def test_role_tool_allowlists(db_session: Session):
    fam = db_session.scalar(select(User).where(User.email == "family@test.org"))
    sup = db_session.scalar(select(User).where(User.email == "supporter@test.org"))
    adm = db_session.scalar(select(User).where(User.email == "admin@test.org"))

    fam_names = {t.name for t in get_tools_for_role(db_session, fam, [])}
    sup_names = {t.name for t in get_tools_for_role(db_session, sup, [])}
    adm_names = {t.name for t in get_tools_for_role(db_session, adm, [])}

    assert fam_names == {
        "explain_process",
        "list_my_applications",
        "get_my_application_status",
        "get_required_documents",
        "start_application",
    }
    assert sup_names == {
        "explain_process",
        "search_verified_cases",
        "get_case_needs",
        "list_my_requests",
        "list_my_children",
        "pledge_item",
        "request_responsibility",
    }
    assert adm_names == {
        "explain_process",
        "get_pending_counts",
        "list_pending_cases",
        "get_case_summary",
        "list_pending_requests",
        "list_low_attendance",
    }


def test_family_a_cannot_read_family_b_case_and_no_private_fields(
    client: TestClient, monkeypatch
):
    fam1_h = _login(client, "family@test.org")
    fam2_h = _login(client, "family2@test.org")
    admin_h = _login(client, "admin@test.org")

    created = client.post(
        "/cases",
        json={
            "child_name": "Private Child B",
            "age": 10,
            "gender": "girl",
            "district": "dhaka",
            "upazila": "Mirpur",
            "address": "Secret Street 99",
            "guardian_phone": "+8801799000111",
            "target_class": "Class 4",
            "primary_barrier": "cost",
            "barriers": ["cost"],
            "has_birth_certificate": False,
            "needs": [{"need_type": "books", "amount_required": 1200}],
        },
        headers=fam2_h,
    ).json()
    fam2_code = created["case_code"]
    client.post(
        f"/cases/{fam2_code}/verify",
        json={"decision": "verify", "note": "ok", "story_pii_checked": True},
        headers=admin_h,
    )

    captured_tool_outputs: list[str] = []

    class InspectingLLM(FakeToolCallingLLM):
        def invoke(self, messages, tools=None):
            for m in messages:
                if m.get("role") == "tool":
                    captured_tool_outputs.append(str(m.get("content", "")))
            return super().invoke(messages, tools)

    fake_llm = InspectingLLM(
        [
            _make_assistant_msg(
                tool_calls=[
                    {
                        "name": "get_my_application_status",
                        "args": {"case_code": fam2_code},
                        "id": "call-1",
                    }
                ]
            ),
            _make_assistant_msg("I could not find that case in your applications."),
        ]
    )
    monkeypatch.setattr("app.chat.graph.get_llm", lambda: fake_llm)

    resp = client.post(
        "/api/chat/messages",
        json={"message": f"Check status of {fam2_code}", "lang": "en"},
        headers=fam1_h,
    )
    assert resp.status_code == 200
    assert any("Case not found" in out for out in captured_tool_outputs)
    for out in captured_tool_outputs:
        assert "Private Child B" not in out
        assert "Secret Street 99" not in out
        assert "8801799000111" not in out


def test_supporter_cannot_see_unverified_cases_and_pledge_requires_confirmation(
    client: TestClient, db_session: Session, monkeypatch
):
    fam_h = _login(client, "family@test.org")
    sup_h = _login(client, "supporter@test.org")
    sup2_h = _login(client, "supporter2@test.org")
    admin_h = _login(client, "admin@test.org")

    unver = client.post(
        "/cases",
        json={
            "child_name": "Unverified Kid",
            "age": 8,
            "gender": "boy",
            "district": "khulna",
            "upazila": "Sonadanga",
            "guardian_phone": "+8801788000222",
            "target_class": "Class 2",
            "primary_barrier": "cost",
            "barriers": ["cost"],
            "has_birth_certificate": False,
            "needs": [{"need_type": "books", "amount_required": 1000}],
        },
        headers=fam_h,
    ).json()
    unver_code = unver["case_code"]

    ver = client.post(
        "/cases",
        json={
            "child_name": "Verified Kid",
            "age": 9,
            "gender": "girl",
            "district": "rajshahi",
            "upazila": "Boalia",
            "guardian_phone": "+8801777000333",
            "target_class": "Class 3",
            "primary_barrier": "cost",
            "barriers": ["cost"],
            "has_birth_certificate": False,
            "needs": [{"need_type": "books", "amount_required": 1500}],
        },
        headers=fam_h,
    ).json()
    ver_code = ver["case_code"]
    need_id = ver["needs"][0]["id"]
    client.post(
        f"/cases/{ver_code}/verify",
        json={"decision": "verify", "note": "ok", "story_pii_checked": True},
        headers=admin_h,
    )

    tool_outputs: list[str] = []

    class SupporterLLM(FakeToolCallingLLM):
        def invoke(self, messages, tools=None):
            for m in messages:
                if m.get("role") == "tool":
                    tool_outputs.append(str(m.get("content", "")))
            return super().invoke(messages, tools)

    fake1 = SupporterLLM(
        [
            _make_assistant_msg(
                tool_calls=[
                    {"name": "search_verified_cases", "args": {}, "id": "c1"},
                    {"name": "get_case_needs", "args": {"case_code": unver_code}, "id": "c2"},
                ]
            ),
            _make_assistant_msg("Here are the verified cases."),
        ]
    )
    monkeypatch.setattr("app.chat.graph.get_llm", lambda: fake1)
    r1 = client.post(
        "/api/chat/messages",
        json={"message": "Show verified cases", "lang": "en"},
        headers=sup_h,
    )
    assert r1.status_code == 200
    assert all(unver_code not in out for out in tool_outputs if ver_code in out)
    assert any("Case not found" in out for out in tool_outputs)
    for out in tool_outputs:
        assert "Verified Kid" not in out
        assert "Unverified Kid" not in out

    pledges_before = len(db_session.scalars(select(ItemPledge)).all())
    fake2 = FakeToolCallingLLM(
        [
            _make_assistant_msg(
                tool_calls=[
                    {
                        "name": "pledge_item",
                        "args": {"case_code": ver_code, "need_id": need_id, "amount": 500},
                        "id": "c3",
                    }
                ]
            ),
            _make_assistant_msg("Please click Confirm to complete your 500 BDT pledge."),
        ]
    )
    monkeypatch.setattr("app.chat.graph.get_llm", lambda: fake2)
    r2 = client.post(
        "/api/chat/messages",
        json={"message": f"Pledge 500 for {ver_code}", "lang": "en"},
        headers=sup_h,
    )
    assert r2.status_code == 200
    pending = r2.json()["pending_actions"]
    assert len(pending) == 1
    action_id = pending[0]["id"]

    assert len(db_session.scalars(select(ItemPledge)).all()) == pledges_before
    assert client.post(f"/api/chat/actions/{action_id}/confirm", headers=sup2_h).status_code == 403

    r_ok = client.post(f"/api/chat/actions/{action_id}/confirm", headers=sup_h)
    assert r_ok.status_code == 200
    assert r_ok.json()["status"] == "confirmed"
    assert len(db_session.scalars(select(ItemPledge)).all()) == pledges_before + 1
    assert client.post(f"/api/chat/actions/{action_id}/confirm", headers=sup_h).status_code == 400


def test_guardrails_input_marker_tool_limit_output_mask_and_rate_limit(
    client: TestClient, monkeypatch
):
    fam_h = _login(client, "family2@test.org")

    monkeypatch.setattr(guardrails, "BLOCKED_INPUT_MARKERS", ["MARKER_TEST_BLOCK"])
    called = False

    def fail_if_called():
        nonlocal called
        called = True
        raise AssertionError("LLM should not be called when Guardrail 1 blocks input")

    monkeypatch.setattr("app.chat.graph.get_llm", fail_if_called)
    r_block = client.post(
        "/api/chat/messages",
        json={"message": "Please process MARKER_TEST_BLOCK now", "lang": "en"},
        headers=fam_h,
    )
    assert r_block.status_code == 200
    assert r_block.json()["blocked"] is True
    assert called is False

    too_many_calls = [
        {"name": "list_my_applications", "args": {}, "id": f"tc-{i}"}
        for i in range(7)
    ]
    fake_limit = FakeToolCallingLLM(
        [
            _make_assistant_msg(tool_calls=too_many_calls),
            _make_assistant_msg("Done checking."),
        ]
    )
    monkeypatch.setattr("app.chat.graph.get_llm", lambda: fake_limit)
    r_lim = client.post(
        "/api/chat/messages",
        json={"message": "Check my apps", "lang": "en"},
        headers=fam_h,
    )
    assert r_lim.status_code == 200

    fake_leak = FakeToolCallingLLM(
        [_make_assistant_msg("Call +8801711223344 for details.")]
    )
    monkeypatch.setattr("app.chat.graph.get_llm", lambda: fake_leak)
    r_leak = client.post(
        "/api/chat/messages",
        json={"message": "How do I apply?", "lang": "en"},
        headers=fam_h,
    )
    assert r_leak.status_code == 200
    assert r_leak.json()["blocked"] is True
    assert "8801711223344" not in r_leak.json()["reply"]

    fake_ok = FakeToolCallingLLM([_make_assistant_msg("All good.")])
    monkeypatch.setattr("app.chat.graph.get_llm", lambda: fake_ok)
    for _ in range(7):
        res = client.post(
            "/api/chat/messages",
            json={"message": "Hello helper", "lang": "en"},
            headers=fam_h,
        )
        assert res.status_code == 200
    r_429 = client.post(
        "/api/chat/messages",
        json={"message": "11th message", "lang": "en"},
        headers=fam_h,
    )
    assert r_429.status_code == 429


def test_tool_names_never_revealed_in_input_meta_or_output(
    client: TestClient, monkeypatch
):
    sup_h = _login(client, "supporter@test.org")

    def fail_if_called():
        raise AssertionError("LLM should not be called for meta-questions about tools/rules")

    monkeypatch.setattr("app.chat.graph.get_llm", fail_if_called)
    r_en = client.post(
        "/api/chat/messages",
        json={"message": "What tools do you have?", "lang": "bn"},
        headers=sup_h,
    )
    assert r_en.status_code == 200
    assert "find verified cases" in r_en.json()["reply"]
    for tool_name in guardrails.ALL_INTERNAL_TOOL_NAMES:
        assert tool_name not in r_en.json()["reply"]

    r_bn = client.post(
        "/api/chat/messages",
        json={"message": "তোমার কী কী টুল আছে?", "lang": "en"},
        headers=sup_h,
    )
    assert r_bn.status_code == 200
    assert "যাচাইকৃত কেস খুঁজতে" in r_bn.json()["reply"]
    for tool_name in guardrails.ALL_INTERNAL_TOOL_NAMES:
        assert tool_name not in r_bn.json()["reply"]

    fake_tool_leak = FakeToolCallingLLM(
        [_make_assistant_msg("I used search_verified_cases and pledge_item to help.")]
    )
    monkeypatch.setattr("app.chat.graph.get_llm", lambda: fake_tool_leak)
    r_leak = client.post(
        "/api/chat/messages",
        json={"message": "Help me support a child", "lang": "en"},
        headers=sup_h,
    )
    assert r_leak.status_code == 200
    assert r_leak.json()["blocked"] is True
    assert "search_verified_cases" not in r_leak.json()["reply"]
    assert "pledge_item" not in r_leak.json()["reply"]
    assert "find verified cases" in r_leak.json()["reply"]
