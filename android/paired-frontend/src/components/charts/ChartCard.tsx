import {HudIndicator,visualFor} from "../KineticVisual";
import {metricFor} from "../../store/clayPalette";
import { useState, type ReactNode } from "react";
import { BarChart3, Table2 } from "lucide-react";

interface Props {
  title: string;
  subtitle?: string;
  className?: string;
  loading?: boolean;
  empty?: string | null; // message shown instead of the chart
  chart: ReactNode;
  table: { headers: string[]; rows: (string | number)[][] };
}

/** A chart with a built-in "table view": every value is reachable without hovering or seeing colour. */
export default function ChartCard({ title, subtitle, className = "", loading, empty, chart, table }: Props) {
  const [asTable, setAsTable] = useState(false);
  return (
    <section data-clay-metric={metricFor(title)} className={`glass clay-chart p-5 ${className}`}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="hud-chart-title text-sm font-semibold uppercase tracking-wider text-zinc-300">{title}<HudIndicator kind={visualFor(title)}/></h2>
          {subtitle && <p className="mt-0.5 text-xs text-zinc-500">{subtitle}</p>}
        </div>
        {!empty && (
          <button
            onClick={() => setAsTable(!asTable)}
            title={asTable ? "Show chart" : "Show data table"}
            aria-label={asTable ? "Show chart" : "Show data table"}
            className="rounded-md p-1.5 text-zinc-500 hover:bg-white/[0.06] hover:text-title"
          >
            {asTable ? <BarChart3 className="h-4 w-4" /> : <Table2 className="h-4 w-4" />}
          </button>
        )}
      </div>
      <div className={`transition-opacity ${loading ? "opacity-50" : ""}`}>
        {empty ? (
          <div className="flex h-56 items-center justify-center text-sm text-zinc-600">{empty}</div>
        ) : asTable ? (
          <div className="max-h-64 overflow-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-ink-800 text-zinc-500">
                <tr>{table.headers.map((h) => <th key={h} className="px-2 py-1.5 text-left font-medium">{h}</th>)}</tr>
              </thead>
              <tbody>
                {table.rows.map((r, i) => (
                  <tr key={i} className="border-t border-white/[0.04]">
                    {r.map((c, j) => <td key={j} className="px-2 py-1.5 font-mono text-zinc-300">{c}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          chart
        )}
      </div>
    </section>
  );
}
