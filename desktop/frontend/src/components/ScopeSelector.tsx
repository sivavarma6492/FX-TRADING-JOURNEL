import { useEffect, useState } from "react";
import { Building2, ChevronDown } from "lucide-react";
import { api, type Account } from "../lib/api";
import { useScope } from "../hooks/useScope";
import { useAccountState } from "../hooks/useAccount";

/** Which account(s) the page shows: "All accounts" or one of them. Works while MT5 is connected. */
export default function ScopeSelector() {
  const { scope, setScope } = useScope();
  const { live } = useAccountState();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loaded, setLoaded] = useState(false);
  const load = () => api.accounts().then(a=>{setAccounts(a);setLoaded(true)}).catch(() => undefined);
  useEffect(() => { void load(); }, [live?.active_account?.id]);

  useEffect(()=>{const update=()=>void load();window.addEventListener("journal:accounts-changed",update);return ()=>window.removeEventListener("journal:accounts-changed",update);},[]);

  // A remembered account that no longer exists falls back to "all".
  useEffect(() => {
    if (scope !== "all" && loaded && !accounts.some((a) => a.id === scope)) setScope("all");
  }, [accounts, loaded, scope, setScope]);

  return (
    <label className="scope-picker pill relative cursor-pointer !pr-9" title="Choose which account the pages show">
      <Building2 className="h-4 w-4 text-accent-soft" />
      <span className="scope-display" aria-hidden="true">{scope==="all"?"All accounts ("+accounts.length+")":accounts.find(a=>a.id===scope)?.name||"Select account"}</span>
      <select
        aria-label="Accounts to show"
        className="account-scope-select max-w-[230px] cursor-pointer appearance-none truncate bg-transparent text-sm font-bold outline-none"
        value={scope}
        onFocus={() => void load()}
        onChange={(e) => setScope(e.target.value === "all" ? "all" : Number(e.target.value))}
      >
        <option value="all">All accounts ({accounts.length})</option>
        {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-muted" />
    </label>
  );
}
