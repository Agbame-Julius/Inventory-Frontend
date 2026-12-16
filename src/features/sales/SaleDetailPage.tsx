import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { Button, buttonClassName } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { useAuth } from '../auth/AuthContext';
import { fetchSale, saleKeys } from './api';
import { SaleReceipt } from './SaleReceipt';
import { VoidSaleDialog } from './VoidSaleDialog';

/** One sale. Sales persons reach their own sales; the admin any sale, and can void it. */
export function SaleDetailPage() {
  const { saleId = '' } = useParams();
  const { user } = useAuth();
  const isAdmin = user?.role === 'TENANT_ADMIN';
  const [voiding, setVoiding] = useState(false);
  const sale = useQuery({ queryKey: saleKeys.detail(saleId), queryFn: () => fetchSale(saleId) });
  const backTo = isAdmin ? '/sales' : '/my-sales';

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between gap-3 print:hidden">
        <Link to={backTo} className="text-sm font-medium text-brand-700 hover:underline">
          ← {isAdmin ? 'All sales' : 'My sales'}
        </Link>
        {sale.isSuccess && (
          <div className="flex gap-2">
            <button type="button" className={buttonClassName('secondary')} onClick={() => window.print()}>
              Print
            </button>
            {isAdmin && sale.data.status === 'COMPLETED' && (
              <Button variant="danger" onClick={() => setVoiding(true)}>
                Void sale
              </Button>
            )}
          </div>
        )}
      </div>
      {sale.isPending && <LoadingState />}
      {sale.isError && <ErrorState error={sale.error} onRetry={() => void sale.refetch()} />}
      {sale.isSuccess && (
        <>
          <Card>
            <SaleReceipt sale={sale.data} />
          </Card>
          {isAdmin && <VoidSaleDialog sale={sale.data} open={voiding} onClose={() => setVoiding(false)} />}
        </>
      )}
    </div>
  );
}
