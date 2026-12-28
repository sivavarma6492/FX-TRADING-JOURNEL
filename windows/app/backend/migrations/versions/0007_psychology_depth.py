"""Psychology depth: thought record fields on reviews, pre-session checks on check-ins.

Revision ID: 0007
Revises: 0006
"""
import sqlalchemy as sa
from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("trade_reviews", sa.Column("thought", sa.Text(), nullable=True))
    op.add_column("trade_reviews", sa.Column("reframe", sa.Text(), nullable=True))
    op.add_column("trade_reviews", sa.Column("biases", sa.Text(), nullable=False, server_default="[]"))
    op.add_column("daily_checkins", sa.Column("ready_checks", sa.Text(), nullable=False, server_default="[]"))


def downgrade() -> None:
    with op.batch_alter_table("daily_checkins") as b:
        b.drop_column("ready_checks")
    with op.batch_alter_table("trade_reviews") as b:
        b.drop_column("biases")
        b.drop_column("reframe")
        b.drop_column("thought")
