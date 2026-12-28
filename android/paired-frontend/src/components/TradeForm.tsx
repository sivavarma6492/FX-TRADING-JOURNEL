import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ImagePlus, Loader2, Save, X } from "lucide-react";
import { useActiveAccount } from "../hooks/useAccount";
import { api, type Account, type Facets, type Trade, type TradeInput } from "../lib/api";
import { fromLocalInput, money, plClass, toLocalInput } from "../lib/format";
import { Field, Section, inputCls } from "./Field";
import ScreenshotManager from "./ScreenshotManager";

interface Props {
  /** Present when editing an existing trade. */
  trade?: Trade;
}

const QUALITY = [1, 2, 3, 4, 5];

function parseNum(v: string): number | null {
  const t = v.trim();
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}
const str = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v));

export default function TradeForm({ trade }: Props) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // "Create trade in journal" from the Risk Manager fills in the planned trade (an open trade you can complete later).
  const pre = !trade && params.get("from") === "calculator" ? params : null;
  const { account: active } = useActiveAccount(); // new trades always go to the active account
  const [facets, setFacets] = useState<Facets | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [chosen, setChosen] = useState("");
  // New trades default to the account MT5 is connected to; you can pick any of your accounts.
  const accountId = trade ? String(trade.account_id) : chosen || (active ? String(active.id) : "");
  const [symbol, setSymbol] = useState(trade?.symbol ?? pre?.get("symbol") ?? "");
  const [direction, setDirection] = useState<"BUY" | "SELL">(trade?.direction ?? (pre?.get("direction") === "SELL" ? "SELL" : "BUY"));
  const [lot, setLot] = useState(trade ? str(trade.lot_size) : pre?.get("lot") ?? "");
  const [entryPrice, setEntryPrice] = useState(trade ? str(trade.entry_price) : pre?.get("entry") ?? "");
  const [stopLoss, setStopLoss] = useState(trade ? str(trade.stop_loss) : pre?.get("sl") ?? "");
  const [takeProfit, setTakeProfit] = useState(trade ? str(trade.take_profit) : pre?.get("tp") ?? "");
  const [entryTime, setEntryTime] = useState(trade ? toLocalInput(trade.entry_time) : pre ? toLocalInput(new Date().toISOString()) : "");
  const [closed, setClosed] = useState(trade ? trade.status === "closed" : !pre);
  const [exitTime, setExitTime] = useState(toLocalInput(trade?.exit_time));
  const [exitPrice, setExitPrice] = useState(str(trade?.exit_price));
  const [grossPl, setGrossPl] = useState(str(trade?.gross_pl));
  const [commission, setCommission] = useState(str(trade ? trade.commission : 0));
  const [swap, setSwap] = useState(str(trade ? trade.swap : 0));
  const [riskPct, setRiskPct] = useState(str(trade?.risk_pct));
  const [session, setSession] = useState(trade?.session ?? "");
  const [strategy, setStrategy] = useState(trade?.strategy ?? "");
  const [quality, setQuality] = useState<number | null>(trade?.setup_quality ?? null);
  const [emoBefore, setEmoBefore] = useState(trade?.emotion_before ?? "");
  const [emoDuring, setEmoDuring] = useState(trade?.emotion_during ?? "");
  const [emoAfter, setEmoAfter] = useState(trade?.emotion_after ?? "");
  const [notes, setNotes] = useState(trade?.notes ?? "");

  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [shots, setShots] = useState(trade?.screenshots ?? []);

  useEffect(() => {
    Promise.all([api.accounts(), api.facets()])
      .then(([a, f]) => { setAccounts(a); setFacets(f); })
      .catch((e: Error) => setLoadError(e.message));
  }, []);

  // Live preview. Display only: the backend recalculates these when saving.
  const preview = useMemo(() => {
    const g = parseNum(grossPl), c = parseNum(commission) ?? 0, s = parseNum(swap) ?? 0;
    const net = closed && g !== null && !Number.isNaN(g) && !Number.isNaN(c) && !Number.isNaN(s) ? g + c + s : null;
    const e = parseNum(entryPrice), sl = parseNum(stopLoss), tp = parseNum(takeProfit);
    let rr: number | null = null;
    if (e && sl && tp && e !== sl && !Number.isNaN(e + sl + tp)) rr = Math.abs(tp - e) / Math.abs(e - sl);
    return { net, rr };
  }, [grossPl, commission, swap, closed, entryPrice, stopLoss, takeProfit]);

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    const nums = {
      entry: parseNum(entryPrice), lot: parseNum(lot), sl: parseNum(stopLoss), tp: parseNum(takeProfit),
      exit: parseNum(exitPrice), gross: parseNum(grossPl), comm: parseNum(commission), swap: parseNum(swap),
      risk: parseNum(riskPct),
    };
    if (Object.values(nums).some((n) => Number.isNaN(n))) return setError("One of the number fields is not a valid number.");
    if (!accountId) return setError("Choose an account. If the list is empty, open MT5 and log in, or create an account in Settings.");
    if (!symbol.trim()) return setError("Enter the trading symbol, e.g. XAUUSD.");
    if (nums.entry === null) return setError("Enter the entry price.");
    if (nums.lot === null) return setError("Enter the lot size.");
    if (!entryTime) return setError("Enter the entry date and time.");
    if (closed && (!exitTime || nums.exit === null || nums.gross === null))
      return setError("A closed trade needs exit time, exit price and gross P/L. Untick “Trade is closed” if it is still open.");

    const payload: TradeInput = {
      account_id: Number(accountId),
      symbol: symbol.trim(),
      direction,
      entry_price: nums.entry,
      exit_price: closed ? nums.exit : null,
      stop_loss: nums.sl,
      take_profit: nums.tp,
      lot_size: nums.lot,
      entry_time: fromLocalInput(entryTime)!,
      exit_time: closed ? fromLocalInput(exitTime) : null,
      gross_pl: closed ? nums.gross : null,
      commission: nums.comm ?? 0,
      swap: nums.swap ?? 0,
      risk_pct: nums.risk,
      session: session || null,
      strategy: strategy.trim() || null,
      setup_quality: quality,
      emotion_before: emoBefore || null,
      emotion_during: emoDuring || null,
      emotion_after: emoAfter || null,
      notes: notes.trim() || null,
    };

    setSaving(true);
    try {
      const saved = trade ? await api.updateTrade(trade.id, payload) : await api.createTrade(payload);
      const failed: string[] = [];
      for (const f of pendingFiles) {
        try {
          await api.uploadScreenshot(saved.id, f);
        } catch (e) {
          failed.push(`${f.name}: ${(e as Error).message}`);
        }
      }
      const notice = failed.length ? `Trade saved, but some screenshots could not be uploaded: ${failed.join("; ")}` : undefined;
      navigate(`/journal/${saved.id}`, { state: { notice } });
    } catch (e) {
      setError((e as Error).message);
      window.scrollTo({ top: 0, behavior: "smooth" });
      document.querySelector("main")?.scrollTo({ top: 0, behavior: "smooth" });
      setSaving(false);
    }
  }

  async function refreshShots() {
    if (!trade) return;
    setShots((await api.trade(trade.id)).screenshots);
  }

  if (loadError) return <p className="text-sm text-loss-soft">{loadError}</p>;

  return (
    <form onSubmit={submit} className="max-w-4xl space-y-5">
      {error && <div className="rounded-lg border border-loss/40 bg-loss/10 p-3 text-sm text-loss-soft">{error}</div>}

      <Section title="Trade setup">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Account">
            <select className={inputCls} value={accountId} disabled={!!trade} onChange={(e) => setChosen(e.target.value)}>
              {!accountId && <option value="">Choose account…</option>}
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </Field>
          <Field label="Symbol" hint="e.g. XAUUSD, EURUSD, US30">
            <input className={inputCls} list="symbols" value={symbol} onChange={(e) => setSymbol(e.target.value)} placeholder="XAUUSD" />
            <datalist id="symbols">{facets?.symbols.map((s) => <option key={s} value={s} />)}</datalist>
          </Field>
          <Field label="Direction">
            <div className="grid grid-cols-2 gap-2">
              {(["BUY", "SELL"] as const).map((d) => (
                <button
                  type="button"
                  key={d}
                  onClick={() => setDirection(d)}
                  className={`rounded-md px-3 py-2 text-sm font-semibold ring-1 transition-colors ${
                    direction === d
                      ? d === "BUY" ? "bg-profit/20 text-profit-soft ring-profit/50" : "bg-loss/20 text-loss-soft ring-loss/50"
                      : "text-zinc-500 ring-white/10 hover:text-zinc-200"
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Entry price"><input className={inputCls} inputMode="decimal" value={entryPrice} onChange={(e) => setEntryPrice(e.target.value)} /></Field>
          <Field label="Stop loss"><input className={inputCls} inputMode="decimal" value={stopLoss} onChange={(e) => setStopLoss(e.target.value)} /></Field>
          <Field label="Take profit"><input className={inputCls} inputMode="decimal" value={takeProfit} onChange={(e) => setTakeProfit(e.target.value)} /></Field>
          <Field label="Lot size"><input className={inputCls} inputMode="decimal" value={lot} onChange={(e) => setLot(e.target.value)} placeholder="0.10" /></Field>
          <Field label="Risk %" hint="Percent of balance risked, e.g. 0.5">
            <input className={inputCls} inputMode="decimal" value={riskPct} onChange={(e) => setRiskPct(e.target.value)} />
          </Field>
          <div className="flex items-end">
            <p className="text-sm text-zinc-400">
              Planned R:R{" "}
              <span className="font-mono text-zinc-100">{preview.rr === null ? "—" : `1 : ${preview.rr.toFixed(2)}`}</span>
            </p>
          </div>
        </div>
      </Section>

      <Section title="Timing and result">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Entry time" hint="Your local time">
            <input type="datetime-local" className={inputCls} value={entryTime} onChange={(e) => setEntryTime(e.target.value)} />
          </Field>
          <div className="sm:col-span-2 flex items-end">
            <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-300">
              <input type="checkbox" checked={closed} onChange={(e) => setClosed(e.target.checked)} className="h-4 w-4 accent-[rgb(var(--accent))]" />
              Trade is closed
            </label>
          </div>
          {closed && (
            <>
              <Field label="Exit time"><input type="datetime-local" className={inputCls} value={exitTime} onChange={(e) => setExitTime(e.target.value)} /></Field>
              <Field label="Exit price"><input className={inputCls} inputMode="decimal" value={exitPrice} onChange={(e) => setExitPrice(e.target.value)} /></Field>
              <Field label="Gross P/L ($)" hint="Profit or loss before costs. Losses are negative."><input className={inputCls} inputMode="decimal" value={grossPl} onChange={(e) => setGrossPl(e.target.value)} /></Field>
              <Field label="Commission ($)" hint="Costs are negative, like MT5 (e.g. -3.50)"><input className={inputCls} inputMode="decimal" value={commission} onChange={(e) => setCommission(e.target.value)} /></Field>
              <Field label="Swap ($)" hint="Negative if you paid swap"><input className={inputCls} inputMode="decimal" value={swap} onChange={(e) => setSwap(e.target.value)} /></Field>
              <div className="flex items-end">
                <p className="text-sm text-zinc-400">
                  Net P/L <span className={`font-mono text-lg font-semibold ${plClass(preview.net)}`}>{money(preview.net, true)}</span>
                </p>
              </div>
            </>
          )}
        </div>
      </Section>

      <Section title="Context">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Session">
            <select className={inputCls} value={session} onChange={(e) => setSession(e.target.value)}>
              <option value="">—</option>
              {facets?.sessions.map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Strategy">
            <input className={inputCls} list="strategies" value={strategy} onChange={(e) => setStrategy(e.target.value)} placeholder="e.g. Breakout" />
            <datalist id="strategies">{facets?.strategies.map((s) => <option key={s} value={s} />)}</datalist>
          </Field>
          <Field label="Setup quality">
            <div className="flex gap-1.5">
              {QUALITY.map((q) => (
                <button
                  type="button"
                  key={q}
                  onClick={() => setQuality(quality === q ? null : q)}
                  className={`h-9 flex-1 rounded-md text-sm font-medium ring-1 transition-colors ${
                    quality === q ? "bg-profit/20 text-profit-soft ring-profit/50" : "text-zinc-500 ring-white/10 hover:text-zinc-200"
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </Field>
        </div>
      </Section>

      <Section title="Psychology">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {([
            ["Emotion before", emoBefore, setEmoBefore],
            ["Emotion during", emoDuring, setEmoDuring],
            ["Emotion after", emoAfter, setEmoAfter],
          ] as const).map(([label, value, set]) => (
            <Field key={label} label={label}>
              <select className={inputCls} value={value} onChange={(e) => set(e.target.value)}>
                <option value="">—</option>
                {facets?.emotions.map((e) => <option key={e}>{e}</option>)}
              </select>
            </Field>
          ))}
        </div>
      </Section>

      <Section title="Notes and screenshots">
        <textarea
          className={`${inputCls} min-h-28`}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={5000}
          placeholder="Why did you take this trade? Did you follow your plan? What would you change?"
        />
        <div className="mt-4">
          {trade ? (
            <ScreenshotManager tradeId={trade.id} screenshots={shots} onChanged={refreshShots} />
          ) : (
            <div>
              <button type="button" onClick={() => fileInput.current?.click()} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-zinc-300 ring-1 ring-white/10 hover:bg-white/[0.05]">
                <ImagePlus className="h-4 w-4" /> Choose screenshots
              </button>
              <input
                ref={fileInput}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                hidden
                onChange={(e) => {
                  // Copy the files BEFORE clearing the input: the FileList is emptied when value is reset.
                  const picked = Array.from(e.target.files ?? []);
                  setPendingFiles((cur) => [...cur, ...picked]);
                  if (fileInput.current) fileInput.current.value = "";
                }}
              />
              <ul className="mt-2 space-y-1 text-sm text-zinc-400">
                {pendingFiles.map((f, i) => (
                  <li key={`${f.name}-${i}`} className="flex items-center gap-2">
                    {f.name}
                    <button type="button" onClick={() => setPendingFiles((c) => c.filter((_, j) => j !== i))} className="text-zinc-600 hover:text-loss-soft">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[0.6875rem] text-zinc-600">PNG, JPG or WEBP, up to 5 MB each. Uploaded when you save the trade.</p>
            </div>
          )}
        </div>
      </Section>

      <div className="flex items-center gap-3 pb-8">
        <button type="submit" disabled={saving} className="flex items-center gap-2 rounded-md bg-accent/90 px-5 py-2.5 text-sm font-semibold text-black hover:bg-accent disabled:opacity-50">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {trade ? "Save changes" : "Save trade"}
        </button>
        <button type="button" onClick={() => navigate(trade ? `/journal/${trade.id}` : "/journal")} className="rounded-md px-4 py-2.5 text-sm text-zinc-400 hover:text-title">
          Cancel
        </button>
      </div>
    </form>
  );
}
