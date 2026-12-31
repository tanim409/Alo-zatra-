import secrets
import uuid
from fastapi import HTTPException, status
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.rate_limit import check_not_blocked, clear_failures, record_failure
from app.core.security import create_access_token, hash_password, verify_password
from app.models.user import User
from app.schemas.auth import (
    GoogleAuthRequest,
    GoogleAuthResponse,
    LoginRequest,
    RegisterRequest,
    TokenResponse,
    UserOut,
    UserVerifyRequest,
)

LOGIN_FAIL_LIMIT = 5
LOGIN_FAIL_WINDOW = 15 * 60  # 15 minutes


def register_user(db: Session, req: RegisterRequest) -> TokenResponse:
    existing = db.scalar(select(User).where(User.email == req.email.lower()))
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="এই ইমেইলটি আগে থেকেই নিবন্ধিত আছে।",
        )

    user = User(
        email=req.email.lower(),
        password_hash=hash_password(req.password),
        full_name=req.full_name,
        role=req.role,
        status="pending",
        organization_name=req.organization_name,
        phone=req.phone,
        district=req.district,
        is_demo=False,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(str(user.id), user.role)
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


def login_user(db: Session, req: LoginRequest, client_ip: str = "unknown") -> TokenResponse:
    email_norm = req.email.lower().strip()
    fail_key = f"rl:login_fail:{email_norm}:{client_ip}"
    check_not_blocked(
        fail_key,
        limit=LOGIN_FAIL_LIMIT,
        window_seconds=LOGIN_FAIL_WINDOW,
        message_bn="অনেকবার ভুল পাসওয়ার্ড দেওয়া হয়েছে। ১৫ মিনিট পরে আবার চেষ্টা করুন।",
    )

    user = db.scalar(select(User).where(User.email == email_norm))
    if not user or not verify_password(req.password, user.password_hash):
        record_failure(fail_key, LOGIN_FAIL_WINDOW)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="ইমেইল অথবা পাসওয়ার্ড ভুল হয়েছে।",
        )
    if user.status == "suspended":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="আপনার অ্যাকাউন্টটি স্থগিত করা হয়েছে।",
        )
    clear_failures(fail_key)
    token = create_access_token(str(user.id), user.role)
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


def verify_google_token(token_str: str) -> dict:
    """Verify Google ID token signature, audience, issuer, expiry, and email_verified."""
    client_id = get_settings().GOOGLE_CLIENT_ID.strip()
    if not client_id:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="গুগল লগইন বর্তমানে কনফিগার করা হয়নি।",
        )
    try:
        claims = google_id_token.verify_oauth2_token(
            token_str,
            google_requests.Request(),
            audience=client_id,
        )
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="গুগল টোকেনটি সঠিক নয় বা মেয়াদ শেষ হয়ে গেছে।",
        )

    issuer = claims.get("iss")
    if issuer not in ("accounts.google.com", "https://accounts.google.com"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="গুগল টোকেনের ইস্যুয়ার সঠিক নয়।",
        )
    if not claims.get("email_verified"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="গুগল অ্যাকাউন্টের ইমেইল যাচাইকৃত নয়।",
        )
    if not claims.get("sub") or not claims.get("email"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="গুগল টোকেনে প্রয়োজনীয় তথ্য নেই।",
        )
    return claims


def google_auth(db: Session, req: GoogleAuthRequest) -> GoogleAuthResponse:
    claims = verify_google_token(req.id_token)
    sub = str(claims["sub"])
    email = str(claims["email"]).lower().strip()
    full_name = str(claims.get("name") or email.split("@")[0]).strip()[:160]

    # 1. Match by Google sub
    by_sub = db.scalar(select(User).where(User.google_sub == sub))
    if by_sub:
        if by_sub.role == "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="গুগলের মাধ্যমে অ্যাডমিন অ্যাকাউন্টে লগইন করা যাবে না।",
            )
        if by_sub.status == "suspended":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="আপনার অ্যাকাউন্টটি স্থগিত করা হয়েছে।",
            )
        token = create_access_token(str(by_sub.id), by_sub.role)
        return GoogleAuthResponse(
            status="authenticated",
            access_token=token,
            user=UserOut.model_validate(by_sub),
        )

    # 2. Match by email (existing password account -> require password once before linking; never link admin)
    by_email = db.scalar(select(User).where(User.email == email))
    if by_email:
        if by_email.role == "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="গুগলের মাধ্যমে অ্যাডমিন অ্যাকাউন্ট লিংক করা যাবে না।",
            )
        if by_email.status == "suspended":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="আপনার অ্যাকাউন্টটি স্থগিত করা হয়েছে।",
            )
        if not req.password:
            return GoogleAuthResponse(
                status="needs_password",
                email=email,
                full_name=by_email.full_name,
                message_bn="এই ইমেইলে আগে থেকে একটি অ্যাকাউন্ট আছে। গুগল লিংক করতে একবার পাসওয়ার্ড দিন।",
            )
        if not verify_password(req.password, by_email.password_hash):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="পাসওয়ার্ড ভুল হয়েছে। অ্যাকাউন্ট লিংক করা যায়নি।",
            )
        by_email.google_sub = sub
        db.commit()
        db.refresh(by_email)
        token = create_access_token(str(by_email.id), by_email.role)
        return GoogleAuthResponse(
            status="authenticated",
            access_token=token,
            user=UserOut.model_validate(by_email),
        )

    # 3. New user -> ask to choose Family (Student) or Supporter (never admin)
    if req.role not in ("family", "supporter"):
        return GoogleAuthResponse(
            status="needs_role",
            email=email,
            full_name=full_name,
            message_bn="নতুন অ্যাকাউন্ট তৈরি করতে আপনার ভূমিকা (শিক্ষার্থী অথবা সহায়তাকারী) বেছে নিন।",
        )

    new_user = User(
        email=email,
        google_sub=sub,
        password_hash=hash_password(secrets.token_urlsafe(32)),
        full_name=full_name,
        role=req.role,
        status="pending",
        is_demo=False,
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    token = create_access_token(str(new_user.id), new_user.role)
    return GoogleAuthResponse(
        status="authenticated",
        access_token=token,
        user=UserOut.model_validate(new_user),
    )


def demo_login(db: Session, role: str) -> TokenResponse:
    user = db.scalar(
        select(User).where(User.role == role, User.is_demo.is_(True)).limit(1)
    )
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"এই ভূমিকার জন্য কোনো ডেমো অ্যাকাউন্ট নেই।",
        )
    if user.status == "suspended":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="ডেমো অ্যাকাউন্টটি স্থগিত করা হয়েছে।",
        )
    token = create_access_token(str(user.id), user.role)
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


def list_users(db: Session, role: str | None = None, status_filter: str | None = None) -> list[User]:
    stmt = select(User).order_by(User.created_at.desc())
    if role:
        stmt = stmt.where(User.role == role)
    if status_filter:
        stmt = stmt.where(User.status == status_filter)
    return list(db.scalars(stmt).all())


def verify_user(db: Session, user_id: uuid.UUID, req: UserVerifyRequest) -> User:
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    user.status = req.status
    if req.verification_note is not None:
        user.verification_note = req.verification_note
    db.commit()
    db.refresh(user)
    return user
