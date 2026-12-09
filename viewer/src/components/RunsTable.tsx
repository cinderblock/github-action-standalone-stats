import type { IndexEntry } from '../../../src/model.js';
import { fmtDuration, fmtInt, fmtPct, pctOf, shortSha } from '../lib/format.js';
import { href } from '../lib/router.js';
import { failing } from '../lib/runs.js';
import { Na, StatusIcon, Time } from './ui.js';

/** Runs, newest first as given. Each row opens the run page. A table on
 *  wide screens; on a phone, the same runs as two-line cards (CSS picks). */
export function RunsTable({ runs }: { runs: IndexEntry[] }) {
  const cov = runs.some(r => r.coverage);
  return (
    <>
      <div className="scroll runs-wide">
        <table className="runs">
          <thead>
            <tr>
              <th>When</th>
              <th>Commit</th>
              <th>Branch</th>
              <th className="n">Passed</th>
              <th className="n">Failing</th>
              <th className="n">Skipped</th>
              {cov && <th className="n">Lines</th>}
              {cov && <th className="n">Patch</th>}
              <th className="n">Time</th>
            </tr>
          </thead>
          <tbody>
            {runs.map(r => {
              const f = failing(r);
              return (
                <tr key={r.key}>
                  <td>
                    <a href={href(['runs', r.key])}>
                      <Time iso={r.time} />
                    </a>
                  </td>
                  <td>
                    <code>{shortSha(r.sha)}</code>
                  </td>
                  <td>
                    {r.branch ?? <Na />}
                    {r.event === 'pull_request' && (
                      <span className="chip">PR</span>
                    )}
                  </td>
                  <td className="n">{fmtInt(r.tests.passed)}</td>
                  <td className="n">
                    {f ? (
                      <>
                        <StatusIcon status="bad" /> {fmtInt(f)}
                      </>
                    ) : (
                      0
                    )}
                  </td>
                  <td className="n">{fmtInt(r.tests.skipped)}</td>
                  {cov && (
                    <td className="n">
                      {r.coverage ? fmtPct(pctOf(r.coverage.l), 2) : <Na />}
                    </td>
                  )}
                  {cov && (
                    <td className="n">
                      {r.coverage?.p?.[1] ? (
                        fmtPct(pctOf(r.coverage.p), 1)
                      ) : (
                        <Na />
                      )}
                    </td>
                  )}
                  <td className="n">{fmtDuration(r.tests.durationMs)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ul className="run-cards">
        {runs.map(r => {
          const f = failing(r);
          const bits = [
            r.tests.skipped ? `${fmtInt(r.tests.skipped)} skipped` : '',
            r.coverage ? `${fmtPct(pctOf(r.coverage.l), 2)} lines` : '',
            r.coverage?.p?.[1] ? `patch ${fmtPct(pctOf(r.coverage.p), 1)}` : '',
            fmtDuration(r.tests.durationMs),
          ].filter(Boolean);
          return (
            <li key={r.key}>
              <div className="run-card-head">
                <a href={href(['runs', r.key])}>
                  <Time iso={r.time} />
                </a>
                <span className="nowrap">
                  {f ? (
                    <>
                      <StatusIcon status="bad" /> {fmtInt(f)} failing
                    </>
                  ) : (
                    <>
                      <StatusIcon status="good" /> {fmtInt(r.tests.passed)}{' '}
                      passed
                    </>
                  )}
                </span>
              </div>
              <div className="muted small">
                <code>{shortSha(r.sha)}</code> · {r.branch ?? '?'}
                {r.event === 'pull_request' && (
                  <span className="chip">PR</span>
                )}{' '}
                · {bits.join(' · ')}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
