"""account details from MT5 + notifications table

Revision ID: 0003
Revises: 0002
"""
import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("accounts") as batch:
        batch.add_column(sa.Column("server", sa.String(120), nullable=False, server_default=""))
        batch.add_column(sa.Column("leverage", sa.Integer(), nullable=True))
        batch.add_column(sa.Column("firm", sa.String(40), nullable=True))
        batch.add_column(sa.Column("auto_created", sa.Boolean(), nullable=False, server_default=sa.false()))
        batch.add_column(sa.Column("balance_calibrated", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.create_table(
        "notifications",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("kind", sa.String(40), nullable=False),
        sa.Column("category", sa.String(20), nullable=False, server_default="system"),
        sa.Column("level", sa.String(10), nullable=False, server_default="info"),
        sa.Column("title", sa.String(160), nullable=False),
        sa.Column("message", sa.Text(), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_notifications_category", "notifications", ["category"])
    op.create_index("ix_notifications_created_at", "notifications", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_notifications_created_at", "notifications")
    op.drop_index("ix_notifications_category", "notifications")
    op.drop_table("notifications")
    with op.batch_alter_table("accounts") as batch:
        for col in ("balance_calibrated", "auto_created", "firm", "leverage", "server"):
            batch.drop_column(col)
