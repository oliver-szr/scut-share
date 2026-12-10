from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import selectinload

from app.api.dependencies import AuthenticatedUser, DbSession, require_trusted_origin
from app.core.constants import ItemMode, ItemStatus
from app.db.session import begin_item_write
from app.models.item import Item
from app.models.trade_intent import TradeIntent
from app.schemas.trade import AfterSaleCreate, SimulatedPayment, TradeIntentCreate, TradeListResponse, TradeResponse
from app.services.conversation_events import notify_owner

router = APIRouter(tags=["trades"])
trusted_origin = [Depends(require_trusted_origin)]
REPRICE_ON_PAYMENT = ("communicating", "pending")


def _options():
    return (selectinload(TradeIntent.item).selectinload(Item.images), selectinload(TradeIntent.buyer), selectinload(TradeIntent.seller))


def _payment_price(item: Item, trade: TradeIntent | None) -> int | None:
    if item.mode != ItemMode.SALE or item.status != ItemStatus.PUBLISHED:
        return None
    if trade is not None and trade.status == "reserved":
        return trade.price_cents_snapshot
    if item.availability == "available" and (trade is None or trade.status in REPRICE_ON_PAYMENT):
        return item.price_cents
    return None


def _serialize(trade: TradeIntent) -> TradeResponse:
    return TradeResponse(
        **{name: getattr(trade, name) for name in (
            "id", "item_id", "buyer_id", "seller_id", "price_cents_snapshot", "note", "status",
            "buyer_confirmed_at", "seller_confirmed_at", "created_at", "updated_at", "completed_at",
            "fee_cents_snapshot", "paid_at", "shipped_at", "received_at", "after_sale_reason",
            "after_sale_status", "after_sale_requested_at", "after_sale_resolved_at", "refunded_at",
        )},
        payment_price_cents=_payment_price(trade.item, trade),
        item={"id": trade.item.id, "title": trade.item.title, "images": [
            {"id": image.id, "url": f"/api/items/images/{image.file_name}", "content_type": image.content_type}
            for image in trade.item.images
        ]},
        buyer={"id": trade.buyer.id, "nickname": trade.buyer.nickname},
        seller={"id": trade.seller.id, "nickname": trade.seller.nickname},
    )


def _get_trade(db, trade_id: int, user_id: int) -> TradeIntent:
    trade = db.scalar(select(TradeIntent).options(*_options()).where(
        TradeIntent.id == trade_id, or_(TradeIntent.buyer_id == user_id, TradeIntent.seller_id == user_id),
    ))
    if trade is None:
        raise HTTPException(status_code=404, detail="交易不存在或无权访问。")
    return trade


def _commit(db, trade_id: int, user_id: int) -> TradeResponse:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="交易状态已变化或已有有效申请，请刷新后重试。") from None
    db.expire_all()
    return _serialize(_get_trade(db, trade_id, user_id))


def _require_pending(trade: TradeIntent) -> None:
    if trade.status != "pending":
        raise HTTPException(status_code=409, detail="申请已处理，当前状态不允许此操作。")


def _reject_other_intents(db, trade: TradeIntent) -> None:
    db.execute(update(TradeIntent).where(
        TradeIntent.item_id == trade.item_id, TradeIntent.id != trade.id, TradeIntent.status == "pending",
    ).values(status="rejected", updated_at=datetime.now(UTC)))


def _mark_paid(db, trade: TradeIntent, item: Item) -> None:
    trade.fee_cents_snapshot = max(1, (trade.price_cents_snapshot + 199) // 200)
    trade.paid_at = datetime.now(UTC)
    trade.status = "paid"
    _reject_other_intents(db, trade)
    notify_owner(db, item, trade.buyer_id, "trade_paid", trade.id)


@router.post("/items/{item_id}/trade-intents", response_model=TradeResponse, status_code=201, dependencies=trusted_origin)
def create_intent(item_id: int, payload: TradeIntentCreate, user: AuthenticatedUser, db: DbSession) -> TradeResponse:
    begin_item_write(db)
    item = db.get(Item, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="物品不存在。")
    if item.owner_id == user.id:
        raise HTTPException(status_code=409, detail="不能购买自己发布的物品。")
    if item.mode != ItemMode.SALE or item.status != ItemStatus.PUBLISHED or item.availability != "available":
        raise HTTPException(status_code=409, detail="仅正常在售且未预留的二手商品可以申请购买。")
    trade = db.scalar(select(TradeIntent).where(
        TradeIntent.item_id == item_id, TradeIntent.buyer_id == user.id,
        TradeIntent.status.in_(("communicating", "pending", "reserved", "paid", "shipped", "after_sale")),
    ).limit(1))
    if trade is not None and trade.status != "communicating":
        raise HTTPException(status_code=409, detail="你已有有效购买申请，请到我的交易查看。")
    if trade is None:
        trade = TradeIntent(item_id=item_id, buyer_id=user.id, seller_id=item.owner_id, price_cents_snapshot=item.price_cents)
        db.add(trade)
    trade.status = "pending"
    trade.price_cents_snapshot = item.price_cents
    trade.note = payload.note
    try:
        db.flush()
        notify_owner(db, item, user.id, "trade_requested", trade.id)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="已有有效购买申请，请刷新后重试。") from None
    return _commit(db, trade.id, user.id)


