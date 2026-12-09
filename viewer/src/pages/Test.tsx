import { use } from 'react';
import { DurationChart } from '../charts/DurationChart.js';
import { History } from '../components/History.js';
import { Crumbs, Empty, StatusIcon, Tile } from '../components/ui.js';
import { getIndex, getTests } from '../lib/data.js';
import { fmtDuration, fmtInt, shortSha } from '../lib/format.js';
import { href, navigate } from '../lib/router.js';
import { repoUrl } from '../lib/runs.js';
import { usePageTitle } from '../lib/title.js';
import { flips, median, STATUS_LABEL, type HistoryCode } from '../lib/tests.js';
import { HistoryKey } from './Tests.js';
import { Time } from '../components/ui.js';

export function Test({ id }: { id: string }) {
  const idx = use(getTests());
  const index = use(getIndex());
  const t = idx.tests[id];
  usePageTitle(t ? t.name : 'Test');
  if (!t) return <Empty>Test “{id}” isn’t in the recent history.</Empty>;
  const byKey = new Map(index.runs.map(r => [r.key, r]));
  const points = idx.runs.map((key, i) => {
    const time = byKey.get(key)?.time;
    return {
      key,
      ...(time ? { time } : {}),
      ms: Math.max(0, t.d[i] ?? 0),
      status: (t.h[i] ?? '-') as HistoryCode,
    };
  });
  const ran = points.filter(p => p.status !== '-');
  const fails = ran.filter(p => p.status === 'f' || p.status === 'e');
  const recent = [...points]
    .reverse()
    .filter(p => p.status !== '-')
    .slice(0, 20);

  // Suites are often named after their file; don't say it twice.
  const fileInSuite = !!t.file && t.suite.startsWith(t.file);
  const latest = index.runs.at(-1);

  return (
    <>
      <Crumbs
        label="Location"
        steps={[{ text: 'Tests', href: href(['tests']) }, { text: t.name }]}
      />
      <h1 className="page-title">{t.name}</h1>
      <p className="lede">
        {t.suite}
        {t.file && (
          <>
            {' '}
            ·{' '}
            {latest ? (
              <a href={`${repoUrl(index)}/blob/${latest.sha}/${t.file}`}>
                {fileInSuite ? 'file on GitHub' : <code>{t.file}</code>}
              </a>
            ) : (
              !fileInSuite && <code>{t.file}</code>
            )}
          </>
        )}
      </p>
      <div className="tiles">
        <Tile
          label="Runs"
          value={fmtInt(ran.length)}
          note={`of the last ${idx.runs.length}`}
        />
        <Tile
          label="Failed"
          value={fmtInt(fails.length)}
          {...(fails.length ? { status: 'bad' as const } : {})}
        />
        <Tile label="Flips" value={fmtInt(flips(t.h))} note="pass ↔ fail" />
        <Tile label="Median time" value={fmtDuration(median(t.d))} />
      </div>
      <section>
        <h2>History</h2>
        <HistoryKey />
        <History h={t.h} max={500} />
      </section>
      <section>
        <h2>Duration</h2>
        <DurationChart
          points={points}
          onOpen={key => navigate(href(['runs', key]))}
        />
      </section>
      <section>
        <h2>Recent runs</h2>
        <div className="scroll">
          <table className="recent">
            <thead>
              <tr>
                <th>When</th>
                <th className="c-wide">Commit</th>
                <th>Status</th>
                <th className="n">Duration</th>
              </tr>
            </thead>
            <tbody>
              {recent.map(p => {
                const run = byKey.get(p.key);
                const bad = p.status === 'f' || p.status === 'e';
                return (
                  <tr key={p.key}>
                    <td>
                      <a href={href(['runs', p.key])}>
                        {p.time ? <Time iso={p.time} /> : p.key}
                      </a>
                    </td>
                    <td className="c-wide">
                      {run && <code>{shortSha(run.sha)}</code>}
                    </td>
                    <td className="nowrap">
                      {bad && <StatusIcon status="bad" />}{' '}
                      {STATUS_LABEL[p.status]}
                    </td>
                    <td className="n">{fmtDuration(p.ms)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {fails.length > 0 && (
          <p className="muted small">
            Failure messages are on each run’s page.
          </p>
        )}
      </section>
    </>
  );
}
