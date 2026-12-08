import type { IndexEntry } from '../../../src/model.js';
import { branches } from '../lib/runs.js';
import { Choice } from './controls.js';

const ALL = '\u0000all';

/** Branch filter: `''` is every branch. Nothing to pick with one branch. */
export function BranchPicker({
  runs,
  value,
  onChange,
}: {
  runs: IndexEntry[];
  value: string;
  onChange: (branch: string) => void;
}) {
  const names = branches(runs);
  if (names.length < 2) return null;
  return (
    <Choice
      label="Branch"
      options={[
        { id: ALL, label: 'All branches' },
        ...names.map(b => ({ id: b, label: b })),
      ]}
      value={value || ALL}
      onChange={b => onChange(b === ALL ? '' : b)}
    />
  );
}

/** Whether `BranchPicker` would show anything. */
export const hasBranchChoice = (runs: IndexEntry[]) =>
  branches(runs).length > 1;
