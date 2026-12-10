"""Add payment, delivery and after-sale state to trades."""

from alembic import op
import sqlalchemy as sa

revision = "20261210_09"
down_revision = "20261210_08"
branch_labels = None
depends_on = None

ACTIVE = "status IN ('reserved', 'paid', 'shipped', 'after_sale', 'completed', 'refunded')"
OLD_ACTIVE = "status IN ('reserved', 'completed')"


def upgrade():
    with op.batch_alter_table("trade_intents", recreate="always") as batch:
        batch.add_column(sa.Column("fee_cents_snapshot", sa.Integer()))
        batch.add_column(sa.Column("paid_at", sa.DateTime()))
        batch.add_column(sa.Column("shipped_at", sa.DateTime()))
        batch.add_column(sa.Column("received_at", sa.DateTime()))
        batch.add_column(sa.Column("after_sale_reason", sa.String(300)))
        batch.add_column(sa.Column("after_sale_status", sa.String(9)))
        batch.add_column(sa.Column("after_sale_requested_at", sa.DateTime()))
        batch.add_column(sa.Column("after_sale_resolved_at", sa.DateTime()))
        batch.add_column(sa.Column("refunded_at", sa.DateTime()))
        batch.alter_column("status", existing_type=sa.String(9), type_=sa.String(12))
        batch.drop_constraint("trade_status", type_="check")
        batch.drop_constraint("trade_completion", type_="check")
        batch.create_check_constraint("trade_status", "status IN ('pending', 'reserved', 'paid', 'shipped', 'after_sale', 'rejected', 'canceled', 'completed', 'refunded')")
        batch.create_check_constraint("trade_completion", "status != 'completed' OR completed_at IS NOT NULL")
        batch.create_check_constraint("trade_paid", "status NOT IN ('paid', 'shipped', 'after_sale', 'refunded') OR paid_at IS NOT NULL")
        batch.drop_index("uq_trade_item_committed")
        batch.create_index("uq_trade_item_committed", ["item_id"], unique=True, sqlite_where=sa.text(ACTIVE))


def downgrade():
    if op.get_bind().execute(sa.text("SELECT COUNT(*) FROM trade_intents WHERE status NOT IN ('pending', 'reserved', 'rejected', 'canceled', 'completed')")).scalar():
        raise RuntimeError("存在新交易状态，拒绝降级。")
    with op.batch_alter_table("trade_intents", recreate="always") as batch:
        batch.drop_constraint("trade_paid", type_="check")
        batch.drop_constraint("trade_completion", type_="check")
        batch.drop_constraint("trade_status", type_="check")
        batch.create_check_constraint("trade_status", "status IN ('pending', 'reserved', 'rejected', 'canceled', 'completed')")
        batch.create_check_constraint("trade_completion", "status != 'completed' OR (buyer_confirmed_at IS NOT NULL AND seller_confirmed_at IS NOT NULL AND completed_at IS NOT NULL)")
        batch.drop_index("uq_trade_item_committed")
        batch.create_index("uq_trade_item_committed", ["item_id"], unique=True, sqlite_where=sa.text(OLD_ACTIVE))
        for name in ("fee_cents_snapshot", "paid_at", "shipped_at", "received_at", "after_sale_reason", "after_sale_status", "after_sale_requested_at", "after_sale_resolved_at", "refunded_at"):
            batch.drop_column(name)
        batch.alter_column("status", existing_type=sa.String(12), type_=sa.String(9))
