"""Trading psychology: reviews, check-ins and insights computed ONLY from your own journal data.

Nothing is invented: every number is a count or sum of your closed trades. Small samples are flagged.
"""
import json
from collections import defaultdict
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import models

MISTAKES = [
    "Moved stop loss", "No stop loss", "Entered early", "Entered late / chased", "Oversized position",
    "Revenge trade", "FOMO entry", "Closed too early", "Held a loser too long", "Broke daily loss limit",
    "Traded outside my plan", "Overtraded", "Ignored news", "Other",
]
BIASES = {
    "Loss aversion": "A loss hurts about more than an equal gain feels good, so you cut winners early or hold losers hoping to avoid the pain.",
    "FOMO": "Fear of missing out: entering because price is moving, not because your setup appeared.",
    "Confirmation bias": "Looking only for evidence that agrees with the trade you already want to take.",
    "Recency bias": "Letting the last few trades decide how you feel about the next one.",
    "Overconfidence": "After wins, believing your skill is higher than the evidence, then sizing up or skipping rules.",
    "Sunk cost": "Staying in a trade because of what you have already lost in it, not because of what it may do next.",
    "Gambler's fallacy": "Believing a win is 'due' after a string of losses (each trade is independent).",
    "Revenge / tilt": "Trading to get back at the market or win back a loss, driven by anger more than a plan.",
    "Anchoring": "Fixing on your entry price or an old level and ignoring what price is doing now.",
}
READY_CHECKS = [
    "I slept enough and I am not exhausted",
    "I have eaten and had water",
    "I do not feel strong anger, worry or excitement right now",
    "My plan, setups and maximum trades for today are written",
    "I know my daily stop and I will honour it",
    "I checked the news and I know the risky times",
    "I am not trading to win back yesterday",
]
TILT_CONSECUTIVE_LOSSES = 3
TILT_QUICK_REENTRIES = 2
MIN_SAMPLE = 5  # below this many trades a pattern is shown but marked "small sample"
REVENGE_WINDOW_MIN = 30


def _mistakes(raw: str | None) -> list[str]:
    try:
        v = json.loads(raw or "[]")
        return [str(x) for x in v] if isinstance(v, list) else []
    except ValueError:
        return []


def serialize_review(r: models.TradeReview) -> dict:
    return {"id": r.id, "trade_id": r.trade_id, "followed_plan": None if r.followed_plan is None else bool(r.followed_plan),
            "discipline": r.discipline, "mistakes": _mistakes(r.mistakes), "lesson": r.lesson,
            "thought": r.thought, "reframe": r.reframe, "biases": _mistakes(r.biases),
            "updated_at": r.updated_at.isoformat() if r.updated_at else None}


def serialize_checkin(c: models.DailyCheckin) -> dict:
    return {"id": c.id, "day": c.day, "mood": c.mood, "focus": c.focus, "stress": c.stress,
            "sleep_hours": c.sleep_hours, "plan": c.plan, "reflection": c.reflection, "ready_checks": _mistakes(c.ready_checks)}


def _bucket(items: list[float]) -> dict:
    n = len(items)
    wins = sum(1 for x in items if x > 0)
    return {"trades": n, "net": round(sum(items), 2), "avg": round(sum(items) / n, 2) if n else None,
            "win_rate": round(wins / n * 100, 1) if n else None, "small_sample": n < MIN_SAMPLE}


