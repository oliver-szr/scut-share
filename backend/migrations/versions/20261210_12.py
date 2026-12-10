"""Persist first-login guide completion."""

from alembic import op
import sqlalchemy as sa

revision = "20261210_12"
down_revision = "20261210_11"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("users", sa.Column("guide_completed_at", sa.DateTime(), nullable=True))
    op.execute("UPDATE users SET guide_completed_at = CURRENT_TIMESTAMP")


def downgrade():
    with op.batch_alter_table("users") as batch:
        batch.drop_column("guide_completed_at")
