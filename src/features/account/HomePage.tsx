import { Card } from '../../components/ui/Card';
import { useAuth } from '../auth/AuthContext';
import { AccountDetails } from './AccountDetails';

/** Landing page for each role. Phases 3–7 add the role's real workspace here. */
export function HomePage() {
  const { user } = useAuth();
  if (!user) {
    return null;
  }
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-slate-900">Welcome, {user.fullName.split(' ')[0]}</h1>
        {user.tenantName && <p className="mt-1 text-sm text-slate-500">{user.tenantName}</p>}
      </header>
      <Card title="Your account">
        <AccountDetails user={user} />
      </Card>
    </div>
  );
}
