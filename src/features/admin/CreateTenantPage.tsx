import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { Alert } from '../../components/ui/Alert';
import { Button, buttonClassName } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { PageHeader } from '../../components/ui/States';
import { TextField } from '../../components/ui/TextField';
import { ApiError } from '../../lib/api/http';
import { adminKeys, createTenant, type CreateTenantInput } from './api';

const phone = z
  .string()
  .trim()
  .min(1, 'Enter a phone number')
  .regex(/^\+?[0-9\s\-()]{7,20}$/, 'Enter a valid phone number');

const schema = z.object({
  businessName: z.string().trim().min(1, 'Enter the business name').max(150),
  businessAddress: z.string().trim().min(1, 'Enter the business address').max(500),
  contactPersonName: z.string().trim().min(1, "Enter the contact person's name").max(150),
  contactPhone: phone,
  contactEmail: z.string().trim().min(1, 'Enter the contact email').email('Enter a valid email address'),
  adminName: z.string().trim().min(1, "Enter the admin's name").max(150),
  adminPhone: phone,
  adminEmail: z.union([z.literal(''), z.string().trim().email('Enter a valid email address')]),
  timezone: z.string(),
  currencyCode: z.union([z.literal(''), z.string().trim().regex(/^[A-Za-z]{3}$/, 'Use a 3-letter code, e.g. GHS')]),
});

type FormValues = z.infer<typeof schema>;
const FIELDS = Object.keys(schema.shape) as Array<keyof FormValues>;

function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return 'UTC';
  }
}

export function CreateTenantPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const timeZones = useMemo(() => {
    try {
      return Intl.supportedValuesOf('timeZone');
    } catch {
      return [browserTimeZone()];
    }
  }, []);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      businessName: '',
      businessAddress: '',
      contactPersonName: '',
      contactPhone: '',
      contactEmail: '',
      adminName: '',
      adminPhone: '',
      adminEmail: '',
      timezone: browserTimeZone(),
      currencyCode: '',
    },
  });

  const mutation = useMutation({
    mutationFn: (values: FormValues) => {
      const input: CreateTenantInput = {
        ...values,
        adminEmail: values.adminEmail || undefined,
        currencyCode: values.currencyCode || undefined,
        timezone: values.timezone || undefined,
      };
      return createTenant(input);
    },
    onSuccess: (tenant) => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.tenantLists });
      void queryClient.invalidateQueries({ queryKey: adminKeys.overview });
      queryClient.setQueryData(adminKeys.tenant(tenant.id), tenant);
      if (tenant.admin?.lastSms?.status === 'FAILED') {
        toast.warning(`${tenant.name} was created, but the SMS with login details failed. You can resend it.`);
      } else {
        toast.success(`${tenant.name} was created and the admin was sent their login details.`);
      }
      navigate(`/admin/tenants/${tenant.id}`);
    },
    onError: (error) => {
      if (error instanceof ApiError) {
        Object.entries(error.fieldErrors).forEach(([field, message]) => {
          if ((FIELDS as string[]).includes(field)) {
            setError(field as keyof FormValues, { message });
          }
        });
      }
    },
  });

  const generalError =
    mutation.error instanceof ApiError && Object.keys(mutation.error.fieldErrors).length === 0
      ? mutation.error.message
      : mutation.error && !(mutation.error instanceof ApiError)
        ? 'Could not create the tenant.'
        : null;

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="New tenant"
        description="The tenant admin receives a temporary password by SMS and must change it on first sign-in."
      />
      <form noValidate onSubmit={handleSubmit((values) => mutation.mutate(values))} className="space-y-6">
        {generalError && <Alert>{generalError}</Alert>}

        <Card title="Business">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField className="sm:col-span-2" label="Business name" error={errors.businessName?.message} {...register('businessName')} />
            <TextField className="sm:col-span-2" label="Business address" error={errors.businessAddress?.message} {...register('businessAddress')} />
            <div className="sm:col-span-1">
              <label htmlFor="timezone" className="mb-1.5 block text-sm font-medium text-slate-700">
                Time zone
              </label>
              <select
                id="timezone"
                className="block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm"
                {...register('timezone')}
              >
                {timeZones.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone}
                  </option>
                ))}
              </select>
              {errors.timezone?.message && <p className="mt-1.5 text-sm text-red-600">{errors.timezone.message}</p>}
            </div>
            <TextField
              label="Currency (optional)"
              placeholder="e.g. GHS"
              maxLength={3}
              autoCapitalize="characters"
              error={errors.currencyCode?.message}
              {...register('currencyCode')}
            />
          </div>
        </Card>

        <Card title="Contact person">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField className="sm:col-span-2" label="Contact person name" error={errors.contactPersonName?.message} {...register('contactPersonName')} />
            <TextField label="Contact phone" type="tel" inputMode="tel" error={errors.contactPhone?.message} {...register('contactPhone')} />
            <TextField label="Contact email" type="email" inputMode="email" error={errors.contactEmail?.message} {...register('contactEmail')} />
          </div>
        </Card>

        <Card title="Tenant admin" description="This person manages the business in the app. Their login details go to this phone.">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField className="sm:col-span-2" label="Admin name" error={errors.adminName?.message} {...register('adminName')} />
            <TextField label="Admin phone" type="tel" inputMode="tel" error={errors.adminPhone?.message} {...register('adminPhone')} />
            <TextField
              label="Admin email (optional)"
              type="email"
              inputMode="email"
              error={errors.adminEmail?.message}
              {...register('adminEmail')}
            />
          </div>
        </Card>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Link to="/admin/tenants" className={buttonClassName('secondary')}>
            Cancel
          </Link>
          <Button type="submit" loading={mutation.isPending}>
            Create tenant
          </Button>
        </div>
      </form>
    </div>
  );
}