@router.post("/items/{item_id}/simulated-payment", response_model=TradeResponse, dependencies=trusted_origin)
def simulate_payment(item_id: int, payload: SimulatedPayment, user: AuthenticatedUser, db: DbSession) -> TradeResponse:
    begin_item_write(db)
    item = db.get(Item, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="物品不存在。")
    if item.owner_id == user.id or item.mode != ItemMode.SALE:
        raise HTTPException(status_code=409, detail="当前物品不可付款。")

    trade = db.scalar(select(TradeIntent).where(
        TradeIntent.item_id == item_id, TradeIntent.buyer_id == user.id,
        TradeIntent.status.in_(("communicating", "pending", "reserved", "paid", "shipped", "completed", "after_sale", "refunded")),
    ).order_by(TradeIntent.id.desc()).limit(1))
    if trade is not None and trade.paid_at is not None and trade.status != "refunded":
        if payload.price_cents != trade.price_cents_snapshot:
            raise HTTPException(status_code=409, detail="物品价格已变化，请刷新后重试。")
        return _serialize(trade)

    price = _payment_price(item, trade)
    if price is None:
        raise HTTPException(status_code=409, detail="商品已不可购买，请刷新后重试。")
    if payload.price_cents != price:
        raise HTTPException(status_code=409, detail="物品价格已变化，请刷新后重试。")
    if trade is None:
        trade = TradeIntent(item_id=item.id, buyer_id=user.id, seller_id=item.owner_id,
                            price_cents_snapshot=price)
        db.add(trade)
    elif trade.status in REPRICE_ON_PAYMENT:
        trade.price_cents_snapshot = price
    try:
        db.flush()
        _mark_paid(db, trade, item)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="商品或交易状态已变化，请刷新后重试。") from None
    return _commit(db, trade.id, user.id)


@router.get("/trades/mine", response_model=TradeListResponse)
def my_trades(user: AuthenticatedUser, db: DbSession, role: Literal["buyer", "seller"] | None = None,
              page: int = Query(default=1, ge=1, le=10_000), page_size: int = Query(default=20, ge=1, le=50),
              record_id: int | None = Query(default=None, gt=0)) -> TradeListResponse:
    scope = (TradeIntent.buyer_id == user.id if role == "buyer" else TradeIntent.seller_id == user.id if role == "seller"
             else or_(TradeIntent.buyer_id == user.id, TradeIntent.seller_id == user.id))
    if record_id is not None:
        scope = scope & (TradeIntent.id == record_id)
    total = db.scalar(select(func.count()).select_from(TradeIntent).where(scope)) or 0
    trades = db.scalars(select(TradeIntent).options(*_options()).where(scope)
                        .order_by(TradeIntent.created_at.desc(), TradeIntent.id.desc())
                        .offset((page - 1) * page_size).limit(page_size)).all()
    return TradeListResponse(trades=[_serialize(trade) for trade in trades], total=total, page=page, page_size=page_size)


@router.get("/trades/pending-count")
def pending_count(user: AuthenticatedUser, db: DbSession):
    count = db.scalar(select(func.count()).select_from(TradeIntent).where(
        TradeIntent.seller_id == user.id, TradeIntent.status == "pending",
    )) or 0
    return {"count": count}


@router.post("/trades/{trade_id}/accept", response_model=TradeResponse, dependencies=trusted_origin)
def accept(trade_id: int, user: AuthenticatedUser, db: DbSession) -> TradeResponse:
    begin_item_write(db)
    trade = _get_trade(db, trade_id, user.id)
    if trade.seller_id != user.id:
        raise HTTPException(status_code=403, detail="只有卖家可以接受申请。")
    _require_pending(trade)
    if trade.item.mode != ItemMode.SALE or trade.item.status != ItemStatus.PUBLISHED or trade.item.availability != "available":
        raise HTTPException(status_code=409, detail="商品已不可预留，请刷新交易状态。")
    trade.status = "reserved"
    # Rejection and reservation commit together, so other buyers cannot slip in.
    _reject_other_intents(db, trade)
    return _commit(db, trade.id, user.id)


@router.post("/trades/{trade_id}/reject", response_model=TradeResponse, dependencies=trusted_origin)
def reject(trade_id: int, user: AuthenticatedUser, db: DbSession) -> TradeResponse:
    begin_item_write(db)
    trade = _get_trade(db, trade_id, user.id)
    if trade.seller_id != user.id:
        raise HTTPException(status_code=403, detail="只有卖家可以拒绝申请。")
    _require_pending(trade)
    trade.status = "rejected"
    return _commit(db, trade.id, user.id)


