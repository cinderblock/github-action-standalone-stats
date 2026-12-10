import type { RunCoverage, RunRecord } from '../model.js';
import {
  formatPct,
  pct,
  type CovTotals,
  type Ratio,
} from '../coverage/model.js';
import type { Comparison } from './merge.js';

export interface SummaryLinks {
  siteUrl?: string;
  badgeUrl?: string;
  coverageBadgeUrl?: string;
  /** README trend chart URLs, when they're on. */
  trends?: TrendUrls;
  recorded: boolean;
  /** Why the run wasn't recorded, when it wasn't. */
  note?: string;
}

export interface TrendUrls {
  tests: string;
  coverage?: string;
}

/** README Markdown for the trend charts, side by side, each linking to the
 *  dashboard. */
export function trendMarkdown(t: TrendUrls, siteUrl: string): string {
  return [
    `[![tests trend](${t.tests})](${siteUrl})`,
    t.coverage ? `[![coverage trend](${t.coverage})](${siteUrl})` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * Escape text for Markdown. Also defuses `@user` mentions and `#123` /
 * `owner/repo#123` references with a zero-width space, so a test name can't
 * ping someone or cross-link an issue when this lands in a PR comment.
 */
export const md = (s: string) =>
  s
    .replace(/([\\`*_[\]<>|])/g, '\\$1')
    // One pass, so the `#` in an inserted `&#8203;` isn't matched again.
    .replace(/@(?=[\w-])|#(?=\d)/g, '$&&#8203;');
/** For inside a code span, where backslash escapes don't work. Mentions
 *  and references don't render inside code. */
export const code = (s: string) => `\`${s.replace(/[`|\n]/g, '?')}\``;

/** A fenced code block the text can't close early: the fence is longer than
 *  any run of backticks inside. `indent` nests it in a list item. */
export function fence(text: string, indent = ''): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map(m => m.length));
  const f = '`'.repeat(Math.max(3, longest + 1));
  return [f, ...text.split('\n'), f].map(l => `${indent}${l}`).join('\n');
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms} ms`;
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(1)} s`;
  const m = Math.floor(s / 60);
  return `${m}m ${Math.round(s - m * 60)}s`;
}

function signed(n: number): string {
  return n > 0 ? `+${n}` : String(n);
}

const LIST_LIMIT = 25;

/** Percentage-point change, e.g. `+1.25 pts`, or '' when either side is
 *  n/a. Points, not percent: 80% → 81% is +1 pt, not +1.25%. */
export function deltaPct(cur: Ratio, base: Ratio | undefined): string {
  const a = pct(cur);
  const b = base ? pct(base) : undefined;
  if (a === undefined || b === undefined) return '';
  const d = Math.round((a - b) * 100) / 100;
  if (d === 0) return '±0';
  return `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(2)} pts`;
}

const ratio = (r: Ratio) =>
  r.total ? `${formatPct(r)} (${r.hit}/${r.total})` : 'n/a';

export function breakdown(
  title: string,
  cur: Record<string, CovTotals & { carried?: true }>,
  base: Record<string, CovTotals> | undefined,
): string[] {
  const names = Object.keys(cur);
  if (!names.length) return [];
  const withBase = !!base;
  // No column of all "n/a" when nothing reported branches.
  const br = names.some(n => cur[n]!.branches.total > 0);
  const out = [
    `| ${title} | Lines |${withBase ? ' Δ |' : ''}${br ? ' Branches |' : ''} Files |`,
    `| --- | ---: |${withBase ? ' ---: |' : ''}${br ? ' ---: |' : ''} ---: |`,
  ];
  for (const n of names) {
    const c = cur[n]!;
    const d = withBase
      ? ` ${base?.[n] ? deltaPct(c.lines, base[n].lines) : 'new'} |`
      : '';
    out.push(
      `| ${md(n)}${c.carried ? ' (carried forward)' : ''} | ${ratio(c.lines)} |${d}${br ? ` ${ratio(c.branches)} |` : ''} ${c.files} |`,
    );
  }
  out.push('');
  return out;
}

