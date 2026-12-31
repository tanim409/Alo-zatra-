import uuid
from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, require_roles
from app.core.rate_limit import enforce_rate_limit, get_client_ip
from app.models.user import User
from app.schemas.auth import (
    DemoLoginRequest,
    GoogleAuthRequest,
    GoogleAuthResponse,
    LoginRequest,
    RegisterRequest,
    TokenResponse,
    UserOut,
    UserVerifyRequest,
)
from app.services import auth_service

router = APIRouter(tags=["auth"])


@router.post("/auth/register", response_model=TokenResponse, status_code=201)
def register(request: Request, req: RegisterRequest, db: Session = Depends(get_db)):
    ip = get_client_ip(request)
    enforce_rate_limit(
        f"rl:register:{ip}",
        limit=3,
        window_seconds=3600,
        message_bn="এক ঘণ্টায় সর্বোচ্চ ৩টি অ্যাকাউন্ট তৈরি করা যাবে। পরে আবার চেষ্টা করুন।",
    )
    return auth_service.register_user(db, req)


@router.post("/auth/login", response_model=TokenResponse)
def login(request: Request, req: LoginRequest, db: Session = Depends(get_db)):
    ip = get_client_ip(request)
    return auth_service.login_user(db, req, client_ip=ip)


@router.post("/auth/google", response_model=GoogleAuthResponse)
def google_login(request: Request, req: GoogleAuthRequest, db: Session = Depends(get_db)):
    ip = get_client_ip(request)
    enforce_rate_limit(
        f"rl:google:{ip}",
        limit=10,
        window_seconds=60,
        message_bn="গুগল লগইনের অনেক চেষ্টা হয়েছে। ১ মিনিট পরে আবার চেষ্টা করুন।",
    )
    return auth_service.google_auth(db, req)


@router.post("/auth/demo-login", response_model=TokenResponse)
def demo_login(request: Request, req: DemoLoginRequest, db: Session = Depends(get_db)):
    ip = get_client_ip(request)
    enforce_rate_limit(
        f"rl:demo:{ip}",
        limit=30,
        window_seconds=60,
        message_bn="ডেমো লগইনের সীমা অতিক্রম হয়েছে। ১ মিনিট পরে আবার চেষ্টা করুন।",
    )
    return auth_service.demo_login(db, req.role)


@router.post("/auth/logout")
def logout():
    return {"ok": True}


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
