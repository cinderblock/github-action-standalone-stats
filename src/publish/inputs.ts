import { parseFormat, parseList } from '../collect/gather.js';
import { parseRecordMode, type RecordMode } from '../context.js';
import { parseRepo } from '../github.js';
import type { TestFormat } from '../model.js';
import { parseComponents, type Component } from '../coverage/components.js';
import type { CoverageFormat } from '../coverage/model.js';
import { parseCoverageFormat } from '../coverage/read.js';
import { DEFAULT_PREFIX } from '../upload.js';
import { parseThresholds, type Rule } from '../thresholds.js';
import {
  parseTimeZone,
  parseTrendCoverage,
  type TrendCoverage,
} from '../trend.js';

/** `auto` comments directly when the token can, and hands off to the
 *  companion otherwise; `artifact` always hands off. */
export type CommentMode = 'auto' | 'artifact' | 'never';

export function parseCommentMode(raw: string): CommentMode {
  const v = raw.trim().toLowerCase();
  if (!v || v === 'auto' || v === 'true') return 'auto';
  if (v === 'artifact') return 'artifact';
  if (v === 'never' || v === 'false') return 'never';
  throw new Error(
    `Invalid comment: ${JSON.stringify(raw)} (expected auto, artifact or never)`,
  );
}

export interface PublishInputs {
  /** Repo holding the stats branch, `owner/name`. */
  repo: string;
  foreign: boolean;
  branch: string;
  /** Directory inside the branch. No leading/trailing slash; '' = root. */
  path: string;
  token: string;
  record: RecordMode;
  tests: string[];
  testFormat?: TestFormat;
  coverage: string[];
  coverageFormat?: CoverageFormat;
  components: Component[];
  /** Raw `carryforward` input; parsed where it's used. */
  carryforward: string;
  detailWindow: number;
  patchCoverage: boolean;
  flags: string[];
  id: string;
  matrix: string;
  downloadArtifacts: boolean;
  artifactPrefix: string;
  historyWindow: number;
  viewer: boolean;
  allowPublicPagesForPrivateRepo: boolean;
  createRepo: boolean;
  repoVisibility: 'public' | 'private';
  failOnTestFailure: boolean;
  pushAttempts: number;
  author: { name: string; email: string };
  commitMessage: string;
  comment: CommentMode;
  thresholds: Rule[];
  thresholdStatus: boolean;
  failOnThreshold: boolean;
  /** Runs in the README trend charts; 0 turns them off. */
  trendRuns: number;
  /** '' = the repo's default branch. */
  trendBranch: string;
  trendCoverage: TrendCoverage;
  trendTimeZone: string;
}

export function parseBool(raw: string, name: string, dflt: boolean): boolean {
  const v = raw.trim().toLowerCase();
  if (v === '') return dflt;
  if (['true', '1', 'yes', 'on'].includes(v)) return true;
  if (['false', '0', 'no', 'off'].includes(v)) return false;
  throw new Error(`Invalid boolean for ${name}: ${JSON.stringify(raw)}`);
}

function parseIntInput(
  raw: string,
  name: string,
  dflt: number,
  min: number,
  max: number,
): number {
  const v = raw.trim();
  if (!v) return dflt;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max)
    throw new Error(
      `Invalid ${name}: ${JSON.stringify(raw)} (expected an integer ${min}–${max})`,
    );
  return n;
}

/** Branch names git and GitHub accept, without the corner cases. */
function checkBranch(b: string): string {
  if (
    !/^[A-Za-z0-9._/-]+$/.test(b) ||
    b.startsWith('-') ||
    b.includes('..') ||
    b.endsWith('/') ||
    b.endsWith('.lock')
  )
    throw new Error(`Invalid branch name: ${JSON.stringify(b)}`);
  return b;
}

export function cleanPath(p: string): string {
  const s = p.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  if (s.split('/').some(seg => seg === '..' || seg === '.git'))
    throw new Error(`Invalid path: ${JSON.stringify(p)}`);
  return s;
}

