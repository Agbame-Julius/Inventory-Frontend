import { useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ImagePlus, Trash2 } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { BoxLogo } from '../../components/ui/Icons';
import { ApiError } from '../../lib/api/http';
import { businessKeys, fetchLogoUrl, LOGO_MAX_BYTES, LOGO_TYPES, removeLogo, uploadLogo } from './api';

/** Tenant admin: the business logo shown in the top bar (optional). */
export function LogoCard() {
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const logo = useQuery({ queryKey: businessKeys.logo, queryFn: fetchLogoUrl, retry: false });

  const upload = useMutation({
    mutationFn: uploadLogo,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: businessKeys.logo });
      toast.success('Logo updated');
    },
  });
  const remove = useMutation({
    mutationFn: removeLogo,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: businessKeys.logo });
      toast.success('Logo removed');
    },
  });

  function pick(file: File | undefined) {
    if (!file) {
      return;
    }
    if (!LOGO_TYPES.includes(file.type)) {
      toast.error('Use a PNG, JPEG or WebP image');
      return;
    }
    if (file.size > LOGO_MAX_BYTES) {
      toast.error('The logo can be at most 256 KB');
      return;
    }
    upload.mutate(file);
  }

  const error = upload.error ?? remove.error;
  return (
    <Card title="Business logo" description="Shown in the top bar for everyone in your business. PNG, JPEG or WebP, up to 256 KB.">
      <div className="flex items-center gap-4">
        <div className="flex size-16 items-center justify-center rounded-xl border border-border bg-muted">
          {logo.data ? <img src={logo.data} alt="Current logo" className="size-14 object-contain" /> : <BoxLogo width={36} height={36} />}
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            type="file"
            accept={LOGO_TYPES.join(',')}
            className="sr-only"
            aria-label="Choose a logo image"
            onChange={(e) => {
              pick(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <Button variant="secondary" loading={upload.isPending} onClick={() => input.current?.click()}>
            <ImagePlus aria-hidden />
            {logo.data ? 'Replace logo' : 'Upload logo'}
          </Button>
          {logo.data && (
            <Button variant="ghost" loading={remove.isPending} onClick={() => remove.mutate()}>
              <Trash2 aria-hidden />
              Remove
            </Button>
          )}
        </div>
      </div>
      {error && <Alert className="mt-4">{error instanceof ApiError ? error.message : 'Could not save the logo.'}</Alert>}
    </Card>
  );
}
