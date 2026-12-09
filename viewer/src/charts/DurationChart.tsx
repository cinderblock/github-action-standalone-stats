import { Time } from '../components/ui.js';
import { fmtDuration } from '../lib/format.js';
import { href } from '../lib/router.js';
import { STATUS_LABEL, type HistoryCode } from '../lib/tests.js';
import { ChartFrame, labelIndexes, niceMax, type Pad } from './frame.js';
import { timeLabels } from './ticks.js';
import { anchor } from './TestsTrend.js';

const PAD: Pad = { t: 8, r: 8, b: 22, l: 52 };
const H = 160;

export interface DurationPoint {
  key: string;
  time?: string;
  ms: number;
  status: HistoryCode;
}

/** One test's duration per run; bars carry the run's status color. */
export function DurationChart({
  points,
  onOpen,
}: {
  points: DurationPoint[];
  onOpen?: (key: string) => void;
}) {
  const ran = points.filter(p => p.status !== '-');
  const top = Math.max(0, ...ran.map(p => p.ms));
  // At least 2 ms, so the ticks (0, half, max) never round to the same text.
  const max = niceMax(Math.max(top, 2));
  const ticks = [...new Map([0, max / 2, max].map(v => [fmtDuration(v), v]))];
  const plotH = H - PAD.t - PAD.b;
  const y = (v: number) => (plotH * v) / max;
  const band = (w: number) => (w - PAD.l - PAD.r) / Math.max(1, points.length);
  const cls = (s: HistoryCode) =>
    s === 'p' ? 'pass' : s === 'f' || s === 'e' ? 'fail' : 'skip';

  return (
    <figure className="figure">
      {ran.length > 0 && top < 1 && (
        <p className="muted small">
          Every run took under 1 ms, too fast to time.
        </p>
      )}
      <ChartFrame
        height={H}
        pad={PAD}
        count={points.length}
        label={`Duration over ${points.length} runs`}
        indexAt={(x, w) => Math.floor((x - PAD.l) / band(w))}
        xOf={(i, w) => PAD.l + band(w) * (i + 0.5)}
        {...(onOpen ? { onOpen: (i: number) => onOpen(points[i]!.key) } : {})}
        tooltip={i => {
          const p = points[i]!;
          return (
            <>
              <div className="tip-row">
                <i className={`line-key fill-${cls(p.status)}`} />
                <b>{p.status === '-' ? '—' : fmtDuration(p.ms)}</b>{' '}
                {STATUS_LABEL[p.status]}
              </div>
              {p.time && (
                <div className="tip-time">
                  <Time iso={p.time} />
                </div>
              )}
              <a className="tip-link" href={href(['runs', p.key])}>
                Open run →
              </a>
            </>
          );
        }}
      >
        {(w, active) => {
          const bw = band(w);
          const barW = Math.max(1, Math.min(20, bw - 2));
          return (
            <>
              {ticks.map(([label, v]) => (
                <g key={label}>
                  <line
                    className="grid"
                    x1={PAD.l}
                    x2={w - PAD.r}
                    y1={PAD.t + plotH - y(v)}
                    y2={PAD.t + plotH - y(v)}
                  />
                  <text
                    className="tick"
                    x={PAD.l - 6}
                    y={PAD.t + plotH - y(v) + 4}
                    textAnchor="end"
                  >
                    {label}
                  </text>
                </g>
              ))}
              {active !== undefined && (
                <rect
                  className="hover-band"
                  x={PAD.l + bw * active}
                  y={PAD.t}
                  width={bw}
                  height={plotH}
                />
              )}
              {points.map((p, i) =>
                p.status === '-' ? null : (
                  <g key={p.key}>
                    <rect
                      className={`fill-${cls(p.status)}`}
                      x={PAD.l + bw * i + (bw - barW) / 2}
                      y={PAD.t + plotH - Math.max(3, y(p.ms))}
                      width={barW}
                      height={Math.max(3, y(p.ms))}
                      rx={Math.min(2, barW / 4)}
                    />
                    {cls(p.status) === 'fail' && (
                      <rect
                        className="hatch"
                        x={PAD.l + bw * i + (bw - barW) / 2}
                        y={PAD.t + plotH - Math.max(3, y(p.ms))}
                        width={barW}
                        height={Math.max(3, y(p.ms))}
                      />
                    )}
                  </g>
                ),
              )}
              <line
                className="axis"
                x1={PAD.l}
                x2={w - PAD.r}
                y1={PAD.t + plotH}
                y2={PAD.t + plotH}
              />
              {timeLabels(
                points.map(p => p.time),
                labelIndexes(points.length, w - PAD.l - PAD.r),
              ).map(([i, text]) => (
                <text
                  key={i}
                  className="tick"
                  x={PAD.l + bw * (i + 0.5)}
                  y={H - 6}
                  textAnchor={anchor(i, points.length)}
                >
                  {text}
                </text>
              ))}
            </>
          );
        }}
      </ChartFrame>
    </figure>
  );
}
