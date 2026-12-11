# Trend charts for READMEs (v1.1)

## Goal

Static, self-contained SVG trend charts next to the badges, so a README can show tests and
coverage over time: `stats/badges/tests-trend.svg` and `stats/badges/coverage-trend.svg`.
Asked for by the dfu-programmer thread (Cameron wants a chart in dfu-programmer's README).
Ships as v1.1.0 so `@v1` users get it.

## Environment

- Worktree `C:\Users\camer\.t3\worktrees\github-action-standalone-stats\feat-trend-svgs-f3370e70226d31d4`,
  branch `feat/trend-svgs` off master `e093b19`.
- Report back when released to the dfu-programmer T3 thread `3a23d13f-72c5-4ffc-b453-7cdbcf8c64ae`
  (`t3_thread_send`, mode `queue`): release tag, the chart Markdown, Pages URLs.

## Decisions

- Rendered in `applyRun` from `data/index.json` (only recorded runs), like the badges.
- Runs: the last `trend-runs` (30) non-PR runs on `trend-branch` (default: the repo's default
  branch). `trend-runs: 0` turns the charts off and removes old ones.
- Tests chart counts each test once (`byTest`, falling back to the per-job sum for old rows),
  stacked passed / failing / skipped. Failing is hatched, skipped hollow: same as the dashboard.
- Coverage chart: total line coverage; `trend-coverage: flags` or `components` draws one line per
  flag/component instead, with the dashboard's slot order (sorted names), so colors match.
  More than 8 series falls back to the total.
- Opaque card background (surface color), so the image reads even when GitHub's theme and the
  OS theme disagree (`prefers-color-scheme` inside an `<img>` follows the OS/browser).
- Dates are `YYYY-MM-DD` in `trend-timezone` (default `UTC`), and the chart says which zone.
- `badge-markdown` is left as is (it's documented as one badge; changing it could break rows of
  badges). New output `trend-markdown`, and the job summary gets the charts plus a collapsed
  README snippet.

## Progress

- [x] Renderer `src/trend.ts` + tests (126 pass)
- [x] Wire into `applyRun`, inputs, outputs, summary
- [x] action.yml + README docs, dogfood in README
- [x] Visual check light/dark (headless Chromium, 30/1/0 runs, flags, long branch)
- [x] [PR #32](https://github.com/cinderblock/github-action-standalone-stats/pull/32), all 9 checks green on `1c34d20`
- [x] Merged as `7ca0a13` (Cameron: "merge", 2026-12-10). Master run 48675162293 green; both
      SVGs live on Pages (200, `image/svg+xml`), checked headless in light and dark.
- [x] Fix for pre-`byTest` rows (Cameron: "Fix, then release"): [PR #33](https://github.com/cinderblock/github-action-standalone-stats/pull/33),
      merged as `dcab5c6`; master run 48677448831 green.
- [x] Tagged annotated `v1.1.0` and moved `v1` to `dcab5c6`;
      [release v1.1.0](https://github.com/cinderblock/github-action-standalone-stats/releases/tag/v1.1.0).
- [x] Live on Pages and through camo on this README (all four images 200, `image/svg+xml`);
      the tests chart now shows the 14 runs with per-test counts.
- [x] Reported to the dfu-programmer thread (2026-12-10).

## Findings

- **Pre-`byTest` rows inflate the tests chart.** This repo's first few master runs (before
  2026-11-10) have no `byTest`, so the chart falls back to the per-job sum (×3 OSes): bars of
  ~150–270 next to ~120 from later runs, which reads as tests vanishing. dfu-programmer adopted
  `@v1` after `byTest` shipped, so it isn't affected. Fixed in #33: rows without `byTest` are
  left out when the index has rows with it.
