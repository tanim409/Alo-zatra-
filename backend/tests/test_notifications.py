from datetime import datetime, timedelta, timezone
from urllib.parse import quote
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.case import ChildCase
from app.models.notification import Notification, NotificationOutbox
from app.models.user import User
from app.services import notification_service


def _login(client: TestClient, email: str, password: str = "TestPass123!") -> dict[str, str]:
    resp = client.post("/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


def test_outbox_recipients_dedupe_and_privacy(client: TestClient, db_session: Session):
    fam_h = _login(client, "family@test.org")
    sup_h = _login(client, "supporter@test.org")
    admin_h = _login(client, "admin@test.org")

    fam = db_session.scalar(select(User).where(User.email == "family@test.org"))
    sup = db_session.scalar(select(User).where(User.email == "supporter@test.org"))
    admin = db_session.scalar(select(User).where(User.email == "admin@test.org"))

    created = client.post(
        "/cases",
        json={
            "child_name": "Secret Notif Child",
            "nickname": "Pari",
            "age": 9,
            "gender": "girl",
            "district": "dhaka",
            "upazila": "Mirpur",
            "address": "Private Lane 7",
            "guardian_phone": "+8801711112222",
            "target_class": "Class 3",
            "primary_barrier": "cost",
            "barriers": ["cost"],
            "has_birth_certificate": False,
            "needs": [{"need_type": "books"}],
        },
        headers=fam_h,
    ).json()
    case = db_session.scalar(select(ChildCase).where(ChildCase.case_code == created["case_code"]))
    need_id = created["needs"][0]["id"]

    # Verify case
    client.post(
        f"/cases/{case.case_code}/verify",
        json={"decision": "verify", "note": "Verified", "story_pii_checked": True},
        headers=admin_h,
    )

    # Supporter pledges -> outbox event created in same transaction
    before_since = (datetime.now(timezone.utc) - timedelta(seconds=5)).isoformat()
    r_pledge = client.post(
        f"/cases/{case.case_code}/pledges",
        json={"need_id": need_id, "amount": 500},
        headers=sup_h,
    )
    assert r_pledge.status_code == 201

    # Dispatch outbox
    created_rows = notification_service.process_outbox_batch(db_session)
    assert len(created_rows) >= 2

    # Recipients for item_pledge: admin + family, NEVER actor (supporter)
    recipient_ids = {n.user_id for n in created_rows if n.event_type == "item_pledge"}
    assert admin.id in recipient_ids
    assert fam.id in recipient_ids
    assert sup.id not in recipient_ids

    # Re-enqueuing same event_key creates no duplicate outbox row or notification
    notification_service.enqueue_event(
        db_session,
        "item_pledge",
        created_rows[0].event_key,
        case_id=case.id,
        actor_id=sup.id,
        payload={"note": "dup"},
    )
    db_session.commit()
    assert notification_service.process_outbox_batch(db_session) == []

    # Family sees own notifications via paginated API; mark all read works
    fam_list = client.get("/api/notifications?limit=20&offset=0", headers=fam_h).json()
    assert fam_list["total"] >= 1
    assert fam_list["unread_count"] >= 1
    notif_id = fam_list["items"][0]["id"]

    # Supporter cannot access or mark family's notification read (404)
    assert client.post(f"/api/notifications/{notif_id}/read", headers=sup_h).status_code == 404

    # Reconnect ?since= returns missed notification for admin
    missed = client.get(f"/api/notifications?since={quote(before_since, safe='')}", headers=admin_h).json()
    assert any(n["event_type"] == "item_pledge" for n in missed["items"])

    # Mark all read for family
    res_all = client.post("/api/notifications/read-all", headers=fam_h).json()
    assert res_all["unread_count"] == 0
    assert client.get("/api/notifications/unread-count", headers=fam_h).json()["unread_count"] == 0

    # Rollback creates nothing in outbox or notifications
    outbox_before = len(db_session.scalars(select(NotificationOutbox)).all())
    notifs_before = len(db_session.scalars(select(Notification)).all())
    notification_service.enqueue_event(
        db_session,
        "case_verified",
        "rollback_test_key_unique",
        case_id=case.id,
        actor_id=admin.id,
        payload={"note": "should rollback"},
    )
    db_session.rollback()
    assert len(db_session.scalars(select(NotificationOutbox)).all()) == outbox_before
    assert len(db_session.scalars(select(Notification)).all()) == notifs_before
