import { use, useDeferredValue, useMemo, useState } from 'react';
import { Button, Input, Label, SearchField } from 'react-aria-components';
import { Segmented } from '../components/controls.js';
import { History } from '../components/History.js';
import { Empty, StatusIcon } from '../components/ui.js';
import { getTests } from '../lib/data.js';
import { fmtDuration, fmtInt, plural } from '../lib/format.js';
import { href, navigate, useRoute } from '../lib/router.js';
import {
  sortTests,
  testRows,
  STATUS_LABEL,
  type TestRow,
  type TestSort,
} from '../lib/tests.js';
import { usePageTitle } from '../lib/title.js';

const PAGE = 100;
const SORTS: { id: TestSort; label: string }[] = [
  { id: 'failing', label: 'Failing' },
  { id: 'flaky', label: 'Flakiest' },
  { id: 'slow', label: 'Slowest' },
  { id: 'name', label: 'Name' },
];

type Status = 'all' | 'failing' | 'flaky' | 'skipped';
const STATUSES: { id: Status; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'failing', label: 'Failing' },
  { id: 'flaky', label: 'Flaky' },
  { id: 'skipped', label: 'Skipped' },
];
const KEEP: Record<Status, (r: TestRow) => boolean> = {
  all: () => true,
  failing: r => r.last === 'f' || r.last === 'e',
  // Same bar as the overview's flakiest list: flipped at least twice.
  flaky: r => r.flips >= 2,
  skipped: r => r.last === 's' || r.last === 'o',
};

export function Tests() {
  const idx = use(getTests());
  const route = useRoute();
  const sort = (route.query.get('sort') as TestSort | null) ?? 'failing';
  const status = (route.query.get('status') as Status | null) ?? 'all';
  usePageTitle('Tests');
  const [q, setQ] = useState(route.query.get('q') ?? '');
  const dq = useDeferredValue(q.trim().toLowerCase());
  const [shown, setShown] = useState(PAGE);

  const all = useMemo(() => testRows(idx), [idx]);
  const rows = useMemo(
    () =>
      sortTests(
        all.filter(
          r =>
            (KEEP[status] ?? KEEP.all)(r) &&
            (!dq || `${r.id} ${r.file ?? ''}`.toLowerCase().includes(dq)),
        ),
        sort,
      ),
    [all, dq, sort, status],
  );

  const go = (next: Record<string, string | undefined>) => {
    setShown(PAGE);
    navigate(
      href(['tests'], {
        sort: route.query.get('sort') ?? undefined,
        status: route.query.get('status') ?? undefined,
        q: q || undefined,
        ...next,
      }),
      true,
    );
  };

  return (
    <>
      <h1 className="page-title">Tests</h1>
      <p className="muted">
        {plural(all.length, 'test')} seen in the last{' '}
        {plural(idx.runs.length, 'run')}. History is oldest to newest; each mark
        is a run (worst result across jobs).
      </p>
      <div className="filters">
        <SearchField
          className="field grow search"
          value={q}
          onChange={v => {
            setQ(v);
            setShown(PAGE);
          }}
        >
          <Label>Search</Label>
          <div className="search-box">
            <Input placeholder="Name, suite, or file" />
            <Button className="search-clear" aria-label="Clear search">
              ×
            </Button>
          </div>
        </SearchField>
        <Segmented
          label="Show"
          options={STATUSES}
          value={status}
          onChange={v => go({ status: v === 'all' ? undefined : v })}
        />
        <Segmented
          label="Sort"
          options={SORTS}
          value={sort}
          onChange={v => go({ sort: v })}
        />
      </div>
      <HistoryKey />
      <p className="muted small">
        {rows.length > shown
          ? `Showing ${fmtInt(shown)} of ${plural(rows.length, 'test')}`
          : rows.length < all.length
            ? `${plural(rows.length, 'test')} match`
            : null}
      </p>
      {rows.length ? (
        <div className="scroll">
          <table className="tests">
            <thead>
              <tr>
                <th>Test</th>
                <th className="c-last">Last</th>
                <th>History</th>
                <th className="n">Failed</th>
                <th className="n c-flips">Flips</th>
                <th className="n">Median</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, shown).map(r => (
                <tr key={r.id}>
                  <td>
                    <a href={href(['test'], { id: r.id })}>{r.name}</a>
                    <div className="muted small">
                      {r.suite}
                      {r.last !== 'p' && (
                        <span className="only-narrow">
                          {' '}
                          · {STATUS_LABEL[r.last]}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="nowrap c-last">
                    {(r.last === 'f' || r.last === 'e') && (
                      <StatusIcon status="bad" />
                    )}{' '}
                    {STATUS_LABEL[r.last]}
                  </td>
                  <td>
                    <History h={r.h} />
                  </td>
                  <td className="n">
                    {fmtInt(r.fails)}/{fmtInt(r.runs)}
                  </td>
                  <td className="n c-flips">{fmtInt(r.flips)}</td>
                  <td className="n">{fmtDuration(r.medianMs)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > shown && (
            <button className="more" onClick={() => setShown(s => s + PAGE)}>
              Show {Math.min(PAGE, rows.length - shown)} more
            </button>
          )}
        </div>
      ) : (
        <Empty>No tests match.</Empty>
      )}
    </>
  );
}

export function HistoryKey() {
  return (
    <div className="legend">
      <span>
        <span className="h h-p" /> passed
      </span>
      <span>
        <span className="h h-f" /> failed
      </span>
      <span>
        <span className="h h-s" /> skipped
      </span>
      <span>
        <span className="h h-none" /> not run
      </span>
    </div>
  );
}
