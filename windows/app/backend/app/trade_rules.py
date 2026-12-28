"""Allowed values and calculations for trades (pure functions, easy to test)."""

EMOTIONS = [
    "Calm", "Confident", "Neutral", "Anxious", "Fearful",
    "Greedy", "FOMO", "Revenge", "Frustrated", "Bored", "Overconfident",
]
SESSIONS = ["Asian", "London", "New York", "London/New York overlap", "Other"]


def net_pl(gross: float | None, commission: float, swap: float) -> float | None:
    """Net = gross + commission + swap. Commission and swap are signed like MT5 (costs are negative)."""
    if gross is None:
        return None
    return round(gross + commission + swap, 2)


def planned_rr(entry: float, stop_loss: float | None, take_profit: float | None) -> float | None:
    """Planned reward:risk = |TP - entry| / |entry - SL|. None if either level is missing."""
    if stop_loss is None or take_profit is None:
        return None
    risk = abs(entry - stop_loss)
    if risk == 0:
        return None
    return round(abs(take_profit - entry) / risk, 2)


def prepare(data: dict) -> dict:
    """Fill in the calculated fields (net P/L, planned R:R). Never trust the client for these."""
    data = dict(data)
    data["net_pl"] = net_pl(data.get("gross_pl"), data.get("commission", 0.0), data.get("swap", 0.0))
    auto_rr = planned_rr(data["entry_price"], data.get("stop_loss"), data.get("take_profit"))
    if auto_rr is not None:
        data["rr_ratio"] = auto_rr
    return data


def session_for(utc_hour: int) -> str:
    """Trading session from the UTC hour of entry (simple, fixed definition):
    Asian 00-07, London 07-12, London/New York overlap 12-16, New York 16-21, Other 21-24."""
    if 0 <= utc_hour < 7:
        return "Asian"
    if 7 <= utc_hour < 12:
        return "London"
    if 12 <= utc_hour < 16:
        return "London/New York overlap"
    if 16 <= utc_hour < 21:
        return "New York"
    return "Other"
