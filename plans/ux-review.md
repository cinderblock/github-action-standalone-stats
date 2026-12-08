# standalone-stats: UX/UI review (Gemini 4 Neon, 2026-12-08)

## Goal

Act on Gemini 4 Neon's UX/UI review of the dashboard, PR comment and badges. A, B and C are
implemented on branch `ux-review`; D1 and D2 were skipped with reasons, D3 waits for the re-review.

## Decisions already made (don't re-ask)

- Cameron, 2026-12-08: "merge all its suggested changes as you like". A, B, and C are approved,
  including the theme toggle ("I like the notion of supporting user settable themes somewhere").
- D: answered in the thread; Cameron said "go for it" to the plan that skips D1 (after a WebKit
  check) and D2, and folds D3 into a color pass after the re-review.
- Theme picker lives in the footer (Auto / Light / Dark), saved in localStorage, applied before
  first paint by an inline script in `viewer/index.html`.
- Choices that come from the data (branches, events) are wrapping chips; fixed short sets (sorts,
  theme, breakdown) are segmented controls; more than 5 options becomes a React Aria Select.

## Environment

- Live dashboard reviewed: https://cinderblock.github.io/github-action-standalone-stats/stats/
  (data from run 42933116790, 2026-11-10).
- Inputs given to Neon: 24 headless screenshots (desktop light/dark at 1440 wide, Pixel 7 light;
  8 pages each), PR #29's comment Markdown, both badge SVGs, and the viewer source. Screenshot
  script: `shots.mjs` (session scratchpad, not kept).
- Full review text: the delegate thread "Neon UX/UI review: standalone-stats dashboard".

## Findings / gotchas

- **D1 verified as a capture artifact.** Headless WebKit (iPhone 15 profile) and Chromium, scrolled
  to `#L98` of `src/badge.ts` on the live site: the line renders (`return COLORS.red;`). Only
  `fullPage` screenshots skip `content-visibility: auto` rows. It stays.
- **React Aria sets `title=""` on form fields** (Select's hidden `<select>`, SearchField's input) to
  silence native validation tooltips. The e2e "no tooltips" check now ignores empty titles.
- **React Aria's Switch input is visually hidden**, so Playwright can't click it by role; click its
  label text.
- **Phone overrides must come after the base rules.** The first pass put `.run-cards` phone rules in
  the old `@media` block, above the new base rules, so the cards never showed on a phone. Phone
  rules for new classes live in a second `@media` block at the end of `styles.css`.
- **`bun test` without the repo script's `--timeout 30000`** times out the git push-race test at 5 s
  under load. Use `bun run test`.
- React Aria adds ~205 KB to the viewer bundle (270 → 475 KB, before gzip).
- `Select`'s `selectedKey`/`onSelectionChange` are deprecated in react-aria-components 1.23; use
  `value`/`onChange`.

- **Full-page screenshots blank `content-visibility: auto` rows.** `.ln` (styles.css ~734) skips
  rendering off-screen; Playwright's `fullPage` capture shows lines 92–119 of `badge.ts` as empty
  tinted bars. Neon read this as a real bug. It's likely a capture artifact (scrolling renders
  them), so verify on a real iPhone before removing it.
- Confirmed from screenshots: on a phone the Runs table's When column wraps to ~8 lines per row
  and Lines/Patch/Time are cut off; the Tests history strip wraps to 3 rows.
- Confirmed in `src/badge.ts`: `yellowgreen #7cb342` and `yellow #c79a00` under white text are well
  below WCAG AA. Badge thresholds (90/75/60/40) differ from the dashboard's `level()` (80/50).
- House-rule breaks: native `<select>` (Tests sort, Runs event, BranchPicker, Coverage run picker),
  native checkbox ("Only runs with failures"), dates not `YYYY-MM-DD`, Coverage run picker uses an
  ad-hoc `toLocaleString` with no zone, placeholder "Name, suite or file" (Oxford comma).

## Buckets

### A. Fixes to existing UI (recommend: do)

1. Mobile tables: Runs as 2-line stacked rows under 640 px; Tests history on one line; `.time` nowrap;
   scroll-shadow on tables that still overflow.
2. House rules: chips/segmented controls or React Aria for every native select/checkbox; dates
   `YYYY-MM-DD h:mm PM TZ` with UTC secondary everywhere (`format.ts`, Coverage run picker).
3. Bugs: BranchPicker shows "All branches" with one branch; changing run on Coverage drops `path`
   and `flags`; "1 files"; root "All files" self-link; Oxford comma.
4. Charts: dedupe X ticks (date only on day change), dedupe Y ticks (`0 / 1 / 1 ms`), caption when
   every run is under 1 ms; subtitle "results across jobs" so 334 reconciles with 115.
5. Badge contrast: darker fills that pass AA with white text; align badge thresholds with the
   dashboard's (or document why they differ).
6. Empty/orphan states: hide Patch tile when nothing changed; hide all-`n/a` Branches columns;
   one "no failures, nothing flaky" line instead of two empty sections; one placeholder (`—`).
7. Brand link goes to `#/` (not off-site), GitHub link moves to nav/footer; per-page
   `document.title`; `← Tests` on test detail; dedupe file path in the test lede.
8. Touch targets 36–40 px on chips; `·` separator in CoverageFile header.

### B. PR comment (recommend: do the small ones)

1. `(max drop 2)` → `(max drop 2 pts)`; drop all-`n/a` Branches column; `—` for empty Lines cell.
2. Deep-link Dashboard to `#/runs/<key>` and add a Coverage link.
3. Collapse the repeated summary lines (87.76%, +0.05 pts, 100% each appear twice) into one
   3-row table; expand thresholds only when one fails.

### C. New UI surfaces (need Cameron's yes each)

1. Coverage tree sort (Name / Lowest % / Most missed) and sortable headers.
2. Tests status chips (All / Failing / Flaky / Skipped) and a "Showing N of M" count.
3. Run detail: `← Runs`, Older/Newer, baseline SHA links to its run.
4. Theme toggle (Auto / Light / Dark) over the existing `[data-theme]` CSS.
5. Test detail "Recent runs" as a table instead of a list.
6. Hatch pattern for failing bar segments, minimum 3 px for nonzero segments.

### D. Recommend skipping

1. Remove `content-visibility: auto` from source lines: likely a screenshot artifact (see
   Findings). Verify on iPhone first.
2. Tests page size 100 → 50: no clear gain; 115 tests fit in one page plus "Show more".
3. Dark-mode `--good`/`--bad` hue shifts: wait until B/A changes land, then re-review colors as a
   whole.

## Open questions

1. Which buckets to implement? Recommendation: A and B now (one PR each), pick from C.
2. Branch name for the work? Recommendation: `ux-review`.

## Progress

- [x] Neon review collected and triaged
- [x] Cameron picks buckets (A, B, C; D as recommended)
- [x] Implement; lint, 109 unit tests, 27 e2e (desktop + phone) pass
- [x] Re-screenshot over demo data, own visual pass (fixed phone cards, footer, chip wrapping)
- [ ] Neon re-review of the new screenshots and comment
- [ ] PR, CI, merge (on Cameron's yes), verify the live dashboard
- [ ] D3 color pass if the re-review asks for it
