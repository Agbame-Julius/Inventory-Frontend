import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { FullPageSpinner } from '../../components/ui/FullPageSpinner';
import { BoxLogo } from '../../components/ui/Icons';
import { PasswordField, TextField } from '../../components/ui/TextField';
import { ApiError } from '../../lib/api/http';
import { roleHome } from '../../lib/auth/types';
import { useAuth } from './AuthContext';

const schema = z.object({
  identifier: z.string().trim().min(1, 'Enter your email or phone number'),
  password: z.string().min(1, 'Enter your password'),
});

type FormValues = z.infer<typeof schema>;

export function LoginPage() {
  const { status, user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { identifier: '', password: '' } });

  if (status === 'loading') {
    return <FullPageSpinner />;
  }
  if (status === 'authenticated' && user && !isSubmitting) {
    return <Navigate to={user.mustChangePassword ? '/change-password' : roleHome(user.role)} replace />;
  }

  const from = (location.state as { from?: string } | null)?.from;

  const onSubmit = async (values: FormValues) => {
    setFormError(null);
    try {
      const signedIn = await login(values.identifier, values.password);
      if (signedIn.mustChangePassword) {
        navigate('/change-password', { replace: true });
      } else {
        navigate(from && from !== '/login' ? from : roleHome(signedIn.role), { replace: true });
      }
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : 'Sign-in failed. Please try again.');
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <BoxLogo width={44} height={44} />
          <h1 className="mt-4 text-2xl font-semibold text-slate-900">Sign in</h1>
          <p className="mt-1 text-sm text-slate-500">Inventory management</p>
        </div>

        <form
          noValidate
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          {formError && <Alert>{formError}</Alert>}
          <TextField
            label="Email or phone number"
            autoComplete="username"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            error={errors.identifier?.message}
            {...register('identifier')}
          />
          <PasswordField
            label="Password"
            autoComplete="current-password"
            error={errors.password?.message}
            {...register('password')}
          />
          <Button type="submit" fullWidth loading={isSubmitting}>
            Sign in
          </Button>
        </form>
        <p className="mt-6 text-center text-sm text-slate-500">
          Forgot your password? Ask your administrator to reset it.
        </p>
      </div>
    </main>
  );
}
