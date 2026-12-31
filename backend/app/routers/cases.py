import uuid
from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, get_optional_user, require_roles
from app.models.user import User
from app.schemas.features import CaseConfirmationOut, ConfirmationReviewRequest
from app.schemas.case import (
    CaseCreateRequest,
    CaseQuestionCreate,
    CaseQuestionOut,
    CaseQuestionReply,
    CaseUpdateRequest,
    IdentityAuditLogOut,
    ResponsibilityRequestCreate,
    ResponsibilityRequestOut,
    ResponsibilityRespondRequest,
    ResponsibilityReviewRequest,
    ApprovedResponsibilitySummaryOut,
    SchoolConfirmRequest,
    VerifyCaseRequest,
)
from app.services import case_service, privacy_service

router = APIRouter(tags=["cases"])


@router.get("/cases")
def list_public_cases(
    district: str | None = Query(default=None),
    barrier: str | None = Query(default=None),
    status: str | None = Query(default=None),
    viewer: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    cases = case_service.list_cases(
        db, viewer, district=district, barrier=barrier, status_filter=status, mine=False
    )
    return privacy_service.serialize_cases_for_viewer(db, cases, viewer, log_identity_view=False)


@router.get("/cases/mine")
def list_my_cases(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cases = case_service.list_cases(db, user, mine=True)
    return privacy_service.serialize_cases_for_viewer(db, cases, user, log_identity_view=False)


@router.get("/cases/unverified")
def list_unverified_cases(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return case_service.list_unverified_minimal(db, user)


@router.get("/cases/queue")
def list_verification_queue(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cases = case_service.list_verification_queue(db, user)
    return privacy_service.serialize_cases_for_viewer(db, cases, user, log_identity_view=False)


@router.post("/cases", status_code=201)
def create_case(
    req: CaseCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = case_service.create_case(db, user, req)
    return privacy_service.serialize_case_for_viewer(db, case, user, log_identity_view=False)


@router.post("/cases/{case_code}/photo")
def upload_photo(
    case_code: str,
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = case_service.upload_case_photo(db, user, case_code, file)
    return privacy_service.serialize_case_for_viewer(db, case, user, log_identity_view=False)


@router.get("/cases/{case_code}")
def get_case_detail(
    case_code: str,
    viewer: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    case = case_service.get_case_by_code(db, case_code, viewer=viewer, enforce_visibility=True)
    return privacy_service.serialize_case_for_viewer(db, case, viewer, log_identity_view=True)


@router.patch("/cases/{case_code}")
def update_case(
    case_code: str,
    req: CaseUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = case_service.update_case(db, user, case_code, req)
    return privacy_service.serialize_case_for_viewer(db, case, user, log_identity_view=False)


@router.post("/cases/{case_code}/verify")
def verify_case(
    case_code: str,
    req: VerifyCaseRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = case_service.verify_case(db, user, case_code, req)
    return privacy_service.serialize_case_for_viewer(db, case, user, log_identity_view=False)


@router.post("/cases/{case_code}/withdraw")
def withdraw_case(
    case_code: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = case_service.withdraw_case(db, user, case_code)
    return privacy_service.serialize_case_for_viewer(db, case, user, log_identity_view=False)


@router.post("/cases/{case_code}/responsibility", response_model=ResponsibilityRequestOut, status_code=201)
def request_responsibility(
    case_code: str,
    req: ResponsibilityRequestCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return case_service.request_responsibility(db, user, case_code, req)


@router.get("/cases/{case_code}/responsibility/mine", response_model=ResponsibilityRequestOut | None)
def get_my_responsibility_request(
    case_code: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return case_service.get_my_responsibility_request(db, user, case_code)


@router.post("/cases/{case_code}/responsibility/cancel", response_model=ResponsibilityRequestOut)
def cancel_responsibility_request(
    case_code: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return case_service.cancel_responsibility_request(db, user, case_code)


@router.post("/cases/{case_code}/responsibility/respond", response_model=ResponsibilityRequestOut)
def respond_to_proposal(
    case_code: str,
    req: ResponsibilityRespondRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return case_service.respond_to_proposal(db, user, case_code, req)


@router.get("/cases/{case_code}/responsibility/summary", response_model=ApprovedResponsibilitySummaryOut | None)
def get_approved_responsibility_summary(
    case_code: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return case_service.get_approved_responsibility_summary(db, user, case_code)


@router.post("/cases/{case_code}/questions", response_model=CaseQuestionOut, status_code=201)
def create_case_question(
    case_code: str,
    req: CaseQuestionCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return case_service.create_case_question(db, user, case_code, req)


@router.get("/cases/{case_code}/questions", response_model=list[CaseQuestionOut])
def list_case_questions(
    case_code: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return case_service.list_case_questions(db, user, case_code)


@router.get("/admin/questions", response_model=list[CaseQuestionOut])
def list_all_questions_admin(
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return case_service.list_all_questions_admin(db)


@router.post("/admin/questions/{question_id}/reply", response_model=CaseQuestionOut)
def reply_case_question(
    question_id: uuid.UUID,
    req: CaseQuestionReply,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return case_service.reply_case_question(db, admin, question_id, req)


@router.post("/admin/questions/{question_id}/seen", response_model=CaseQuestionOut)
def mark_question_seen(
    question_id: uuid.UUID,
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return case_service.mark_question_seen(db, question_id)


@router.post("/admin/cases/{case_code}/questions/seen", response_model=list[CaseQuestionOut])
def mark_case_questions_seen(
    case_code: str,
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return case_service.mark_case_questions_seen(db, case_code)


@router.get("/responsibility/mine", response_model=list[ResponsibilityRequestOut])
def list_my_responsibility_requests(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return case_service.list_my_responsibility_requests(db, user)


@router.get("/admin/responsibility-requests", response_model=list[ResponsibilityRequestOut])
def list_responsibility_requests(
    status: str | None = Query(default="pending"),
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return case_service.list_responsibility_requests(db, status_filter=status)


@router.post("/admin/responsibility-requests/{request_id}/review", response_model=ResponsibilityRequestOut)
def review_responsibility(
    request_id: uuid.UUID,
    req: ResponsibilityReviewRequest,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return case_service.review_responsibility(db, admin, request_id, req)


@router.post("/cases/{case_code}/school-confirm")
def school_confirm(
    case_code: str,
    req: SchoolConfirmRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = case_service.school_confirm(db, user, case_code, req)
    return privacy_service.serialize_case_for_viewer(db, case, user, log_identity_view=False)


@router.post("/cases/{case_code}/confirmations", response_model=CaseConfirmationOut, status_code=201)
def submit_confirmation(
    case_code: str,
    confirmation_type: str = Form(...),
    school_name: str | None = Form(default=None),
    note: str | None = Form(default=None),
    file: UploadFile | None = File(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return case_service.submit_case_confirmation(
        db, user, case_code, confirmation_type, school_name, note, file
    )


@router.get("/cases/{case_code}/confirmations", response_model=list[CaseConfirmationOut])
def list_confirmations(
    case_code: str,
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return case_service.list_case_confirmations(db, case_code)


@router.get("/admin/confirmations", response_model=list[CaseConfirmationOut])
def list_pending_confirmations_admin(
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return case_service.list_pending_confirmations_admin(db)


@router.post("/admin/confirmations/{confirmation_id}/review", response_model=CaseConfirmationOut)
def review_confirmation(
    confirmation_id: uuid.UUID,
    req: ConfirmationReviewRequest,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return case_service.review_case_confirmation(db, admin, confirmation_id, req)


@router.get("/admin/audit-logs", response_model=list[IdentityAuditLogOut])
def list_audit_logs(
    case_code: str | None = Query(default=None),
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return case_service.list_identity_audit_logs(db, case_code=case_code)
