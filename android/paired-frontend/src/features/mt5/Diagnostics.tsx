import { useState } from "react";
import { api } from "../../lib/api";

export default function Diagnostics() {
  const [diag, setDiag] = useState<string | null>(null);
  return (
    <details
      className="glass p-5"
      onToggle={(e) => {
        if ((e.target as HTMLDetailsElement).open && diag === null)
          api.mt5Diagnostics().then((d) => setDiag(JSON.stringify(d, null, 2))).catch((err: Error) => setDiag(err.message));
      }}
    >
      <summary className="cursor-pointer text-sm font-semibold uppercase tracking-wider text-zinc-400">Diagnostics (for troubleshooting)</summary>
      <pre className="mt-3 max-h-64 overflow-auto rounded-md bg-ink-950 p-3 text-xs text-zinc-300">{diag ?? "Loading…"}</pre>
      <p className="mt-2 text-xs text-zinc-600">Contains no passwords. Safe to paste into a support message.</p>
    </details>
  );
}
