import { useState } from "react";
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck, User } from "lucide-react";
import { useBrand } from "../store/brandStore";
import BrandMark from "./BrandMark";
import { api } from "../lib/api";

/** Full-screen sign-in. Shown before anything else when the app login is turned on. */
export default function LoginPage({ onDone, remote }: { onDone: () => void; remote: boolean }) {
  const brand = useBrand();
  const [user, setUser] = useState("");
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [keep, setKeep] = useState(true);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function go(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    try { await api.authLogin(user, pw, keep); onDone(); }
    catch (x) { setErr((x as Error).message); setPw(""); }
    finally { setBusy(false); }
  }

  return (
    <div className="relative flex min-h-full items-center justify-center overflow-hidden p-5">
      <div aria-hidden className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-violet-500/25 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-emerald-400/20 blur-3xl" />
      <form onSubmit={go} className="glass-panel relative w-full max-w-sm rounded-3xl p-7" aria-label="Sign in">
        <div className="flex flex-col items-center text-center">
          <BrandMark />
          <h1 className="mt-3 text-lg font-black uppercase tracking-[0.12em] text-title">{brand.name}</h1>
          <p className="mt-1 text-sm font-semibold text-muted">{brand.tagline}</p>
        </div>

        <h2 className="mt-6 text-base font-extrabold text-title">Welcome back</h2>
        <p className="text-xs font-medium text-muted">{remote ? "Sign in to view your journal on this phone." : "Sign in to open your private journal."}</p>

        <label htmlFor="login-user" className="mt-5 block text-xs font-bold uppercase tracking-wider text-muted">Username</label>
        <div className="search-box mt-1 flex h-11 items-center gap-2 px-3">
          <User className="h-4 w-4 shrink-0 text-muted" />
          <input id="login-user" className="min-w-0 flex-1 appearance-none border-0 bg-transparent text-sm font-semibold !shadow-none !outline-none !ring-0" autoComplete="username" autoCapitalize="none" spellCheck={false} value={user} onChange={(e) => setUser(e.target.value)} autoFocus required />
        </div>

        <label htmlFor="login-pw" className="mt-4 block text-xs font-bold uppercase tracking-wider text-muted">Password</label>
        <div className="search-box mt-1 flex h-11 items-center gap-2 px-3">
          <KeyRound className="h-4 w-4 shrink-0 text-muted" />
          <input id="login-pw" className="min-w-0 flex-1 bg-transparent text-sm font-semibold outline-none" type={show ? "text" : "password"} autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} required />
          <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} className="rounded-md p-1 text-muted hover:text-title">{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
        </div>

        <label className="mt-4 flex items-center gap-2 text-sm font-medium text-muted"><input type="checkbox" className="h-4 w-4 accent-emerald-500" checked={keep} onChange={(e) => setKeep(e.target.checked)} /> Keep me signed in for 30 days</label>

        {err && <p role="alert" className="mt-4 rounded-lg border border-rose-400/40 bg-rose-400/10 px-3 py-2 text-sm font-semibold text-rose-400">{err}</p>}

        <button disabled={busy || !user.trim() || !pw} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-extrabold text-white shadow-lg shadow-accent/30 hover:brightness-110 disabled:opacity-50">
          <Lock className="h-4 w-4" /> {busy ? "Signing in…" : "Sign in"}
        </button>

        <p className="mt-5 text-[0.6875rem] font-medium leading-relaxed text-muted"><ShieldCheck className="mr-1.5 inline h-3.5 w-3.5 -translate-y-px text-emerald-400" />
          Your journal stays on your computer. Passwords are never stored, only a one-way hash. Forgot it? On the computer run <code className="rounded bg-white/10 px-1">npm run auth:reset</code>.</p>
      </form>
    </div>
  );
}
