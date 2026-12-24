import { StatCard } from './StatCard';

/** A summary card: a label, a big number and an optional note. */
export function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return <StatCard label={label} value={value} note={note} />;
}
