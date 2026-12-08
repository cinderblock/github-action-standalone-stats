/**
 * Form controls, built on React Aria so keyboard, focus and screen-reader
 * behavior come for free. Small option sets are segmented controls or chips;
 * a dropdown (`Picker`) is only for long lists.
 */
import type { ReactNode } from 'react';
import {
  Button,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Select,
  SelectValue,
  Switch,
  ToggleButton,
  ToggleButtonGroup,
  type Key,
} from 'react-aria-components';

export interface Option<K extends string = string> {
  id: K;
  label: ReactNode;
  /** Plain text for type-ahead and the accessible name, when `label` isn't. */
  text?: string;
}

/** Above this many options, `Choice` becomes a dropdown. */
export const CHIP_LIMIT = 5;

/** One of a few options, as a segmented control. */
export function Segmented<K extends string>({
  label,
  options,
  value,
  onChange,
  hideLabel = false,
  chips = false,
}: {
  label: string;
  options: Option<K>[];
  value: K;
  onChange: (v: K) => void;
  hideLabel?: boolean;
  /** Pills that wrap, for option sets that come from the data. */
  chips?: boolean;
}) {
  return (
    <Field label={label} hideLabel={hideLabel}>
      <ToggleButtonGroup
        className={chips ? 'chips' : 'segmented'}
        aria-label={label}
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={[value]}
        onSelectionChange={keys => {
          const [k] = keys;
          if (k !== undefined) onChange(k as K);
        }}
      >
        {options.map(o => (
          <ToggleButton
            key={o.id}
            id={o.id}
            className={chips ? 'chip toggle' : 'seg'}
          >
            {o.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </Field>
  );
}

/**
 * Any number of options, as toggle chips, plus an "All" chip that clears
 * the selection. An empty selection means all.
 */
export function MultiChips({
  label,
  options,
  value,
  onChange,
  allLabel = 'All',
}: {
  label: string;
  options: Option[];
  value: string[];
  onChange: (v: string[]) => void;
  allLabel?: string;
}) {
  const ALL = '\u0000all';
  return (
    <Field label={label}>
      <ToggleButtonGroup
        className="chips"
        aria-label={label}
        selectionMode="multiple"
        selectedKeys={value.length ? value : [ALL]}
        onSelectionChange={keys => {
          const next = [...keys].map(String);
          if (next.includes(ALL) && value.length) return onChange([]);
          onChange(next.filter(k => k !== ALL));
        }}
      >
        <ToggleButton id={ALL} className="chip toggle">
          {allLabel}
        </ToggleButton>
        {options.map(o => (
          <ToggleButton key={o.id} id={o.id} className="chip toggle">
            {o.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </Field>
  );
}

/** One of many options, as a dropdown list. */
export function Picker<K extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Option<K>[];
  value: K;
  onChange: (v: K) => void;
}) {
  return (
    <Select
      className="field picker"
      value={value}
      onChange={(k: Key | null) => {
        if (k !== null) onChange(String(k) as K);
      }}
    >
      <Label>{label}</Label>
      <Button className="picker-button">
        <SelectValue className="picker-value" />
        <span aria-hidden="true" className="picker-caret">
          ▾
        </span>
      </Button>
      <Popover className="picker-popover" placement="bottom start">
        <ListBox className="picker-list" items={options}>
          {o => (
            <ListBoxItem
              id={o.id}
              className="picker-item"
              textValue={o.text ?? String(o.label)}
            >
              {o.label}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </Select>
  );
}

/** Chips for a few options (from the data), a dropdown for many. */
export function Choice<K extends string>(props: {
  label: string;
  options: Option<K>[];
  value: K;
  onChange: (v: K) => void;
}) {
  return props.options.length > CHIP_LIMIT ? (
    <Picker {...props} />
  ) : (
    <Segmented {...props} chips />
  );
}

export function Toggle({
  children,
  value,
  onChange,
}: {
  children: ReactNode;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <Switch className="switch" isSelected={value} onChange={onChange}>
      <span className="switch-track" aria-hidden="true">
        <span className="switch-thumb" />
      </span>
      {children}
    </Switch>
  );
}

/** A labeled slot in a filter row. The group carries its own aria-label,
 *  so the visible label is presentation only. */
function Field({
  label,
  hideLabel,
  children,
}: {
  label: string;
  hideLabel?: boolean | undefined;
  children: ReactNode;
}) {
  return (
    <div className="field">
      {!hideLabel && (
        <span className="field-label" aria-hidden="true">
          {label}
        </span>
      )}
      {children}
    </div>
  );
}
