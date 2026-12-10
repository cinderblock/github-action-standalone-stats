/**
 * Static trend charts for READMEs: `badges/tests-trend.svg` and
 * `badges/coverage-trend.svg`.
 *
 * GitHub shows README images through its camo proxy inside `<img>`, so each
 * SVG is self-contained: no scripts, no external fonts or CSS, and light and
 * dark from `prefers-color-scheme` in its own `<style>`. Inside an `<img>`
 * that query follows the browser, not GitHub's theme setting, so the chart
 * sits on its own opaque card and reads either way.
 *
 * Colors are the dashboard's tokens (viewer/src/styles.css), so a chart in a
 * README looks like the chart it links to.
 */

import { textWidth } from './badge.js';
import type { IndexEntry, Pair, TestTotals } from './model.js';

export type TrendCoverage = 'total' | 'flags' | 'components';

export interface TrendOptions {
  /** Branch the charts follow. */
  branch: string;
  /** Newest runs shown. */
  runs: number;
  coverage: TrendCoverage;
  /** IANA zone for the date labels. */
  timeZone: string;
}

export const TREND_FILES = {
  tests: 'tests-trend.svg',
  coverage: 'coverage-trend.svg',
} as const;

export function parseTrendCoverage(raw: string): TrendCoverage {
  const v = raw.trim().toLowerCase();
  if (!v || v === 'total') return 'total';
  if (v === 'flags' || v === 'flag') return 'flags';
  if (v === 'components' || v === 'component') return 'components';
  throw new Error(
    `Invalid trend-coverage: ${JSON.stringify(raw)} (expected total, flags or components)`,
  );
}

export function parseTimeZone(raw: string): string {
  const z = raw.trim() || 'UTC';
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: z }).resolvedOptions()
      .timeZone;
  } catch {
    throw new Error(
      `Invalid trend-timezone: ${JSON.stringify(raw)} (expected an IANA zone such as UTC or America/Los_Angeles)`,
    );
  }
}

/** Stored non-PR runs on `branch`, oldest first, newest `n`. */
export function trendRuns(
  runs: IndexEntry[],
  branch: string,
  n: number,
): IndexEntry[] {
  const on = runs.filter(
    r => r.branch === branch && r.event !== 'pull_request',
  );
  return n > 0 ? on.slice(-n) : [];
}

// ---- Drawing ----

const W = 400;
const PAD = { l: 44, r: 14 };
const PLOT_H = 112;
const FONT = `system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif`;

/** Light and dark are each chosen (dataviz reference palette), not flipped. */
const STYLE = `
svg{--surface:#fcfcfb;--ink:#0b0b0b;--ink-2:#52514e;--muted:#65635e;--grid:#e1e0d9;--axis:#c3c2b7;--ring:rgba(11,11,11,.12);--good:#158055;--warn:#b87400;--bad:#c93535;--s1:#2a78d6;--s2:#eb6834;--s3:#1baf7a;--s4:#eda100;--s5:#e87ba4;--s6:#008300;--s7:#6250d6;--s8:#e34948}
@media (prefers-color-scheme:dark){svg{--surface:#1b1b19;--ink:#ecebe7;--ink-2:#c3c2b7;--muted:#a3a199;--grid:#2e2e2b;--axis:#696862;--ring:rgba(255,255,255,.16);--good:#2bb686;--warn:#f0b429;--bad:#e05252;--s1:#3987e5;--s2:#d95926;--s3:#199e70;--s4:#c98500;--s5:#d55181;--s6:#38a856;--s7:#9085e9;--s8:#e66767}}
text{font-family:${FONT};font-variant-numeric:tabular-nums}
.card{fill:var(--surface);stroke:var(--ring)}
.title{fill:var(--ink);font-size:14px;font-weight:600}
.value{fill:var(--ink);font-size:14px;font-weight:600}
.sub,.tick,.legend,.empty{fill:var(--muted);font-size:11px}
.legend{fill:var(--ink-2)}
.empty{font-size:12px}
.grid{stroke:var(--grid);stroke-width:1}
.axis{stroke:var(--axis);stroke-width:1}
.pass{fill:var(--good)}
.fail{fill:var(--bad)}
.skip{fill:var(--surface);stroke:var(--warn);stroke-width:1.25}
.hatch{fill:url(#h)}
#h line{stroke:var(--surface);stroke-width:2.5;stroke-opacity:.6}
.line{fill:none;stroke-width:2;stroke-linejoin:round;stroke-linecap:round}
.dot{stroke:var(--surface);stroke-width:2}
${[1, 2, 3, 4, 5, 6, 7, 8].map(k => `.s${k}{stroke:var(--s${k})}.f${k}{fill:var(--s${k})}`).join('')}
`
  .trim()
  .replace(/\n/g, '');