@router.post("/trades/{trade_id}/cancel", response_model=TradeResponse, dependencies=trusted_origin)
def cancel(trade_id: int, user: AuthenticatedUser, db: DbSession) -> TradeResponse:
    begin_item_write(db)
    trade = _get_trade(db, trade_id, user.id)
    if trade.status == "pending":
        if trade.buyer_id != user.id:
            raise HTTPException(status_code=403, detail="卖家请使用拒绝申请，只有买家可以取消待处理申请。")
    elif trade.status == "reserved":
        pass
    elif trade.status != "canceled":
        raise HTTPException(status_code=409, detail="当前交易状态不能取消。")
    trade.status = "canceled"
    return _commit(db, trade.id, user.id)


@router.post("/trades/{trade_id}/confirm", response_model=TradeResponse, dependencies=trusted_origin)
def confirm(trade_id: int, user: AuthenticatedUser, db: DbSession) -> TradeResponse:
    _get_trade(db, trade_id, user.id)
    raise HTTPException(status_code=409, detail="请按支付、发货、收货流程完成交易。")


@router.post("/trades/{trade_id}/pay", response_model=TradeResponse, dependencies=trusted_origin)
def pay(trade_id: int, user: AuthenticatedUser, db: DbSession) -> TradeResponse:
    begin_item_write(db)
    trade = _get_trade(db, trade_id, user.id)
    if trade.buyer_id != user.id:
        raise HTTPException(status_code=403, detail="只有买家可以支付。")
    if trade.status != "reserved":
        raise HTTPException(status_code=409, detail="卖家接受购买意向后才可支付。")
    _mark_paid(db, trade, trade.item)
    return _commit(db, trade.id, user.id)


@router.post("/trades/{trade_id}/ship", response_model=TradeResponse, dependencies=trusted_origin)
def ship(trade_id: int, user: AuthenticatedUser, db: DbSession) -> TradeResponse:
    begin_item_write(db)
    trade = _get_trade(db, trade_id, user.id)
    if trade.seller_id != user.id:
        raise HTTPException(status_code=403, detail="只有卖家可以发货。")
    if trade.status != "paid":
        raise HTTPException(status_code=409, detail="买家支付后才可发货。")
    trade.shipped_at = datetime.now(UTC)
    trade.status = "shipped"
    return _commit(db, trade.id, user.id)


@router.post("/trades/{trade_id}/receive", response_model=TradeResponse, dependencies=trusted_origin)
def receive(trade_id: int, user: AuthenticatedUser, db: DbSession) -> TradeResponse:
    begin_item_write(db)
    trade = _get_trade(db, trade_id, user.id)
    if trade.buyer_id != user.id:
        raise HTTPException(status_code=403, detail="只有买家可以确认收货。")
    if trade.status != "shipped":
        raise HTTPException(status_code=409, detail="卖家发货后才可确认收货。")
    now = datetime.now(UTC)
    trade.received_at = now
    trade.buyer_confirmed_at = now
    trade.completed_at = now
    trade.status = "completed"
    return _commit(db, trade.id, user.id)


@router.post("/trades/{trade_id}/after-sale", response_model=TradeResponse, dependencies=trusted_origin)
def request_after_sale(trade_id: int, payload: AfterSaleCreate, user: AuthenticatedUser, db: DbSession) -> TradeResponse:
    begin_item_write(db)
    trade = _get_trade(db, trade_id, user.id)
    if trade.buyer_id != user.id:
        raise HTTPException(status_code=403, detail="只有买家可以申请售后。")
    if trade.status not in ("paid", "shipped", "completed") or trade.after_sale_status is not None or trade.paid_at is None:
        raise HTTPException(status_code=409, detail="当前交易不能申请售后。")
    trade.after_sale_reason = payload.reason
    trade.after_sale_status = "requested"
    trade.after_sale_requested_at = datetime.now(UTC)
    trade.status = "after_sale"
    return _commit(db, trade.id, user.id)


@router.post("/trades/{trade_id}/after-sale/{decision}", response_model=TradeResponse, dependencies=trusted_origin)
def resolve_after_sale(trade_id: int, decision: Literal["approve", "reject"], user: AuthenticatedUser, db: DbSession) -> TradeResponse:
    begin_item_write(db)
    trade = _get_trade(db, trade_id, user.id)
    if trade.seller_id != user.id:
        raise HTTPException(status_code=403, detail="只有卖家可以处理售后。")
    if trade.status != "after_sale" or trade.after_sale_status != "requested":
        raise HTTPException(status_code=409, detail="没有待处理的售后申请。")
    now = datetime.now(UTC)
    trade.after_sale_resolved_at = now
    if decision == "approve":
        trade.after_sale_status = "approved"
        trade.refunded_at = now
        trade.status = "refunded"
    else:
        trade.after_sale_status = "rejected"
        trade.status = "completed" if trade.received_at else "shipped" if trade.shipped_at else "paid"
    return _commit(db, trade.id, user.id)
