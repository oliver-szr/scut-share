"""Store application message context and per-participant read positions."""

from alembic import op
import sqlalchemy as sa

revision = "20261210_10"
down_revision = "20261210_09"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("messages", sa.Column("event", sa.String(16)))
    op.add_column("messages", sa.Column("record_id", sa.Integer()))
    op.add_column("conversations", sa.Column("participant_a_last_read_id", sa.Integer()))
    op.add_column("conversations", sa.Column("participant_b_last_read_id", sa.Integer()))
    op.add_column("conversations", sa.Column("borrow_chat_opened", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.execute("""
        UPDATE conversations SET
            participant_a_last_read_id = (SELECT MAX(id) FROM messages WHERE conversation_id = conversations.id),
            participant_b_last_read_id = (SELECT MAX(id) FROM messages WHERE conversation_id = conversations.id)
    """)
    op.execute("UPDATE conversations SET borrow_chat_opened = 1 WHERE context_type = 'borrow_request'")


def downgrade():
    op.drop_column("conversations", "borrow_chat_opened")
    op.drop_column("conversations", "participant_b_last_read_id")
    op.drop_column("conversations", "participant_a_last_read_id")
    op.drop_column("messages", "record_id")
    op.drop_column("messages", "event")