const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const n1 = (v: number) => (Math.round(v * 10) / 10).toString();

/** Shorten for the subtitle, so a long branch name can't run into the legend. */
const clip = (s: string, max = 24) =>
  s.length > max ? `${s.slice(0, max - 1)}…` : s;

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10])
    if (m * p >= v) return Math.max(1, Math.round(m * p));
  return 10 * p;
}

export function fmtDate(iso: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find(p => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

const fmtInt = (v: number) => Math.round(v).toLocaleString('en-US');

/** Coverage percent floored to one decimal, as the badge shows it, so
 *  99.99% never reads as 100%. */
const pctOf = (p: Pair | undefined) =>
  p && p[1] ? (100 * p[0]) / p[1] : undefined;
const fmtPct = (v: number) => `${(Math.floor(v * 10) / 10).toFixed(1)}%`;

interface Legend {
  label: string;
  /** Draws the key at (x, y-center). */
  key: (x: number, y: number) => string;
}

/** Legend items laid out right-aligned in rows that fit beside `leftW`
 *  of subtitle on the first row and the full width after that. */
function layoutLegend(items: Legend[], leftW: number) {
  const widths = items.map(i => 14 + textWidth(i.label) * 0.92 + 12);
  const rows: number[][] = [[]];
  let room = W - PAD.r - 12 - leftW - 16;
  let used = 0;
  items.forEach((_, k) => {
    const w = widths[k]!;
    if (used + w > room && rows.at(-1)!.length) {
      rows.push([]);
      room = W - 24;
      used = 0;
    }
    rows.at(-1)!.push(k);
    used += w;
  });
  return { rows, widths };
}

function frame(a: {
  title: string;
  value: string;
  sub: string;
  legend: Legend[];
  desc: string;
  body: (top: number) => string;
  xLabels: string;
  zone: string;
}): string {
  const subW = textWidth(a.sub) * 0.92;
  const { rows, widths } = layoutLegend(a.legend, subW);
  // Rows after the first push the plot down.
  const extra = a.legend.length ? (rows.length - 1) * 16 : 0;
  const top = 58 + extra;
  const h = top + PLOT_H + 28;
  let legend = '';
  // Right-aligned rows, written in reading order.
  rows.forEach((row, r) => {
    const y = 44 + r * 16;
    let x = W - 12 - row.reduce((sum, k) => sum + widths[k]!, 0) + 12;
    for (const k of row) {
      const item = a.legend[k]!;
      legend += item.key(x, y - 4);
      legend += `<text class="legend" x="${n1(x + 14)}" y="${y}">${esc(item.label)}</text>`;
      x += widths[k]!;
    }
  });
  const zone = a.zone;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}" role="img" aria-labelledby="t d">`,
    `<title id="t">${esc(`${a.title}: ${a.value}`)}</title>`,
    `<desc id="d">${esc(a.desc)}</desc>`,
    `<style>${STYLE}</style>`,
    `<defs><pattern id="h" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6"/></pattern></defs>`,
    `<rect class="card" x="0.5" y="0.5" width="${W - 1}" height="${h - 1}" rx="8"/>`,
    `<text class="title" x="12" y="24">${esc(a.title)}</text>`,
    `<text class="value" x="${W - 12}" y="24" text-anchor="end">${esc(a.value)}</text>`,
    `<text class="sub" x="12" y="44">${esc(a.sub)}</text>`,
    legend,
    a.body(top),
    `<line class="axis" x1="${PAD.l}" x2="${W - PAD.r}" y1="${top + PLOT_H}" y2="${top + PLOT_H}"/>`,
    a.xLabels.replace(/\{Y\}/g, String(h - 10)).replace(/\{Z\}/g, esc(zone)),
    `</svg>`,
  ].join('');
}

