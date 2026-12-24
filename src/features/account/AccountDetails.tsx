import { ROLE_LABELS, type UserProfile } from '../../lib/auth/types';

export function AccountDetails({ user }: { user: UserProfile }) {
  const rows: Array<[string, string | undefined]> = [
    ['Name', user.fullName],
    ['Role', ROLE_LABELS[user.role]],
    ['Business', user.tenantName],
    ['Email', user.email],
    ['Phone', user.phone],
  ];
  return (
    <dl className="divide-y divide-border text-sm">
      {rows
        .filter(([, value]) => Boolean(value))
        .map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right font-medium text-foreground break-all">{value}</dd>
          </div>
        ))}
    </dl>
  );
}
