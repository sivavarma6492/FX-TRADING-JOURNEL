import {ChartMotion} from "../KineticVisual";
import {usePremiumMotion} from "../../hooks/usePremiumMotion";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { money, plClass } from "../../lib/format";
import { TipBox, TipRow } from "./ChartTooltip";
import { GRID, LOSS, PROFIT, axisProps } from "./theme";

export interface BarDatum {
  key: string; // x label
  title: string; // tooltip title
  pl: number;
  trades: number;
}

/** Bar with only its data-end rounded (4px), flat on the zero line. Direction comes from the data value. */
function EndRounded(props: { x?: number; y?: number; width?: number; height?: number; fill?: string; payload?: BarDatum }) {
  const { x = 0, y = 0, width = 0, height = 0, fill, payload } = props;
  const h = Math.abs(height);
  if (!width || !h) return null;
  const top = Math.min(y, y + height);
  const r = Math.min(4, width / 2, h);
  const down = (payload?.pl ?? 0) < 0;
  const d = down
    ? `M${x},${top} H${x + width} V${top + h - r} Q${x + width},${top + h} ${x + width - r},${top + h} H${x + r} Q${x},${top + h} ${x},${top + h - r} Z`
    : `M${x},${top + h} V${top + r} Q${x},${top} ${x + r},${top} H${x + width - r} Q${x + width},${top} ${x + width},${top + r} V${top + h} Z`;
  return <path d={d} fill={fill} />;
}

export default function PnlBars({ data, tickFormatter,currency="USD" }: { data: BarDatum[]; tickFormatter?: (k: string) => string;currency?:string }) {
  const motion=usePremiumMotion();
  return (
    <ChartMotion><ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} barCategoryGap="28%">
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="key" tickFormatter={tickFormatter} minTickGap={24} {...axisProps} />
        <YAxis tickFormatter={(v: number) => money(v,false,currency)} width={72} {...axisProps} />
        <ReferenceLine y={0} stroke="#52525b" />
        <Tooltip
          cursor={{ fill: "rgba(255,255,255,0.05)" }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const d = payload[0].payload as BarDatum;
            return (
              <TipBox title={d.title}>
                <TipRow label="Net P/L" value={money(d.pl, true,currency)} valueClass={plClass(d.pl)} />
                <TipRow label={d.trades === 1 ? "trade" : "trades"} value={String(d.trades)} />
              </TipBox>
            );
          }}
        />
        <Bar dataKey="pl" shape={<EndRounded />} maxBarSize={36} isAnimationActive={motion} animationDuration={850}>
          {data.map((d) => <Cell key={d.key} fill={d.pl >= 0 ? PROFIT : LOSS} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer></ChartMotion>
  );
}
