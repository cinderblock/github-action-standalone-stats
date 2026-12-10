import { describe, expect, it } from 'bun:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { XMLValidator } from 'fast-xml-parser';
import {
  emptyTotals,
  type IndexEntry,
  type TestCase,
  type TestTotals,
  type Upload,
  SCHEMA,
} from '../src/model.js';
import { readPublishInputs } from '../src/publish/inputs.js';
import { buildRecord } from '../src/publish/merge.js';
import { applyRun } from '../src/publish/store.js';
import { renderSummary, trendMarkdown } from '../src/publish/summary.js';
import {
  coverageTrendSvg,
  fmtDate,
  parseTimeZone,
  parseTrendCoverage,
  testsTrendSvg,
  testsValue,
  trendRuns,
  type TrendOptions,
} from '../src/trend.js';

const totals = (p: Partial<TestTotals>): TestTotals => {
  const t = { ...emptyTotals(), ...p };
  t.total = t.passed + t.failed + t.errored + t.skipped + t.other;
  return t;
};

let n = 0;
const entry = (e: Partial<IndexEntry> = {}): IndexEntry => {
  n++;
  return {
    key: `${n}-1`,
    time: new Date(Date.UTC(2026, 9, 1, 12) + n * 86400_000).toISOString(),
    sha: 'a'.repeat(40),
    branch: 'main',
    event: 'push',
    url: `https://github.com/o/r/actions/runs/${n}`,
    tests: totals({ passed: 30 }),
    unique: 10,
    byTest: totals({ passed: 10 }),
    flaky: 0,
    path: `data/runs/2026/11/${n}-1.json`,
    ...e,
  };
};

const opts: TrendOptions = {
  branch: 'main',
  runs: 30,
  coverage: 'total',
  timeZone: 'UTC',
};

