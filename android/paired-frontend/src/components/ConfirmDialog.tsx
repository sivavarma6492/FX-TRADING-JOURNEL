import { AlertTriangle } from "lucide-react";

interface Props {
  title: string;
  message: string;
  confirmLabel: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmDialog({ title, message, confirmLabel, busy, onConfirm, onCancel }: Props) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true">
      <div className="glass-pop w-full max-w-md rounded-2xl p-6">
        <div className="mb-3 flex items-center gap-2 text-loss-soft">
          <AlertTriangle className="h-5 w-5" />
          <h2 className="text-base font-semibold text-title">{title}</h2>
        </div>
        <p className="mb-5 text-sm text-zinc-400">{message}</p>
        <div className="flex justify-end gap-3">
          <button onClick={onCancel} disabled={busy} className="rounded-md px-4 py-2 text-sm text-zinc-300 hover:bg-white/[0.06]">
            Cancel
          </button>
          <button onClick={onConfirm} disabled={busy} className="rounded-md bg-loss px-4 py-2 text-sm font-medium text-white hover:bg-red-600 disabled:opacity-50">
            {busy ? "Working…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
