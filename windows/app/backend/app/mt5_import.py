"""Turns MT5 deals into journal trades.

An MT5 "position" is built from deals: one or more ENTRY_IN deals that open it and one or more
ENTRY_OUT deals that close it. We turn each fully closed position into ONE journal trade:
  entry price / exit price = volume-weighted averages, lot size = total volume opened,
  gross P/L = sum of deal profits, commission and swap = sums over all its deals.
MT5 position id is stored as external_id, so a position is never imported twice and later edits you
make in the journal (notes, emotions, strategy...) are never overwritten.
"""
import logging
from datetime import datetime, timedelta, timezone
from typing import Any

from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import models
from .mt5_client import Mt5Gateway
from .trade_rules import prepare, session_for
from .trade_schemas import TradeCreate

log = logging.getLogger(__name__)

DEAL_BUY, DEAL_SELL = 0, 1
ENTRY_IN, ENTRY_OUT, ENTRY_INOUT, ENTRY_OUT_BY = 0, 1, 2, 3
VOLUME_EPS = 1e-6


def broker_time_to_utc(seconds: int, server_offset_hours: float) -> datetime:
    """MT5 reports broker wall-clock time as if it were UTC. Subtract the broker's UTC offset to get real UTC."""
    return datetime.fromtimestamp(seconds, tz=timezone.utc) - timedelta(hours=server_offset_hours)


def _vwap(deals: list[Any]) -> float:
    volume = sum(d.volume for d in deals)
    return sum(d.price * d.volume for d in deals) / volume


def build_candidates(deals: list[Any], orders: list[Any], server_offset_hours: float) -> tuple[list[dict], list[dict]]:
    """Returns (trades ready to validate, skipped positions with reasons)."""
    by_position: dict[int, list[Any]] = {}
    for d in deals:
        if d.type in (DEAL_BUY, DEAL_SELL) and d.position_id:  # balance, credit, bonus... are not trades
            by_position.setdefault(d.position_id, []).append(d)
    orders_by_ticket = {o.ticket: o for o in orders}
    orders_by_position: dict[int, list[Any]] = {}
    for o in orders:
        orders_by_position.setdefault(o.position_id, []).append(o)

    candidates: list[dict] = []
    skipped: list[dict] = []
    for pid, group in sorted(by_position.items()):
        group.sort(key=lambda d: (d.time, d.ticket))
        ins = [d for d in group if d.entry == ENTRY_IN]
        outs = [d for d in group if d.entry in (ENTRY_OUT, ENTRY_OUT_BY)]
        symbol = group[0].symbol
        if any(d.entry == ENTRY_INOUT for d in group):
            skipped.append({"position_id": pid, "symbol": symbol, "reason": "Position reversal (IN/OUT deal) is not supported yet; add it manually."})
            continue
        if not ins:
            skipped.append({"position_id": pid, "symbol": symbol, "reason": "Opening deal is outside the date range. Sync from an earlier date."})
            continue
        vol_in, vol_out = sum(d.volume for d in ins), sum(d.volume for d in outs)
        if not outs or abs(vol_in - vol_out) > VOLUME_EPS:
            skipped.append({"position_id": pid, "symbol": symbol, "status": "open",
                            "reason": "Still open or only partly closed; it will import once fully closed."})
            continue

        # SL/TP come from the order that opened the position (later modifications are not visible in history).
        opening = orders_by_ticket.get(ins[0].order)
        if opening is None and orders_by_position.get(pid):
            opening = sorted(orders_by_position[pid], key=lambda o: o.ticket)[0]
        sl = float(opening.sl) if opening is not None and opening.sl and opening.sl > 0 else None
        tp = float(opening.tp) if opening is not None and opening.tp and opening.tp > 0 else None

        comments = []
        for d in group:
            c = (getattr(d, "comment", "") or "").strip()
            if c and c not in comments:
                comments.append(c)
        note = f"Imported from MT5 (position #{pid})" + (f" | MT5 comment: {'; '.join(comments)[:200]}" if comments else "")

        entry_time = broker_time_to_utc(ins[0].time, server_offset_hours)
        candidates.append({
            "position_id": pid,
            "data": {
                "symbol": symbol,
                "direction": "BUY" if ins[0].type == DEAL_BUY else "SELL",
                "entry_price": round(_vwap(ins), 8),
                "exit_price": round(_vwap(outs), 8),
                "stop_loss": sl,
                "take_profit": tp,
                "lot_size": round(vol_in, 8),
                "entry_time": entry_time,
                "exit_time": broker_time_to_utc(outs[-1].time, server_offset_hours),
                "gross_pl": round(sum(d.profit for d in group), 2),
                "commission": round(sum(d.commission + getattr(d, "fee", 0.0) for d in group), 2),
                "swap": round(sum(d.swap for d in group), 2),
                "session": session_for(entry_time.hour),
                "notes": note,
            },
        })
    return candidates, skipped


