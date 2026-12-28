/** Rolling trend lines for sparklines, computed from real closed-trade results (oldest first). */
const LAST = 30;

export function runningWinRate(pls: number[]): number[] {
  let wins = 0;
  const out = pls.map((p, i) => {
    if (p > 0) wins += 1;
    return (wins / (i + 1)) * 100;
  });
  return out.slice(-LAST);
}

/** Profit factor after each trade; skipped until there is a first loss (it would be infinite). */
export function runningProfitFactor(pls: number[]): number[] {
  let gain = 0;
  let loss = 0;
  const out: number[] = [];
  for (const p of pls) {
    if (p > 0) gain += p;
    else if (p < 0) loss -= p;
    if (loss > 0) out.push(gain / loss);
  }
  return out.slice(-LAST);
}
