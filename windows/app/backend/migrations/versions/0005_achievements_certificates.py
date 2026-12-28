"""Payout achievements, certificates and richer trade screenshots.

Revision ID: 0005
Revises: 0004
"""
import sqlalchemy as sa
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("trade_screenshots", sa.Column("screenshot_type", sa.String(40), nullable=False, server_default="trade_chart"))
    op.add_column("trade_screenshots", sa.Column("title", sa.String(160), nullable=True))
    op.add_column("trade_screenshots", sa.Column("description", sa.Text(), nullable=True))
    op.create_table(
        "achievement_certificates",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("profile_id", sa.Integer(), sa.ForeignKey("funded_account_profiles.id", ondelete="SET NULL"), nullable=True),
        sa.Column("broker_name", sa.String(120), nullable=False, server_default=""),
        sa.Column("title", sa.String(180), nullable=False),
        sa.Column("category", sa.String(50), nullable=False),
        sa.Column("achievement_date", sa.DateTime(timezone=True), nullable=True),
        sa.Column("original_filename", sa.String(255), nullable=False),
        sa.Column("stored_filename", sa.String(255), nullable=False, unique=True),
        sa.Column("content_type", sa.String(100), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_achievement_certificates_profile_id", "achievement_certificates", ["profile_id"])
    op.create_table(
        "achievement_milestones",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("profile_id", sa.Integer(), sa.ForeignKey("funded_account_profiles.id", ondelete="SET NULL"), nullable=True),
        sa.Column("broker_name", sa.String(120), nullable=False, server_default=""),
        sa.Column("title", sa.String(180), nullable=False),
        sa.Column("category", sa.String(50), nullable=False, server_default="milestone"),
        sa.Column("achieved_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("certificate_id", sa.Integer(), sa.ForeignKey("achievement_certificates.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_achievement_milestones_profile_id", "achievement_milestones", ["profile_id"])
    op.create_table(
        "earnings_goals",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("label", sa.String(120), nullable=False),
        sa.Column("period", sa.String(20), nullable=False),
        sa.Column("target_amount", sa.Float(), nullable=False),
        sa.Column("currency", sa.String(10), nullable=False, server_default="USD"),
        sa.Column("broker_name", sa.String(120), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("earnings_goals")
    op.drop_index("ix_achievement_milestones_profile_id", table_name="achievement_milestones")
    op.drop_table("achievement_milestones")
    op.drop_index("ix_achievement_certificates_profile_id", table_name="achievement_certificates")
    op.drop_table("achievement_certificates")
    op.drop_column("trade_screenshots", "description")
    op.drop_column("trade_screenshots", "title")
    op.drop_column("trade_screenshots", "screenshot_type")
