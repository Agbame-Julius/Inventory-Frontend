import { useId, useMemo, useRef, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { cn } from '../../lib/cn';
import { Badge } from './Badge';
import { inputClassName } from './TextField';

/** Names are matched ignoring case and spacing, like the server does. */
export function normaliseLabel(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function tidyLabel(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

interface Option {
  key: string;
  label: string;
  kind: 'none' | 'create' | 'existing';
}

interface CreatableComboboxProps {
  label: string;
  labelNote?: string;
  /** The chosen name; '' means none. */
  value: string;
  onChange: (value: string) => void;
  /** The names that exist already. */
  options: string[];
  /** Label of the "none" choice; leave out to make a choice required. */
  noneLabel?: string;
  /** What "a new one" is called in the badge, e.g. "New category". */
  newLabel: string;
  placeholder?: string;
  error?: string;
  hint?: string;
  maxLength?: number;
}

/**
 * Search-as-you-type over existing names, with "+ Create 'typed text'" at the
 * top when the text matches none of them. Typing a name that exists (in any
 * case or spacing) picks that one. A name that will be created shows a badge
 * next to the label.
 *
 * Keyboard: arrow keys move through the list, Enter picks, Escape closes.
 */
export function CreatableCombobox({
  label,
  labelNote,
  value,
  onChange,
  options,
  noneLabel,
  newLabel,
  placeholder = 'Type to search or create',
  error,
  hint,
  maxLength = 100,
}: CreatableComboboxProps) {
  const id = useId();
  const listId = `${id}-list`;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const typed = tidyLabel(value);
  const typedKey = normaliseLabel(value);
  const existing = useMemo(() => options.find((o) => normaliseLabel(o) === typedKey), [options, typedKey]);
  const isNew = typedKey !== '' && !existing;

  const list: Option[] = useMemo(() => {
    const matches = options
      .filter((o) => typedKey === '' || normaliseLabel(o).includes(typedKey) || o === existing)
      .slice(0, 50)
      .map<Option>((o) => ({ key: `e:${o}`, label: o, kind: 'existing' }));
    return [
      ...(isNew ? [{ key: 'create', label: typed, kind: 'create' as const }] : []),
      ...(noneLabel !== undefined ? [{ key: 'none', label: noneLabel, kind: 'none' as const }] : []),
      ...matches,
    ];
  }, [options, typedKey, existing, isNew, typed, noneLabel]);

  const choose = (option: Option) => {
    onChange(option.kind === 'none' ? '' : option.label);
    setOpen(false);
  };

  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(' ') || undefined;
  const activeOption = open ? list[Math.min(active, list.length - 1)] : undefined;

  return (
    <div className="relative">
      <div className="mb-1.5 flex items-center gap-2">
        <label htmlFor={id} className="text-sm font-medium text-foreground">
          {label}
          {labelNote && <span className="font-normal text-muted-foreground"> ({labelNote})</span>}
        </label>
        {isNew && <Badge tone="blue">{newLabel}</Badge>}
      </div>
      <input
        id={id}
        ref={inputRef}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeOption ? `${id}-${activeOption.key}` : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        autoComplete="off"
        maxLength={maxLength}
        placeholder={noneLabel && !open ? noneLabel : placeholder}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => {
          setActive(0);
          setOpen(true);
        }}
        onBlur={() => {
          setTimeout(() => setOpen(false), 120);
          // An existing name typed in another case becomes that name; spaces are tidied.
          if (existing && existing !== value) {
            onChange(existing);
          } else if (value !== typed) {
            onChange(typed);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setOpen(true);
            setActive((a) => Math.min(a + 1, list.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === 'Enter' && open && activeOption) {
            e.preventDefault();
            choose(activeOption);
          } else if (e.key === 'Escape') {
            setOpen(false);
          }
        }}
        className={inputClassName(Boolean(error))}
      />
      {open && list.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          aria-label={label}
          className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-border bg-popover py-1 text-foreground shadow-lg"
        >
          {list.map((option, index) => {
            const selected =
              option.kind === 'none' ? typedKey === '' : option.kind === 'existing' && option.label === existing;
            return (
              <li
                key={option.key}
                id={`${id}-${option.key}`}
                role="option"
                aria-selected={selected}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(option)}
                className={cn(
                  'flex cursor-pointer items-center gap-2 px-3 py-2 text-sm',
                  index === Math.min(active, list.length - 1) && 'bg-accent',
                  option.kind === 'none' && 'text-muted-foreground',
                )}
              >
                {option.kind === 'create' ? (
                  <>
                    <Plus className="size-4 text-primary" aria-hidden />
                    <span>
                      Create <span className="font-medium text-foreground">'{option.label}'</span>
                    </span>
                  </>
                ) : (
                  <>
                    <Check className={cn('size-4', selected ? 'text-primary' : 'invisible')} aria-hidden />
                    <span className="truncate">{option.label}</span>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
