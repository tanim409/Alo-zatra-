from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.case import ChildCase
from app.models.user import User


def _login(client: TestClient, email: str, password: str = "TestPass123!") -> dict[str, str]:
    resp = client.post("/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_demo_login_and_role_access(client: TestClient):
    resp = client.post("/auth/demo-login", json={"role": "supporter"})
    assert resp.status_code == 200
    assert resp.json()["user"]["role"] == "supporter"

    # School role is removed
    r_school = client.post("/auth/demo-login", json={"role": "school"})
    assert r_school.status_code == 422

    # Non-admin cannot access admin endpoints
    supporter_headers = {"Authorization": f"Bearer {resp.json()['access_token']}"}
    r_admin = client.get("/admin/users", headers=supporter_headers)
    assert r_admin.status_code == 403


def test_self_verification_blocked_and_duplicate_block(client: TestClient):
    supporter_headers = _login(client, "supporter@test.org")
    family_headers = _login(client, "family@test.org")
    admin_headers = _login(client, "admin@test.org")

    # Supporter cannot apply or report (403)
    payload = {
        "child_name": "Arif Mia",
        "age": 9,
        "gender": "boy",
        "district": "dhaka",
        "upazila": "Mirpur",
        "address": "Mirpur 10",
        "guardian_phone": "+8801000000999",
        "target_class": "Class 3",
        "primary_barrier": "cost",
        "barriers": ["cost"],
        "has_birth_certificate": True,
        "birth_reg_number": "20172612345678901",
        "needs": [{"need_type": "books", "amount_required": 1000}],
    }
    assert client.post("/cases", json=payload, headers=supporter_headers).status_code == 403
    assert (
        client.post(
            "/reports",
            json={"district": "dhaka", "area": "Mirpur 10", "description": "Working child"},
            headers=supporter_headers,
        ).status_code
        == 403
    )

    # Admin submits a case
    r1 = client.post("/cases", json=payload, headers=admin_headers)
    assert r1.status_code == 201, r1.text
    case_code = r1.json()["case_code"]

    # Self-verification must be blocked (403)
    r_self = client.post(
        f"/cases/{case_code}/verify",
        json={"decision": "verify", "note": "Self verify attempt"},
        headers=admin_headers,
    )
    assert r_self.status_code == 403

    # Duplicate birth registration number must return 409 without revealing other case
    r_dup = client.post("/cases", json=payload, headers=family_headers)
    assert r_dup.status_code == 409
    assert case_code not in r_dup.json()["detail"]

    # No certificate: creates temp_id and flags district+name+age match
    no_cert_payload = {
        "child_name": "Arif Mia",
        "age": 9,
        "gender": "boy",
        "district": "dhaka",
        "upazila": "Mirpur",
        "guardian_phone": "+8801000000888",
        "target_class": "Class 3",
        "primary_barrier": "child_working",
        "barriers": ["child_working"],
        "has_birth_certificate": False,
        "needs": [{"need_type": "uniform", "amount_required": 1200}],
    }
    r_nocert = client.post("/cases", json=no_cert_payload, headers=family_headers)
    assert r_nocert.status_code == 201, r_nocert.text
    data_nocert = r_nocert.json()
    assert data_nocert["temp_id"].startswith("TMP-")
    assert data_nocert["possible_duplicate_of_id"] is not None

    # No certificate: same name + age + guardian phone (even in a different district) -> blocked 409
    nationwide_phone_dup = {
        **no_cert_payload,
        "district": "sylhet",
        "upazila": "Kotwali",
    }
    assert client.post("/cases", json=nationwide_phone_dup, headers=family_headers).status_code == 409

    # Rejected cases are ignored by duplicate checks
    r_rej_case = client.post(
        "/cases",
        json={
            "child_name": "Rejected Kid",
            "age": 10,
            "gender": "girl",
            "district": "khulna",
            "upazila": "Sonadanga",
            "guardian_phone": "+8801000000771",
            "target_class": "Class 4",
            "primary_barrier": "cost",
            "barriers": ["cost"],
            "has_birth_certificate": False,
            "needs": [{"need_type": "books", "amount_required": 1000}],
        },
        headers=family_headers,
    )
    assert r_rej_case.status_code == 201
    rej_code = r_rej_case.json()["case_code"]
    assert (
        client.post(
            f"/cases/{rej_code}/verify",
            json={"decision": "reject", "note": "Invalid", "story_pii_checked": True},
            headers=admin_headers,
        ).status_code
        == 200
    )
    # Resubmitting same name + age + phone after rejection is allowed
    assert (
        client.post(
            "/cases",
            json={
                "child_name": "Rejected Kid",
                "age": 10,
                "gender": "girl",
                "district": "khulna",
                "upazila": "Sonadanga",
                "guardian_phone": "+8801000000771",
                "target_class": "Class 4",
                "primary_barrier": "cost",
                "barriers": ["cost"],
                "has_birth_certificate": False,
                "needs": [{"need_type": "books", "amount_required": 1000}],
            },
            headers=family_headers,
        ).status_code
        == 201
    )

    # Verified supporter can verify the admin-submitted case
    r_ver = client.post(
        f"/cases/{case_code}/verify",
        json={"decision": "verify", "note": "Verified by supporter"},
        headers=supporter_headers,
    )
    assert r_ver.status_code == 200
    assert r_ver.json()["status"] == "verified"


def test_privacy_tiers_and_audit_log(client: TestClient):
    family_headers = _login(client, "family@test.org")
    pending_headers = _login(client, "pending_supporter@test.org")
    supporter_headers = _login(client, "supporter@test.org")
    admin_headers = _login(client, "admin@test.org")

    r = client.post(
        "/cases",
        json={
            "child_name": "Secret Child Name",
            "nickname": "Tuni",
            "age": 10,
            "gender": "girl",
            "district": "dhaka",
            "upazila": "Uttara",
            "address": "House 12, Sector 4, Uttara",
            "guardian_name": "Guardian A",
            "guardian_phone": "+8801000000777",
            "school_name": "Secret School Name",
            "workplace_name": "Secret Workplace Name",
            "current_situation": "Working part-time",
            "daily_work_type": "Market helper",
            "daily_work_hours": 4,
            "family_situation": "Single parent household",
            "reason_not_attending": "Cannot afford fees",
            "estimated_monthly_cost": 1800,
            "target_class": "Class 4",
            "primary_barrier": "child_working",
            "barriers": ["child_working", "cost"],
            "has_birth_certificate": True,
            "birth_reg_number": "20162612345674321",
            "needs": [{"need_type": "books", "amount_required": 500}],
        },
        headers=family_headers,
    )
    assert r.status_code == 201
    case_code = r.json()["case_code"]

    # Unverified case is not listed publicly
    pub_list = client.get("/cases").json()
    assert all(c["case_code"] != case_code for c in pub_list)

    # Verify the case
    client.post(
        f"/cases/{case_code}/verify",
        json={"decision": "verify", "note": "Verified"},
        headers=admin_headers,
    )

    # 1. Public / unverified supporter: NO child_name, NO upazila, NO guardian_phone
    r_pub = client.get(f"/cases/{case_code}").json()
    assert r_pub["visibility_level"] == "public"
    assert "child_name" not in r_pub
    assert "upazila" not in r_pub
    assert "guardian_phone" not in r_pub

    r_pend = client.get(f"/cases/{case_code}", headers=pending_headers).json()
    assert r_pend["visibility_level"] == "public"
    assert "child_name" not in r_pend

    # 2. Verified supporter before approval: nickname + upazila + about fields visible, NO child_name/phone/school/workplace
    r_sup = client.get(f"/cases/{case_code}", headers=supporter_headers).json()
    assert r_sup["visibility_level"] == "verified_supporter"
    assert r_sup["nickname"] == "Tuni"
    assert r_sup["upazila"] == "Uttara"
    assert r_sup["daily_work_type"] == "Market helper"
    assert r_sup["daily_work_hours"] == 4
    assert "child_name" not in r_sup
    assert "guardian_phone" not in r_sup
    assert "school_name" not in r_sup
    assert "workplace_name" not in r_sup

    # 3. Request & approve responsibility (consent required; duplicate blocked)
    rr_no_consent = client.post(
        f"/cases/{case_code}/responsibility",
        json={
            "full_name": "Test Supporter",
            "phone": "+8801700000000",
            "occupation_or_org": "Test NGO",
            "support_type": "full",
            "duration_months": 12,
            "privacy_consent": False,
        },
        headers=supporter_headers,
    )
    assert rr_no_consent.status_code == 422

    rr = client.post(
        f"/cases/{case_code}/responsibility",
        json={
            "full_name": "Test Supporter",
            "phone": "+8801700000000",
            "occupation_or_org": "Test NGO",
            "support_type": "full",
            "duration_months": 12,
            "offered_monthly_amount": 2000,
            "privacy_consent": True,
            "note": "We will support",
        },
        headers=supporter_headers,
    )
    assert rr.status_code == 201
    req_id = rr.json()["id"]

    # Duplicate request blocked (409)
    rr_dup = client.post(
        f"/cases/{case_code}/responsibility",
        json={
            "full_name": "Test Supporter",
            "phone": "+8801700000000",
            "occupation_or_org": "Test NGO",
            "support_type": "full",
            "duration_months": 12,
            "offered_monthly_amount": 2000,
            "privacy_consent": True,
        },
        headers=supporter_headers,
    )
    assert rr_dup.status_code == 409

    # Ask a question & admin reply
    q_resp = client.post(
        f"/cases/{case_code}/questions",
        json={"message": "What school supplies are needed first?"},
        headers=supporter_headers,
    )
    assert q_resp.status_code == 201
    q_id = q_resp.json()["id"]
    q_rep = client.post(
        f"/admin/questions/{q_id}/reply",
        json={"reply": "Books and uniform are needed first."},
        headers=admin_headers,
    )
    assert q_rep.status_code == 200
    assert q_rep.json()["admin_reply"] == "Books and uniform are needed first."

    rev = client.post(
        f"/admin/responsibility-requests/{req_id}/review",
        json={"decision": "approve"},
        headers=admin_headers,
    )
    assert rev.status_code == 200

    # Approved supporter sees full identity including workplace_name and school_name
    r_app = client.get(f"/cases/{case_code}", headers=supporter_headers).json()
    assert r_app["visibility_level"] == "approved_identity"
    assert r_app["child_name"] == "Secret Child Name"
    assert r_app["guardian_phone"] == "+8801000000777"
    assert r_app["school_name"] == "Secret School Name"
    assert r_app["workplace_name"] == "Secret Workplace Name"

    # Audit log recorded
    logs = client.get(f"/admin/audit-logs?case_code={case_code}", headers=admin_headers).json()
    assert len(logs) >= 1


def test_status_transitions_over_pledge_and_attendance_alert(client: TestClient):
    supporter_headers = _login(client, "supporter@test.org")
    supporter2_headers = _login(client, "supporter2@test.org")
    admin_headers = _login(client, "admin@test.org")

    # Find the accepted case from previous test in supporter's Track (/cases/mine)
    accepted_cases = [c for c in client.get("/cases/mine", headers=supporter_headers).json() if c["status"] == "accepted"]
    assert len(accepted_cases) >= 1
    case = accepted_cases[0]
    case_code = case["case_code"]
    need_id = case["needs"][0]["id"]

    # Non-responsible supporter cannot submit admission proof (403)
    r_unauth = client.post(
        f"/cases/{case_code}/confirmations",
        data={"confirmation_type": "admission", "school_name": "Test Primary School"},
        files={"file": ("admission.pdf", b"pdf-bytes", "application/pdf")},
        headers=supporter2_headers,
    )
    assert r_unauth.status_code == 403

    # Approved responsible supporter submits admission proof -> pending, case stays accepted until admin approves
    r_conf = client.post(
        f"/cases/{case_code}/confirmations",
        data={"confirmation_type": "admission", "school_name": "Test Primary School"},
        files={"file": ("admission.pdf", b"pdf-bytes", "application/pdf")},
        headers=supporter_headers,
    )
    assert r_conf.status_code == 201, r_conf.text
    conf_id = r_conf.json()["id"]
    assert r_conf.json()["status"] == "pending"
    assert client.get(f"/cases/{case_code}", headers=supporter_headers).json()["status"] == "accepted"

    # Admin approves admission proof -> case transitions to admitted
    r_adm = client.post(
        f"/admin/confirmations/{conf_id}/review",
        json={"decision": "approve"},
        headers=admin_headers,
    )
    assert r_adm.status_code == 200
    assert r_adm.json()["status"] == "approved"
    assert client.get(f"/cases/{case_code}", headers=supporter_headers).json()["status"] == "admitted"

    # Pledge above 100000 blocked (422)
    r_over = client.post(
        f"/cases/{case_code}/pledges",
        json={"need_id": need_id, "amount": 100001},
        headers=supporter_headers,
    )
    assert r_over.status_code == 422

    # Any valid whole-number pledge between 1 and 100000 is allowed (no fixed need cap)
    r_ok = client.post(
        f"/cases/{case_code}/pledges",
        json={"need_id": need_id, "amount": 600},
        headers=supporter_headers,
    )
    assert r_ok.status_code == 201

    # Food pledge on child_working case
    r_food = client.post(
        f"/cases/{case_code}/food-pledges",
        json={"items_description": "Rice and lentils", "months_count": 3},
        headers=supporter_headers,
    )
    assert r_food.status_code == 201
    assert len(r_food.json()["deliveries"]) == 3

    # Duplicate active food pledge blocked (409)
    r_food_dup = client.post(
        f"/cases/{case_code}/food-pledges",
        json={"items_description": "Another food pledge", "months_count": 2},
        headers=supporter_headers,
    )
    assert r_food_dup.status_code == 409

    # Attendance: days_present > days_open -> 422
    r_bad_att = client.post(
        f"/cases/{case_code}/attendance",
        data={"month": "2026-03", "days_open": "20", "days_present": "22"},
        files={"file": ("att.jpg", b"img-bytes", "image/jpeg")},
        headers=supporter_headers,
    )
    assert r_bad_att.status_code == 422

    # Attendance < 75% submitted by approved supporter -> pending, no alert until admin approves
    r_att = client.post(
        f"/cases/{case_code}/attendance",
        data={"month": "2026-03", "days_open": "20", "days_present": "10"},
        files={"file": ("att.jpg", b"img-bytes", "image/jpeg")},
        headers=supporter_headers,
    )
    assert r_att.status_code == 201, r_att.text
    att_id = r_att.json()["id"]
    assert r_att.json()["status"] == "pending"
    assert r_att.json()["alert_triggered"] is False

    # Admin approves attendance -> triggers 75% alert & keeps food pledge active
    r_att_rev = client.post(
        f"/admin/attendance/{att_id}/review",
        json={"decision": "approve"},
        headers=admin_headers,
    )
    assert r_att_rev.status_code == 200
    assert r_att_rev.json()["status"] == "approved"
    assert r_att_rev.json()["alert_triggered"] is True

    # Food pledge remains active (never auto-stopped)
    food_list = client.get(f"/cases/{case_code}/food-pledges").json()
    assert food_list[0]["status"] == "active"

    # Admin & supporter received notification
    notifs = client.get("/notifications", headers=supporter_headers).json()
    assert any("Low Attendance Alert" in n["title"] for n in notifs)
    admin_notifs = client.get("/notifications", headers=admin_headers).json()
    assert any("Low Attendance Alert" in n["title"] for n in admin_notifs)


def test_unclaimed_case_alert_and_transfer(client: TestClient, db_session: Session):
    admin_headers = _login(client, "admin@test.org")
    family_headers = _login(client, "family@test.org")

    # Make one verified case older than 7 days
    case = db_session.scalar(select(ChildCase).where(ChildCase.status == "verified"))
    assert case is not None
    case.verified_at = datetime.now(timezone.utc) - timedelta(days=8)
    db_session.commit()

    r_unclaimed = client.get("/admin/unclaimed-cases", headers=admin_headers)
    assert r_unclaimed.status_code == 200
    assert any(c["case_code"] == case.case_code for c in r_unclaimed.json())

    # Second call is idempotent (does not create duplicate notification)
    notifs_before = len(client.get("/notifications", headers=admin_headers).json())
    client.get("/admin/unclaimed-cases", headers=admin_headers)
    notifs_after = len(client.get("/notifications", headers=admin_headers).json())
    assert notifs_before == notifs_after

    # Transfer updates case district
    admitted = db_session.scalar(select(ChildCase).where(ChildCase.status == "admitted"))
    assert admitted is not None

    tr = client.post(
        f"/cases/{admitted.case_code}/transfers",
        json={
            "to_district": "chattogram",
            "reason": "Family relocated to Chattogram",
        },
        headers=family_headers,
    )
    assert tr.status_code == 201
    tr_id = tr.json()["id"]

    rev = client.post(
        f"/admin/transfers/{tr_id}/review",
        json={"decision": "approve"},
        headers=admin_headers,
    )
    assert rev.status_code == 200
    assert rev.json()["status"] == "approved"

    supporter_headers = _login(client, "supporter@test.org")
    updated = client.get(f"/cases/{admitted.case_code}", headers=supporter_headers).json()
    assert updated["district"] == "chattogram"


def test_supporter_request_admin_sees_approves_supporter_sees_private_details(
    client: TestClient,
):
    family_headers = _login(client, "family@test.org")
    supporter_headers = _login(client, "supporter@test.org")
    admin_headers = _login(client, "admin@test.org")

    # Family submits a case with private details
    created = client.post(
        "/cases",
        json={
            "child_name": "Nadia Akter",
            "age": 8,
            "gender": "girl",
            "district": "dhaka",
            "upazila": "Dhanmondi",
            "address": "Lane 4, Dhanmondi, Dhaka",
            "guardian_phone": "+8801711000222",
            "school_name": "Dhanmondi Govt Primary",
            "workplace_name": "Dhanmondi Tea Corner",
            "target_class": "Class 2",
            "primary_barrier": "child_working",
            "barriers": ["child_working"],
            "has_birth_certificate": False,
            "needs": [{"need_type": "food_support", "frequency": "monthly", "amount_required": 2000}],
        },
        headers=family_headers,
    )
    assert created.status_code == 201
    case_code = created.json()["case_code"]

    # Admin verifies case
    ver = client.post(
        f"/cases/{case_code}/verify",
        json={"decision": "verify", "note": "Verified", "story_pii_checked": True},
        headers=admin_headers,
    )
    assert ver.status_code == 200

    # Before approval, supporter cannot see private details
    before = client.get(f"/cases/{case_code}", headers=supporter_headers).json()
    assert before["visibility_level"] == "verified_supporter"
    assert "child_name" not in before
    assert "guardian_phone" not in before
    assert "workplace_name" not in before

    # Supporter submits responsibility request
    req = client.post(
        f"/cases/{case_code}/responsibility",
        json={
            "full_name": "Alo Supporter",
            "phone": "+8801800000111",
            "occupation_or_org": "Alo Trust",
            "support_type": "full",
            "duration_months": 12,
            "offered_monthly_amount": 2500,
            "privacy_consent": True,
        },
        headers=supporter_headers,
    )
    assert req.status_code == 201
    req_id = req.json()["id"]

    # Admin sees it in live pending queue
    admin_queue = client.get(
        "/admin/responsibility-requests?status=pending", headers=admin_headers
    ).json()
    assert any(r["id"] == req_id and r["full_name"] == "Alo Supporter" for r in admin_queue)

    # Admin approves it (and second approve is idempotent — no duplicate accepted events)
    app_resp = client.post(
        f"/admin/responsibility-requests/{req_id}/review",
        json={"decision": "approve", "note": "Approved"},
        headers=admin_headers,
    )
    assert app_resp.status_code == 200
    assert app_resp.json()["status"] == "approved"

    app_resp_2 = client.post(
        f"/admin/responsibility-requests/{req_id}/review",
        json={"decision": "approve", "note": "Approved"},
        headers=admin_headers,
    )
    assert app_resp_2.status_code == 200
    assert app_resp_2.json()["status"] == "approved"

    # Supporter sees request in /responsibility/mine and no duplicate accepted events
    my_reqs = client.get("/responsibility/mine", headers=supporter_headers).json()
    assert any(r["id"] == req_id and r["status"] == "approved" for r in my_reqs)

    # Supporter can now see private details
    after = client.get(f"/cases/{case_code}", headers=supporter_headers).json()
    assert len([e for e in after["status_events"] if e["to_status"] == "accepted"]) == 1
    assert after["visibility_level"] == "approved_identity"
    assert after["child_name"] == "Nadia Akter"
    assert after["guardian_phone"] == "+8801711000222"
    assert after["address"] == "Lane 4, Dhanmondi, Dhaka"
    assert after["school_name"] == "Dhanmondi Govt Primary"
    assert after["workplace_name"] == "Dhanmondi Tea Corner"


def test_family_cannot_list_or_open_other_family_case(client: TestClient):
    family1_h = _login(client, "family@test.org")
    family2_h = _login(client, "family2@test.org")
    supporter_h = _login(client, "supporter@test.org")
    admin_h = _login(client, "admin@test.org")

    # Family 2 submits a case and Admin verifies it
    r2 = client.post(
        "/cases",
        json={
            "child_name": "Family Two Child",
            "age": 9,
            "gender": "boy",
            "district": "sylhet",
            "upazila": "Kotwali",
            "guardian_phone": "+8801722000333",
            "target_class": "Class 3",
            "primary_barrier": "cost",
            "barriers": ["cost"],
            "has_birth_certificate": False,
            "needs": [{"need_type": "books", "amount_required": 1000}],
        },
        headers=family2_h,
    )
    assert r2.status_code == 201
    fam2_code = r2.json()["case_code"]

    ver = client.post(
        f"/cases/{fam2_code}/verify",
        json={"decision": "verify", "note": "Verified", "story_pii_checked": True},
        headers=admin_h,
    )
    assert ver.status_code == 200

    # Supporter and Admin can see Family 2's verified case
    assert any(c["case_code"] == fam2_code for c in client.get("/cases", headers=supporter_h).json())
    assert any(c["case_code"] == fam2_code for c in client.get("/cases", headers=admin_h).json())

    # Family 1 CANNOT see Family 2's case in /cases, /cases/mine, or /cases?status=verified
    assert all(c["case_code"] != fam2_code for c in client.get("/cases", headers=family1_h).json())
    assert all(c["case_code"] != fam2_code for c in client.get("/cases/mine", headers=family1_h).json())
    assert all(
        c["case_code"] != fam2_code
        for c in client.get("/cases?status=verified", headers=family1_h).json()
    )

    # Family 1 gets 404 when trying to open Family 2's case directly
    detail_resp = client.get(f"/cases/{fam2_code}", headers=family1_h)
    assert detail_resp.status_code == 404

    # Family 2 CAN see and open its own case
    assert any(c["case_code"] == fam2_code for c in client.get("/cases", headers=family2_h).json())
    assert client.get(f"/cases/{fam2_code}", headers=family2_h).status_code == 200


def test_supporter_tabs_unverified_isolation_and_auto_move_to_track(client: TestClient):
    fam_h = _login(client, "family@test.org")
    sup1_h = _login(client, "supporter@test.org")
    sup2_h = _login(client, "supporter2@test.org")
    admin_h = _login(client, "admin@test.org")

    # Family submits a case with a story and child_working need
    created = client.post(
        "/cases",
        json={
            "child_name": "Track Kid",
            "age": 10,
            "gender": "boy",
            "district": "bogura",
            "upazila": "Sherpur",
            "guardian_phone": "+8801755000999",
            "target_class": "Class 4",
            "primary_barrier": "child_working",
            "barriers": ["child_working"],
            "story": "Private story text that must not appear in unverified",
            "has_birth_certificate": False,
            "needs": [{"need_type": "books", "amount_required": 1000}],
        },
        headers=fam_h,
    ).json()
    code = created["case_code"]
    need_id = created["needs"][0]["id"]

    # 1. Unverified tab returns only minimal fields (no story, no needs, no child_name)
    unver_list = client.get("/cases/unverified", headers=sup1_h).json()
    unver_item = next(c for c in unver_list if c["case_code"] == code)
    assert set(unver_item.keys()) == {"id", "case_code", "status", "district", "target_class", "primary_barrier"}
    assert "story" not in unver_item

    # 2. Actions on unverified case return 403 for supporter
    assert (
        client.post(
            f"/cases/{code}/pledges",
            json={"need_id": need_id, "amount": 200},
            headers=sup1_h,
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/cases/{code}/food-pledges",
            json={"items_description": "Rice", "months_count": 3},
            headers=sup1_h,
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/cases/{code}/responsibility",
            json={
                "full_name": "Sup 1",
                "phone": "+8801800000111",
                "occupation_or_org": "NGO",
                "support_type": "full",
                "duration_months": 6,
                "privacy_consent": True,
            },
            headers=sup1_h,
        ).status_code
        == 403
    )

    # 3. Admin verifies -> appears in Verified (/cases) for both supporters
    assert (
        client.post(
            f"/cases/{code}/verify",
            json={"decision": "verify", "note": "Verified", "story_pii_checked": True},
            headers=admin_h,
        ).status_code
        == 200
    )
    assert any(c["case_code"] == code for c in client.get("/cases", headers=sup1_h).json())
    assert any(c["case_code"] == code for c in client.get("/cases", headers=sup2_h).json())

    # 4. Supporter 1 requests & Admin approves -> moves to Supporter 1 Track (/cases/mine),
    # disappears from Verified (/cases) for everyone, and Supporter 2 gets 404 on direct link
    req = client.post(
        f"/cases/{code}/responsibility",
        json={
            "full_name": "Sup 1",
            "phone": "+8801800000111",
            "occupation_or_org": "NGO",
            "support_type": "full",
            "duration_months": 6,
            "offered_monthly_amount": 1500,
            "privacy_consent": True,
        },
        headers=sup1_h,
    ).json()
    assert (
        client.post(
            f"/admin/responsibility-requests/{req['id']}/review",
            json={"decision": "approve"},
            headers=admin_h,
        ).status_code
        == 200
    )

    assert all(c["case_code"] != code for c in client.get("/cases", headers=sup1_h).json())
    assert all(c["case_code"] != code for c in client.get("/cases", headers=sup2_h).json())
    assert any(c["case_code"] == code for c in client.get("/cases/mine", headers=sup1_h).json())
    assert client.get(f"/cases/{code}", headers=sup2_h).status_code == 404
    assert client.get(f"/cases/{code}", headers=sup1_h).status_code == 200


def test_responsibility_offer_propose_accept_decline_reject(client: TestClient):
    fam_h = _login(client, "family@test.org")
    sup_h = _login(client, "supporter@test.org")
    admin_h = _login(client, "admin@test.org")

    created = client.post(
        "/cases",
        json={
            "child_name": "Offer Child",
            "nickname": "Oli",
            "age": 9,
            "gender": "boy",
            "district": "dhaka",
            "upazila": "Mirpur",
            "address": "House 1, Mirpur",
            "guardian_phone": "+8801744000888",
            "target_class": "Class 3",
            "primary_barrier": "cost",
            "barriers": ["cost"],
            "has_birth_certificate": False,
            "needs": [{"need_type": "books"}],
        },
        headers=fam_h,
    ).json()
    code = created["case_code"]
    client.post(
        f"/cases/{code}/verify",
        json={"decision": "verify", "note": "Verified", "story_pii_checked": True},
        headers=admin_h,
    )

    # 1. No amount offered -> blocked (422)
    r_no_amt = client.post(
        f"/cases/{code}/responsibility",
        json={
            "full_name": "Sup One",
            "phone": "+8801800000222",
            "occupation_or_org": "Alo Trust",
            "support_type": "full",
            "duration_months": 6,
            "privacy_consent": True,
        },
        headers=sup_h,
    )
    assert r_no_amt.status_code == 422

    # 2. Valid offer saved as pending (does not assign case)
    r_offer = client.post(
        f"/cases/{code}/responsibility",
        json={
            "full_name": "Sup One",
            "phone": "+8801800000222",
            "occupation_or_org": "Alo Trust",
            "support_type": "full",
            "duration_months": 6,
            "offered_monthly_amount": 1500,
            "offered_one_time_amount": 2000,
            "privacy_consent": True,
        },
        headers=sup_h,
    )
    assert r_offer.status_code == 201
    req_id = r_offer.json()["id"]
    assert r_offer.json()["status"] == "pending"
    assert float(r_offer.json()["offered_amount"]) == 11000.0  # 2000 + 1500*6
    assert r_offer.json()["approved_amount"] is None
    assert client.get(f"/cases/{code}", headers=sup_h).json()["status"] == "verified"

    # 3. Admin proposes different amount with note -> supporter notified, case STILL not assigned
    r_prop = client.post(
        f"/admin/responsibility-requests/{req_id}/review",
        json={
            "decision": "propose",
            "proposed_monthly_amount": 2000,
            "proposed_one_time_amount": 2000,
            "note": "Needs extra for transport",
        },
        headers=admin_h,
    )
    assert r_prop.status_code == 200
    assert r_prop.json()["status"] == "proposed"
    assert float(r_prop.json()["proposed_amount"]) == 14000.0
    assert client.get(f"/cases/{code}", headers=sup_h).json()["status"] == "verified"
    sup_notifs = client.get("/notifications", headers=sup_h).json()
    assert any("Amount proposal" in n["title"] and code in n["title"] for n in sup_notifs)

    # 4. Supporter declines proposal -> case remains unassigned
    r_dec = client.post(
        f"/cases/{code}/responsibility/respond",
        json={"decision": "decline", "note": "Over budget"},
        headers=sup_h,
    )
    assert r_dec.status_code == 200
    assert r_dec.json()["status"] == "declined"
    assert client.get(f"/cases/{code}", headers=sup_h).json()["status"] == "verified"

    # 5. Re-offer -> admin rejects with reason
    r_offer2 = client.post(
        f"/cases/{code}/responsibility",
        json={
            "full_name": "Sup One",
            "phone": "+8801800000222",
            "occupation_or_org": "Alo Trust",
            "support_type": "full",
            "duration_months": 6,
            "offered_monthly_amount": 1000,
            "privacy_consent": True,
        },
        headers=sup_h,
    )
    assert r_offer2.status_code == 201
    r_rej = client.post(
        f"/admin/responsibility-requests/{r_offer2.json()['id']}/review",
        json={"decision": "reject", "note": "Too low"},
        headers=admin_h,
    )
    assert r_rej.status_code == 200
    assert r_rej.json()["status"] == "rejected"

    # 6. Re-offer -> admin proposes -> supporter accepts -> approved_amount stored separately, Track & private details revealed
    r_offer3 = client.post(
        f"/cases/{code}/responsibility",
        json={
            "full_name": "Sup One",
            "phone": "+8801800000222",
            "occupation_or_org": "Alo Trust",
            "support_type": "full",
            "duration_months": 6,
            "offered_monthly_amount": 1500,
            "privacy_consent": True,
        },
        headers=sup_h,
    )
    assert r_offer3.status_code == 201
    req3_id = r_offer3.json()["id"]
    assert (
        client.post(
            f"/admin/responsibility-requests/{req3_id}/review",
            json={
                "decision": "propose",
                "proposed_monthly_amount": 2000,
                "note": "Standard monthly support",
            },
            headers=admin_h,
        ).status_code
        == 200
    )
    r_acc = client.post(
        f"/cases/{code}/responsibility/respond",
        json={"decision": "accept"},
        headers=sup_h,
    )
    assert r_acc.status_code == 200
    assert r_acc.json()["status"] == "approved"
    assert float(r_acc.json()["offered_amount"]) == 9000.0
    assert float(r_acc.json()["approved_amount"]) == 12000.0

    # Summary visible to supporter, family, and admin; private details revealed to supporter
    sup_detail = client.get(f"/cases/{code}", headers=sup_h).json()
    assert sup_detail["status"] == "accepted"
    assert sup_detail["visibility_level"] == "approved_identity"
    assert sup_detail["child_name"] == "Offer Child"
    for hdrs in (sup_h, fam_h, admin_h):
        summary = client.get(f"/cases/{code}/responsibility/summary", headers=hdrs).json()
        assert float(summary["approved_amount"]) == 12000.0
