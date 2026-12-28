interface Props {
  values: number[];
  /** auto = green if the line ends above where it started, red if below, grey if flat */
  tone?: "auto" | "profit" | "loss" | "neutral" | "light";
  height?: number;
}

const COLOR = { profit: "#34d399", loss: "#f87171", neutral: "#8b9ab8", light: "#ffffff" };

/** Tiny trend line. Draws nothing until it has two real points; never invents data. */
export default function Sparkline({ values, tone = "auto", height = 30 }: Props) {
  if (values.length < 2) return <div style={{ height }} aria-hidden />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const W = 100;
  const pad = 3;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * W;
    const y = max === min ? height / 2 : height - pad - ((v - min) / span) * (height - pad * 2);
    return [x, y] as const;
  });
  const line = pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  const first = values[0];
  const last = values[values.length - 1];
  const t = tone === "auto" ? (last > first ? "profit" : last < first ? "loss" : "neutral") : tone;
  const color = COLOR[t];
  const id = `spark-${t}`;
  return (
    <svg className="kinetic-sparkline" viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" width="100%" height={height} role="img" aria-label={`Trend over the last ${values.length} readings`}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,${height} ${line} ${W},${height}`} fill={`url(#${id})`} />
      <polyline points={line} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
