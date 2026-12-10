from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.conversation import Conversation, Message
from app.models.item import Item


def get_or_create_conversation(db: Session, context: str, item_id: int, owner_id: int,
                               other_id: int, borrow_id: int | None = None) -> tuple[Conversation, bool]:
    conversation = db.scalar(select(Conversation).where(
        Conversation.context_type == context, Conversation.item_id == item_id,
        Conversation.participant_a_id == owner_id, Conversation.participant_b_id == other_id,
        Conversation.borrow_request_id == borrow_id,
    ))
    if conversation is not None:
        return conversation, False

    conversation = Conversation(context_type=context, item_id=item_id, borrow_request_id=borrow_id,
                                participant_a_id=owner_id, participant_b_id=other_id)
    db.add(conversation)
    db.flush()
    return conversation, True


def add_conversation_event(db: Session, conversation: Conversation, sender_id: int,
                           event: str, content: str, record_id: int | None = None) -> None:
    now = datetime.now(UTC)
    db.add(Message(conversation_id=conversation.id, sender_id=sender_id, content=content,
                   event=event, record_id=record_id, created_at=now))
    conversation.updated_at = now


def notify_owner(db: Session, item: Item, applicant_id: int, event: str, record_id: int) -> None:
    context, message = {
        "trade_requested": ("sale_item", f"我想购买「{item.title}」，请你查看购买意向。"),
        "trade_paid": ("sale_item", f"我已完成「{item.title}」的模拟付款，请你查看交易并确认发货。"),
        "gift_requested": ("gift_item", f"我对你的「{item.title}」很感兴趣，想申请领取，请你审批。"),
        "borrow_requested": ("borrow_request", f"我对你的「{item.title}」很感兴趣，想申请借用，请你审批。"),
    }[event]
    conversation, _ = get_or_create_conversation(
        db, context, item.id, item.owner_id, applicant_id,
        borrow_id=record_id if event == "borrow_requested" else None,
    )
    add_conversation_event(db, conversation, applicant_id, event, message, record_id)
