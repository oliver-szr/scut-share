from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select

from app.api.dependencies import AdminUser, AuthenticatedUser, DbSession, require_trusted_origin
from app.models.borrow_event import BorrowEvent
from app.models.borrow_request import BorrowRequest
from app.models.research import SurveyResponse as SurveyResponseModel
from app.models.user import User
from app.schemas.research import ResearchOverview, SurveyInput, SurveyResponse, ranked_counts

router = APIRouter(tags=["research"])
trusted_origin = [Depends(require_trusted_origin)]


def _survey_response(row: SurveyResponseModel) -> SurveyResponse:
    return SurveyResponse(**{
        name: getattr(row, name) for name in (
            "id", "usage_frequency", "common_categories", "current_channels", "pain_points",
            "willingness", "concerns", "preferred_scope", "desired_features", "open_comment",
            "created_at", "updated_at",
        )
    })


@router.get("/research/survey/me", response_model=SurveyResponse)
def my_survey(user: AuthenticatedUser, db: DbSession) -> SurveyResponse:
    row = db.scalar(select(SurveyResponseModel).where(SurveyResponseModel.user_id == user.id))
    if row is None:
        raise HTTPException(status_code=404, detail="尚未提交调查问卷。")
    return _survey_response(row)


@router.post("/research/survey", response_model=SurveyResponse, dependencies=trusted_origin)
def submit_survey(payload: SurveyInput, user: AuthenticatedUser, db: DbSession) -> SurveyResponse:
    row = db.scalar(select(SurveyResponseModel).where(SurveyResponseModel.user_id == user.id))
    values = payload.model_dump()
    if row is None:
        row = SurveyResponseModel(user_id=user.id, **values)
        db.add(row)
    else:
        for name, value in values.items():
            setattr(row, name, value)
    db.commit()
    db.refresh(row)
    return _survey_response(row)


@router.get("/admin/research/overview", response_model=ResearchOverview)
def research_overview(_admin: AdminUser, db: DbSession) -> ResearchOverview:
    surveys = db.scalars(select(SurveyResponseModel)).all()
    borrow_rows = db.execute(select(
        BorrowRequest.status, BorrowRequest.expected_return_at, BorrowRequest.completed_at,
    )).all()
    advanced = {"approved", "borrowed", "return_pending", "completed"}
    borrowed = {"borrowed", "return_pending", "completed"}
    return ResearchOverview(
        registered_users=db.scalar(select(func.count()).select_from(User)) or 0,
        survey_responses=len(surveys),
        usage_frequency=ranked_counts(row.usage_frequency for row in surveys),
        willingness=ranked_counts(row.willingness for row in surveys),
        top_categories=ranked_counts(value for row in surveys for value in row.common_categories),
        top_concerns=ranked_counts(value for row in surveys for value in row.concerns),
        borrow_funnel={
            "total_requests": len(borrow_rows),
            "approved_or_beyond": sum(row.status in advanced for row in borrow_rows),
            "borrowed_or_beyond": sum(row.status in borrowed for row in borrow_rows),
            "completed": sum(row.status == "completed" for row in borrow_rows),
            "canceled_or_rejected": sum(row.status in {"canceled", "rejected"} for row in borrow_rows),
            "on_time_completed": sum(
                row.status == "completed" and row.completed_at is not None and row.completed_at <= row.expected_return_at
                for row in borrow_rows
            ),
        },
        borrow_event_count=db.scalar(select(func.count()).select_from(BorrowEvent)) or 0,
    )
