from datetime import date

from sqlalchemy import CheckConstraint, Date, ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


class XiaomanUsage(Base):
    __tablename__ = "xiaoman_usage"
    __table_args__ = (
        UniqueConstraint("user_id", "day", name="uq_xiaoman_usage_user_day"),
        CheckConstraint("count >= 0", name="xiaoman_usage_count"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), index=True)
    day: Mapped[date] = mapped_column(Date)
    count: Mapped[int] = mapped_column(default=0)
