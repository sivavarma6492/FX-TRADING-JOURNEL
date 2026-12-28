import { Hourglass } from "lucide-react";
import PageHeader from "../components/PageHeader";
import type { NavItem } from "../lib/nav";

/** Honest page shell for modules that are scheduled for a later build phase. */
export default function PhasePage({ item }: { item: NavItem }) {
  return (
    <div className="page-enter">
      <PageHeader title={item.label} subtitle={item.summary} icon={item.icon} />
      <div className="glass p-6">
        <div className="mb-4 flex items-center gap-2 text-sm text-amber-300">
          <Hourglass className="h-4 w-4" />
          Not built yet &mdash; scheduled for Phase {item.phase}
        </div>
        <p className="mb-3 text-sm text-zinc-400">This page will provide:</p>
        <ul className="list-inside list-disc space-y-1.5 text-sm text-zinc-300">
          {item.upcoming.map((u) => (
            <li key={u}>{u}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
