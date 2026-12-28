import {ChartMotion} from "../KineticVisual";
import {usePremiumMotion} from "../../hooks/usePremiumMotion";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import type { DashboardData } from "../../lib/api";
import { TipBox, TipRow } from "./ChartTooltip";
import { LOSS, NEUTRAL, PROFIT, SURFACE } from "./theme";

export default function DistributionDonut({ data }: { data: DashboardData }) {
  const motion=usePremiumMotion();
  const d = data.distribution;
  const total = d.wins + d.losses + d.breakeven;
  const slices = [
    { name: "Winning", value: d.wins, color: PROFIT },
    { name: "Losing", value: d.losses, color: LOSS },
    { name: "Breakeven", value: d.breakeven, color: NEUTRAL },
  ].filter((s) => s.value > 0);

  return (
    <div className="flex min-h-[260px] flex-wrap items-center justify-center gap-4 sm:gap-8">
      <ChartMotion kind="donut" className="relative h-56 w-56 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const s = payload[0].payload as (typeof slices)[number];
                return (
                  <TipBox title={s.name}>
                    <TipRow label="trades" value={String(s.value)} />
                    <TipRow label="of all" value={`${((s.value / total) * 100).toFixed(1)}%`} />
                  </TipBox>
                );
              }}
            />
            <Pie data={slices} dataKey="value" innerRadius={62} outerRadius={92} paddingAngle={slices.length > 1 ? 2 : 0} stroke={SURFACE} strokeWidth={2} isAnimationActive={motion} animationDuration={850}>
              {slices.map((s) => <Cell key={s.name} fill={s.color} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <div className="font-mono text-2xl font-semibold text-zinc-100">{data.kpis.win_rate === null ? "—" : `${data.kpis.win_rate}%`}</div>
          <div className="text-xs text-zinc-500">win rate</div>
        </div>
      </ChartMotion>
      <ul className="min-w-0 space-y-3 text-sm">
        {[
          ["Winning", d.wins, PROFIT],
          ["Losing", d.losses, LOSS],
          ["Breakeven", d.breakeven, NEUTRAL],
        ].map(([name, count, color]) => (
          <li key={name as string} className="flex items-center gap-3">
            <span className="h-3 w-3 rounded-sm" style={{ background: color as string }} />
            <span className="w-20 shrink-0 text-zinc-400 sm:w-24">{name}</span>
            <span className="font-mono text-zinc-100">{count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
