from fastapi.testclient import TestClient


def _login(client: TestClient, email: str, password: str = "TestPass123!") -> dict[str, str]:
    resp = client.post("/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


def test_flow_1_family_applies_appears_in_admin_verification(client: TestClient):
    family_h = _login(client, "family@test.org")
    admin_h = _login(client, "admin@test.org")

    r = client.post(
        "/cases",
        json={
            "child_name": "Flow One Child",
            "age": 8,
            "gender": "boy",
            "district": "dhaka",
            "upazila": "Mirpur",
            "guardian_phone": "+8801700000001",
            "target_class": "Class 2",
            "primary_barrier": "cost",
            "barriers": ["cost"],
            "has_birth_certificate": False,
            "needs": [{"need_type": "books", "amount_required": 1200}],
        },
        headers=family_h,
    )
    assert r.status_code == 201
    code = r.json()["case_code"]

    # Appears in Admin verification queue
    q = client.get("/cases/queue", headers=admin_h).json()
    assert any(c["case_code"] == code for c in q)

    # Timeline & admin notification created
    detail = client.get(f"/cases/{code}", headers=family_h).json()
    assert any(e["to_status"] == "submitted" for e in detail["status_events"])
    admin_notifs = client.get("/notifications", headers=admin_h).json()
    assert any(code in n["title"] for n in admin_notifs)


def test_flow_2_admin_verifies_and_rejects_family_and_supporter_see(client: TestClient):
    family_h = _login(client, "family@test.org")
    admin_h = _login(client, "admin@test.org")
    supporter_h = _login(client, "supporter@test.org")

    # Submit two cases
    c1 = client.post(
        "/cases",
        json={
            "child_name": "Flow Two Verify",
            "age": 9,
            "gender": "girl",
            "district": "dhaka",
            "upazila": "Uttara",
            "guardian_phone": "+8801700000002",
            "target_class": "Class 3",
            "primary_barrier": "cost",
            "barriers": ["cost"],
            "has_birth_certificate": False,
            "needs": [{"need_type": "uniform", "amount_required": 1500}],
        },
        headers=family_h,
    ).json()["case_code"]

    c2 = client.post(
        "/cases",
        json={
            "child_name": "Flow Two Reject",
            "age": 10,
            "gender": "boy",
            "district": "dhaka",
            "upazila": "Savar",
            "guardian_phone": "+8801700000003",
            "target_class": "Class 4",
            "primary_barrier": "cost",
            "barriers": ["cost"],
            "has_birth_certificate": False,
            "needs": [{"need_type": "books", "amount_required": 800}],
        },
        headers=family_h,
    ).json()["case_code"]

    # Admin verifies c1 and rejects c2
    client.post(
        f"/cases/{c1}/verify",
        json={"decision": "verify", "note": "All documents checked", "story_pii_checked": True},
        headers=admin_h,
    )
    client.post(
        f"/cases/{c2}/verify",
        json={"decision": "reject", "note": "Duplicate phone record", "story_pii_checked": True},
        headers=admin_h,
    )

    # Family sees status & reason
    f_c2 = client.get(f"/cases/{c2}", headers=family_h).json()
    assert f_c2["status"] == "rejected"
    assert f_c2["status_note"] == "Duplicate phone record"

    # Verified case c1 appears in supporter's case list; rejected c2 does not
    sup_list = client.get("/cases", headers=supporter_h).json()
    assert any(c["case_code"] == c1 for c in sup_list)
    assert all(c["case_code"] != c2 for c in sup_list)

    # Family received notifications & timeline entries
    fam_notifs = client.get("/notifications", headers=family_h).json()
    assert any(c1 in n["title"] for n in fam_notifs)
    assert any(c2 in n["title"] for n in fam_notifs)


def test_flow_3_supporter_requests_responsibility_and_cost_validation(client: TestClient):
    family_h = _login(client, "family@test.org")
    supporter_h = _login(client, "supporter@test.org")
    admin_h = _login(client, "admin@test.org")

    c1 = next(c for c in client.get("/cases", headers=supporter_h).json() if c["status"] == "verified")
    code = c1["case_code"]

    # Block request with no need selected (selected_needs with empty list -> 422)
    bad_req = client.post(
        f"/cases/{code}/responsibility",
        json={
            "full_name": "Supporter One",
            "phone": "+8801800000001",
            "occupation_or_org": "NGO",
            "support_type": "selected_needs",
            "selected_need_ids": [],
            "duration_months": 12,
            "privacy_consent": True,
        },
        headers=supporter_h,
    )
    assert bad_req.status_code == 422

    # Valid full request with offer saves pending and computes offered total_cost on server
    ok_req = client.post(
        f"/cases/{code}/responsibility",
        json={
            "full_name": "Supporter One",
            "phone": "+8801800000001",
            "occupation_or_org": "NGO",
            "support_type": "full",
            "duration_months": 12,
            "offered_monthly_amount": 2000,
            "privacy_consent": True,
        },
        headers=supporter_h,
    )
    assert ok_req.status_code == 201
    assert float(ok_req.json()["total_cost"]) == 24000.0

    # Appears in Admin requests with case_code
    reqs = client.get("/admin/responsibility-requests?status=pending", headers=admin_h).json()
    assert any(r["case_code"] == code for r in reqs)

    # Family sees "A supporter has applied" notification & timeline entry
    fam_notifs = client.get("/notifications", headers=family_h).json()
    assert any("supporter has applied" in n["title"].lower() and code in n["title"] for n in fam_notifs)
    detail = client.get(f"/cases/{code}", headers=family_h).json()
    assert any("requested responsibility" in (e["note"] or "").lower() for e in detail["status_events"])


def test_flow_4_admin_approves_supporter_sees_private_details(client: TestClient):
    supporter_h = _login(client, "supporter@test.org")
    admin_h = _login(client, "admin@test.org")
    family_h = _login(client, "family@test.org")

    reqs = client.get("/admin/responsibility-requests?status=pending", headers=admin_h).json()
    assert len(reqs) >= 1
    req = reqs[0]
    code = req["case_code"]

    app = client.post(
        f"/admin/responsibility-requests/{req['id']}/review",
        json={"decision": "approve", "note": "Approved in flow 4"},
        headers=admin_h,
    )
    assert app.status_code == 200

    # Supporter sees private details; family sees accepted status
    sup_view = client.get(f"/cases/{code}", headers=supporter_h).json()
    assert sup_view["visibility_level"] == "approved_identity"
    assert "child_name" in sup_view
    fam_view = client.get(f"/cases/{code}", headers=family_h).json()
    assert fam_view["status"] == "accepted"


def test_flow_5_item_and_food_pledge_updates_all_sides(client: TestClient):
    family_h = _login(client, "family@test.org")
    supporter_h = _login(client, "supporter@test.org")
    admin_h = _login(client, "admin@test.org")

    # Create a child_working case and verify it
    c = client.post(
        "/cases",
        json={
            "child_name": "Flow Five Child",
            "age": 11,
            "gender": "boy",
            "district": "dhaka",
            "upazila": "Mirpur",
            "guardian_phone": "+8801700000005",
            "target_class": "Class 5",
            "primary_barrier": "child_working",
            "barriers": ["child_working"],
            "has_birth_certificate": False,
            "needs": [{"need_type": "books", "amount_required": 1000}],
        },
        headers=family_h,
    ).json()
    code = c["case_code"]
    need_id = c["needs"][0]["id"]
    client.post(
        f"/cases/{code}/verify",
        json={"decision": "verify", "note": "Verified", "story_pii_checked": True},
        headers=admin_h,
    )

    # Pledge item + food
    assert client.post(
        f"/cases/{code}/pledges",
        json={"need_id": need_id, "amount": 400},
        headers=supporter_h,
    ).status_code == 201
    assert client.post(
        f"/cases/{code}/food-pledges",
        json={"items_description": "Rice & oil", "months_count": 3},
        headers=supporter_h,
    ).status_code == 201

    # Family & Admin see updated pledge & notifications & timeline
    fam_view = client.get(f"/cases/{code}", headers=family_h).json()
    assert float(fam_view["needs"][0]["amount_pledged"]) == 400.0
    assert any("Item pledge" in (e["note"] or "") for e in fam_view["status_events"])
    assert any("food support pledged" in (e["note"] or "").lower() for e in fam_view["status_events"])
    fam_notifs = client.get("/notifications", headers=family_h).json()
    assert any(code in n["title"] for n in fam_notifs)


def test_flow_6_supporter_proofs_and_admin_approval(client: TestClient):
    family_h = _login(client, "family@test.org")
    supporter_h = _login(client, "supporter@test.org")
    admin_h = _login(client, "admin@test.org")

    # Find an accepted case in supporter's Track and submit admission proof as approved responsible supporter
    accepted = next(c for c in client.get("/cases/mine", headers=supporter_h).json() if c["status"] == "accepted")
    code = accepted["case_code"]

    adm = client.post(
        f"/cases/{code}/confirmations",
        data={"confirmation_type": "admission", "school_name": "Test Primary School"},
        files={"file": ("admission.pdf", b"pdf-proof", "application/pdf")},
        headers=supporter_h,
    )
    assert adm.status_code == 201, adm.text
    conf_id = adm.json()["id"]
    # Case remains accepted until admin approves
    assert client.get(f"/cases/{code}", headers=supporter_h).json()["status"] == "accepted"

    adm_rev = client.post(
        f"/admin/confirmations/{conf_id}/review",
        json={"decision": "approve"},
        headers=admin_h,
    )
    assert adm_rev.status_code == 200
    assert client.get(f"/cases/{code}", headers=supporter_h).json()["status"] == "admitted"

    # Submit attendance with proof -> pending until admin approves
    att = client.post(
        f"/cases/{code}/attendance",
        data={"month": "2026-05", "days_open": "20", "days_present": "18"},
        files={"file": ("attendance.jpg", b"img-proof", "image/jpeg")},
        headers=supporter_h,
    )
    assert att.status_code == 201, att.text
    att_id = att.json()["id"]
    assert att.json()["status"] == "pending"

    att_rev = client.post(
        f"/admin/attendance/{att_id}/review",
        json={"decision": "approve"},
        headers=admin_h,
    )
    assert att_rev.status_code == 200
    assert att_rev.json()["status"] == "approved"

    # Family, Supporter, Admin all have attendance & notification & timeline
    for h in (family_h, supporter_h, admin_h):
        notifs = client.get("/notifications", headers=h).json()
        assert any(code in n["title"] for n in notifs)
    detail = client.get(f"/cases/{code}", headers=family_h).json()
    assert any("Attendance approved" in (e["note"] or "") for e in detail["status_events"])


def test_flow_7_question_report_and_transfer_end_to_end(client: TestClient):
    family_h = _login(client, "family@test.org")
    supporter_h = _login(client, "supporter@test.org")
    admin_h = _login(client, "admin@test.org")

    c = next(c for c in client.get("/cases/mine", headers=supporter_h).json() if c["status"] == "admitted")
    code = c["case_code"]

    # Question & reply
    q = client.post(
        f"/cases/{code}/questions",
        json={"message": "Can I visit the school?"},
        headers=supporter_h,
    )
    assert q.status_code == 201
    qid = q.json()["id"]
    rep = client.post(
        f"/admin/questions/{qid}/reply",
        json={"reply": "Yes, after approval."},
        headers=admin_h,
    )
    assert rep.status_code == 200
    assert rep.json()["case_code"] == code

    # Report -> assign -> close -> reporter sees status
    cr = client.post(
        "/reports",
        json={"district": "dhaka", "area": "Mirpur 1", "description": "Child working near bus stop"},
        headers=family_h,
    )
    assert cr.status_code == 201
    rid = cr.json()["id"]
    assert client.post(f"/reports/{rid}/assign", json={}, headers=admin_h).json()["status"] == "assigned"
    assert client.post(f"/reports/{rid}/close", headers=admin_h).json()["status"] == "closed"
    fam_reps = client.get("/reports", headers=family_h).json()
    assert any(r["id"] == rid and r["status"] == "closed" for r in fam_reps)

    # Transfer -> admin approves -> timeline & notifications created
    tr = client.post(
        f"/cases/{code}/transfers",
        json={"to_district": "chattogram", "reason": "Relocation", "expected_date": "2026-06-01"},
        headers=family_h,
    )
    assert tr.status_code == 201
    tid = tr.json()["id"]
    rev = client.post(
        f"/admin/transfers/{tid}/review",
        json={"decision": "approve"},
        headers=admin_h,
    )
    assert rev.status_code == 200
    assert rev.json()["status"] == "approved"
    detail = client.get(f"/cases/{code}", headers=family_h).json()
    assert any("transfer approved" in (e["note"] or "").lower() for e in detail["status_events"])


def test_unverified_case_hidden_from_supporter_until_verified(client: TestClient):
    family_h = _login(client, "family@test.org")
    supporter_h = _login(client, "supporter@test.org")
    admin_h = _login(client, "admin@test.org")

    # 1. Family applies -> saved as submitted (Unverified), appears in Admin queue + notification
    created = client.post(
        "/cases",
        json={
            "child_name": "Hidden Until Verified",
            "age": 8,
            "gender": "girl",
            "district": "dhaka",
            "upazila": "Mirpur",
            "guardian_phone": "+8801700000991",
            "target_class": "Class 2",
            "primary_barrier": "cost",
            "barriers": ["cost"],
            "has_birth_certificate": False,
            "needs": [{"need_type": "books"}],
        },
        headers=family_h,
    )
    assert created.status_code == 201
    code = created.json()["case_code"]
    need_id = created.json()["needs"][0]["id"]
    assert created.json()["status"] == "submitted"

    admin_queue = client.get("/cases/queue", headers=admin_h).json()
    assert any(c["case_code"] == code for c in admin_queue)

    # 2. Hidden from supporter (both list & direct detail), and cannot pledge or request responsibility
    sup_list = client.get("/cases", headers=supporter_h).json()
    assert all(c["case_code"] != code for c in sup_list)
    assert client.get(f"/cases/{code}", headers=supporter_h).status_code == 404
    assert (
        client.post(
            f"/cases/{code}/pledges",
            json={"need_id": need_id, "amount": 500},
            headers=supporter_h,
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/cases/{code}/responsibility",
            json={
                "full_name": "Supporter",
                "phone": "+8801800000001",
                "occupation_or_org": "NGO",
                "support_type": "full",
                "duration_months": 12,
                "privacy_consent": True,
            },
            headers=supporter_h,
        ).status_code
        == 403
    )

    # Family still sees own unverified case
    fam_list = client.get("/cases", headers=family_h).json()
    assert any(c["case_code"] == code and c["status"] == "submitted" for c in fam_list)

    # 3. Admin verifies -> visible to supporter with Verified badge & family notified
    ver = client.post(
        f"/cases/{code}/verify",
        json={"decision": "verify", "note": "Checked", "story_pii_checked": True},
        headers=admin_h,
    )
    assert ver.status_code == 200
    assert ver.json()["status"] == "verified"

    sup_list_after = client.get("/cases", headers=supporter_h).json()
    assert any(c["case_code"] == code and c["status"] == "verified" for c in sup_list_after)
    assert client.get(f"/cases/{code}", headers=supporter_h).status_code == 200
    fam_notifs = client.get("/notifications", headers=family_h).json()
    assert any(code in n["title"] and "verified" in n["title"].lower() for n in fam_notifs)
