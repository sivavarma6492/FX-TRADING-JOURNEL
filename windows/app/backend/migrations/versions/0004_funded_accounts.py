"""funded account profiles, snapshots and payout history

Revision ID: 0004
Revises: 0003
"""
import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "funded_account_profiles",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("account_id", sa.Integer(), sa.ForeignKey("accounts.id", ondelete="CASCADE"), nullable=False),
        sa.Column("firm_name", sa.String(120), nullable=False),
        sa.Column("profile_name", sa.String(120), nullable=False),
        sa.Column("account_type", sa.String(80), nullable=False, server_default="Funded"),
        sa.Column("rules_json", sa.Text(), nullable=False, server_default="{}"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("account_id", name="uq_funded_profile_account"),
    )
    op.create_index("ix_funded_account_profiles_account_id", "funded_account_profiles", ["account_id"])
    op.create_table(
        "funded_account_snapshots",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("profile_id", sa.Integer(), sa.ForeignKey("funded_account_profiles.id", ondelete="CASCADE"), nullable=False),
        sa.Column("balance", sa.Float(), nullable=True),
        sa.Column("equity", sa.Float(), nullable=True),
        sa.Column("daily_profit", sa.Float(), nullable=False, server_default="0"),
        sa.Column("total_profit", sa.Float(), nullable=False, server_default="0"),
        sa.Column("status", sa.String(30), nullable=False),
        sa.Column("captured_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_funded_account_snapshots_profile_id", "funded_account_snapshots", ["profile_id"])
    op.create_table(
        "funded_payout_records",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("profile_id", sa.Integer(), sa.ForeignKey("funded_account_profiles.id", ondelete="CASCADE"), nullable=False),
        sa.Column("amount", sa.Float(), nullable=False),
        sa.Column("currency", sa.String(10), nullable=False),
        sa.Column("status", sa.String(30), nullable=False, server_default="requested"),
        sa.Column("requested_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("paid_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("reference", sa.String(120), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
    )
    op.create_index("ix_funded_payout_records_profile_id", "funded_payout_records", ["profile_id"])


def downgrade() -> None:
    op.drop_index("ix_funded_payout_records_profile_id", table_name="funded_payout_records")
    op.drop_table("funded_payout_records")
    op.drop_index("ix_funded_account_snapshots_profile_id", table_name="funded_account_snapshots")
    op.drop_table("funded_account_snapshots")
    op.drop_index("ix_funded_account_profiles_account_id", table_name="funded_account_profiles")
    op.drop_table("funded_account_profiles")
