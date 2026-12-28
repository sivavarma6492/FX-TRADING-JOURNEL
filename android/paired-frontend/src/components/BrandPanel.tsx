import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { api } from "../lib/api";
import { useRemote } from "../lib/remote";
import { brandStore, DEFAULT_BRAND, useBrand } from "../store/brandStore";
import { Section, inputCls } from "./Field";

/** Settings: rename the app (sidebar, login screen, browser tab, phone). Saved in the database so every device shows it. */
export default function BrandPanel() {
  const brand = useBrand();
  const remote = useRemote();
  const [name, setName] = useState(brand.name);
  const [tagline, setTagline] = useState(brand.tagline);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => { setName(brand.name); setTagline(brand.tagline); }, [brand.name, brand.tagline]);

  async function save(n: string, t: string) {
    setErr(""); setMsg("");
    if (!n.trim()) { setErr("The name cannot be empty."); return; }
    try {
      const saved = await api.putBrand({ name: n, tagline: t });
      brandStore.hydrate(saved);
      setMsg("Saved. The new name is used everywhere, including your phone.");
    } catch (e) { setErr((e as Error).message); }
  }

  return (
    <Section title="App name">
      <p className="mb-3 text-sm text-zinc-400">Change what this app is called. It appears in the sidebar, the sign-in screen, the browser tab and the phone view.</p>
      {remote ? (
        <p className="text-sm text-zinc-400">The name can only be changed on the computer. Currently: <b className="text-title">{brand.name}</b></p>
      ) : (
        <form className="grid gap-3 sm:max-w-md" onSubmit={(e) => { e.preventDefault(); void save(name, tagline); }}>
          <label className="text-xs font-bold uppercase tracking-wider text-zinc-400">Name (up to 32 characters)
            <input aria-label="App name" className={`${inputCls} mt-1`} maxLength={32} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="text-xs font-bold uppercase tracking-wider text-zinc-400">Tagline (optional)
            <input aria-label="Tagline" className={`${inputCls} mt-1`} maxLength={80} value={tagline} onChange={(e) => setTagline(e.target.value)} />
          </label>
          <div className="flex flex-wrap gap-2">
            <button className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-extrabold text-white"><Check className="h-4 w-4" /> Save name</button>
            <button type="button" className="rounded-xl border border-white/15 px-4 py-2 text-sm font-bold text-zinc-300" onClick={() => void save(DEFAULT_BRAND.name, DEFAULT_BRAND.tagline)}>Reset to FX-TRADING JOURNAL</button>
          </div>
          {msg && <p role="status" className="text-sm font-semibold text-emerald-400">{msg}</p>}
          {err && <p role="alert" className="text-sm font-semibold text-rose-400">{err}</p>}
        </form>
      )}
    </Section>
  );
}
