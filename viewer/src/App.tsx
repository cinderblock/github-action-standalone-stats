import { Suspense, use, useEffect, useRef } from 'react';
import { Segmented } from './components/controls.js';
import { ErrorBoundary, Loading } from './components/ui.js';
import { getIndex } from './lib/data.js';
import { href, useRoute } from './lib/router.js';
import { repoUrl } from './lib/runs.js';
import { setTheme, useTheme, type Theme } from './lib/theme.js';
import { Coverage } from './pages/Coverage.js';
import { Overview } from './pages/Overview.js';
import { Run } from './pages/Run.js';
import { Runs } from './pages/Runs.js';
import { Test } from './pages/Test.js';
import { Tests } from './pages/Tests.js';

const NAV = [
  ['', 'Overview'],
  ['runs', 'Runs'],
  ['tests', 'Tests'],
  ['coverage', 'Coverage'],
] as const;

export function App() {
  const route = useRoute();
  const [top = ''] = route.parts;
  const section = top === 'test' ? 'tests' : top;
  const routeKey = location.hash;
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route.parts.join('/')]);

  return (
    <>
      {/* A button, not an in-page link: `#main` would be read as a route. */}
      <button className="skip" onClick={() => main.current?.focus()}>
        Skip to content
      </button>
      <header className="top">
        <div className="top-inner">
          <ErrorBoundary>
            <Suspense fallback={<span className="brand">Stats</span>}>
              <Brand />
            </Suspense>
          </ErrorBoundary>
          <nav className="nav" aria-label="Sections">
            {NAV.map(([k, label]) => (
              <a
                key={k}
                href={href(k ? [k] : [])}
                aria-current={section === k ? 'page' : undefined}
              >
                {label}
              </a>
            ))}
          </nav>
        </div>
      </header>
      <main id="main" ref={main} tabIndex={-1}>
        <ErrorBoundary resetKey={routeKey}>
          <Suspense fallback={<Loading />}>
            <Page parts={route.parts} query={route.query} />
          </Suspense>
        </ErrorBoundary>
      </main>
      <footer className="foot muted small">
        <ErrorBoundary>
          <Suspense fallback={null}>
            <RepoLink />
          </Suspense>
        </ErrorBoundary>
        <span>
          Made by{' '}
          <a href="https://github.com/cinderblock/github-action-standalone-stats">
            standalone-stats
          </a>{' '}
          · <a href="data/index.json">raw data</a>
        </span>
        <ThemePicker />
      </footer>
      {/* Shared chart patterns: failing segments are hatched, so they
          differ from passing by more than hue. */}
      <svg className="defs" aria-hidden="true" focusable="false">
        <defs>
          <pattern
            id="ss-hatch"
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line x1="0" y1="0" x2="0" y2="6" />
          </pattern>
        </defs>
      </svg>
    </>
  );
}

function Brand() {
  const index = use(getIndex());
  return (
    <a className="brand" href="#/">
      {index.repo}
    </a>
  );
}

function RepoLink() {
  const index = use(getIndex());
  return (
    <span>
      <a href={repoUrl(index)}>{index.repo} on GitHub</a>
    </span>
  );
}

function ThemePicker() {
  const theme = useTheme();
  return (
    <Segmented<Theme>
      label="Theme"
      options={[
        { id: 'auto', label: 'Auto' },
        { id: 'light', label: 'Light' },
        { id: 'dark', label: 'Dark' },
      ]}
      value={theme}
      onChange={setTheme}
    />
  );
}

function Page({ parts, query }: { parts: string[]; query: URLSearchParams }) {
  const [top, ...rest] = parts;
  switch (top) {
    case undefined:
      return <Overview />;
    case 'runs':
      return rest[0] ? <Run runKey={rest[0]} /> : <Runs />;
    case 'tests':
      return <Tests />;
    case 'test':
      return <Test id={query.get('id') ?? ''} />;
    case 'coverage':
      return <Coverage parts={rest} />;
    default:
      return (
        <p className="empty">
          Nothing at this address. <a href="#/">Overview</a>
        </p>
      );
  }
}
