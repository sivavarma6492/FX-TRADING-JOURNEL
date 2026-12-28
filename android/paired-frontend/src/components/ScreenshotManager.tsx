import { useRef, useState } from "react";
import { Trash2, X, Upload } from "lucide-react";
import { api, screenshotUrl, type Screenshot } from "../lib/api";
import ConfirmDialog from "./ConfirmDialog";

interface Props {
  tradeId: number;
  screenshots: Screenshot[];
  onChanged: () => void;
}

export default function ScreenshotManager({ tradeId, screenshots, onChanged }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [viewing, setViewing] = useState<Screenshot | null>(null);
  const [deleting, setDeleting] = useState<Screenshot | null>(null);
  const [shotType, setShotType] = useState("entry");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  async function onFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusy(true);
    setError(null);
    for (const file of Array.from(files)) {
      try {
        await api.uploadScreenshot(tradeId, file, { screenshot_type: shotType, title, description });
      } catch (e) {
        setError(`${file.name}: ${(e as Error).message}`);
      }
    }
    if (fileInput.current) fileInput.current.value = "";
    setBusy(false);
    onChanged();
  }

  async function remove(shot: Screenshot) {
    setBusy(true);
    try {
      await api.deleteScreenshot(shot.id);
      setDeleting(null);
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <div>
      <div className="mb-3 grid gap-2 sm:grid-cols-[150px_1fr_1fr]">
        <select value={shotType} onChange={e => setShotType(e.target.value)} className="account-scope-select rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs">
          <option value="entry">Entry Screenshot</option><option value="exit">Exit Screenshot</option><option value="before">Before Trade</option><option value="after">After Trade</option><option value="tradingview">TradingView Analysis</option><option value="mt5_chart">MT5 Chart</option><option value="other">Other</option>
        </select>
        <input value={title} onChange={e=>setTitle(e.target.value)} placeholder="Screenshot title (optional)" className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs text-zinc-200"/>
        <input value={description} onChange={e=>setDescription(e.target.value)} placeholder="Description (optional)" className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs text-zinc-200"/>
      </div>
      <div className="flex flex-wrap gap-3">
        {screenshots.map((s) => (
          <div key={s.id} className="group relative">
            <button onClick={() => setViewing(s)} className="block overflow-hidden rounded-lg ring-1 ring-white/10 hover:ring-profit/50">
              <img src={screenshotUrl(s.id)} alt="Trade screenshot" className="h-24 w-36 object-cover" />
            </button>
            <div className="mt-1 w-36 text-[0.625rem] text-zinc-500">{s.title || s.screenshot_type || "Trade screenshot"}</div>
            <button
              onClick={() => setDeleting(s)}
              className="absolute right-1 top-1 rounded bg-black/70 p-1 text-zinc-300 opacity-0 transition-opacity hover:text-loss-soft group-hover:opacity-100"
              title="Delete screenshot"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
        <button
          onClick={() => fileInput.current?.click()}
          disabled={busy}
          className="flex h-24 w-36 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-white/15 text-xs text-zinc-500 hover:border-profit/50 hover:text-profit-soft disabled:opacity-50"
        >
          <Upload className="h-5 w-5" />
          {busy ? "Uploading…" : "Add screenshot"}
        </button>
        <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => onFiles(e.target.files)} />
      </div>
      <p className="mt-2 text-[0.6875rem] text-zinc-600">PNG, JPG or WEBP, up to 5 MB each, max 10 per trade.</p>
      {error && <p className="mt-2 text-sm text-loss-soft">{error}</p>}

      {viewing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-6" onClick={() => setViewing(null)}>
          <button className="absolute right-6 top-6 text-zinc-300 hover:text-title" onClick={() => setViewing(null)}>
            <X className="h-6 w-6" />
          </button>
          <img src={screenshotUrl(viewing.id)} alt="Trade screenshot" className="max-h-full max-w-full rounded-lg" onClick={(e) => e.stopPropagation()} />
        </div>
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete screenshot?"
          message="This permanently removes the image from this trade."
          confirmLabel="Delete"
          busy={busy}
          onConfirm={() => remove(deleting)}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