function yTicks(
  top: number,
  ticks: number[],
  y: (v: number) => number,
  label: (v: number) => string,
) {
  return ticks
    .map(v => {
      const py = n1(top + y(v));
      return `<line class="grid" x1="${PAD.l}" x2="${W - PAD.r}" y1="${py}" y2="${py}"/><text class="tick" x="${PAD.l - 6}" y="${n1(top + y(v) + 4)}" text-anchor="end">${esc(label(v))}</text>`;
    })
    .join('');
}

/** First and last run dates under the axis (one label when they match),
 *  and the zone they're in. `{Y}` and `{Z}` are filled in by `frame`. */
function dateLabels(
  runs: IndexEntry[],
  xOf: (i: number) => number,
  zone: string,
): string {
  if (!runs.length) return '';
  const first = fmtDate(runs[0]!.time, zone);
  const last = fmtDate(runs.at(-1)!.time, zone);
  const t = (x: number, anchor: string, s: string) =>
    `<text class="tick" x="${n1(x)}" y="{Y}" text-anchor="${anchor}">${s}</text>`;
  if (runs.length === 1) return t(xOf(0), 'middle', `${last} ({Z})`);
  const right = t(Math.min(W - PAD.r, xOf(runs.length - 1) + 4), 'end', last);
  const mid = t((PAD.l + W - PAD.r) / 2, 'middle', 'dates in {Z}');
  if (first === last) return mid + right;
  return t(Math.max(PAD.l, xOf(0) - 4), 'start', first) + mid + right;
}

const span = (runs: IndexEntry[], branch: string) =>
  `${runs.length === 1 ? '1 run' : `last ${runs.length} runs`} on ${clip(branch)}`;

function emptyBody(top: number, branch: string) {
  return `<text class="empty" x="${(PAD.l + W - PAD.r) / 2}" y="${top + PLOT_H / 2 + 4}" text-anchor="middle">No runs on ${esc(clip(branch, 40))} yet</text>`;
}

// ---- Tests ----

const testCounts = (r: IndexEntry): TestTotals => r.byTest ?? r.tests;

