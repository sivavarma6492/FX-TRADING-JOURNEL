"""Hybrid MT5 providers: account identity, cloud link, sync state, cash events.

Backward compatible: only ADDS columns/tables. No trade, account, setting or journal row is removed or changed
except that the new identity/provider columns are filled in for existing accounts.

Revision ID: 0009
Revises: 0008
"""
import sqlalchemy as sa
from alembic import op

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("accounts") as b:
        b.add_column(sa.Column("provider", sa.String(20), nullable=False, server_default="manual"))  # manual | local | cloud | tradelocker
        b.add_column(sa.Column("cloud_account_id", sa.String(64), nullable=True))
        b.add_column(sa.Column("identity_key", sa.String(200), nullable=True))  # platform|server|login (lower case)
        b.add_column(sa.Column("connection_status", sa.String(30), nullable=False, server_default="unknown"))
        b.add_column(sa.Column("last_sync_at", sa.DateTime(timezone=True), nullable=True))
        b.add_column(sa.Column("sync_checkpoint", sa.DateTime(timezone=True), nullable=True))  # newest closed trade time safely imported
        b.add_column(sa.Column("sync_error", sa.Text(), nullable=True))
        b.add_column(sa.Column("sync_failures", sa.Integer(), nullable=False, server_default="0"))
        b.add_column(sa.Column("provider_meta", sa.Text(), nullable=True))  # JSON: region, deploy state... never secrets
    op.create_index("ix_accounts_identity_key", "accounts", ["identity_key"], unique=True)  # NULLs are allowed many times in SQLite

    # Fill in the new columns for accounts that already exist.
    bind = op.get_bind()
    rows = bind.execute(sa.text("SELECT id, platform, server, mt5_login, firm FROM accounts")).fetchall()
    for rid, platform, server, login, firm in rows:
        provider = "local" if login is not None else "manual"
        key = None
        if login is not None and (server or "").strip():
            key = f"{(platform or 'MT5').lower()}|{server.strip().lower()}|{int(login)}"
        try:
            bind.execute(sa.text("UPDATE accounts SET provider=:p, identity_key=:k WHERE id=:i"), {"p": provider, "k": key, "i": rid})
        except Exception:  # two old rows with the same login+server: keep the first identity, leave the other empty
            bind.execute(sa.text("UPDATE accounts SET provider=:p WHERE id=:i"), {"p": provider, "i": rid})

    op.create_table(
        "cash_events",  # deposits and withdrawals (MT5 balance deals); not trades
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("account_id", sa.Integer(), sa.ForeignKey("accounts.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("external_id", sa.String(64), nullable=False),
        sa.Column("time", sa.DateTime(timezone=True), nullable=False),
        sa.Column("amount", sa.Float(), nullable=False),  # + deposit / - withdrawal
        sa.Column("kind", sa.String(20), nullable=False, server_default="balance"),
        sa.Column("comment", sa.String(200), nullable=True),
        sa.UniqueConstraint("account_id", "external_id", name="uq_cash_account_external"),
    )
    op.create_table(
        "sync_logs",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("account_id", sa.Integer(), sa.ForeignKey("accounts.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("provider", sa.String(20), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ok", sa.Integer(), nullable=False),
        sa.Column("imported", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("duplicates", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("error_code", sa.String(40), nullable=True),
        sa.Column("message", sa.String(300), nullable=True),
    )


def downgrade() -> None:
    op.drop_table("sync_logs")
    op.drop_table("cash_events")
    op.drop_index("ix_accounts_identity_key", table_name="accounts")
    with op.batch_alter_table("accounts") as b:
        for c in ("provider_meta", "sync_failures", "sync_error", "sync_checkpoint", "last_sync_at", "connection_status", "identity_key", "cloud_account_id", "provider"):
            b.drop_column(c)
