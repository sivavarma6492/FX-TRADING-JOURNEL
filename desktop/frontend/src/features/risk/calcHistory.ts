/** The last few calculations, kept on this computer so you can bring one back with a click. */
export interface CalcSnapshot {
  symbol: string;
  direction: "BUY" | "SELL";
  entry: string;
  sl: string;
  tp: string;
  mode: "percent" | "amount";
  risk: string;
  at: number;
}

const KEY = "sivaaho.calc.history";

export function loadHistory(): CalcSnapshot[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.slice(0, 8) : [];
  } catch {
    return [];
  }
}

export function pushHistory(s: CalcSnapshot): CalcSnapshot[] {
  const same = (a: CalcSnapshot) => a.symbol === s.symbol && a.direction === s.direction && a.entry === s.entry && a.sl === s.sl && a.tp === s.tp && a.risk === s.risk && a.mode === s.mode;
  const next = [s, ...loadHistory().filter((a) => !same(a))].slice(0, 8);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* private mode: history just is not kept */
  }
  return next;
}

export function clearHistory(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing to clear */
  }
}