export function testsValue(t: TestTotals | undefined): string {
  if (!t || !t.total) return 'none';
  const bad = t.failed + t.errored;
  const skip = t.skipped + t.other;
  return [
    bad ? `${fmtInt(bad)} failing` : '',
    `${fmtInt(t.passed)} passing`,
    skip ? `${fmtInt(skip)} skipped` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Stacked bars per run: passed, failing (hatched), skipped (hollow). Each
 *  distinct test counts once, as on the tests badge. */
export function testsTrendSvg(all: IndexEntry[], opts: TrendOptions): string {
  // Rows from before `byTest` only have per-job sums (a test on 3 OSes
  // counts 3 times). Mixed with per-test counts they'd read as tests
  // vanishing, so they're only used when there's nothing newer.
  const counted = all.some(r => r.byTest) ? all.filter(r => r.byTest) : all;
  const runs = trendRuns(counted, opts.branch, opts.runs);
  const newest = runs.at(-1);
  const max = niceMax(Math.max(1, ...runs.map(r => testCounts(r).total)));
  const y = (v: number) => (PLOT_H * v) / max;
  const plotW = W - PAD.l - PAD.r;
  const bw = plotW / Math.max(1, runs.length);
  const barW = Math.max(1, Math.min(28, bw - 2));
  const xOf = (i: number) => PAD.l + bw * (i + 0.5);

  const box = (x: number, y: number) =>
    `<rect class="pass" x="${x}" y="${y - 4}" width="10" height="10" rx="2"/>`;
  const legend: Legend[] = [
    { label: 'Passed', key: box },
    {
      label: 'Failing',
      key: (x, y) =>
        `<rect class="fail" x="${x}" y="${y - 4}" width="10" height="10" rx="2"/><rect class="hatch" x="${x}" y="${y - 4}" width="10" height="10" rx="2"/>`,
    },
    {
      label: 'Skipped',
      key: (x, y) =>
        `<rect class="skip" x="${x + 0.6}" y="${y - 3.4}" width="8.8" height="8.8" rx="2"/>`,
    },
  ];

  const first = runs[0];
  const desc = newest
    ? `Tests per run, each test counted once, for the ${span(runs, opts.branch)}. Newest (${fmtDate(newest.time, opts.timeZone)}): ${testsValue(testCounts(newest))}.${first && first !== newest ? ` Oldest shown (${fmtDate(first.time, opts.timeZone)}): ${testsValue(testCounts(first))}.` : ''}`
    : `No stored runs on ${opts.branch} yet.`;

  return frame({
    title: 'Tests',
    value: testsValue(newest && testCounts(newest)),
    sub: newest ? span(runs, opts.branch) : clip(opts.branch),
    legend: runs.length ? legend : [],
    desc,
    zone: opts.timeZone,
    xLabels: dateLabels(runs, xOf, opts.timeZone),
    body: top => {
      if (!runs.length) return emptyBody(top, opts.branch);
      // A middle tick only when it's a whole number of tests.
      const steps = max % 2 ? [0, max] : [0, max / 2, max];
      const ticks = yTicks(top, steps, v => PLOT_H - y(v), fmtInt);
      const bars = runs.map((r, i) => {
        const t = testCounts(r);
        const segs = [
          ['pass', t.passed],
          ['fail', t.failed + t.errored],
          ['skip', t.skipped + t.other],
        ] as const;
        // Failing and skipped show at least 6px (4px plus the 2px gap); the
        // passing segment gives up that room, so the bar's height stays true.
        const total = y(segs.reduce((n, [, v]) => n + v, 0));
        const minor = segs.slice(1).map(([, v]) => (v ? Math.max(6, y(v)) : 0));
        const heights = [Math.max(0, total - minor[0]! - minor[1]!), ...minor];
        const x = xOf(i) - barW / 2;
        let at = top + PLOT_H;
        let firstSeg = true;
        let out = '';
        segs.forEach(([cls, v], k) => {
          const hgt = heights[k]!;
          if (!v || !hgt) return;
          const gap = firstSeg ? 0 : 2;
          firstSeg = false;
          at -= hgt;
          const rx = n1(Math.min(2, barW / 4));
          const attrs = `x="${n1(x)}" y="${n1(at)}" width="${n1(barW)}" height="${n1(Math.max(0.5, hgt - gap))}" rx="${rx}"`;
          out += `<rect class="${cls}" ${attrs}/>`;
          if (cls === 'fail') out += `<rect class="hatch" ${attrs}/>`;
        });
        return out;
      });
      return ticks + bars.join('');
    },
  });
}

// ---- Coverage ----

interface Series {
  name: string;
  slot: number;
  values: (Pair | undefined)[];
}

function coverageSeries(
  runs: IndexEntry[],
  by: TrendCoverage,
): { series: Series[]; note?: string } {
  const total: Series[] = [
    { name: 'Lines', slot: 1, values: runs.map(r => r.coverage?.l) },
  ];
  if (by === 'total') return { series: total };
  const kind = by === 'flags' ? 'f' : 'c';
  // Sorted names, as the dashboard orders them, so each keeps its color.
  const names = [
    ...new Set(runs.flatMap(r => Object.keys(r.coverage?.[kind] ?? {}))),
  ].sort((a, b) => a.localeCompare(b));
  if (!names.length)
    return { series: total, note: `no ${by}, so total line coverage` };
  if (names.length > 8)
    return {
      series: total,
      note: `${names.length} ${by} is more than 8 lines, so total line coverage`,
    };
  return {
    series: names.map((name, k) => ({
      name,
      slot: k + 1,
      values: runs.map(r => r.coverage?.[kind]?.[name]),
    })),
  };
}

/** Line coverage per run: the total, or one line per flag or component. */
export function coverageTrendSvg(
  all: IndexEntry[],
  opts: TrendOptions,
): string {
  const runs = trendRuns(
    all.filter(r => r.coverage),
    opts.branch,
    opts.runs,
  );
  const newest = runs.at(-1);
  const { series, note } = coverageSeries(runs, opts.coverage);
  const vals = series
    .flatMap(s => s.values.map(pctOf))
    .filter((v): v is number => v !== undefined);
  let lo = vals.length ? Math.floor(Math.min(...vals) / 10) * 10 : 0;
  const hi = vals.length
    ? Math.min(100, Math.max(10, Math.ceil(Math.max(...vals) / 10) * 10))
    : 100;
  if (hi - lo < 10) lo = Math.max(0, hi - 10);
  const y = (p: number) => PLOT_H - (PLOT_H * (p - lo)) / Math.max(1, hi - lo);
  const plotW = W - PAD.l - PAD.r - 8;
  const xOf = (i: number) =>
    runs.length === 1
      ? PAD.l + 4 + plotW / 2
      : PAD.l + 4 + (plotW * i) / (runs.length - 1);

  const multi = series.length > 1;
  const legend: Legend[] = multi
    ? series.map(s => ({
        label: s.name,
        key: (x, ky) =>
          `<line class="line s${s.slot}" x1="${x}" x2="${x + 10}" y1="${ky + 1}" y2="${ky + 1}" style="stroke-width:3"/>`,
      }))
    : [];

  const total = pctOf(newest?.coverage?.l);
  const value = total === undefined ? 'none' : fmtPct(total);
  const label =
    opts.coverage === 'total' || note
      ? 'line coverage'
      : `line coverage by ${opts.coverage === 'flags' ? 'flag' : 'component'}`;
  const firstTotal = pctOf(runs[0]?.coverage?.l);
  const desc = newest
    ? `${label[0]!.toUpperCase()}${label.slice(1)} per run for the ${span(runs, opts.branch)}${note ? ` (${note})` : ''}. Newest (${fmtDate(newest.time, opts.timeZone)}): ${value} of lines${multi ? `; ${series.map(s => `${s.name} ${pctOf(s.values.at(-1)) === undefined ? 'n/a' : fmtPct(pctOf(s.values.at(-1))!)}`).join(', ')}` : ''}.${firstTotal !== undefined && runs.length > 1 ? ` Oldest shown (${fmtDate(runs[0]!.time, opts.timeZone)}): ${fmtPct(firstTotal)}.` : ''}`
    : `No stored runs with coverage on ${opts.branch} yet.`;

  return frame({
    title: 'Coverage',
    value,
    sub: newest
      ? multi
        ? span(runs, opts.branch)
        : `${series[0]!.name}, ${span(runs, opts.branch)}`
      : clip(opts.branch),
    legend,
    desc,
    zone: opts.timeZone,
    xLabels: dateLabels(runs, xOf, opts.timeZone),
    body: top => {
      if (!runs.length) return emptyBody(top, opts.branch);
      const ticks = yTicks(top, [lo, (lo + hi) / 2, hi], y, v => `${v}%`);
      const lines = series.map(s => {
        // Break the line where a run has no value.
        const segs: string[][] = [[]];
        s.values.forEach((v, i) => {
          const p = pctOf(v);
          if (p === undefined) segs.push([]);
          else segs.at(-1)!.push(`${n1(xOf(i))},${n1(top + y(p))}`);
        });
        const has = (i: number) => pctOf(s.values[i]) !== undefined;
        const path = segs
          .filter(p => p.length > 1)
          .map(
            p => `<polyline class="line s${s.slot}" points="${p.join(' ')}"/>`,
          )
          .join('');
        // Markers: the newest value, and lone points a line can't show.
        let last = s.values.length - 1;
        while (last >= 0 && pctOf(s.values[last]) === undefined) last--;
        const dots = s.values
          .map((v, i) => {
            const p = pctOf(v);
            if (p === undefined) return '';
            if (i !== last && (has(i - 1) || has(i + 1))) return '';
            return `<circle class="dot f${s.slot}" cx="${n1(xOf(i))}" cy="${n1(top + y(p))}" r="4"/>`;
          })
          .join('');
        return path + dots;
      });
      return ticks + lines.join('');
    },
  });
}
