import uuid
from datetime import datetime
from typing import Literal
from pydantic import BaseModel, EmailStr, Field


UserRole = Literal["family", "supporter", "admin"]
UserStatus = Literal["pending", "verified", "suspended"]


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=2, max_length=160)
    role: Literal["family", "supporter"] = "supporter"
    organization_name: str | None = Field(default=None, max_length=200)
    phone: str | None = Field(default=None, max_length=40)
    district: str | None = Field(default=None, max_length=64)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class DemoLoginRequest(BaseModel):
    role: UserRole


class GoogleAuthRequest(BaseModel):
    id_token: str = Field(min_length=10)
    role: Literal["family", "supporter"] | None = None
    password: str | None = None


class UserOut(BaseModel):
    id: uuid.UUID
    email: str
    full_name: str
    role: UserRole
    status: UserStatus
    organization_name: str | None = None
    phone: str | None = None
    district: str | None = None
    verification_note: str | None = None
    is_demo: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class GoogleAuthResponse(BaseModel):
    status: Literal["authenticated", "needs_role", "needs_password"] = "authenticated"
    access_token: str | None = None
    token_type: str = "bearer"
    user: UserOut | None = None
    email: str | None = None
    full_name: str | None = None
    message_bn: str | None = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class UserVerifyRequest(BaseModel):
    status: Literal["verified", "suspended", "pending"]
    verification_note: str | None = Field(default=None, max_length=500)
