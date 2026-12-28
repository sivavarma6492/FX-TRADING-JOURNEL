import {HudMetricStage,visualFor} from "../KineticVisual";
import {metricFor} from "../../store/clayPalette";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import Sparkline from "../Sparkline";

export type Tone = "green" | "blue" | "purple" | "amber" | "rose" | "cyan" | "slate";

interface Props {
  label: string;
  value: ReactNode;
  icon: LucideIcon;
  tone?: Tone;
  /** Small line under the number (a real figure, never a made-up trend). */
  sub?: ReactNode;
  spark?: number[];
  hint?: string;
  valueClass?: string;
}

/** The big coloured gradient card from the app design: glowing icon tile, large number, one supporting line. */
export default function StatCard({ label, value, icon: Icon, tone = "green", sub, spark, hint, valueClass = "" }: Props) {
  return (
    <div data-clay-metric={metricFor(label,tone)} className={`stat-card metric-tile hud-metric tone-${tone}`} title={hint}>
      <div className="hud-label flex items-center gap-2">
        <span className="icon-tile"><Icon className="h-5 w-5" /></span>
        <div className="text-[0.8125rem] font-semibold text-white/90">{label}</div>
      </div>
      <HudMetricStage kind={visualFor(label)}><div className={`hud-value mt-1 font-mono text-[1.625rem] font-bold leading-tight text-white ${valueClass}`}>{value}</div></HudMetricStage>
      <div className="hud-detail stat-sub mt-1 min-h-[16px] text-xs font-medium">{sub}</div>
      {spark && spark.length > 1 && <div className="hud-spark mt-3 opacity-90"><Sparkline values={spark} tone="light" /></div>}
    </div>
  );
}
