import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, RefreshCw, XCircle } from "lucide-react";
import { api, type Health } from "../lib/api";

export default function BackendPanel({ refreshKey }: { refreshKey: number }) {
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    api.health().then(setHealth).catch((e: Error) => {
      setHealth(null);
      setError(e.message);
    });
  }, []);

  useEffect(load, [load, refreshKey]);

  return (
    <section className="glass p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">Backend &amp; database</h2>
        <button onClick={load} className="rounded-md p-1.5 text-zinc-400 hover:bg-white/[0.06] hover:text-title" title="Refresh">
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>
      {error && (
        <p className="flex items-start gap-2 text-sm text-loss-soft">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </p>
      )}
      {health && (
        <>
          <p className="mb-3 flex items-center gap-2 text-sm text-profit-soft">
            <CheckCircle2 className="h-4 w-4" /> Backend online &middot; API v{health.version}
          </p>
          <dl className="divide-y divide-white/[0.06] text-sm">
            {[
              ["Schema revision", health.database.schema_revision ?? "none"],
              ["Accounts", String(health.database.accounts)],
              ["Trades", String(health.database.trades)],
              ["Database file", health.database.path],
              ["Backup folder", health.database.backup_folder],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-6 py-2">
                <dt className="text-zinc-500">{k}</dt>
                <dd className="break-all text-right font-mono text-zinc-200">{v}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </section>
  );
}
