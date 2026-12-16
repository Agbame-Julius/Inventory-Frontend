import { Badge } from '../../components/ui/Badge';
import type { Product } from './api';

export function StockStatusBadge({ product }: { product: Pick<Product, 'stockStatus' | 'archived' | 'active'> }) {
  if (product.archived) {
    return <Badge>Archived</Badge>;
  }
  return (
    <span className="inline-flex gap-1">
      {product.stockStatus === 'OUT' && <Badge tone="red">Out of stock</Badge>}
      {product.stockStatus === 'LOW' && <Badge tone="amber">Low stock</Badge>}
      {!product.active && <Badge>Inactive</Badge>}
    </span>
  );
}