def insights(db: Session, account_id: int | None, date_from: datetime | None, date_to: datetime | None) -> dict:
    q = select(models.Trade).where(models.Trade.exit_time.is_not(None), models.Trade.net_pl.is_not(None))
    if account_id:
        q = q.where(models.Trade.account_id == account_id)
    if date_from:
        q = q.where(models.Trade.exit_time >= date_from)
    if date_to:
        q = q.where(models.Trade.exit_time <= date_to)
    trades = db.scalars(q.order_by(models.Trade.entry_time)).all()
    ids = [t.id for t in trades]
    reviews = {r.trade_id: r for r in db.scalars(select(models.TradeReview).where(models.TradeReview.trade_id.in_(ids)))} if ids else {}

    by_emotion: dict[str, list[float]] = defaultdict(list)
    for t in trades:
        if t.emotion_before:
            by_emotion[t.emotion_before].append(t.net_pl)
    emotions = sorted(({"emotion": k, **_bucket(v)} for k, v in by_emotion.items()), key=lambda d: d["net"])

    mistake_pl: dict[str, list[float]] = defaultdict(list)
    plan = {"followed": [], "broke": []}
    disc: dict[int, list[float]] = defaultdict(list)
    reviewed = 0
    for t in trades:
        r = reviews.get(t.id)
        if not r:
            continue
        reviewed += 1
        for m in _mistakes(r.mistakes):
            mistake_pl[m].append(t.net_pl)
        if r.followed_plan is not None:
            plan["followed" if r.followed_plan else "broke"].append(t.net_pl)
        if r.discipline:
            disc[r.discipline].append(t.net_pl)
    mistakes = sorted(({"mistake": k, **_bucket(v)} for k, v in mistake_pl.items()), key=lambda d: d["net"])
    bias_pl: dict[str, list[float]] = defaultdict(list)
    for t in trades:
        r = reviews.get(t.id)
        for b in (_mistakes(r.biases) if r else []):
            bias_pl[b].append(t.net_pl)
    biases = sorted(({"bias": k, "meaning": BIASES.get(k, ""), **_bucket(v)} for k, v in bias_pl.items()), key=lambda d: d["net"])

    # Revenge pattern: a trade opened within 30 minutes of closing a LOSING trade on the same account.
    quick: list[float] = []
    normal: list[float] = []
    last_loss_close: dict[int, datetime] = {}
    for t in sorted(trades, key=lambda x: x.entry_time):
        prev = last_loss_close.get(t.account_id)
        et = t.entry_time.replace(tzinfo=None)
        if prev is not None and timedelta(0) <= et - prev <= timedelta(minutes=REVENGE_WINDOW_MIN):
            quick.append(t.net_pl)
        else:
            normal.append(t.net_pl)
        if t.net_pl < 0 and t.exit_time:
            last_loss_close[t.account_id] = max(last_loss_close.get(t.account_id, datetime.min), t.exit_time.replace(tzinfo=None))

    # Trades per day vs that day's result (by exit day).
    days: dict[str, list[float]] = defaultdict(list)
    for t in trades:
        days[t.exit_time.strftime("%Y-%m-%d")].append(t.net_pl)
    busy = {"light": [], "busy": []}
    if days:
        counts = sorted(len(v) for v in days.values())
        median = counts[len(counts) // 2]
        for v in days.values():
            busy["busy" if len(v) > max(median, 1) * 1.5 else "light"].append(sum(v))

    checkins = db.scalars(select(models.DailyCheckin).order_by(models.DailyCheckin.day.desc()).limit(60)).all()
    mood_pairs = []
    for c in checkins:
        if c.mood is not None and c.day in days:
            mood_pairs.append((c.mood, sum(days[c.day])))
    mood_split = {"low": [p[1] for p in mood_pairs if p[0] <= 2], "high": [p[1] for p in mood_pairs if p[0] >= 4]}

    return {
        "trades_considered": len(trades), "trades_reviewed": reviewed,
        "emotions_before": emotions, "mistakes": mistakes, "biases": biases,
        "plan": {"followed": _bucket(plan["followed"]), "broke": _bucket(plan["broke"])},
        "discipline": [{"score": k, **_bucket(v)} for k, v in sorted(disc.items())],
        "revenge_window_minutes": REVENGE_WINDOW_MIN,
        "after_loss": {"within_window": _bucket(quick), "other": _bucket(normal)},
        "trade_volume_days": {"busy_days": _bucket(busy["busy"]), "other_days": _bucket(busy["light"])},
        "mood_days": {"low_mood": _bucket(mood_split["low"]), "high_mood": _bucket(mood_split["high"]), "days_with_both": len(mood_pairs)},
        "min_sample": MIN_SAMPLE,
        "note": "Counts and sums of your own closed trades. Patterns are not proof of cause, and groups under "
                f"{MIN_SAMPLE} trades are marked small sample.",
    }


# ---------------------------------------------------------------- live tilt check (rules, not a diagnosis)
def tilt(db: Session, account_id: int | None, tz_offset_minutes: int = 0) -> dict:
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    local_now = now + timedelta(minutes=tz_offset_minutes)
    day_start_utc = local_now.replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(minutes=tz_offset_minutes)
    q = select(models.Trade).where(models.Trade.exit_time.is_not(None), models.Trade.net_pl.is_not(None))
    if account_id:
        q = q.where(models.Trade.account_id == account_id)
    todays = [t for t in db.scalars(q.order_by(models.Trade.exit_time)) if t.exit_time.replace(tzinfo=None) >= day_start_utc]
    streak = 0
    for t in reversed(todays):
        if t.net_pl < 0:
            streak += 1
        else:
            break
    quick = 0
    last_loss_close = None
    for t in sorted(todays, key=lambda x: x.entry_time):
        et = t.entry_time.replace(tzinfo=None)
        if last_loss_close is not None and timedelta(0) <= et - last_loss_close <= timedelta(minutes=REVENGE_WINDOW_MIN):
            quick += 1
        if t.net_pl < 0:
            last_loss_close = t.exit_time.replace(tzinfo=None)
    reasons = []
    if streak >= 2:
        reasons.append(f"{streak} losing trades in a row today")
    if quick >= 1:
        reasons.append(f"{quick} trade(s) opened within {REVENGE_WINDOW_MIN} minutes of a loss")
    level = "calm"
    if streak >= TILT_CONSECUTIVE_LOSSES or quick >= TILT_QUICK_REENTRIES:
        level = "tilt"
    elif reasons:
        level = "watch"
    steps = {
        "calm": "No warning signs in today's closed trades.",
        "watch": "Slow down. Before the next trade, re-read your plan and ask: is this one of my setups?",
        "tilt": "Pause. Step away from the screen for at least 15 minutes, breathe slowly, then decide whether trading more today is in your plan.",
    }[level]
    return {"level": level, "reasons": reasons, "suggestion": steps, "trades_today": len(todays),
            "net_today": round(sum(t.net_pl for t in todays), 2), "losing_streak": streak, "quick_reentries": quick,
            "rule": f"Watch at 2 losses in a row or 1 quick re-entry; tilt warning at {TILT_CONSECUTIVE_LOSSES} in a row or {TILT_QUICK_REENTRIES} quick re-entries. "
                    "This is a simple rule on your trades, not a diagnosis."}


# ---------------------------------------------------------------- readiness (from your own check-in)
def readiness(db: Session, day: str) -> dict:
    c = db.scalar(select(models.DailyCheckin).where(models.DailyCheckin.day == day))
    if c is None:
        return {"status": "unknown", "flags": [], "ticked": 0, "total": len(READY_CHECKS), "message": "Do today's check-in first."}
    flags = []
    if c.sleep_hours is not None and c.sleep_hours < 6:
        flags.append(f"Only {c.sleep_hours:g} h of sleep")
    if c.stress is not None and c.stress >= 4:
        flags.append("High stress")
    if c.mood is not None and c.mood <= 2:
        flags.append("Low mood")
    if c.focus is not None and c.focus <= 2:
        flags.append("Low focus")
    ticked = [x for x in _mistakes(c.ready_checks) if x in READY_CHECKS]
    missing = [x for x in READY_CHECKS if x not in ticked]
    status = "ready"
    if len(flags) >= 2:
        status = "stop"
    elif flags or len(missing) >= 3:
        status = "caution"
    msg = {"ready": "You told me you are in a good place to trade. Stick to your plan.",
           "caution": "Some signals say be careful. Consider smaller size or fewer trades today.",
           "stop": "Several signals say you are not at your best. Consider sitting today out or only watching the market."}[status]
    return {"status": status, "flags": flags, "ticked": len(ticked), "total": len(READY_CHECKS), "missing": missing, "message": msg,
            "note": "Based only on what you entered. It is a prompt to think, not medical advice."}


# ---------------------------------------------------------------- weekly summary and streaks (real counts)
def weekly(db: Session, account_id: int | None) -> dict:
    end = datetime.now(timezone.utc).replace(tzinfo=None)
    start = end - timedelta(days=7)
    ins = insights(db, account_id, start, end)
    cks = db.scalars(select(models.DailyCheckin).where(models.DailyCheckin.day >= start.strftime("%Y-%m-%d"))).all()
    days_done = {c.day for c in cks}
    streak, d = 0, end.date()
    all_days = {c.day for c in db.scalars(select(models.DailyCheckin))}
    if d.isoformat() not in all_days:
        d -= timedelta(days=1)
    while d.isoformat() in all_days:
        streak += 1
        d -= timedelta(days=1)
    lines = []
    n = ins["trades_considered"]
    lines.append(f"You closed {n} trade(s) in the last 7 days and reviewed {ins['trades_reviewed']}." if n else "No closed trades in the last 7 days.")
    pf, pb = ins["plan"]["followed"]["trades"], ins["plan"]["broke"]["trades"]
    if pf + pb:
        lines.append(f"You followed your plan on {pf} of {pf + pb} reviewed trades. Judge the week by this, not only by profit.")
    if ins["mistakes"]:
        top = max(ins["mistakes"], key=lambda m: m["trades"])
        lines.append(f"Most tagged mistake: {top['mistake']} ({top['trades']} trade(s), net {top['net']:+.2f}).")
    if ins["biases"]:
        top = max(ins["biases"], key=lambda m: m["trades"])
        lines.append(f"Most tagged thinking trap: {top['bias']} ({top['trades']} trade(s)).")
    lines.append(f"You did {len(days_done)} check-in(s) this week.")
    return {"summary": lines, "checkins_this_week": len(days_done), "checkin_streak_days": streak,
            "plan_followed_pct": round(pf / (pf + pb) * 100) if pf + pb else None}
