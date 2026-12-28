// Chart colours. Profit/loss is a polarity pair, so it is ALWAYS backed by a second cue
// (position above/below zero, a +/- sign, exact numbers) - never colour alone.
export const PROFIT = "#34d399";
export const LOSS = "#ef4444";
export const NEUTRAL = "#71717a";
export const LINE = "#a1a1aa";
export const GRID = "rgba(148,163,184,0.16)";
export const AXIS = "#94a3b8";
export const SURFACE = "#0d0f12";

export const axisProps = { stroke: AXIS, tick: { fill: AXIS, fontSize: 11 }, tickLine: false, axisLine: { stroke: GRID } } as const;
