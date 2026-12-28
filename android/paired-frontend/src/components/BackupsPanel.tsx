import { useCallback, useEffect, useState } from "react";
import { DatabaseBackup, RotateCcw } from "lucide-react";
import { api, type BackupInfo } from "../lib/api";

function fmtSize(b: number) {
  return b > 1_048_576 ? `${(b / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;
}

export default function BackupsPanel({ onChanged, refreshKey }: { onChanged: () => void; refreshKey: number }) {
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.backups().then(setBackups).catch((e: Error) => setMessage({ ok: false, text: e.message }));
  }, []);
  useEffect(load, [load, refreshKey]);

  async function create() {
    setBusy(true);
    try {
      const b = await api.createBackup();
      setMessage({ ok: true, text: `Backup created: ${b.name}` });
      load();
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    }
    setBusy(false);
  }

  async function restore(name: string) {
    setBusy(true);
    setConfirming(null);
    try {
      const r = await api.restoreBackup(name);
      setMessage({ ok: true, text: `Restored. A safety copy of your previous data was saved as ${r.safety_backup}.` });
      load();
      onChanged();
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    }
    setBusy(false);
  }

  return (
    <section className="glass p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">Backup &amp; restore</h2>
        <button
          onClick={create}
          disabled={busy}
          className="flex items-center gap-2 rounded-md bg-accent/90 px-3 py-1.5 text-sm font-medium text-black hover:bg-accent disabled:opacity-50"
        >
          <DatabaseBackup className="h-4 w-4" /> Back up now
        </button>
      </div>
      <p className="mb-3 text-xs text-zinc-500">
        An automatic backup runs at startup if the last one is over 24 hours old. The newest 30 are kept.
      </p>
      {message && <p className={`mb-3 text-sm ${message.ok ? "text-profit-soft" : "text-loss-soft"}`}>{message.text}</p>}
      <ul className="max-h-72 divide-y divide-white/[0.06] overflow-y-auto text-sm">
        {backups.map((b) => (
          <li key={b.name} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              <div className="truncate font-mono text-zinc-200">{b.name}</div>
              <div className="text-xs text-zinc-500">
                {b.kind} &middot; {fmtSize(b.size_bytes)} &middot; {new Date(b.created_at).toLocaleString()}
              </div>
            </div>
            {confirming === b.name ? (
              <div className="flex shrink-0 items-center gap-2">
                <span className="text-xs text-amber-300">Replace current data?</span>
                <button onClick={() => restore(b.name)} className="rounded-md bg-loss px-2.5 py-1 text-xs font-medium text-white">
                  Yes, restore
                </button>
                <button onClick={() => setConfirming(null)} className="rounded-md px-2.5 py-1 text-xs text-zinc-400 hover:text-title">
                  Cancel
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirming(b.name)}
                disabled={busy}
                className="flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs text-zinc-300 ring-1 ring-white/10 hover:bg-white/[0.05] disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Restore
              </button>
            )}
          </li>
        ))}
        {backups.length === 0 && <li className="py-2 text-zinc-500">No backups yet.</li>}
      </ul>
    </section>
  );
}