def import_history(db: Session, account: models.Account, gateway: Mt5Gateway, date_from: datetime,
                   server_offset_hours: float) -> dict:
    """Import all fully closed positions since date_from (UTC) into the given journal account (local MT5 terminal)."""
    now = datetime.now(timezone.utc)
    # Query with a generous margin: broker time can be several hours away from UTC.
    query_from = (date_from - timedelta(days=2)).replace(tzinfo=None)
    query_to = (now + timedelta(days=2)).replace(tzinfo=None)
    deals = gateway.history_deals(query_from, query_to)
    orders = gateway.history_orders(query_from, query_to)
    return import_deals(db, account, deals, orders, date_from, server_offset_hours, source="mt5")


def import_deals(db: Session, account: models.Account, deals: list[Any], orders: list[Any], date_from: datetime,
                 server_offset_hours: float, source: str = "mt5") -> dict:
    """Shared by the local and cloud providers. Idempotent: a position already imported for THIS account is skipped."""
    candidates, skipped = build_candidates(deals, orders, server_offset_hours)
    existing = set(db.scalars(select(models.Trade.external_id).where(
        models.Trade.account_id == account.id, models.Trade.external_id.is_not(None))).all())

    imported, duplicates, invalid = [], 0, []
    for c in candidates:
        ext = str(c["position_id"])
        data = c["data"]
        if data["exit_time"] < date_from.astimezone(timezone.utc):
            continue  # closed before the requested range: only the margin brought it in
        if ext in existing:
            duplicates += 1
            continue
        payload = {"account_id": account.id, **data}
        trade_in = None
        notes = data["notes"]
        for attempt in ("as-is", "without SL/TP"):
            if attempt == "without SL/TP":
                payload = {**payload, "stop_loss": None, "take_profit": None}
                notes = data["notes"] + " | SL/TP at open were not valid for this direction and were left blank"
                payload["notes"] = notes
            try:
                trade_in = TradeCreate.model_validate(payload)
                break
            except ValidationError as exc:
                last_error = "; ".join(e["msg"].replace("Value error, ", "") for e in exc.errors())
        if trade_in is None:
            invalid.append({"position_id": c["position_id"], "symbol": data["symbol"], "reason": last_error})
            continue
        trade = models.Trade(source=source, external_id=ext, **prepare(trade_in.model_dump()))
        db.add(trade)
        try:
            db.commit()
            imported.append({"position_id": c["position_id"], "symbol": trade.symbol, "net_pl": trade.net_pl})
            existing.add(ext)
        except IntegrityError:  # another sync got there first
            db.rollback()
            duplicates += 1

    still_open = [s for s in skipped if s.get("status") == "open"]
    other_skipped = [s for s in skipped if s.get("status") != "open"]
    return {
        "imported": len(imported),
        "duplicates_skipped": duplicates,
        "still_open": len(still_open),
        "skipped": other_skipped + invalid,
        "imported_trades": imported,
        "range_from": date_from.isoformat(),
    }
