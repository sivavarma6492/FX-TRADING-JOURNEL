import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownRight, ArrowUpRight, History, Keyboard, RotateCcw, Zap } from "lucide-react";
import { Field, inputCls } from "../../components/Field";
import { api, type CalcResult, type ManualSpec, type SymbolData } from "../../lib/api";
import { useAccountState } from "../../hooks/useAccount";
import CalcResultPanel from "./CalcResult";
import { clearHistory, loadHistory, pushHistory, type CalcSnapshot } from "./calcHistory";

const toNum = (v: string): number | null => {
  const n = Number(v.trim().replace(",", "."));
  return v.trim() === "" || !Number.isFinite(n) ? null : n;
};
const PRESETS = ["0.25", "0.5", "1", "2"];
const trim = (n: number, places: number) => String(Number(n.toFixed(places)));

function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; text: string; cls?: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex shrink-0 overflow-hidden rounded-md ring-1 ring-white/10">
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}
          className={`px-3 py-2 text-sm font-medium transition-colors ${value === o.id ? o.cls ?? "bg-accent/20 text-accent-soft" : "text-zinc-400 hover:bg-white/[0.05]"}`}>
          {o.text}
        </button>
      ))}
    </div>
  );
}

export default function PositionCalculator() {
  const { live } = useAccountState();
  const account=live?.active_account;
  const accountId=account?.id;
  const currency=account?.currency??"account currency";
  const connected=!!(account&&live?.connected&&live.account&&account.login===live.account.login&&account.server.toLowerCase()===live.account.server.toLowerCase());
  const [advanced,setAdvanced]=useState(false);

  const [symbol, setSymbol] = useState("");
  const [direction, setDirection] = useState<"BUY" | "SELL">("BUY");
  const [entry, setEntry] = useState("");
  const [slMode, setSlMode] = useState<"price" | "points">("price");
  const [slValue, setSlValue] = useState("");
  const [tpMode, setTpMode] = useState<"price" | "r">("price");
  const [tpValue, setTpValue] = useState("");
  const [riskMode, setRiskMode] = useState<"percent" | "amount">("percent");
  const [risk, setRisk] = useState("");
  const [balance, setBalance] = useState("");
  const [spec, setSpec] = useState({ tick_size: "", tick_value: "", vmin: "", vstep: "", vmax: "" });

  const [sym, setSym] = useState<SymbolData | null>(null);
  const [symError, setSymError] = useState<string | null>(null);
  const [result, setResult] = useState<CalcResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<CalcSnapshot[]>(loadHistory);
  const seq = useRef(0);
  const currentSymbol=useRef(symbol);currentSymbol.current=symbol;

  const point = sym?.spec.point ?? null;
  const digits = sym?.spec.digits ?? 5;

  // Stop loss and take profit as real prices, whichever way you typed them.
  const slPrice = useMemo(() => {
    const e = toNum(entry), v = toNum(slValue);
    if (e === null || v === null) return null;
    if (slMode === "price") return v;
    return point ? Number((direction === "BUY" ? e - v * point : e + v * point).toFixed(digits)) : null;
  }, [entry, slValue, slMode, direction, point, digits]);
  const tpPrice = useMemo(() => {
    const e = toNum(entry), v = toNum(tpValue);
    if (e === null || v === null || tpValue.trim() === "") return null;
    if (tpMode === "price") return v;
    if (slPrice === null) return null;
    const dist = Math.abs(e - slPrice);
    return Number((direction === "BUY" ? e + v * dist : e - v * dist).toFixed(digits));
  }, [entry, tpValue, tpMode, slPrice, direction, digits]);

  async function loadSymbol(): Promise<SymbolData | null> {
    setSymError(null);
    if (!symbol.trim()) { setSymError("Enter a symbol first."); return null; }
    try {
      const requested=symbol.trim();
      const d = await api.riskSymbol(requested,accountId);
      if(currentSymbol.current.trim()!==requested)return null;
      setSym(d);
      return d;
    } catch (e) {
      setSym(null);
      setSymError((e as Error).message);
      return null;
    }
  }
  async function useLivePrice() {
    const d = sym ?? (await loadSymbol());
    if (!d?.tick || !connected || d.symbol.toUpperCase()!==currentSymbol.current.trim().toUpperCase()) return setSymError("MT5 has no price for this symbol yet. Open its chart in MT5 once.");
    setEntry(trim(direction === "BUY" ? d.tick.ask : d.tick.bid, d.spec.digits ?? 5));
  }

  // Recalculate as you type (after a short pause). Problems are shown, never hidden.
  useEffect(() => {
    const mine=++seq.current;
    setResult(null);setBusy(false);setError(null);
    if(!accountId)return;
    const e = toNum(entry), r = toNum(risk);
    if (!symbol.trim() || e === null || slValue.trim() === "" || r === null || r <= 0) return setResult(null);
    if (slMode === "points" && !point) return setError("Stop loss in points needs MT5 symbol data: press “Load symbol data”.");
    if (slPrice === null) return setResult(null);
    if (tpValue.trim() !== "" && tpPrice === null) return setError("Take profit is not valid.");

    let manual: ManualSpec | null = null;
    if (!connected) {
      const s = { trade_tick_size: toNum(spec.tick_size), trade_tick_value: toNum(spec.tick_value), volume_min: toNum(spec.vmin), volume_step: toNum(spec.vstep), volume_max: toNum(spec.vmax) };
      if (Object.values(s).some((v) => v === null || v <= 0)) return setResult(null);
      manual = s as ManualSpec;
    }
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const res = await api.riskCalc({ account_id:accountId,symbol: symbol.trim(), direction, entry: e, stop_loss: slPrice, take_profit: tpPrice, risk_mode: riskMode, risk_value: r, balance: toNum(balance), spec: manual });
        if (mine !== seq.current) return;
        setResult(res);
        setError(null);
        setHistory(pushHistory({ symbol: symbol.trim(), direction, entry, sl: trim(slPrice, 8), tp: tpPrice === null ? "" : trim(tpPrice, 8), mode: riskMode, risk, at: Date.now() }));
      } catch (err) {
        if (mine !== seq.current) return;
        setResult(null);
        setError((err as Error).message);
      }
      if (mine === seq.current) setBusy(false);
    }, 450);
    return () => {clearTimeout(t);seq.current++;};
  }, [accountId, symbol, direction, entry, slPrice, tpPrice, slValue, slMode, tpValue, riskMode, risk, balance, spec, connected, point]); // eslint-disable-line react-hooks/exhaustive-deps

  function restore(h: CalcSnapshot) {
    setSymbol(h.symbol); setDirection(h.direction); setEntry(h.entry);
    setSlMode("price"); setSlValue(h.sl); setTpMode("price"); setTpValue(h.tp);
    setRiskMode(h.mode); setRisk(h.risk);
  }
  function reset() {
    setEntry(""); setSlValue(""); setTpValue(""); setResult(null); setError(null);
  }

  const symbols = useMemo(() => Array.from(new Set([...(live?.positions ?? []).map((p) => p.symbol), ...history.map((h) => h.symbol)])), [live?.positions, history]);
  const needsSpec = !connected;

  return (
    <section className="glass p-6">
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-title">Lot size calculator</h2>
          <p className="mt-1 max-w-2xl text-sm text-zinc-500">
            {connected ? "Uses the real contract data of the symbol from your MT5 terminal, so each instrument gets its own correct answer. Enter the symbol, entry, stop and amount you are willing to risk." : "No matching live MT5 account. Enter your broker’s contract specifications to calculate; nothing is assumed."}
          </p>
        </div>
        <button onClick={reset} className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs text-zinc-400 ring-1 ring-white/10 hover:bg-white/[0.05] hover:text-title"><RotateCcw className="h-3.5 w-3.5" /> Clear</button>
      </div>

      {!accountId?<p className="workspace-empty">Connect or select an active trading account first.</p>:<div className="workspace-note">Account: {account?.name} · {currency} · Estimated loss excludes slippage, fees and execution changes.</div>}
      <fieldset disabled={!accountId} className="grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Field label="Symbol">
            <div className="flex gap-2">
              <input className={`${inputCls} min-w-0 flex-1 !w-auto`} list="calc-symbols" value={symbol} onChange={(e) => { setSymbol(e.target.value); setSym(null); }} placeholder="XAUUSD" autoCapitalize="characters" spellCheck={false} />
              <datalist id="calc-symbols">{symbols.map((s) => <option key={s} value={s} />)}</datalist>
              {connected && <button type="button" onClick={() => void loadSymbol()} className="shrink-0 rounded-md px-3 text-xs text-zinc-300 ring-1 ring-white/10 hover:bg-white/[0.06]">Load symbol data</button>}
            </div>
            {symError && <span className="mt-1 block text-xs text-loss-soft">{symError}</span>}
            {sym && (
              <span className="mt-2 flex flex-wrap gap-1.5 text-[0.6875rem] text-zinc-400">
                {sym.tick && <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono">bid {sym.tick.bid} · ask {sym.tick.ask}</span>}
                <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono">tick {sym.spec.trade_tick_size} = {sym.spec.trade_tick_value} {currency}</span>
                <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono">lots {sym.spec.volume_min}–{sym.spec.volume_max} step {sym.spec.volume_step}</span>
                {sym.spec.trade_contract_size !== undefined && <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono">contract {sym.spec.trade_contract_size}</span>}
              </span>
            )}
          </Field>

          <div className="flex items-center gap-3">
            <Seg label="Direction" value={direction} onChange={setDirection} options={[
              { id: "BUY", text: "▲ Buy", cls: "bg-profit/20 text-profit-soft" },
              { id: "SELL", text: "▼ Sell", cls: "bg-loss/20 text-loss-soft" },
            ]} />
            <span className="text-xs text-zinc-500">{direction === "BUY" ? "Stop loss goes below entry" : "Stop loss goes above entry"}</span>
          </div>

          <Field label="Entry price">
            <div className="flex gap-2">
              <input className={`${inputCls} min-w-0 flex-1 !w-auto`} inputMode="decimal" value={entry} onChange={(e) => setEntry(e.target.value)} />
              {connected && <button type="button" onClick={() => void useLivePrice()} title={direction === "BUY" ? "Use the current ask" : "Use the current bid"} className="flex shrink-0 items-center gap-1 rounded-md px-3 text-xs text-accent-soft ring-1 ring-accent/30 hover:bg-accent/10"><Zap className="h-3.5 w-3.5" /> Live price</button>}
            </div>
          </Field>

          <Field label="Stop loss price or distance" hint={slMode === "points" && slPrice !== null ? `= price ${slPrice}` : slMode === "points" && !point ? "Load symbol data to use points" : undefined}>
            <div className="flex gap-2">
              <input className={`${inputCls} min-w-0 flex-1 !w-auto`} inputMode="decimal" value={slValue} onChange={(e) => setSlValue(e.target.value)} placeholder={slMode === "price" ? "price" : "distance in points"} />
              <Seg label="Stop loss unit" value={slMode} onChange={setSlMode} options={[{ id: "price", text: "Price" }, { id: "points", text: "Points" }]} />
            </div>
          </Field>

          <Field label="Take profit (optional)" hint={tpMode === "r" && tpPrice !== null ? `= price ${tpPrice}` : undefined}>
            <div className="flex gap-2">
              <input className={`${inputCls} min-w-0 flex-1 !w-auto`} inputMode="decimal" value={tpValue} onChange={(e) => setTpValue(e.target.value)} placeholder={tpMode === "price" ? "price" : "reward/risk, e.g. 2"} />
              <Seg label="Take profit unit" value={tpMode} onChange={setTpMode} options={[{ id: "price", text: "Price" }, { id: "r", text: "R" }]} />
            </div>
          </Field>

          <Field label="Amount you are willing to risk">
            <div className="flex gap-2">
              <input className={`${inputCls} min-w-0 flex-1 !w-auto`} inputMode="decimal" value={risk} onChange={(e) => setRisk(e.target.value)} />
              <Seg label="Risk unit" value={riskMode} onChange={(m) => { setRiskMode(m); setRisk(""); }} options={[{ id: "percent", text: "%" }, { id: "amount", text: currency }]} />
            </div>
            {riskMode === "percent" && (
              <span className="mt-2 flex gap-1.5">
                {PRESETS.map((p) => (
                  <button key={p} type="button" onClick={() => setRisk(p)} className={`rounded-full px-2.5 py-0.5 text-xs ring-1 transition-colors ${risk === p ? "bg-accent/20 text-accent-soft ring-accent/40" : "text-zinc-400 ring-white/10 hover:bg-white/[0.06]"}`}>{p}%</button>
                ))}
              </span>
            )}
          </Field>

          <button type="button" className="pro-btn" aria-expanded={advanced} onClick={()=>setAdvanced(v=>!v)}>{advanced?"Hide advanced settings":"Advanced settings / balance override"}</button>
          {advanced&&<Field label="Balance (optional)" hint={connected ? "Empty = your live MT5 balance" : "Empty = your journal balance"}>
            <input className={inputCls} inputMode="decimal" value={balance} onChange={(e) => setBalance(e.target.value)} placeholder="auto" />
          </Field>}

          {needsSpec && (
            <div className="rounded-lg border border-amber-400/30 bg-amber-400/[0.06] p-4">
              <div className="mb-3 flex items-center gap-2 text-sm font-medium text-amber-200"><Keyboard className="h-4 w-4" /> Symbol data (from your broker)</div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {([["tick_size", "Tick size"], ["tick_value", "Tick value (account currency per tick per lot)"], ["vmin", "Min lot"], ["vstep", "Lot step"], ["vmax", "Max lot"]] as const).map(([k, label]) => (
                  <Field key={k} label={label}><input className={inputCls} inputMode="decimal" value={spec[k]} onChange={(e) => setSpec({ ...spec, [k]: e.target.value })} /></Field>
                ))}
              </div>
            </div>
          )}

          {history.length > 0 && (
            <div>
              <div className="mb-2 flex items-center justify-between text-xs font-medium uppercase tracking-wider text-zinc-500">
                <span className="flex items-center gap-1.5"><History className="h-3.5 w-3.5" /> Recent</span>
                <button type="button" onClick={() => { clearHistory(); setHistory([]); }} className="normal-case tracking-normal text-zinc-600 hover:text-zinc-300">clear</button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {history.map((h) => (
                  <button key={h.at} type="button" onClick={() => restore(h)} className="flex items-center gap-1 rounded-md px-2 py-1 font-mono text-[0.6875rem] text-zinc-300 ring-1 ring-white/10 hover:bg-white/[0.06]">
                    {h.direction === "BUY" ? <ArrowUpRight className="h-3 w-3 text-profit-soft" /> : <ArrowDownRight className="h-3 w-3 text-loss-soft" />}
                    {h.symbol} {h.entry} · {h.risk}{h.mode === "percent" ? "%" : "$"}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className={`min-w-0 transition-opacity ${busy ? "opacity-70" : ""}`}>
          {error && <div className="mb-4 rounded-lg border border-loss/40 bg-loss/10 p-3 text-sm text-loss-soft" role="alert">{error}</div>}
          {result ? (
            <CalcResultPanel r={result} live={live} entry={entry} sl={trim(slPrice ?? 0, 8)} tp={tpPrice === null ? "" : trim(tpPrice, 8)} />
          ) : (
            !error && <div className="flex min-h-[200px] items-center justify-center rounded-xl border border-dashed border-white/10 px-6 text-center text-sm text-zinc-400">{busy?"Calculating…":"Enter the symbol, entry price, stop loss and risk to see your estimated lot size and loss."}</div>
          )}
        </div>
      </fieldset>
    </section>
  );
}