export function renderCoverage(
  cov: RunCoverage,
  base: RunCoverage | undefined,
  baseSha: string | undefined,
  badge?: string,
  siteUrl?: string,
): string[] {
  const out: string[] = ['### Coverage', ''];
  if (badge && siteUrl) out.push(`[![coverage](${badge})](${siteUrl})`, '');
  const t = cov.totals;
  const d = base ? deltaPct(t.lines, base.totals.lines) : '';
  const bits = [
    `**Lines ${ratio(t.lines)}**${d ? ` (${d} vs \`${baseSha?.slice(0, 7)}\`)` : ''}`,
    t.branches.total ? `branches ${ratio(t.branches)}` : '',
    `${t.files} files`,
  ].filter(Boolean);
  out.push(bits.join(' · '), '');
  if (cov.patch) {
    const p = cov.patch;
    out.push(
      p.total
        ? `**Patch ${ratio(p)}**: changed lines that ran${p.partial ? ' (diff incomplete: too many files)' : ''}.`
        : 'Patch: no coverable lines changed.',
      '',
    );
  }
  if (cov.carriedForward.length)
    out.push(
      `Carried forward from the baseline (not run this time): ${cov.carriedForward.map(code).join(', ')}.`,
      '',
    );
  if (Object.keys(cov.components).length > 1)
    out.push(...breakdown('Component', cov.components, base?.components));
  out.push(...breakdown('Flag', cov.flags, base?.flags));
  out.push(...missedFiles(cov));
  return out;
}

/** Changed files with uncovered lines, collapsed. Empty when none. */
/** `fileUrl`, when given, links each path (to the dashboard's file view). */
export function missedFiles(
  cov: RunCoverage,
  fileUrl?: (path: string) => string,
): string[] {
  const missed = cov.patch?.files.filter(f => f.hit < f.total) ?? [];
  if (!missed.length) return [];
  const rows = missed.slice(0, LIST_LIMIT).map(f => {
    const name = fileUrl
      ? `[${code(f.path)}](${fileUrl(f.path)})`
      : code(f.path);
    return `| ${name} | ${ratio(f)} | ${f.total - f.hit} |`;
  });
  return [
    `<details><summary>Changed files with uncovered lines (${missed.length})</summary>`,
    '',
    '| File | Patch | Missed |',
    '| --- | ---: | ---: |',
    ...rows,
    '',
    missed.length > LIST_LIMIT
      ? `…and ${missed.length - LIST_LIMIT} more\n`
      : '',
    '</details>',
    '',
  ];
}

function list(title: string, ids: string[]): string {
  if (!ids.length) return '';
  const shown = ids.slice(0, LIST_LIMIT).map(id => `- ${md(id)}`);
  if (ids.length > LIST_LIMIT)
    shown.push(`- …and ${ids.length - LIST_LIMIT} more`);
  return `<details><summary>${title} (${ids.length})</summary>\n\n${shown.join('\n')}\n\n</details>\n`;
}

/** Markdown for the job summary. Plain GFM, so it also works as a PR
 *  comment body later. */
export function renderSummary(
  record: RunRecord,
  cmp: Comparison | undefined,
  links: SummaryLinks,
): string {
  const t = record.tests.totals;
  const bad = t.failed + t.errored;
  const out: string[] = ['## Standalone Stats', ''];

  if (links.badgeUrl && links.siteUrl)
    out.push(`[![tests](${links.badgeUrl})](${links.siteUrl})`, '');

  const hasTests = record.uploads.some(u => u.tests.total > 0);
  if (!record.uploads.length) {
    out.push('No test results or coverage were found for this run.', '');
  } else if (!hasTests) {
    // Coverage-only run; the section below says it all.
  } else {
    const parts = [
      `${bad ? '❌' : '✅'} **${t.passed}** passed`,
      bad ? `**${bad}** failing` : '',
      t.skipped ? `${t.skipped} skipped` : '',
      t.other ? `${t.other} other` : '',
    ].filter(Boolean);
    const jobs = record.uploads.length;
    out.push(
      `${parts.join(' · ')} — ${t.total} results from ${record.tests.unique} tests across ${jobs} job${jobs === 1 ? '' : 's'}, ${formatDuration(t.durationMs)} total`,
      '',
    );
    if (record.tests.flaky)
      out.push(`⚠️ ${record.tests.flaky} flaky (passed on retry)`, '');

    if (cmp) {
      const sha = cmp.baseSha.slice(0, 7);
      const bits = [
        cmp.newFailures.length
          ? `**${cmp.newFailures.length} new failure${cmp.newFailures.length === 1 ? '' : 's'}**`
          : 'no new failures',
        cmp.fixed.length ? `${cmp.fixed.length} fixed` : '',
        cmp.stillFailing.length
          ? `${cmp.stillFailing.length} still failing`
          : '',
        cmp.delta.total ? `${signed(cmp.delta.total)} results` : '',
      ].filter(Boolean);
      out.push(`Compared with \`${sha}\`: ${bits.join(', ')}.`, '');
    }

    const covCol = record.uploads.some(u => u.coverage);
    out.push(
      `| Job | Passed | Failed | Skipped | Time |${covCol ? ' Lines |' : ''}`,
      `| --- | ---: | ---: | ---: | ---: |${covCol ? ' ---: |' : ''}`,
    );
    for (const u of record.uploads) {
      const f = u.tests.failed + u.tests.errored;
      const c = covCol
        ? ` ${u.coverage ? formatPct(u.coverage.lines) : ''} |`
        : '';
      out.push(
        `| ${md(u.label)} | ${u.tests.passed} | ${f ? `**${f}**` : 0} | ${u.tests.skipped} | ${formatDuration(u.tests.durationMs)} |${c}`,
      );
    }
    out.push('');

    if (cmp) {
      out.push(list('New failures', cmp.newFailures));
      out.push(list('Fixed', cmp.fixed));
    }
    const failures = record.tests.failures;
    if (failures.length) {
      const labels = new Map(record.uploads.map(u => [u.key, u.label]));
      const rows = failures.slice(0, LIST_LIMIT).map(f => {
        const where = f.uploads.map(k => labels.get(k) ?? k).join(', ');
        const msg = f.message
          ? `\n\n${fence(f.message.split('\n').slice(0, 8).join('\n'), '  ')}`
          : '';
        return `- **${md(f.id)}** (${md(where)})${msg}`;
      });
      const more =
        record.tests.failuresTruncated || failures.length > LIST_LIMIT
          ? '\n- …more in the dashboard'
          : '';
      out.push(
        `<details><summary>Failures (${failures.length}${record.tests.failuresTruncated ? '+' : ''})</summary>\n\n${rows.join('\n')}${more}\n\n</details>\n`,
      );
    }
  }

  if (record.coverage)
    out.push(
      ...renderCoverage(
        record.coverage,
        cmp?.coverage?.baseRun.coverage,
        cmp?.baseSha,
        links.coverageBadgeUrl,
        links.siteUrl,
      ),
    );

  if (links.trends && links.siteUrl) {
    const charts = trendMarkdown(links.trends, links.siteUrl);
    // The charts show stored runs, so they only include this one if it was
    // recorded; on other runs they'd look like a result of this run.
    if (links.recorded) out.push('### Trend', '', charts, '');
    const badges = [
      links.badgeUrl ? `[![tests](${links.badgeUrl})](${links.siteUrl})` : '',
      record.coverage && links.coverageBadgeUrl
        ? `[![coverage](${links.coverageBadgeUrl})](${links.siteUrl})`
        : '',
    ].filter(Boolean);
    out.push(
      `<details><summary>README Markdown</summary>\n\n${fence([badges.join(' '), '', charts].join('\n'))}\n\n</details>\n`,
    );
  }
  if (links.siteUrl) out.push(`Dashboard: ${links.siteUrl}`, '');
  if (links.note) out.push(`> ${links.note}`, '');
  else if (!links.recorded)
    out.push('> This run was compared but not recorded in history.', '');
  // Empty optional sections leave runs of blank lines; collapse them.
  return out
    .filter(s => s !== undefined)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n');
}
