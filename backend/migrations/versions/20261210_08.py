"""System AI daily usage and gift conversations."""

from alembic import op
import sqlalchemy as sa

revision = "20261210_08"
down_revision = "20261012_07"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "xiaoman_usage",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("count", sa.Integer(), nullable=False),
        sa.UniqueConstraint("user_id", "day", name="uq_xiaoman_usage_user_day"),
        sa.CheckConstraint("count >= 0", name="xiaoman_usage_count"),
    )
    op.create_index("ix_xiaoman_usage_user_id", "xiaoman_usage", ["user_id"])
    with op.batch_alter_table("conversations", recreate="always") as batch:
        batch.drop_constraint("conversation_context", type_="check")
        batch.create_check_constraint("conversation_context", "(context_type IN ('sale_item', 'gift_item') AND borrow_request_id IS NULL) OR (context_type = 'borrow_request' AND borrow_request_id IS NOT NULL)")
    op.create_index("uq_conversation_gift_pair", "conversations", ["item_id", "participant_a_id", "participant_b_id"], unique=True, sqlite_where=sa.text("context_type = 'gift_item'"))


def downgrade():
    if op.get_bind().execute(sa.text("SELECT COUNT(*) FROM conversations WHERE context_type='gift_item'")).scalar():
        raise RuntimeError("存在转赠会话，拒绝删除；请使用备份恢复。")
    op.drop_index("uq_conversation_gift_pair", table_name="conversations")
    with op.batch_alter_table("conversations", recreate="always") as batch:
        batch.drop_constraint("conversation_context", type_="check")
        batch.create_check_constraint("conversation_context", "(context_type = 'sale_item' AND borrow_request_id IS NULL) OR (context_type = 'borrow_request' AND borrow_request_id IS NOT NULL)")
    op.drop_table("xiaoman_usage")