export function readPublishInputs(
  getInput: (name: string) => string,
  currentRepo: string,
  envToken?: string,
): PublishInputs {
  const repo = getInput('repo').trim() || currentRepo;
  parseRepo(repo);
  const foreign = repo.toLowerCase() !== currentRepo.toLowerCase();
  const token = getInput('token') || envToken || '';
  if (!token)
    throw new Error(
      'No token. Set the `token` input (it defaults to github.token).',
    );

  const rawPath = getInput('path');
  // Several repos can share one stats repo; namespace them by default.
  const path = cleanPath(
    rawPath.trim() ? rawPath : foreign ? `${currentRepo}/stats` : 'stats',
  );

  const visibility = (getInput('repo-visibility').trim().toLowerCase() ||
    'public') as 'public' | 'private';
  if (visibility !== 'public' && visibility !== 'private')
    throw new Error(
      `Invalid repo-visibility: ${JSON.stringify(visibility)} (expected public or private)`,
    );

  const inputs: PublishInputs = {
    repo,
    foreign,
    branch: checkBranch(getInput('branch').trim() || 'gh-pages'),
    path,
    token,
    record: parseRecordMode(getInput('record')),
    tests: parseList(getInput('tests')).filter(Boolean),
    coverage: parseList(getInput('coverage')),
    components: parseComponents(getInput('components')),
    carryforward: getInput('carryforward'),
    detailWindow: parseIntInput(
      getInput('detail-window'),
      'detail-window',
      50,
      1,
      10000,
    ),
    patchCoverage: parseBool(
      getInput('patch-coverage'),
      'patch-coverage',
      true,
    ),
    flags: parseList(getInput('flags')),
    id: getInput('id').trim(),
    matrix: getInput('matrix'),
    downloadArtifacts: parseBool(
      getInput('download-artifacts'),
      'download-artifacts',
      true,
    ),
    artifactPrefix: getInput('artifact-prefix').trim() || DEFAULT_PREFIX,
    historyWindow: parseIntInput(
      getInput('history-window'),
      'history-window',
      30,
      1,
      1000,
    ),
    viewer: parseBool(getInput('viewer'), 'viewer', true),
    allowPublicPagesForPrivateRepo: parseBool(
      getInput('allow-public-pages-for-private-repo'),
      'allow-public-pages-for-private-repo',
      false,
    ),
    createRepo: parseBool(getInput('create-repo'), 'create-repo', false),
    repoVisibility: visibility,
    failOnTestFailure: parseBool(
      getInput('fail-on-test-failure'),
      'fail-on-test-failure',
      false,
    ),
    pushAttempts: parseIntInput(
      getInput('push-attempts'),
      'push-attempts',
      6,
      1,
      20,
    ),
    author: {
      name: getInput('commit-name').trim() || 'github-actions[bot]',
      email:
        getInput('commit-email').trim() ||
        '41898282+github-actions[bot]@users.noreply.github.com',
    },
    commitMessage: getInput('commit-message').trim(),
    comment: parseCommentMode(getInput('comment')),
    thresholds: parseThresholds(getInput('thresholds')),
    thresholdStatus: parseBool(
      getInput('threshold-status'),
      'threshold-status',
      true,
    ),
    failOnThreshold: parseBool(
      getInput('fail-on-threshold'),
      'fail-on-threshold',
      false,
    ),
    trendRuns: parseIntInput(getInput('trend-runs'), 'trend-runs', 30, 0, 1000),
    trendBranch: getInput('trend-branch').trim()
      ? checkBranch(getInput('trend-branch').trim())
      : '',
    trendCoverage: parseTrendCoverage(getInput('trend-coverage')),
    trendTimeZone: parseTimeZone(getInput('trend-timezone')),
  };
  const fmt = parseFormat(getInput('test-format'));
  if (fmt) inputs.testFormat = fmt;
  const covFmt = parseCoverageFormat(getInput('coverage-format'));
  if (covFmt) inputs.coverageFormat = covFmt;
  return inputs;
}
