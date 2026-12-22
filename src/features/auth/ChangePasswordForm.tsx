import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { z } from 'zod';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { PasswordField } from '../../components/ui/TextField';
import { ApiError } from '../../lib/api/http';
import type { AuthResponse } from '../../lib/auth/types';
import { changePassword } from './api';
import { PASSWORD_RULES, newPasswordSchema } from './passwordRules';

const schema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: newPasswordSchema,
    confirmPassword: z.string().min(1, 'Repeat the new password'),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  })
  .refine((v) => v.newPassword !== v.currentPassword || v.newPassword === '', {
    path: ['newPassword'],
    message: 'New password must be different from the current one',
  });

type FormValues = z.infer<typeof schema>;
type FieldName = keyof FormValues;

interface Props {
  currentPasswordLabel?: string;
  submitLabel?: string;
  onSuccess: (session: AuthResponse) => void;
}

export function ChangePasswordForm({
  currentPasswordLabel = 'Current password',
  submitLabel = 'Change password',
  onSuccess,
}: Props) {
  const {
    register,
    handleSubmit,
    watch,
    setError,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const mutation = useMutation({
    mutationFn: (values: FormValues) => changePassword(values.currentPassword, values.newPassword),
    onSuccess: (session) => {
      reset();
      onSuccess(session);
    },
    onError: (error) => {
      if (error instanceof ApiError) {
        Object.entries(error.fieldErrors).forEach(([field, message]) => {
          if (field === 'currentPassword' || field === 'newPassword') {
            setError(field as FieldName, { message });
          }
        });
      }
    },
  });

  const newPassword = watch('newPassword');
  const generalError =
    mutation.error instanceof ApiError && Object.keys(mutation.error.fieldErrors).length === 0
      ? mutation.error.message
      : null;

  return (
    <form noValidate onSubmit={handleSubmit((values) => mutation.mutate(values))} className="space-y-4">
      {generalError && <Alert>{generalError}</Alert>}
      <PasswordField
        label={currentPasswordLabel}
        autoComplete="current-password"
        error={errors.currentPassword?.message}
        {...register('currentPassword')}
      />
      <PasswordField
        label="New password"
        autoComplete="new-password"
        error={errors.newPassword?.message}
        hint={
          <ul className="space-y-0.5" aria-label="Password rules">
            {PASSWORD_RULES.map((rule) => {
              const met = rule.test(newPassword ?? '');
              return (
                <li key={rule.id} className={met ? 'text-primary' : 'text-muted-foreground'}>
                  <span aria-hidden>{met ? '✓' : '•'}</span> {rule.label}
                </li>
              );
            })}
          </ul>
        }
        {...register('newPassword')}
      />
      <PasswordField
        label="Repeat new password"
        autoComplete="new-password"
        error={errors.confirmPassword?.message}
        {...register('confirmPassword')}
      />
      <Button type="submit" fullWidth loading={mutation.isPending}>
        {submitLabel}
      </Button>
    </form>
  );
}
