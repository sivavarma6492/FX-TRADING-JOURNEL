import { useState } from "react";
import { Lock, Smartphone } from "lucide-react";
import { useBrand } from "../store/brandStore";
import BrandMark from "./BrandMark";
import { api } from "../lib/api";

/** Shown on a phone until the 6-digit PIN from the computer is entered. */
export default function PinGate({ onDone }: { onDone: () => void }) {
  const brand = useBrand();
  const [pin, setPin] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function go(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    try { await api.phoneLogin(pin); onDone(); } catch (x) { setErr((x as Error).message); setPin(""); } finally { setBusy(false); }
  }
  return (
    <div className="flex min-h-full items-center justify-center p-5">
      <form onSubmit={go} className="glass-panel w-full max-w-sm rounded-3xl p-6 text-center">
        <div className="mx-auto mb-3 flex justify-center"><BrandMark /></div>
        <h1 className="text-lg font-black uppercase tracking-[0.1em] text-title">{brand.name}</h1>
        <p className="mt-1 flex items-center justify-center gap-1.5 text-xs font-semibold text-zinc-400"><Smartphone className="h-4 w-4" /> Phone view (read-only)</p>
        <label className="mt-6 block text-left text-xs font-bold uppercase tracking-wider text-zinc-400" htmlFor="pin">PIN shown on your computer</label>
        <input id="pin" className="pin-key mt-1 w-full rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-2xl font-extrabold text-title outline-none focus:border-accent" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} autoFocus />
        {err && <p role="alert" className="mt-3 text-sm font-semibold text-rose-400">{err}</p>}
        <button disabled={busy || pin.length < 6} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-extrabold text-white disabled:opacity-50"><Lock className="h-4 w-4" /> {busy ? "Checking…" : "Open my journal"}</button>
        <p className="mt-4 text-[0.6875rem] font-medium text-zinc-500">On the computer: Settings, Phone access shows the PIN.</p>
      </form>
    </div>
  );
}
