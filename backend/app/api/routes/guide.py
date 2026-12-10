from datetime import UTC, datetime

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.api.dependencies import AuthenticatedUser, DbSession, require_trusted_origin
from app.db.session import begin_item_write

router = APIRouter(prefix="/guide", tags=["guide"])


class GuideStatus(BaseModel):
    completed: bool


@router.get("/status", response_model=GuideStatus)
def status(user: AuthenticatedUser) -> GuideStatus:
    return GuideStatus(completed=user.guide_completed_at is not None)


@router.post("/complete", response_model=GuideStatus, dependencies=[Depends(require_trusted_origin)])
def complete(user: AuthenticatedUser, db: DbSession) -> GuideStatus:
    if user.guide_completed_at is None:
        begin_item_write(db)
        user.guide_completed_at = datetime.now(UTC)
        db.commit()
    return GuideStatus(completed=True)
