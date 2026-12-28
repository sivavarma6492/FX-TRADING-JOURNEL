"""Database tables. Changing these requires a new Alembic migration."""
from datetime import datetime, timezone

from sqlalchemy import (
    DateTime,
    Numeric,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Account(Base):
    __tablename__ = "accounts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120), unique=True)
    broker: Mapped[str] = mapped_column(String(120), default="")
    account_type: Mapped[str] = mapped_column(String(60), default="")
    platform: Mapped[str] = mapped_column(String(30), default="MT5")
    mt5_login: Mapped[int | None] = mapped_column(Integer, nullable=True)
    server: Mapped[str] = mapped_column(String(120), default="")
    leverage: Mapped[int | None] = mapped_column(Integer, nullable=True)
    firm: Mapped[str | None] = mapped_column(String(40), nullable=True)  # detected prop firm / broker label
    auto_created: Mapped[bool] = mapped_column(default=False)  # created from a connected MT5 account
    balance_calibrated: Mapped[bool] = mapped_column(default=False)  # starting balance derived from MT5
    currency: Mapped[str] = mapped_column(String(10), default="USD")
    starting_balance: Mapped[float] = mapped_column(Float, default=0.0)
    is_active: Mapped[bool] = mapped_column(default=True)
    archived: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    # Hybrid MT5 (migration 0009). identity_key = "platform|server|login" so two brokers with the same login never mix.
    provider: Mapped[str] = mapped_column(String(20), default="manual")  # manual | local | cloud | tradelocker
    cloud_account_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    identity_key: Mapped[str | None] = mapped_column(String(200), nullable=True, unique=True)
    connection_status: Mapped[str] = mapped_column(String(30), default="unknown")
    last_sync_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    sync_checkpoint: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    sync_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    sync_failures: Mapped[int] = mapped_column(Integer, default=0)
    provider_meta: Mapped[str | None] = mapped_column(Text, nullable=True)  # JSON, never secrets

    trades: Mapped[list["Trade"]] = relationship(back_populates="account", cascade="all, delete-orphan")


class Trade(Base):
    __tablename__ = "trades"
    __table_args__ = (
        # Prevents importing the same MT5 position twice.
        UniqueConstraint("account_id", "external_id", name="uq_trade_account_external"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="CASCADE"), index=True)
    source: Mapped[str] = mapped_column(String(20), default="manual")  # manual | mt5
    external_id: Mapped[str | None] = mapped_column(String(64), nullable=True)  # MT5 position id

    symbol: Mapped[str] = mapped_column(String(30), index=True)
    direction: Mapped[str] = mapped_column(String(4))  # BUY | SELL
    entry_price: Mapped[float] = mapped_column(Float)
    exit_price: Mapped[float | None] = mapped_column(Float, nullable=True)
    stop_loss: Mapped[float | None] = mapped_column(Float, nullable=True)
    take_profit: Mapped[float | None] = mapped_column(Float, nullable=True)
    lot_size: Mapped[float] = mapped_column(Float)
    entry_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    exit_time: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    gross_pl: Mapped[float | None] = mapped_column(Float, nullable=True)
    commission: Mapped[float] = mapped_column(Float, default=0.0)
    swap: Mapped[float] = mapped_column(Float, default=0.0)
    net_pl: Mapped[float | None] = mapped_column(Float, nullable=True)
    risk_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    rr_ratio: Mapped[float | None] = mapped_column(Float, nullable=True)

    session: Mapped[str | None] = mapped_column(String(30), nullable=True)
    strategy: Mapped[str | None] = mapped_column(String(80), nullable=True)
    setup_quality: Mapped[int | None] = mapped_column(Integer, nullable=True)  # 1-5
    emotion_before: Mapped[str | None] = mapped_column(String(40), nullable=True)
    emotion_during: Mapped[str | None] = mapped_column(String(40), nullable=True)
    emotion_after: Mapped[str | None] = mapped_column(String(40), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    account: Mapped[Account] = relationship(back_populates="trades")
    screenshots: Mapped[list["TradeScreenshot"]] = relationship(
        back_populates="trade", cascade="all, delete-orphan"
    )


class TradeScreenshot(Base):
    __tablename__ = "trade_screenshots"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    trade_id: Mapped[int] = mapped_column(ForeignKey("trades.id", ondelete="CASCADE"), index=True)
    filename: Mapped[str] = mapped_column(String(255))
    screenshot_type: Mapped[str] = mapped_column(String(40), default="trade_chart")
    title: Mapped[str | None] = mapped_column(String(160), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    trade: Mapped[Trade] = relationship(back_populates="screenshots")


class AppSetting(Base):
    """Small key/value store for app preferences (MT5 options now; funded rules and AI model later)."""

    __tablename__ = "app_settings"

    key: Mapped[str] = mapped_column(String(80), primary_key=True)
    value: Mapped[str] = mapped_column(Text, default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class Notification(Base):
    """Events shown in the notification center and the MT5 activity timeline."""

    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    kind: Mapped[str] = mapped_column(String(40))  # mt5_connected, trade_imported, backup_created, ...
    category: Mapped[str] = mapped_column(String(20), default="system", index=True)  # mt5 | database | backup | risk | system
    level: Mapped[str] = mapped_column(String(10), default="info")  # info | success | warning | error
    title: Mapped[str] = mapped_column(String(160))
    message: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

class FundedAccountProfile(Base):
    __tablename__ = "funded_account_profiles"
    __table_args__ = (UniqueConstraint("account_id", name="uq_funded_profile_account"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="CASCADE"), index=True)
    firm_name: Mapped[str] = mapped_column(String(120))
    profile_name: Mapped[str] = mapped_column(String(120))
    account_type: Mapped[str] = mapped_column(String(80), default="Funded")
    rules_json: Mapped[str] = mapped_column(Text, default="{}")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    @property
    def rules(self) -> dict:
        import json
        try:
            value = json.loads(self.rules_json or "{}")
            return value if isinstance(value, dict) else {}
        except (TypeError, ValueError):
            return {}


class FundedAccountSnapshot(Base):
    __tablename__ = "funded_account_snapshots"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    profile_id: Mapped[int] = mapped_column(ForeignKey("funded_account_profiles.id", ondelete="CASCADE"), index=True)
    balance: Mapped[float | None] = mapped_column(Float, nullable=True)
    equity: Mapped[float | None] = mapped_column(Float, nullable=True)
    daily_profit: Mapped[float] = mapped_column(Float, default=0.0)
    total_profit: Mapped[float] = mapped_column(Float, default=0.0)
    status: Mapped[str] = mapped_column(String(30))
    captured_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class FundedPayoutRecord(Base):
    __tablename__ = "funded_payout_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    profile_id: Mapped[int] = mapped_column(ForeignKey("funded_account_profiles.id", ondelete="CASCADE"), index=True)
    amount: Mapped[float] = mapped_column(Float)
    currency: Mapped[str] = mapped_column(String(10), default="USD")
    status: Mapped[str] = mapped_column(String(30), default="requested")
    requested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    reference: Mapped[str | None] = mapped_column(String(120), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class AchievementCertificate(Base):
    __tablename__ = "achievement_certificates"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    profile_id: Mapped[int | None] = mapped_column(ForeignKey("funded_account_profiles.id", ondelete="SET NULL"), nullable=True, index=True)
    broker_name: Mapped[str] = mapped_column(String(120), default="")
    title: Mapped[str] = mapped_column(String(180))
    category: Mapped[str] = mapped_column(String(50))
    achievement_date: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    original_filename: Mapped[str] = mapped_column(String(255))
    stored_filename: Mapped[str] = mapped_column(String(255), unique=True)
    content_type: Mapped[str] = mapped_column(String(100))
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AchievementMilestone(Base):
    __tablename__ = "achievement_milestones"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    profile_id: Mapped[int | None] = mapped_column(ForeignKey("funded_account_profiles.id", ondelete="SET NULL"), nullable=True, index=True)
    broker_name: Mapped[str] = mapped_column(String(120), default="")
    title: Mapped[str] = mapped_column(String(180))
    category: Mapped[str] = mapped_column(String(50), default="milestone")
    achieved_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    certificate_id: Mapped[int | None] = mapped_column(ForeignKey("achievement_certificates.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class EarningsGoal(Base):
    __tablename__ = "earnings_goals"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    label: Mapped[str] = mapped_column(String(120))
    period: Mapped[str] = mapped_column(String(20))
    target_amount: Mapped[float] = mapped_column(Float)
    currency: Mapped[str] = mapped_column(String(10), default="USD")
    broker_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class TradeReview(Base):
    """Your own post-trade review: did you follow the plan, what went wrong, what you learned."""
    __tablename__ = "trade_reviews"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    trade_id: Mapped[int] = mapped_column(ForeignKey("trades.id", ondelete="CASCADE"), unique=True, index=True)
    followed_plan: Mapped[int | None] = mapped_column(Integer, nullable=True)  # 1 yes, 0 no
    discipline: Mapped[int | None] = mapped_column(Integer, nullable=True)  # 1-5
    mistakes: Mapped[str] = mapped_column(Text, default="[]")  # JSON list of tags
    lesson: Mapped[str | None] = mapped_column(Text, nullable=True)
    thought: Mapped[str | None] = mapped_column(Text, nullable=True)  # the automatic thought in the moment
    reframe: Mapped[str | None] = mapped_column(Text, nullable=True)  # a more balanced thought
    biases: Mapped[str] = mapped_column(Text, default="[]")  # JSON list of thinking-trap tags
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class DailyCheckin(Base):
    """One note per day about your state of mind. Numbers are your own ratings, 1 (low) to 5 (high)."""
    __tablename__ = "daily_checkins"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    day: Mapped[str] = mapped_column(String(10), unique=True, index=True)  # YYYY-MM-DD
    mood: Mapped[int | None] = mapped_column(Integer, nullable=True)
    focus: Mapped[int | None] = mapped_column(Integer, nullable=True)
    stress: Mapped[int | None] = mapped_column(Integer, nullable=True)
    sleep_hours: Mapped[float | None] = mapped_column(Float, nullable=True)
    plan: Mapped[str | None] = mapped_column(Text, nullable=True)
    reflection: Mapped[str | None] = mapped_column(Text, nullable=True)
    ready_checks: Mapped[str] = mapped_column(Text, default="[]")  # JSON list of ticked pre-session checks
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class SavedReport(Base):
    """A generated report kept for later (computed numbers plus optional AI commentary)."""
    __tablename__ = "saved_reports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    title: Mapped[str] = mapped_column(String(200))
    period: Mapped[str] = mapped_column(String(20))
    account_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    markdown: Mapped[str] = mapped_column(Text)
    has_ai: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class CashEvent(Base):
    """A deposit or withdrawal (MT5 balance deal). Kept apart from trades so statistics are not distorted."""

    __tablename__ = "cash_events"
    __table_args__ = (UniqueConstraint("account_id", "external_id", name="uq_cash_account_external"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="CASCADE"), index=True)
    external_id: Mapped[str] = mapped_column(String(64))
    time: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    amount: Mapped[float] = mapped_column(Float)
    kind: Mapped[str] = mapped_column(String(20), default="balance")
    comment: Mapped[str | None] = mapped_column(String(200), nullable=True)


class SyncLog(Base):
    __tablename__ = "sync_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="CASCADE"), index=True)
    provider: Mapped[str] = mapped_column(String(20))
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ok: Mapped[int] = mapped_column(Integer)
    imported: Mapped[int] = mapped_column(Integer, default=0)
    duplicates: Mapped[int] = mapped_column(Integer, default=0)
    error_code: Mapped[str | None] = mapped_column(String(40), nullable=True)
    message: Mapped[str | None] = mapped_column(String(300), nullable=True)


class WalletEntry(Base):
    __tablename__ = "wallet_entries"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    account_id: Mapped[int | None] = mapped_column(ForeignKey("accounts.id", ondelete="SET NULL"), index=True)
    currency: Mapped[str] = mapped_column(String(10))
    kind: Mapped[str] = mapped_column(String(24))
    amount = mapped_column(Numeric(18, 4))
    day: Mapped[str] = mapped_column(String(10))
    notes: Mapped[str] = mapped_column(Text, default="")


class ProfessionalProfile(Base):
    __tablename__ = "professional_profiles"
    __table_args__ = (UniqueConstraint("kind", "name", name="uq_professional_profile_name"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    kind: Mapped[str] = mapped_column(String(20))
    name: Mapped[str] = mapped_column(String(120))
    payload: Mapped[str] = mapped_column(Text)


class ProfessionalReview(Base):
    __tablename__ = "professional_reviews"
    trade_id: Mapped[int] = mapped_column(ForeignKey("trades.id", ondelete="CASCADE"), primary_key=True)
    payload: Mapped[str] = mapped_column(Text)
