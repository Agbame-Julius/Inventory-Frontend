import { toast } from 'sonner';
import { Card } from '../../components/ui/Card';
import { PageHeader } from '../../components/ui/States';
import { ThemeToggle } from '../../components/ui/ThemeToggle';
import { useTheme } from '../../lib/theme';
import { useAuth } from '../auth/AuthContext';
import { ChangePasswordForm } from '../auth/ChangePasswordForm';
import { LogoCard } from '../business/LogoCard';
import { AccountDetails } from './AccountDetails';

export function ProfilePage() {
  const { user, applySession, logout } = useAuth();
  const { theme } = useTheme();
  if (!user) {
    return null;
  }
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <PageHeader title="Account" description="Your details, password and preferences." />
      <Card title="Account">
        <AccountDetails user={user} />
      </Card>
      {user.role === 'TENANT_ADMIN' && <LogoCard />}
      <Card title="Appearance">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">{theme === 'dark' ? 'Dark theme' : 'Light theme'} on this device.</p>
          <ThemeToggle className="border border-input" />
        </div>
      </Card>
      <Card title="Change password" description="Changing your password signs you out on your other devices.">
        <ChangePasswordForm
          onSuccess={(session) => {
            applySession(session);
            toast.success('Password changed');
          }}
        />
      </Card>
      {user.role === 'SALES_PERSON' && (
        <button
          type="button"
          onClick={() => void logout()}
          className="min-h-11 w-full rounded-lg border border-input bg-card text-sm font-medium text-danger hover:bg-danger-soft md:hidden"
        >
          Sign out
        </button>
      )}
    </div>
  );
}
