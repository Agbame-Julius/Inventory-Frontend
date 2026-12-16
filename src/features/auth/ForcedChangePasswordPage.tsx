import { Navigate, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { BoxLogo } from '../../components/ui/Icons';
import { roleHome } from '../../lib/auth/types';
import { useAuth } from './AuthContext';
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
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <BoxLogo width={44} height={44} />
          <h1 className="mt-4 text-2xl font-semibold text-slate-900">Set your password</h1>
          <p className="mt-1 text-sm text-slate-500">Welcome, {user.fullName.split(' ')[0]}</p>
        </div>
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <Alert tone="info">
            You signed in with a temporary password. Choose your own password to continue.
          </Alert>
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
        <div className="mt-4 text-center">
          <Button variant="ghost" onClick={() => void logout()}>
            Sign out
          </Button>
        </div>
      </div>
    </main>
  );
}
