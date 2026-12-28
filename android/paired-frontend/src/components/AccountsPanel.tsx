import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { api, type Account } from "../lib/api";
import { scopeStore } from "../store/scopeStore";
import { accountService } from "../services/accountService";

const input =
  "w-full rounded-md border border-white/[0.12] bg-white/[0.05] px-3 py-2 text-sm text-zinc-100 outline-none focus:border-accent/60";

export default function AccountsPanel({ onChanged, refreshKey }: { onChanged: () => void; refreshKey: number }) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [broker, setBroker] = useState("");
  const [balance, setBalance] = useState("");
  const [selected, choose] = useState<Account | null>(null);
  const [deleting, busy] = useState(false);
  const [notice, setNotice] = useState("");

  async function remove() {
    if (!selected || deleting) return;
    busy(true);
    setError(null);
    setNotice("");
    try {
      const result = await api.deleteAccount(selected);
      choose(null);
      setAccounts(old => old.filter(a => a.id !== result.deleted_id));
      if (scopeStore.get() === result.deleted_id) scopeStore.set("all");
      setNotice(`Removed ${selected.name} and ${result.removed_trades} journal trade(s). Safety backup: ${result.backup}`);
      window.dispatchEvent(new Event("journal:accounts-changed"));
      void accountService.refresh();
      onChanged();
      load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      busy(false);
    }
  }

  const load = useCallback(() => {
    api.accounts().then(setAccounts).catch((e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load, refreshKey]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const starting_balance = Number(balance);
    if (!name.trim()) return setError("Account name is required.");
    if (!Number.isFinite(starting_balance) || starting_balance < 0) return setError("Enter a valid starting balance.");
    try {
      await api.createAccount({ name: name.trim(), broker: broker.trim(), account_type: "", starting_balance });
      setName("");
      setBroker("");
      setBalance("");
      load();
      window.dispatchEvent(new Event("journal:accounts-changed"));
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <section id="trading-accounts" className="glass p-6 scroll-mt-24">
      <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-zinc-400">Trading accounts</h2>
      <ul className="mb-5 divide-y divide-white/[0.06] text-sm">
        {accounts.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-3 justify-between py-3">
            <div className="min-w-0 flex-1 break-words">
              <div className="font-medium text-zinc-100">{a.name}</div>
              <div className="text-xs text-zinc-500">
                {[a.broker, a.account_type, a.platform, a.server, a.mt5_login ? "#"+a.mt5_login : ""].filter(Boolean).join(" · ")}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
            <div className="font-mono text-zinc-200">
              {a.starting_balance.toLocaleString(undefined, { minimumFractionDigits: 2 })} {a.currency}
            </div>
            <button type="button" disabled={deleting} className="flex items-center gap-1.5 rounded-lg border border-rose-500/30 px-2.5 py-2 text-sm font-semibold text-loss-soft hover:bg-rose-500/10" aria-label={`Delete ${a.name}`} onClick={()=>{choose(a);setError(null);setNotice("");}}><Trash2 size={15}/>Delete</button>
            </div>
          </li>
        ))}
        {accounts.length === 0 && <li className="py-2 text-zinc-500">No accounts yet.</li>}
      </ul>
      {selected && <div role="alertdialog" aria-label="Confirm account deletion" className="mb-5 space-y-3 rounded-xl border border-rose-500/40 bg-rose-500/5 p-4">
        <h3 className="font-bold text-title">Delete {selected.name}?</h3>
        <p className="text-sm text-zinc-300">This removes this account, its trades, notes, trade reviews, account-specific payouts and reports from the journal. Other accounts and independent certificates stay. A database safety backup is made first.</p>
        <p className="text-sm text-zinc-400">This does not delete or close anything at your broker. Disconnect this account before removal. Connecting to the same MT5 account again may import it again.</p>
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={deleting} className="rounded-lg border border-white/20 px-4 py-2 text-sm" onClick={()=>{choose(null);setError(null)}}>Cancel</button>
          <button type="button" disabled={deleting} className="rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" onClick={()=>void remove()}>{deleting?"Backing up and deleting…":"Confirm delete"}</button>
        </div>
        {error && <p role="alert" className="text-sm text-loss-soft">{error}</p>}
      </div>}
      {notice && <p role="status" className="mb-4 break-words text-sm text-profit-soft">{notice}</p>}
      <form onSubmit={submit} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <input className={input} placeholder="Account name" value={name} onChange={(e) => setName(e.target.value)} />
        <input className={input} placeholder="Broker / firm" value={broker} onChange={(e) => setBroker(e.target.value)} />
        <input className={input} placeholder="Starting balance" inputMode="decimal" value={balance} onChange={(e) => setBalance(e.target.value)} />
        <button type="submit" className="flex items-center justify-center gap-2 rounded-md bg-accent/90 px-3 py-2 text-sm font-medium text-black hover:bg-accent">
          <Plus className="h-4 w-4" /> Add account
        </button>
      </form>
      {error && !selected && <p className="mt-3 text-sm text-loss-soft">{error}</p>}
    </section>
  );
}
