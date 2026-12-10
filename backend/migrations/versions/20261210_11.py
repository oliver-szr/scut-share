"""Link existing sale consultations to the first stage of a trade."""

from alembic import op
import sqlalchemy as sa

revision = "20261210_11"
down_revision = "20261210_10"
branch_labels = None
depends_on = None

OLD_STATUSES = "'pending', 'reserved', 'paid', 'shipped', 'after_sale', 'rejected', 'canceled', 'completed', 'refunded'"


def upgrade():
    with op.batch_alter_table("trade_intents", recreate="always") as batch:
        batch.alter_column("status", existing_type=sa.String(12), type_=sa.String(13))
        batch.drop_constraint("trade_status", type_="check")
        batch.create_check_constraint("trade_status", f"status IN ('communicating', {OLD_STATUSES})")
        batch.drop_index("uq_trade_buyer_active")
        batch.create_index("uq_trade_buyer_active", ["item_id", "buyer_id"], unique=True,
                           sqlite_where=sa.text("status IN ('communicating', 'pending', 'reserved')"))
    op.execute("""
        INSERT INTO trade_intents (item_id, buyer_id, seller_id, price_cents_snapshot, status, created_at, updated_at)
        SELECT c.item_id, c.participant_b_id, c.participant_a_id, i.price_cents, 'communicating', c.created_at, c.updated_at
        FROM conversations AS c
        JOIN items AS i ON i.id = c.item_id AND i.owner_id = c.participant_a_id
        WHERE c.context_type = 'sale_item' AND i.mode = 'sale' AND i.price_cents > 0
          AND NOT EXISTS (
              SELECT 1 FROM trade_intents AS t
              WHERE t.item_id = c.item_id AND t.buyer_id = c.participant_b_id AND t.seller_id = c.participant_a_id
          )
    """)


def downgrade():
    if op.get_bind().execute(sa.text(
        "SELECT 1 FROM trade_intents WHERE status = 'communicating' LIMIT 1"
    )).scalar():
        raise RuntimeError("存在沟通中的交易记录，拒绝降级。")
    with op.batch_alter_table("trade_intents", recreate="always") as batch:
        batch.alter_column("status", existing_type=sa.String(13), type_=sa.String(12))
        batch.drop_constraint("trade_status", type_="check")
        batch.create_check_constraint("trade_status", f"status IN ({OLD_STATUSES})")
        batch.drop_index("uq_trade_buyer_active")
        batch.create_index("uq_trade_buyer_active", ["item_id", "buyer_id"], unique=True,
                           sqlite_where=sa.text("status IN ('pending', 'reserved')"))
