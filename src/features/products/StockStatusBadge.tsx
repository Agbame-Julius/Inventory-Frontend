import { Archive } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { StatusBadge } from '../../components/ui/StatusBadge';
import type { Product } from './api';

/** Low or out of stock, archived or inactive; nothing for a product that is simply in stock. */
export function StockStatusBadge({ product }: { product: Pick<Product, 'stockStatus' | 'archived' | 'active'> }) {
  if (product.archived) {
    return <Badge icon={<Archive aria-hidden />}>Archived</Badge>;
  }
  return (
    <span className="inline-flex flex-wrap gap-1">
      {product.stockStatus === 'OUT' && <StatusBadge status="OUT" />}
      {product.stockStatus === 'LOW' && <StatusBadge status="LOW" />}
      {!product.active && <StatusBadge status="INACTIVE" />}
    </span>
  );
}
