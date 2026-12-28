export function money(v: number | null | undefined, signed = false, currency = "USD"): string {
  if (v === null || v === undefined) return "—";
  const text = Math.abs(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const unit = currency==="USD"?"$":currency+" ";
  if (v < 0) return `-${unit}${text}`;
  return `${signed && v > 0 ? "+" : ""}${unit}${text}`;
}

export function plClass(v: number | null | undefined): string {
  if (v === null || v === undefined || v === 0) return "text-zinc-400";
  return v > 0 ? "text-profit-soft" : "text-loss-soft";
}

export function dateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, {
    year: "numeric", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit",
  });
}

export function duration(startIso: string, endIso: string | null): string {
  if (!endIso) return "open";
  const mins = Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000);
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  if (h < 48) return `${h}h ${mins % 60}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

export function num(v: number | null | undefined, digits = 5): string {
  if (v === null || v === undefined) return "—";
  return String(Number(v.toFixed(digits)));
}

/** ISO (UTC) -> value for <input type="datetime-local"> in the user's local time. */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Value from <input type="datetime-local"> (local time) -> ISO UTC string. */
export function fromLocalInput(v: string): string | null {
  if (!v) return null;
  return new Date(v).toISOString();
}

export function dayStartIso(date: string): string | undefined {
  return date ? new Date(`${date}T00:00:00`).toISOString() : undefined;
}
export function dayEndIso(date: string): string | undefined {
  return date ? new Date(`${date}T23:59:59.999`).toISOString() : undefined;
}
