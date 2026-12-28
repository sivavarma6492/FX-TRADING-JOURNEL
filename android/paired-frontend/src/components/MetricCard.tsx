import {HudMetricStage,visualFor} from "./KineticVisual";
import {metricFor} from "../store/clayPalette";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import Sparkline from "./Sparkline";
import type { Tone } from "./ui/StatCard";

interface Props {
  label: string;
  value: ReactNode;
  valueClass?: string;
  sub?: ReactNode;
  icon?: LucideIcon;
  spark?: number[];
  sparkTone?: "auto" | "profit" | "loss" | "neutral";
  /** Shown as a tooltip: how the number is calculated. */
  hint?: string;
  /** Colour of the icon tile and the card's top glow. */
  tone?: Tone;
}

const RGB: Record<Tone, string> = {
  green: "34 197 94", blue: "56 160 248", purple: "168 85 247", amber: "251 176 36", rose: "251 90 120", cyan: "34 211 238", slate: "148 163 184",
};

/** Live number card: glass surface, coloured glowing icon tile, big value, one explanation line, optional trend line. */
export default function MetricCard({ label, value, valueClass = "text-title", sub, icon: Icon, spark, sparkTone, hint, tone = "blue" }: Props) {
  return (
    <div data-clay-metric={metricFor(label,tone)} className="glass metric-tile hud-metric group flex flex-col overflow-hidden p-4" title={hint} style={{ ["--tone" as string]: RGB[tone], borderColor: `rgb(${RGB[tone]} / 0.35)` }}>
      <div className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full opacity-40 blur-2xl" style={{ background: `rgb(${RGB[tone]})` }} />
      <div className="hud-label relative flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold uppercase tracking-wider text-zinc-400">{label}</span>
        {Icon && <span className="icon-tile !h-9 !w-9 !rounded-xl"><Icon className="h-4 w-4" /></span>}
      </div>
      <HudMetricStage kind={visualFor(label)}><div className={`hud-value relative mt-2 font-mono text-[1.625rem] font-bold tabular-nums ${valueClass}`}>{value}</div></HudMetricStage>
      <div className="hud-detail relative mt-0.5 min-h-[16px] text-[0.6875rem] font-medium text-zinc-400">{sub}</div>
      {spark && spark.length>1 && <div className="hud-spark relative mt-2"><Sparkline values={spark} tone={sparkTone} /></div>}
    </div>
  );
}