/** What makes an SVG safe and self-contained inside GitHub's `<img>`. */
function expectSelfContained(svg: string) {
  expect(XMLValidator.validate(svg)).toBe(true);
  expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
  expect(svg).not.toMatch(/<script|<foreignObject|@import|url\((?!#)/i);
  // The namespace is the only URL.
  expect(svg.match(/https?:\/\//g)).toEqual(['http://']);
  expect(svg).not.toMatch(/\son\w+=/);
  // An SVG <title> element, never an HTML title attribute.
  expect(svg).not.toMatch(/\stitle=/);
  expect(svg).toMatch(/<title id="t">[^<]+<\/title><desc id="d">[^<]+<\/desc>/);
  expect(svg).toContain('@media (prefers-color-scheme:dark)');
}

describe('trendRuns', () => {
  it('keeps the newest non-PR runs on the branch', () => {
    const runs = [
      entry(),
      entry({ branch: 'dev' }),
      entry({ event: 'pull_request' }),
      entry(),
      entry(),
    ];
    expect(trendRuns(runs, 'main', 30).map(r => r.key)).toEqual([
      runs[0]!.key,
      runs[3]!.key,
      runs[4]!.key,
    ]);
    expect(trendRuns(runs, 'main', 2)).toEqual([runs[3]!, runs[4]!]);
    expect(trendRuns(runs, 'main', 0)).toEqual([]);
  });
});

describe('testsTrendSvg', () => {
  it('counts each test once and says so in words', () => {
    const runs = [
      entry(),
      entry({
        tests: totals({ passed: 27, failed: 3 }),
        byTest: totals({ passed: 8, failed: 1, skipped: 1 }),
      }),
    ];
    const svg = testsTrendSvg(runs, opts);
    expectSelfContained(svg);
    expect(svg).toContain(
      '<title id="t">Tests: 1 failing · 8 passing · 1 skipped</title>',
    );
    expect(svg).toContain('last 2 runs on main');
    expect(svg).toMatch(/Oldest shown \(2026-\d\d-\d\d\): 10 passing\./);
    // Failing is hatched, not just red; skipped is drawn.
    expect(svg.match(/class="fail"/g)?.length).toBe(2); // legend + bar
    expect(svg.match(/class="hatch"/g)?.length).toBe(2);
    expect(svg.match(/class="skip"/g)?.length).toBe(2);
    expect(svg).toContain('dates in UTC');
  });

  it('falls back to per-job sums for rows from before byTest', () => {
    const { byTest: _, ...old } = entry({ tests: totals({ passed: 12 }) });
    expect(testsTrendSvg([old], opts)).toContain('Tests: 12 passing');
    // Next to rows that have per-test counts, they're left out.
    const mixed = testsTrendSvg([old, entry()], opts);
    expect(mixed).toContain('1 run on main');
    expect(mixed).not.toContain('12 passing');
  });

  it('handles no runs and one run', () => {
    const empty = testsTrendSvg([], opts);
    expectSelfContained(empty);
    expect(empty).toContain('No runs on main yet');
    expect(empty).not.toContain('class="pass"');
    expect(empty).not.toContain('class="tick"');

    const one = testsTrendSvg([entry()], opts);
    expectSelfContained(one);
    expect(one).toContain('1 run on main');
    expect(one).toMatch(/2026-\d\d-\d\d \(UTC\)/);
    expect(one.match(/<rect class="pass"/g)?.length).toBe(2);
  });

  it('only counts runs on the branch it follows', () => {
    const svg = testsTrendSvg(
      [entry(), entry({ branch: 'dev', byTest: totals({ failed: 5 }) })],
      opts,
    );
    expect(svg).toContain('Tests: 10 passing');
  });
});

describe('coverageTrendSvg', () => {
  const cov = (l: [number, number], f?: Record<string, [number, number]>) => ({
    l,
    b: [0, 0] as [number, number],
    ...(f ? { f } : {}),
  });

  it('shows total line coverage, floored like the badge', () => {
    const runs = [
      entry({ coverage: cov([800, 1000]) }),
      entry(), // no coverage: skipped
      entry({ coverage: cov([9999, 10000]) }),
    ];
    const svg = coverageTrendSvg(runs, opts);
    expectSelfContained(svg);
    expect(svg).toContain('<title id="t">Coverage: 99.9%</title>');
    expect(svg).toContain('Lines, last 2 runs on main');
    expect(svg).toMatch(/Oldest shown \(2026-\d\d-\d\d\): 80\.0%/);
    expect(svg.match(/<polyline/g)?.length).toBe(1);
    // One series: no legend.
    expect(svg).not.toContain('class="legend"');
  });

  it('draws a line per flag in the dashboard order, with a legend', () => {
    const runs = [
      entry({ coverage: cov([5, 10], { macOS: [4, 10], Linux: [6, 10] }) }),
      entry({ coverage: cov([6, 10], { macOS: [5, 10], Linux: [7, 10] }) }),
    ];
    const svg = coverageTrendSvg(runs, { ...opts, coverage: 'flags' });
    expectSelfContained(svg);
    expect(svg.match(/<polyline class="line s\d"/g)).toEqual([
      '<polyline class="line s1"',
      '<polyline class="line s2"',
    ]);
    expect(svg).toMatch(/>Linux<\/text>.*>macOS<\/text>/);
    expect(svg).toContain('Linux 70.0%, macOS 50.0%');
    expect(svg).toContain('Coverage: 60.0%');
  });

  it('falls back to the total for more than 8 flags, or none', () => {
    const f = Object.fromEntries(
      'abcdefghi'.split('').map(k => [k, [1, 2] as [number, number]]),
    );
    const many = coverageTrendSvg([entry({ coverage: cov([1, 2], f) })], {
      ...opts,
      coverage: 'flags',
    });
    expect(many).toContain('9 flags is more than 8 lines');
    expect(many.match(/class="dot f1"/g)?.length).toBe(1);
    const none = coverageTrendSvg([entry({ coverage: cov([1, 2]) })], {
      ...opts,
      coverage: 'components',
    });
    expect(none).toContain('no components, so total line coverage');
  });

  it('handles no runs and one run', () => {
    const empty = coverageTrendSvg([entry()], opts);
    expectSelfContained(empty);
    expect(empty).toContain('Coverage: none');
    expect(empty).toContain('No runs on main yet');
    const one = coverageTrendSvg([entry({ coverage: cov([1, 3]) })], opts);
    expectSelfContained(one);
    expect(one).not.toContain('<polyline');
    expect(one).toContain('class="dot f1"');
  });

  it('escapes names', () => {
    const svg = coverageTrendSvg(
      [entry({ branch: 'a&b', coverage: cov([1, 2], { '<x>': [1, 2] }) })],
      { ...opts, branch: 'a&b', coverage: 'flags' },
    );
    expectSelfContained(svg);
    expect(svg).toContain('&lt;x&gt;, 1 run on a&amp;b');
  });
});

describe('trend inputs', () => {
  const inputs = (vals: Record<string, string>) => (k: string) => vals[k] ?? '';
  it('defaults and validates', () => {
    const i = readPublishInputs(inputs({ token: 't' }), 'o/r');
    expect(i).toMatchObject({
      trendRuns: 30,
      trendBranch: '',
      trendCoverage: 'total',
      trendTimeZone: 'UTC',
    });
    const j = readPublishInputs(
      inputs({
        token: 't',
        'trend-runs': '0',
        'trend-branch': 'develop',
        'trend-coverage': 'flags',
        'trend-timezone': 'America/Los_Angeles',
      }),
      'o/r',
    );
    expect(j).toMatchObject({
      trendRuns: 0,
      trendBranch: 'develop',
      trendCoverage: 'flags',
      trendTimeZone: 'America/Los_Angeles',
    });
    expect(() => parseTrendCoverage('lines')).toThrow(/trend-coverage/);
    expect(() => parseTimeZone('Mars/Olympus')).toThrow(/trend-timezone/);
    expect(() =>
      readPublishInputs(inputs({ token: 't', 'trend-runs': '-1' }), 'o/r'),
    ).toThrow(/trend-runs/);
  });

  it('formats dates in the zone', () => {
    expect(fmtDate('2026-12-10T05:00:00Z', 'UTC')).toBe('2026-12-10');
    expect(fmtDate('2026-12-10T05:00:00Z', 'America/Los_Angeles')).toBe(
      '2026-12-09',
    );
  });

  it('describes test counts like the badge', () => {
    expect(testsValue(undefined)).toBe('none');
    expect(testsValue(totals({ passed: 1200, errored: 1 }))).toBe(
      '1 failing · 1,200 passing',
    );
  });
});

describe('applyRun trend charts', () => {
  const tc = (name: string, status: TestCase['status']): TestCase => ({
    id: `s › ${name}`,
    suite: 's',
    name,
    status,
    durationMs: 1,
  });
  const upload: Upload = {
    schema: SCHEMA,
    key: 'k',
    label: 'test',
    job: 'test',
    dims: {},
    flags: [],
    attempt: 1,
    createdAt: '2026-11-07T10:00:00.000Z',
    sources: [],
    tests: [tc('a', 'passed'), tc('b', 'failed')],
  };
  const ctx = (id: number) => ({
    run: { id, attempt: 1, number: id, workflow: 'CI', url: `u/${id}` },
    commit: {
      sha: 'a'.repeat(40),
      ref: 'refs/heads/main',
      branch: 'main',
      event: 'push',
    },
    now: new Date(Date.UTC(2026, 10, id)),
  });
  const base = {
    repo: 'o/r',
    window: 30,
    generator: { name: 'g', version: '0' },
  };

  it('writes the charts beside the badges, and removes them when off', async () => {
    const root = await mkdtemp(join(tmpdir(), 'sst-trend-'));
    try {
      const b = (p: string) => join(root, 'badges', p);
      const r = buildRecord([upload], ctx(1));
      await applyRun(root, r.record, r.tests, base);
      expect(existsSync(b('tests-trend.svg'))).toBe(false);

      await applyRun(root, r.record, r.tests, { ...base, trend: opts });
      const svg = await readFile(b('tests-trend.svg'), 'utf8');
      expect(svg).toContain('Tests: 1 failing · 1 passing');
      // No coverage anywhere: no coverage chart.
      expect(existsSync(b('coverage-trend.svg'))).toBe(false);

      await applyRun(root, r.record, r.tests, {
        ...base,
        trend: { ...opts, runs: 0 },
      });
      expect(existsSync(b('tests-trend.svg'))).toBe(false);
      expect(existsSync(b('tests.svg'))).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

describe('summary', () => {
  const site = 'https://o.github.io/r/stats/';
  const trends = {
    tests: `${site}badges/tests-trend.svg`,
    coverage: `${site}badges/coverage-trend.svg`,
  };
  it('gives README Markdown for the charts', () => {
    expect(trendMarkdown(trends, site)).toBe(
      `[![tests trend](${site}badges/tests-trend.svg)](${site}) [![coverage trend](${site}badges/coverage-trend.svg)](${site})`,
    );
    expect(trendMarkdown({ tests: trends.tests }, site)).not.toContain(
      'coverage',
    );
  });
  it('shows the charts only for a recorded run, the snippet always', () => {
    const { record } = buildRecord([], {
      run: { id: 1, attempt: 1, number: 1, workflow: 'CI', url: 'u' },
      commit: { sha: 'a'.repeat(40), ref: 'r', branch: 'main', event: 'push' },
      now: new Date(),
    });
    const links = {
      siteUrl: site,
      badgeUrl: `${site}badges/tests.svg`,
      trends: { tests: trends.tests },
    };
    const rec = renderSummary(record, undefined, { ...links, recorded: true });
    expect(rec).toContain('### Trend');
    expect(rec).toContain('<summary>README Markdown</summary>');
    expect(rec).toContain(`[![tests](${site}badges/tests.svg)](${site})`);
    const pr = renderSummary(record, undefined, { ...links, recorded: false });
    expect(pr).not.toContain('### Trend');
    expect(pr).toContain('[![tests trend]');
  });
});
