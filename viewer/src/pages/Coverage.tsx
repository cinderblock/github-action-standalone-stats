import { Suspense, use, useMemo } from 'react';
import type { DetailFile, IndexEntry } from '../../../src/model.js';
import { MultiChips, Picker, Segmented } from '../components/controls.js';
import {
  Crumbs,
  Empty,
  ErrorBoundary,
  Loading,
  Meter,
  Na,
  Time,
} from '../components/ui.js';
import { getDetailIfKept, getIndex, getRun } from '../lib/data.js';
import {
  detailFlags,
  listDir,
  mergeDetail,
  sortEntries,
  totalsByFile,
  type Coverage as Cov,
  type TreeSort,
} from '../lib/coverage.js';
import {
  fmtInt,
  fmtLocal,
  fmtPct,
  pctOf,
  plural,
  shortSha,
} from '../lib/format.js';
import { href, navigate, useRoute } from '../lib/router.js';
import { mainBranch, repoUrl } from '../lib/runs.js';
import { usePageTitle } from '../lib/title.js';
import { totals } from '../../../src/coverage/model.js';
import { CoverageFile } from './CoverageFile.js';

/** Merged coverage per detail file and flag selection, so moving around the
 *  tree doesn't re-merge. */
const merged = new WeakMap<
  DetailFile,
  Map<string, { cov: Cov; byFile: ReturnType<typeof totalsByFile> }>
>();
export function mergedFor(detail: DetailFile, flags: string[]) {
  let m = merged.get(detail);
  if (!m) merged.set(detail, (m = new Map()));
  const k = flags.join('\n');
  let v = m.get(k);
  if (!v) {
    const cov = mergeDetail(detail, flags);
    v = { cov, byFile: totalsByFile(cov) };
    m.set(k, v);
  }
  return v;
}

export function parseFlags(q: URLSearchParams): string[] {
  return (q.get('flags') ?? '').split(',').filter(Boolean).sort();
}

/** `#/coverage[/<runKey>[/file/<path>]]` */
export function Coverage({ parts }: { parts: string[] }) {
  const index = use(getIndex());
  const file = parts[1] === 'file' ? parts.slice(2).join('/') : undefined;
  usePageTitle(file ? `${file} coverage` : 'Coverage');
  const covRuns = index.runs.filter(r => r.coverage);
  let key = parts[0];
  if (!key) {
    const main = mainBranch(index.runs);
    key = (covRuns.filter(r => r.branch === main).at(-1) ?? covRuns.at(-1))
      ?.key;
  }
  const entry = covRuns.find(r => r.key === key);
  if (!entry)
    return (
      <Empty>
        {key ? `Run ${key} has no coverage stored.` : 'No coverage stored yet.'}
      </Empty>
    );

  return (
    <ErrorBoundary resetKey={entry.key}>
      <Suspense fallback={<Loading />}>
        <WithDetail entry={entry} covRuns={covRuns} file={file} />
      </Suspense>
    </ErrorBoundary>
  );
}

function WithDetail({
  entry,
  covRuns,
  file,
}: {
  entry: IndexEntry;
  covRuns: IndexEntry[];
  file: string | undefined;
}) {
  const rec = use(getRun(entry.path));
  const detail = use(getDetailIfKept(rec.coverage!.detail));
  const route = useRoute();
  const flags = parseFlags(route.query);
  const index = use(getIndex());

  const header = (
    <>
      <h1 className="page-title">Coverage</h1>
      <p className="lede">
        <a href={href(['runs', entry.key])}>
          <code>{shortSha(entry.sha)}</code> on {entry.branch ?? '?'}
        </a>
        , <Time iso={entry.time} />
      </p>
      <RunPicker
        covRuns={covRuns}
        value={entry.key}
        onChange={k =>
          navigate(
            href(file ? ['coverage', k, 'file', file] : ['coverage', k], {
              path: route.query.get('path') ?? undefined,
              flags: route.query.get('flags') ?? undefined,
              sort: route.query.get('sort') ?? undefined,
            }),
          )
        }
      />
    </>
  );

  if (!detail)
    return (
      <>
        {header}
        <Empty>
          Line detail for this run has been pruned (only the newest runs keep
          it; see the <code>detail-window</code> input). Its totals are on the{' '}
          <a href={href(['runs', entry.key])}>run page</a>.
        </Empty>
      </>
    );

  const all = detailFlags(detail);
  const sel = flags.filter(f => all.includes(f));
  const { cov, byFile } = mergedFor(detail, sel);
  const setFlags = (next: string[]) =>
    navigate(
      href(
        file ? ['coverage', entry.key, 'file', file] : ['coverage', entry.key],
        {
          path: route.query.get('path') ?? undefined,
          sort: route.query.get('sort') ?? undefined,
          flags: [...next].sort().join(',') || undefined,
        },
      ),
      true,
    );

  return (
    <>
      {header}
      {all.length > 1 && (
        <div className="filters">
          <MultiChips
            label="Flags"
            options={all.map(f => ({ id: f, label: f }))}
            value={sel}
            onChange={setFlags}
          />
        </div>
      )}
      {file ? (
        <CoverageFile
          repo={index.repo}
          web={repoUrl(index)}
          sha={detail.sha}
          path={file}
          cov={cov}
          dirHref={dir =>
            href(['coverage', entry.key], {
              path: dir || undefined,
              flags: sel.join(',') || undefined,
              sort: route.query.get('sort') ?? undefined,
            })
          }
        />
      ) : (
        <Tree
          cov={cov}
          byFile={byFile}
          runKey={entry.key}
          flags={sel}
          dir={route.query.get('path') ?? ''}
          sort={(route.query.get('sort') as TreeSort | null) ?? 'name'}
        />
      )}
    </>
  );
}

