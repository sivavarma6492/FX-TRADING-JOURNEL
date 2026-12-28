"""Period reports built ONLY from closed journal trades. Every number is computed here, never by the AI."""
import html
from collections import defaultdict
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import models
from .analytics import max_drawdown

PERIODS = {"today": 1, "week": 7, "month": 30, "quarter": 90, "year": 365, "all": None}


def _bounds(period: str) -> tuple[datetime | None, datetime]:
    if period not in PERIODS:
        raise ValueError("Period must be one of: " + ", ".join(PERIODS))
    end = datetime.now(timezone.utc).replace(tzinfo=None)
    days = PERIODS[period]
    return (end - timedelta(days=days) if days else None), end


def facts(db: Session, account_id: int | None, period: str) -> dict:
    start, end = _bounds(period)
    q = select(models.Trade).where(models.Trade.exit_time.is_not(None), models.Trade.net_pl.is_not(None))
    if account_id:
        q = q.where(models.Trade.account_id == account_id)
    if start:
        q = q.where(models.Trade.exit_time >= start)
    trades = db.scalars(q.order_by(models.Trade.exit_time)).all()
    pls = [t.net_pl for t in trades]
    n = len(pls)
    wins = [p for p in pls if p > 0]
    losses = [p for p in pls if p < 0]
    gross_win, gross_loss = sum(wins), -sum(losses)
    sym: dict[str, list[float]] = defaultdict(list)
    for t in trades:
        sym[t.symbol].append(t.net_pl)
    dd_abs, _ = max_drawdown(0.0, pls) if pls else (0.0, None)
    acct = db.get(models.Account, account_id) if account_id else None
    best = max(trades, key=lambda t: t.net_pl) if trades else None
    worst = min(trades, key=lambda t: t.net_pl) if trades else None
    return {
        "period": period, "from": start.strftime("%Y-%m-%d") if start else None, "to": end.strftime("%Y-%m-%d"),
        "account": acct.name if acct else "All accounts", "trades": n,
        "wins": len(wins), "losses": len(losses), "breakeven": n - len(wins) - len(losses),
        "net": round(sum(pls), 2), "gross_profit": round(gross_win, 2), "gross_loss": round(-gross_loss, 2),
        "win_rate": round(len(wins) / n * 100, 1) if n else None,
        "profit_factor": round(gross_win / gross_loss, 2) if gross_loss else None,
        "avg_win": round(gross_win / len(wins), 2) if wins else None,
        "avg_loss": round(-gross_loss / len(losses), 2) if losses else None,
        "best": {"symbol": best.symbol, "net": round(best.net_pl, 2), "date": best.exit_time.strftime("%Y-%m-%d")} if best else None,
        "worst": {"symbol": worst.symbol, "net": round(worst.net_pl, 2), "date": worst.exit_time.strftime("%Y-%m-%d")} if worst else None,
        "max_drawdown": round(dd_abs, 2),
        "by_symbol": sorted(({"symbol": k, "trades": len(v), "net": round(sum(v), 2),
                              "win_rate": round(sum(1 for x in v if x > 0) / len(v) * 100, 1)} for k, v in sym.items()), key=lambda d: -d["net"]),
        "small_sample": n < 20,
    }


def _money(v: float | None) -> str:
    return "n/a" if v is None else f"{'-' if v < 0 else ''}${abs(v):,.2f}"


def markdown(f: dict, psychology: dict | None = None, ai_text: str | None = None) -> str:
    rng = f"{f['from']} to {f['to']}" if f["from"] else f"all time up to {f['to']}"
    lines = [f"# FX-TRADING JOURNAL report: {f['account']}", f"Period: {f['period']} ({rng})", ""]
    if f["trades"] == 0:
        lines.append("No closed trades with a result in this period.")
    else:
        lines += [
            "## Results",
            f"- Closed trades: {f['trades']} ({f['wins']} wins, {f['losses']} losses, {f['breakeven']} breakeven)",
            f"- Net P/L: {_money(f['net'])}  (gross profit {_money(f['gross_profit'])}, gross loss {_money(f['gross_loss'])})",
            f"- Win rate: {f['win_rate']}%   Profit factor: {f['profit_factor'] if f['profit_factor'] is not None else 'n/a (no losing trades)'}",
            f"- Average win: {_money(f['avg_win'])}   Average loss: {_money(f['avg_loss'])}",
            f"- Max drawdown in period: {_money(f['max_drawdown'])}",
            f"- Best trade: {f['best']['symbol']} {_money(f['best']['net'])} on {f['best']['date']}",
            f"- Worst trade: {f['worst']['symbol']} {_money(f['worst']['net'])} on {f['worst']['date']}",
            "", "## By symbol",
        ]
        lines += [f"- {s['symbol']}: {s['trades']} trade(s), net {_money(s['net'])}, win rate {s['win_rate']}%" for s in f["by_symbol"]]
        if f["small_sample"]:
            lines += ["", f"Note: only {f['trades']} trades. Small samples can be misleading."]
    if psychology and psychology.get("trades_reviewed"):
        p = psychology["plan"]
        pf, pb = p["followed"]["trades"], p["broke"]["trades"]
        lines += ["", "## Psychology", f"- Reviewed {psychology['trades_reviewed']} of {psychology['trades_considered']} trades."]
        if pf + pb:
            lines.append(f"- Plan followed on {pf} of {pf + pb} reviewed trades (net {_money(p['followed']['net'])} vs {_money(p['broke']['net'])} when broken).")
        if psychology["mistakes"]:
            m = min(psychology["mistakes"], key=lambda x: x["net"])
            lines.append(f"- Costliest tagged mistake: {m['mistake']} ({m['trades']} trade(s), net {_money(m['net'])}).")
    if ai_text:
        lines += ["", "## Local AI commentary (educational, not advice)", ai_text]
    lines += ["", "Computed from your journal. Not financial advice."]
    return "\n".join(lines)


def to_html(md: str, title: str) -> str:
    out, in_list = [], False
    for raw in md.split("\n"):
        line = html.escape(raw)
        if raw.startswith("- "):
            if not in_list:
                out.append("<ul>"); in_list = True
            out.append(f"<li>{line[2:]}</li>")
            continue
        if in_list:
            out.append("</ul>"); in_list = False
        if raw.startswith("# "):
            out.append(f"<h1>{line[2:]}</h1>")
        elif raw.startswith("## "):
            out.append(f"<h2>{line[3:]}</h2>")
        elif raw.strip():
            out.append(f"<p>{line}</p>")
    if in_list:
        out.append("</ul>")
    return ("<!doctype html><html lang='en'><head><meta charset='utf-8'><title>" + html.escape(title) + "</title>"
            "<style>body{font:15px/1.55 system-ui,Segoe UI,sans-serif;max-width:760px;margin:32px auto;padding:0 20px;color:#111}"
            "h1{font-size:24px}h2{font-size:17px;margin-top:24px;border-bottom:1px solid #ddd;padding-bottom:4px}li{margin:3px 0}"
            "p{white-space:pre-wrap}</style></head><body>" + "".join(out) + "</body></html>")
