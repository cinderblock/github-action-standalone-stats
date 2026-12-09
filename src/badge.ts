/**
 * Flat shields.io-style SVG badges, rendered locally so there's no runtime
 * dependency on a badge service. Widths approximate Verdana 11px, which is
 * what shields.io measures with.
 */

const NARROW = new Set("fijlrt!|.,:;'()[]{} ");
const WIDE = new Set('mwMW%@');

function charWidth(c: string): number {
  if (NARROW.has(c)) return c === ' ' ? 3.9 : 3.6;
  if (WIDE.has(c)) return 10.5;
  if (/[A-Z]/.test(c)) return 7.6;
  if (/[0-9]/.test(c)) return 7;
  if (/[a-z]/.test(c)) return 6.4;
  return 7.5; // symbols, non-ASCII: err wide
}

export function textWidth(s: string): number {
  let w = 0;
  for (const c of s) w += charWidth(c);
  return Math.ceil(w);
}

const escape = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Message backgrounds. Each passes WCAG AA (4.5:1) under the white text. */
export const COLORS = {
  green: '#2e7d32',
  yellowgreen: '#4d7c0f',
  yellow: '#946b00',
  orange: '#c2410c',
  red: '#c62828',
  grey: '#6e6e6e',
} as const;

export function renderBadge(
  label: string,
  message: string,
  color: string,
  /** Extra text for the accessible name and SVG tooltip only. */
  detail?: string,
): string {
  const lw = textWidth(label) + 10;
  const mw = textWidth(message) + 10;
  const w = lw + mw;
  const l = escape(label);
  const m = escape(message);
  const name = detail ? `${l}: ${m} (${escape(detail)})` : `${l}: ${m}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="20" role="img" aria-label="${name}"><title>${name}</title><linearGradient id="s" x2="0" y2="100%"><stop offset="0" stop-color="#bbb" stop-opacity=".1"/><stop offset="1" stop-opacity=".1"/></linearGradient><clipPath id="r"><rect width="${w}" height="20" rx="3" fill="#fff"/></clipPath><g clip-path="url(#r)"><rect width="${lw}" height="20" fill="#555"/><rect x="${lw}" width="${mw}" height="20" fill="${color}"/><rect width="${w}" height="20" fill="url(#s)"/></g><g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" text-rendering="geometricPrecision" font-size="110"><text aria-hidden="true" x="${lw * 5}" y="150" fill="#010101" fill-opacity=".3" transform="scale(.1)">${l}</text><text x="${lw * 5}" y="140" transform="scale(.1)">${l}</text><text aria-hidden="true" x="${(lw + mw / 2) * 10}" y="150" fill="#010101" fill-opacity=".3" transform="scale(.1)">${m}</text><text x="${(lw + mw / 2) * 10}" y="140" transform="scale(.1)">${m}</text></g></svg>`;
}

export interface TestBadgeInput {
  passed: number;
  failed: number;
  errored: number;
  skipped: number;
  total: number;
}

/**
 * `t` counts each distinct test once. `results`, when given, is the sum over
 * every job (a test on 3 OSes counts 3 times); it only goes in the tooltip,
 * so the badge doesn't grow every time a matrix job is added.
 */
export function testsBadge(
  t: TestBadgeInput,
  results?: Pick<TestBadgeInput, 'total'>,
): string {
  const bad = t.failed + t.errored;
  const detail =
    results && results.total !== t.total
      ? `${results.total} results across jobs`
      : undefined;
  if (t.total === 0) return renderBadge('tests', 'none', COLORS.grey);
  if (bad)
    return renderBadge(
      'tests',
      `${bad} failing, ${t.passed} passing`,
      COLORS.red,
      detail,
    );
  const msg = t.skipped
    ? `${t.passed} passing, ${t.skipped} skipped`
    : `${t.passed} passing`;
  return renderBadge('tests', msg, COLORS.green, detail);
}

/** Five steps, as coverage badges conventionally use. The dashboard's
 *  meters use three coarser bands (`level()` in viewer/src/lib/format.ts),
 *  where the number beside the bar carries the detail. */
export function coverageColor(percent: number): string {
  if (percent >= 90) return COLORS.green;
  if (percent >= 75) return COLORS.yellowgreen;
  if (percent >= 60) return COLORS.yellow;
  if (percent >= 40) return COLORS.orange;
  return COLORS.red;
}

/** `[hit, total]` → a coverage badge, floored to one decimal so 99.99%
 *  never shows as 100%. */
export function coverageBadge(label: string, [hit, total]: [number, number]) {
  if (!total) return renderBadge(label, 'n/a', COLORS.grey);
  const p = Math.floor((1000 * hit) / total) / 10;
  return renderBadge(label, `${p.toFixed(1)}%`, coverageColor(p));
}

/** A file-name-safe slug for badge names: `C/C++` → `c-cpp`, `C#` → `csharp`. */
export function slug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/\+/g, 'p')
      .replace(/#/g, 'sharp')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'x'
  );
}
