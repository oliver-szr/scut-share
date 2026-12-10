from datetime import UTC, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.item import ItemImageResponse, PublicOwner

TradeStatus = Literal["communicating", "pending", "reserved", "paid", "shipped", "after_sale", "rejected", "canceled", "completed", "refunded"]


class SimulatedPayment(BaseModel):
    model_config = ConfigDict(extra="forbid")
    price_cents: int = Field(gt=0, le=100_000_000, strict=True)


class TradeIntentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    note: str | None = Field(default=None, max_length=300)

    @field_validator("note")
    @classmethod
    def strip_note(cls, value):
        return value.strip() or None if value is not None else None


class AfterSaleCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    reason: str = Field(min_length=2, max_length=300)

    @field_validator("reason")
    @classmethod
    def strip_reason(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 2:
            raise ValueError("请填写售后原因。")
        return value


class TradeItemResponse(BaseModel):
    id: int
    title: str
    images: list[ItemImageResponse]


class TradeResponse(BaseModel):
    id: int
    item_id: int
    buyer_id: int
    seller_id: int
    price_cents_snapshot: int
    payment_price_cents: int | None
    note: str | None
    status: TradeStatus
    buyer_confirmed_at: datetime | None
    seller_confirmed_at: datetime | None
    created_at: datetime
    updated_at: datetime
    completed_at: datetime | None
    fee_cents_snapshot: int | None
    paid_at: datetime | None
    shipped_at: datetime | None
    received_at: datetime | None
    after_sale_reason: str | None
    after_sale_status: Literal["requested", "approved", "rejected"] | None
    after_sale_requested_at: datetime | None
    after_sale_resolved_at: datetime | None
    refunded_at: datetime | None
    item: TradeItemResponse
    buyer: PublicOwner
    seller: PublicOwner

    @field_validator("buyer_confirmed_at", "seller_confirmed_at", "created_at", "updated_at", "completed_at", "paid_at", "shipped_at", "received_at", "after_sale_requested_at", "after_sale_resolved_at", "refunded_at")
    @classmethod
    def utc_timestamp(cls, value):
        if value is None:
            return None
        return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)


class TradeListResponse(BaseModel):
    trades: list[TradeResponse]
    total: int
    page: int
    page_size: int
