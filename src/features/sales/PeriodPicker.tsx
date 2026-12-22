import { PERIOD_LABELS, type Period } from '../../lib/dates';

/** A row of period buttons ("Today", "This week", "All time"…). */
export function PeriodPicker<P extends Period | 'all'>({
  value,
  options,
  onChange,
}: {
  value: P;
  options: P[];
  onChange: (value: P) => void;
}) {
  return (
    <div role="group" aria-label="Period" className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={`min-h-9 rounded-full border px-3 text-sm font-medium ${
            value === option
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-input bg-card text-foreground hover:bg-accent/60'
          }`}
        >
          {option === 'all' ? 'All time' : PERIOD_LABELS[option as Period]}
        </button>
      ))}
    </div>
  );
}
