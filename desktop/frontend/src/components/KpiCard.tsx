import {HudMetricStage,visualFor} from "./KineticVisual";
import {Wallet,Activity,TrendingUp,BriefcaseBusiness,Percent,Shield,BarChart3} from "lucide-react";
import {metricFor} from "../store/clayPalette";
import type { ReactNode } from "react";

interface Props {
  label: string;
  value: ReactNode;
  valueClass?: string;
  sub?: ReactNode;
}

export default function KpiCard({ label, value, valueClass = "text-title", sub }: Props) {
  const kind=metricFor(label);
  const Icon=({balance:Wallet,equity:Activity,pnl:TrendingUp,trades:BriefcaseBusiness,winrate:Percent,risk:Shield} as Record<string,typeof Wallet>)[kind]||BarChart3;
  return (
    <div data-clay-metric={metricFor(label)} className="glass metric-tile hud-metric p-4">
      <div className="hud-label flex items-center justify-between gap-2"><div className="text-xs font-extrabold uppercase tracking-wider text-zinc-400">{label}</div><span className="clay-kpi-icon icon-tile !h-8 !w-8 !rounded-xl"><Icon className="h-4 w-4"/></span></div>
      <HudMetricStage kind={visualFor(label)}><div className={`hud-value mt-2 font-mono text-2xl font-bold ${valueClass}`}>{value}</div></HudMetricStage>
      {sub && <div className="hud-detail mt-1 text-[0.6875rem] font-medium text-zinc-400">{sub}</div>}
    </div>
  );
}
