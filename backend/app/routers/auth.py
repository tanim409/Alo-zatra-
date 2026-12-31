import uuid
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, require_roles
from app.models.user import User
from app.schemas.auth import (
    DemoLoginRequest,
    LoginRequest,
    RegisterRequest,
    TokenResponse,
    UserOut,
    UserVerifyRequest,
)
from app.services import auth_service

router = APIRouter(tags=["auth"])


@router.post("/auth/register", response_model=TokenResponse, status_code=201)
def register(req: RegisterRequest, db: Session = Depends(get_db)):
    return auth_service.register_user(db, req)


@router.post("/auth/login", response_model=TokenResponse)
def login(req: LoginRequest, db: Session = Depends(get_db)):
    return auth_service.login_user(db, req)


@router.post("/auth/demo-login", response_model=TokenResponse)
def demo_login(req: DemoLoginRequest, db: Session = Depends(get_db)):
    return auth_service.demo_login(db, req.role)


@router.get("/auth/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user


@router.get("/admin/users", response_model=list[UserOut])
def list_users(
    role: str | None = Query(default=None),
    status: str | None = Query(default=None),
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return auth_service.list_users(db, role=role, status_filter=status)


@router.post("/admin/users/{user_id}/verify", response_model=UserOut)
def verify_user(
    user_id: uuid.UUID,
    req: UserVerifyRequest,
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return auth_service.verify_user(db, user_id, req)
