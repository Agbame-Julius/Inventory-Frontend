import { PERIOD_LABELS, periodRange, type DateRange, type Period } from '../../lib/dates';
import { TextField } from './TextField';

export type RangeChoice = Period | 'custom';

/**
 * Quick periods ("Today", "This week"…) plus "Custom" with two date fields.
 * Dates are calendar days in the business's time zone.
 */
export function DateRangeFilter({
  choice,
  options,
  custom,
  today,
  onChoice,
  onCustom,
}: {
  choice: RangeChoice;
  options: Period[];
  custom: DateRange;
  today: string;
  onChoice: (choice: RangeChoice) => void;
  onCustom: (range: DateRange) => void;
}) {
  const invalid = choice === 'custom' && (!custom.from || !custom.to || custom.to < custom.from);
  return (
    <div className="space-y-3">
      <div role="group" aria-label="Period" className="flex flex-wrap gap-2">
        {[...options, 'custom' as const].map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={choice === option}
            onClick={() => onChoice(option)}
            className={`min-h-9 rounded-full border px-3 text-sm font-medium ${
              choice === option
                ? 'border-brand-700 bg-brand-700 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {option === 'custom' ? 'Custom' : PERIOD_LABELS[option]}
          </button>
        ))}
      </div>
      {choice === 'custom' && (
        <div className="grid max-w-md grid-cols-2 gap-3">
          <TextField
            label="From"
            type="date"
            value={custom.from}
            max={today}
            onChange={(e) => onCustom({ ...custom, from: e.target.value })}
          />
          <TextField
            label="To"
            type="date"
            value={custom.to}
            max={today}
            onChange={(e) => onCustom({ ...custom, to: e.target.value })}
            error={invalid ? 'Choose an end date on or after the start date' : undefined}
          />
        </div>
      )}
    </div>
  );
}

/** The dates a choice covers, or null while a custom range is incomplete or reversed. */
export function resolveRange(choice: RangeChoice, custom: DateRange, timeZone?: string): DateRange | null {
  if (choice !== 'custom') {
    return periodRange(choice, timeZone);
  }
  if (!custom.from || !custom.to || custom.to < custom.from) {
    return null;
  }
  return custom;
}
