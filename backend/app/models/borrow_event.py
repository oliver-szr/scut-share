from datetime import datetime

from sqlalchemy import ForeignKey, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base


class BorrowEvent(Base):
    __tablename__ = "borrow_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    borrow_id: Mapped[int] = mapped_column(ForeignKey("borrow_requests.id", ondelete="RESTRICT"), index=True)
    actor_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), index=True)
    action: Mapped[str] = mapped_column(String(32))
    from_status: Mapped[str | None] = mapped_column(String(14), nullable=True)
    to_status: Mapped[str] = mapped_column(String(14))
    created_at: Mapped[datetime] = mapped_column(server_default=func.current_timestamp())

    borrow = relationship("BorrowRequest", back_populates="events")
    actor = relationship("User")
