import os
from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings
from app.core.database import Base, get_db
from app.core.security import hash_password
from app.main import app
from app.models.lookup import Barrier, District, NeedType
from app.models.user import User

TEST_SCHEMA = "test_shikkhasetu"


@pytest.fixture(scope="session")
def test_engine():
    settings = get_settings()
    db_url = settings.DATABASE_URL
    if db_url.startswith("postgresql://"):
        db_url = db_url.replace("postgresql://", "postgresql+psycopg://", 1)

    # Create isolated test schema
    admin_engine = create_engine(db_url, isolation_level="AUTOCOMMIT")
    with admin_engine.connect() as conn:
        conn.execute(text(f"DROP SCHEMA IF EXISTS {TEST_SCHEMA} CASCADE"))
        conn.execute(text(f"CREATE SCHEMA {TEST_SCHEMA}"))

    engine = create_engine(
        db_url,
        execution_options={"schema_translate_map": {None: TEST_SCHEMA}},
        pool_pre_ping=True,
    )
    Base.metadata.create_all(bind=engine)

    # Seed lookup tables & test users inside test schema
    TestSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    with TestSession() as db:
        db.add_all(
            [
                District(code="dhaka", name_en="Dhaka", name_bn="ঢাকা"),
                District(code="chattogram", name_en="Chattogram", name_bn="চট্টগ্রাম"),
                Barrier(
                    code="cost",
                    label_en="Cost",
                    label_bn="খরচ",
                    default_task_en="Fulfill needs",
                    default_task_bn="চাহিদা পূরণ",
                ),
                Barrier(
                    code="child_working",
                    label_en="Child working",
                    label_bn="শিশু কাজ করে",
                    default_task_en="Arrange food support",
                    default_task_bn="খাদ্য সহায়তা",
                ),
                NeedType(code="books", label_en="Books", label_bn="বই"),
                NeedType(code="uniform", label_en="Uniform", label_bn="ইউনিফর্ম"),
            ]
        )
        pw = hash_password("TestPass123!")
        db.add_all(
            [
                User(
                    email="family@test.org",
                    password_hash=pw,
                    full_name="Test Family",
                    role="family",
                    status="verified",
                    is_demo=True,
                ),
                User(
                    email="supporter@test.org",
                    password_hash=pw,
                    full_name="Test Verified Supporter",
                    role="supporter",
                    status="verified",
                    organization_name="Test NGO",
                    is_demo=True,
                ),
                User(
                    email="pending_supporter@test.org",
                    password_hash=pw,
                    full_name="Pending Supporter",
                    role="supporter",
                    status="pending",
                    is_demo=False,
                ),
                User(
                    email="school@test.org",
                    password_hash=pw,
                    full_name="Test School",
                    role="school",
                    status="verified",
                    organization_name="Test Primary School",
                    is_demo=True,
                ),
                User(
                    email="school2@test.org",
                    password_hash=pw,
                    full_name="New School",
                    role="school",
                    status="verified",
                    organization_name="New Primary School",
                    is_demo=False,
                ),
                User(
                    email="admin@test.org",
                    password_hash=pw,
                    full_name="Test Admin",
                    role="admin",
                    status="verified",
                    is_demo=True,
                ),
            ]
        )
        db.commit()

    yield engine

    engine.dispose()
    with admin_engine.connect() as conn:
        conn.execute(text(f"DROP SCHEMA IF EXISTS {TEST_SCHEMA} CASCADE"))
    admin_engine.dispose()


@pytest.fixture()
def db_session(test_engine) -> Generator[Session, None, None]:
    TestSession = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
    db = TestSession()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture()
def client(db_session: Session) -> Generator[TestClient, None, None]:
    def _override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
