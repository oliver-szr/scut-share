from datetime import UTC, datetime

from sqlalchemy import JSON, Boolean, ForeignKey, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base


class SurveyResponse(Base):
    __tablename__ = "survey_responses"
    __table_args__ = (UniqueConstraint("user_id", name="uq_survey_responses_user_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), index=True)
    usage_frequency: Mapped[str] = mapped_column(String(16))
    common_categories: Mapped[list[str]] = mapped_column(JSON)
    current_channels: Mapped[list[str]] = mapped_column(JSON)
    pain_points: Mapped[list[str]] = mapped_column(JSON)
    willingness: Mapped[str] = mapped_column(String(16))
    concerns: Mapped[list[str]] = mapped_column(JSON)
    preferred_scope: Mapped[str] = mapped_column(String(16))
    desired_features: Mapped[list[str]] = mapped_column(JSON)
    open_comment: Mapped[str | None] = mapped_column(String(500), nullable=True)
    consent: Mapped[bool] = mapped_column(Boolean(), default=True, server_default="1")
    created_at: Mapped[datetime] = mapped_column(server_default=func.current_timestamp())
    updated_at: Mapped[datetime] = mapped_column(
        server_default=func.current_timestamp(), onupdate=lambda: datetime.now(UTC),
    )

    user = relationship("User")
