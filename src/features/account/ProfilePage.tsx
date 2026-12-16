import { toast } from 'sonner';
import { Card } from '../../components/ui/Card';
import { useAuth } from '../auth/AuthContext';
import { ChangePasswordForm } from '../auth/ChangePasswordForm';
import { AccountDetails } from './AccountDetails';

export function ProfilePage() {
  const { user, applySession } = useAuth();
  if (!user) {
    return null;
  }
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <h1 className="text-2xl font-semibold text-slate-900">Profile</h1>
      <Card title="Account">
        <AccountDetails user={user} />
      </Card>
      <Card title="Change password" description="Changing your password signs you out on your other devices.">
        <ChangePasswordForm
          onSuccess={(session) => {
            applySession(session);
            toast.success('Password changed');
          }}
        />
      </Card>
    </div>
  );
}
