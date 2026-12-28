import {ChartMotion} from "../KineticVisual";
import {usePremiumMotion} from "../../hooks/usePremiumMotion";
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { DashboardData } from "../../lib/api";
import { money, plClass } from "../../lib/format";
import { TipBox, TipRow } from "./ChartTooltip";
import { GRID, LINE, PROFIT, axisProps } from "./theme";

const DAY = 86_400_000;

export default function EquityChart({ data,currency="USD" }: { data: DashboardData;currency?:string }) {
  const motion=usePremiumMotion();
  const pts = data.equity.map((p) => ({ x: Date.parse(p.t), equity: p.equity, pl: p.pl, symbol: p.symbol }));
  // Start point: where the curve begins (starting balance, or 0 for a cumulative symbol curve).
  if (!pts.length) return <div className="py-12 text-center text-sm text-muted">No equity points to plot.</div>;
  const series = [{ x: pts[0].x - DAY, equity: data.start_equity, pl: 0, symbol: "" }, ...pts];
  const fmtDate = (x: number) => new Date(x).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const label = data.mode === "equity" ? "Equity" : "Cumulative P/L";

  return (
    <ChartMotion><ResponsiveContainer width="100%" height={260}>
      <AreaChart data={series} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id="eq" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={PROFIT} stopOpacity={0.18} />
            <stop offset="100%" stopColor={PROFIT} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="x" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={fmtDate} {...axisProps} />
        <YAxis domain={["auto", "auto"]} tickFormatter={(v: number) => money(v,false,currency)} width={72} {...axisProps} />
        <ReferenceLine y={data.start_equity} stroke="#52525b" strokeDasharray="4 4" />
        <Tooltip
          cursor={{ stroke: "#52525b" }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const p = payload[0].payload as (typeof series)[number];
            return (
              <TipBox title={new Date(p.x).toLocaleString()}>
                <TipRow label={label} value={money(p.equity,false,currency)} />
                {p.symbol && <TipRow label={`${p.symbol} trade`} value={money(p.pl, true,currency)} valueClass={plClass(p.pl)} />}
              </TipBox>
            );
          }}
        />
        <Area isAnimationActive={motion} animationDuration={850} type="linear" dataKey="equity" stroke={LINE} strokeWidth={2} fill="url(#eq)" dot={series.length < 40 ? { r: 3, fill: LINE, stroke: "#0d0f12", strokeWidth: 2 } : false} activeDot={{ r: 5, fill: PROFIT, stroke: "#0d0f12", strokeWidth: 2 }} />
      </AreaChart>
    </ResponsiveContainer></ChartMotion>
  );
}
