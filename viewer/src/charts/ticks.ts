import { fmtClock, fmtDate } from '../lib/format.js';

/**
 * X-axis labels at `indexes`: the local date where the day changes, the
 * local time between, so a day of runs isn't the same date over and over.
 */
export function timeLabels(
  times: (string | undefined)[],
  indexes: number[],
): [number, string][] {
  let day = '';
  const out: [number, string][] = [];
  for (const i of indexes) {
    const t = times[i];
    if (!t) continue;
    const d = fmtDate(t);
    out.push([i, d === day ? fmtClock(t, false) : d]);
    day = d;
  }
  return out;
}
