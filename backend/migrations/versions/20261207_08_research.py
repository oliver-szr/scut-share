"""Add borrow event audit trail and research survey responses."""
from alembic import op
import sqlalchemy as sa

revision = "20261207_08"
down_revision = "20261012_07"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "borrow_events",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("borrow_id", sa.Integer(), sa.ForeignKey("borrow_requests.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("actor_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("action", sa.String(32), nullable=False),
        sa.Column("from_status", sa.String(14)),
        sa.Column("to_status", sa.String(14), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.current_timestamp()),
    )
    op.create_index("ix_borrow_events_borrow_id", "borrow_events", ["borrow_id"])
    op.create_index("ix_borrow_events_actor_id", "borrow_events", ["actor_id"])
    op.create_table(
        "survey_responses",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("usage_frequency", sa.String(16), nullable=False),
        sa.Column("common_categories", sa.JSON(), nullable=False),
        sa.Column("current_channels", sa.JSON(), nullable=False),
        sa.Column("pain_points", sa.JSON(), nullable=False),
        sa.Column("willingness", sa.String(16), nullable=False),
        sa.Column("concerns", sa.JSON(), nullable=False),
        sa.Column("preferred_scope", sa.String(16), nullable=False),
        sa.Column("desired_features", sa.JSON(), nullable=False),
        sa.Column("open_comment", sa.String(500)),
        sa.Column("consent", sa.Boolean(), nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.current_timestamp()),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.current_timestamp()),
        sa.UniqueConstraint("user_id", name="uq_survey_responses_user_id"),
    )
    op.create_index("ix_survey_responses_user_id", "survey_responses", ["user_id"])


def downgrade():
    op.drop_table("survey_responses")
    op.drop_table("borrow_events")
