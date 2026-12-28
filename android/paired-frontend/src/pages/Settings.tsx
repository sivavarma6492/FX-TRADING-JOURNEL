import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Settings as SettingsIcon } from "lucide-react";
import PageHeader from "../components/PageHeader";
import type { AppInfo } from "../types/global";
import BackendPanel from "../components/BackendPanel";
import AccountsPanel from "../components/AccountsPanel";
import BackupsPanel from "../components/BackupsPanel";
import AlertsPanel from "../components/AlertsPanel";
import PhonePanel from "../components/PhonePanel";
import SecurityPanel from "../components/SecurityPanel";
import BrandPanel from "../components/BrandPanel";
import AppearancePanel from "../components/AppearancePanel";

export default function Settings() {
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const { hash } = useLocation();
  useEffect(()=>{if(hash==="#trading-accounts")requestAnimationFrame(()=>document.getElementById("trading-accounts")?.scrollIntoView({block:"start"}));},[hash]);
  const bump = () => setRefreshKey((k) => k + 1);

  useEffect(() => {
    if (!window.sivaaho) {
      setError("Running in a plain browser. Launch through Electron to see desktop details.");
      return;
    }
    window.sivaaho.getAppInfo().then(setInfo).catch((e: unknown) => setError(String(e)));
  }, []);

  const rows: [string, string][] = info
    ? [
        ["App", `${info.name} v${info.version}`],
        ["Mode", info.isDev ? "Development" : "Production"],
        ["Electron", info.electron],
        ["Chromium", info.chrome],
        ["Node.js (bundled)", info.node],
        ["Platform", `${info.platform} / ${info.arch}`],
        ["Data folder", info.userDataPath],
      ]
    : [];

  return (
    <div className="page-enter">
      <PageHeader title="Settings" subtitle="Application information and preferences." icon={SettingsIcon} />
      <div className="max-w-4xl space-y-6">
      <BrandPanel />
      <AppearancePanel />
      <BackendPanel refreshKey={refreshKey} />
      <AccountsPanel onChanged={bump} refreshKey={refreshKey} />
      <SecurityPanel />
      <PhonePanel />
      <AlertsPanel />
      <BackupsPanel onChanged={bump} refreshKey={refreshKey} />
      <div className="glass p-6">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-zinc-400">Desktop shell status</h2>
        {error && <p className="text-sm text-amber-300">{error}</p>}
        {!info && !error && <p className="text-sm text-zinc-500">Loading&hellip;</p>}
        {info && (
          <dl className="divide-y divide-white/[0.06]">
            {rows.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-6 py-2.5 text-sm">
                <dt className="text-zinc-500">{k}</dt>
                <dd className="break-all text-right font-mono text-zinc-200">{v}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="mt-5 text-xs text-zinc-600">
          Security: context isolation ON, Node integration OFF, sandbox ON, DevTools off in production.
        </p>
      </div>
      </div>
    </div>
  );
}
