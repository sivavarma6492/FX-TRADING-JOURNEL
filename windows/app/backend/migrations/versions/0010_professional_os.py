"""Add private professional journal records; no existing rows rewritten."""
import sqlalchemy as sa
from alembic import op

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None

def upgrade():
    op.add_column("accounts", sa.Column("archived", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.create_table("wallet_entries",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("account_id", sa.Integer(), sa.ForeignKey("accounts.id", ondelete="SET NULL"), nullable=True),
        sa.Column("currency", sa.String(10), nullable=False),
        sa.Column("kind", sa.String(24), nullable=False),
        sa.Column("amount", sa.Numeric(18, 4), nullable=False),
        sa.Column("day", sa.String(10), nullable=False),
        sa.Column("notes", sa.Text(), nullable=False))
    op.create_index("ix_wallet_entries_account_id", "wallet_entries", ["account_id"])
    op.create_table("professional_profiles",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("kind", sa.String(20), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("payload", sa.Text(), nullable=False),
        sa.UniqueConstraint("kind", "name", name="uq_professional_profile_name"))
    op.create_table("professional_reviews",
        sa.Column("trade_id", sa.Integer(), sa.ForeignKey("trades.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("payload", sa.Text(), nullable=False))

def downgrade():
    # Downgrade discards 7.0-only records; restore the pre-upgrade backup instead.
    op.drop_table("professional_reviews")
    op.drop_table("professional_profiles")
    op.drop_table("wallet_entries")
    op.drop_column("accounts", "archived")
