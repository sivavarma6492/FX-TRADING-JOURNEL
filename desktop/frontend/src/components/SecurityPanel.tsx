import { useState } from "react";
import { LogOut, ShieldCheck } from "lucide-react";
import { Field, Section, inputCls } from "./Field";
import { api } from "../lib/api";
import { useAuth, useRemote } from "../lib/remote";

function strength(pw: string): { label: string; cls: string } {
  let n = 0;
  if (pw.length >= 8) n++;
  if (pw.length >= 12) n++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) n++;
  if (/\d/.test(pw)) n++;
  if (/[^A-Za-z0-9]/.test(pw)) n++;
  if (!pw) return { label: "", cls: "" };
  return n <= 2 ? { label: "Weak", cls: "text-rose-400" } : n <= 3 ? { label: "OK", cls: "text-amber-300" } : { label: "Strong", cls: "text-emerald-400" };
}

/** Settings: turn the app login on, change the password, or turn it off. Editing is on the computer only. */
export default function SecurityPanel() {
  const auth = useAuth();
  const remote = useRemote();
  const [user, setUser] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [cur, setCur] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function act(fn: () => Promise<unknown>, done: string) {
    setBusy(true); setMsg(null);
    try { await fn(); setMsg({ ok: true, text: done }); setUser(""); setPw(""); setPw2(""); setCur(""); auth.refresh(); }
    catch (e) { setMsg({ ok: false, text: (e as Error).message }); } finally { setBusy(false); }
  }
  const mismatch = pw2 !== "" && pw !== pw2;
  const st = strength(pw);

  return (
    <Section title="Login and security">
      <div className="space-y-4 text-sm font-medium text-zinc-300">
        <p className="flex items-center gap-2 font-bold text-title"><ShieldCheck className="h-4 w-4 text-emerald-400" />
          {auth.enabled ? `Login is ON. Signed in as ${auth.username}.` : "Login is OFF. Anyone who opens the app on this computer sees your journal."}</p>

        {auth.enabled && <button onClick={auth.signOut} className="pill hover:brightness-125"><LogOut className="h-4 w-4" /> Sign out</button>}

        {remote ? <p className="text-zinc-400">Login can only be changed on the computer.</p> : !auth.enabled ? (
          <form className="grid max-w-md gap-3" onSubmit={(e) => { e.preventDefault(); if (!mismatch) void act(() => api.authSetup(user, pw), "Login is now ON. The phone uses it instead of the PIN."); }}>
            <Field label="Username" hint="3 to 40 letters, numbers, . _ - or @"><input className={inputCls} aria-label="Username" autoComplete="username" value={user} onChange={(e) => setUser(e.target.value)} required /></Field>
            <Field label="Password" hint="At least 8 characters"><input className={inputCls} type="password" aria-label="Password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} required />
              {st.label && <span className={`text-xs font-bold ${st.cls}`}>{st.label}</span>}</Field>
            <Field label="Repeat password"><input className={inputCls} type="password" aria-label="Repeat password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} required />
              {mismatch && <span className="text-xs font-bold text-rose-400">The two passwords differ.</span>}</Field>
            <button disabled={busy || mismatch || !user || !pw} className="w-fit rounded-xl bg-accent px-5 py-2.5 text-sm font-extrabold text-white hover:brightness-110 disabled:opacity-50">Turn login on</button>
          </form>
        ) : (
          <div className="grid max-w-md gap-6">
            <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (!mismatch) void act(() => api.authChange(cur, pw), "Password changed. Other devices were signed out."); }}>
              <div className="font-extrabold text-title">Change password</div>
              <Field label="Current password"><input aria-label="Current password" className={inputCls} type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} required /></Field>
              <Field label="New password"><input aria-label="New password" className={inputCls} type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} required />
                {st.label && <span className={`text-xs font-bold ${st.cls}`}>{st.label}</span>}</Field>
              <Field label="Repeat new password"><input aria-label="Repeat new password" className={inputCls} type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} required />
                {mismatch && <span className="text-xs font-bold text-rose-400">The two passwords differ.</span>}</Field>
              <button disabled={busy || mismatch || !cur || !pw} className="w-fit rounded-xl bg-accent px-5 py-2.5 text-sm font-extrabold text-white hover:brightness-110 disabled:opacity-50">Change password</button>
            </form>
            <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (window.confirm("Turn login off? Anyone using this computer will see your journal.")) void act(() => api.authDisable(cur), "Login is now OFF."); }}>
              <div className="font-extrabold text-title">Turn login off</div>
              <Field label="Your password"><input aria-label="Your password" className={inputCls} type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} required /></Field>
              <button disabled={busy || !cur} className="w-fit rounded-xl border border-rose-400/50 px-5 py-2.5 text-sm font-extrabold text-rose-400 hover:bg-rose-400/10 disabled:opacity-50">Turn login off</button>
            </form>
          </div>
        )}
        {msg && <p role="status" className={`font-semibold ${msg.ok ? "text-emerald-400" : "text-rose-400"}`}>{msg.text}</p>}
        <p className="text-xs text-zinc-500">Your password is never saved. Only a one-way scrypt hash is kept in your local database. 5 wrong attempts lock that device for 5 minutes. Forgot it? On the computer run <code className="rounded bg-white/10 px-1">npm run auth:reset</code> (your journal data is not touched).</p>
      </div>
    </Section>
  );
}