function RunPicker({
  covRuns,
  value,
  onChange,
}: {
  covRuns: IndexEntry[];
  value: string;
  onChange: (key: string) => void;
}) {
  const recent = covRuns.slice(-50).reverse();
  if (recent.length < 2) return null;
  const options = recent.map(r => {
    const text = `${shortSha(r.sha)} · ${r.branch ?? '?'} · ${fmtPct(pctOf(r.coverage!.l), 2)} · ${fmtLocal(r.time)}`;
    return { id: r.key, label: text, text };
  });
  if (!recent.some(r => r.key === value))
    options.push({ id: value, label: value, text: value });
  return (
    <div className="filters">
      <Picker label="Run" options={options} value={value} onChange={onChange} />
    </div>
  );
}

const TREE_SORTS: { id: TreeSort; label: string }[] = [
  { id: 'name', label: 'Name' },
  { id: 'lowest', label: 'Lowest %' },
  { id: 'missed', label: 'Most missed' },
];

function Tree({
  cov,
  byFile,
  runKey,
  flags,
  dir,
  sort,
}: {
  cov: Cov;
  byFile: ReturnType<typeof totalsByFile>;
  runKey: string;
  flags: string[];
  dir: string;
  sort: TreeSort;
}) {
  const entries = useMemo(
    () => sortEntries(listDir(cov, byFile, dir), sort),
    [cov, byFile, dir, sort],
  );
  const here = useMemo(
    () => totals(cov, p => !dir || p.startsWith(`${dir}/`)),
    [cov, dir],
  );
  const f = flags.join(',') || undefined;
  const s = sort === 'name' ? undefined : sort;
  const crumbs = dir ? dir.split('/') : [];
  const br = entries.some(e => e.totals.branches.total > 0);
  const at = (path: string | undefined) =>
    href(['coverage', runKey], { path, flags: f, sort: s });

  return (
    <section>
      <Crumbs
        label="Directory"
        steps={[
          { text: 'All files', href: at(undefined) },
          ...crumbs.map((c, i) => ({
            text: c,
            href: at(crumbs.slice(0, i + 1).join('/')),
          })),
        ]}
      />
      <p className="muted">
        {fmtPct(pctOf(here.lines), 2)} of lines ({fmtInt(here.lines.hit)}/
        {fmtInt(here.lines.total)})
        {here.branches.total > 0 && (
          <>, {fmtPct(pctOf(here.branches), 2)} of branches</>
        )}{' '}
        in {plural(here.files, 'file')}.
      </p>
      <div className="filters">
        <Segmented
          label="Sort"
          options={TREE_SORTS}
          value={sort}
          onChange={v =>
            navigate(
              href(['coverage', runKey], {
                path: dir || undefined,
                flags: f,
                sort: v === 'name' ? undefined : v,
              }),
              true,
            )
          }
        />
      </div>
      {entries.length ? (
        <div className="scroll">
          <table className="tree">
            <thead>
              <tr>
                <th>Name</th>
                <th className="n">Lines</th>
                <th className="n">Missed</th>
                {br && <th className="n">Branches</th>}
              </tr>
            </thead>
            <tbody>
              {entries.map(e => (
                <tr key={e.path}>
                  <td className="path">
                    <a
                      href={
                        e.dir
                          ? at(e.path)
                          : href(['coverage', runKey, 'file', e.path], {
                              flags: f,
                              sort: s,
                            })
                      }
                    >
                      {e.dir ? `${e.name}/` : e.name}
                    </a>
                    {e.dir && (
                      <span className="muted small nowrap">
                        {' '}
                        {plural(e.files, 'file')}
                      </span>
                    )}
                  </td>
                  <td className="n">
                    <Meter r={e.totals.lines} digits={2} />
                  </td>
                  <td className="n">
                    {fmtInt(e.totals.lines.total - e.totals.lines.hit)}
                  </td>
                  {br && (
                    <td className="n">
                      {e.totals.branches.total ? (
                        `${fmtPct(pctOf(e.totals.branches), 1)} (${e.totals.branches.hit}/${e.totals.branches.total})`
                      ) : (
                        <Na />
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>Nothing here{flags.length ? ' for these flags' : ''}.</Empty>
      )}
    </section>
  );
}
