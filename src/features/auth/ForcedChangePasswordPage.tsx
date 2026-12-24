import { Navigate, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { roleHome } from '../../lib/auth/types';
import { useAuth } from './AuthContext';
import { AuthShell } from './AuthShell';
import { ChangePasswordForm } from './ChangePasswordForm';

/**
 * Shown after signing in with a temporary password. The backend refuses every
 * other request until this is done, so this page has no app navigation.
 */
export function ForcedChangePasswordPage() {
  const { user, applySession, logout } = useAuth();
  const navigate = useNavigate();

  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (!user.mustChangePassword) {
    return <Navigate to="/profile" replace />;
  }

  return (
    <AuthShell
      title="Set your password"
      subtitle={`Welcome, ${user.fullName.split(' ')[0]}`}
      footer={
        <Button variant="ghost" onClick={() => void logout()}>
          Sign out
        </Button>
      }
    >
      <div className="space-y-4">
        <Alert tone="info">You signed in with a temporary password. Choose your own password to continue.</Alert>
        <ChangePasswordForm
          currentPasswordLabel="Temporary password"
          submitLabel="Save and continue"
          onSuccess={(session) => {
            applySession(session);
            toast.success('Password saved');
            navigate(roleHome(session.user.role), { replace: true });
          }}
        />
      </div>
    </AuthShell>
  );
}
