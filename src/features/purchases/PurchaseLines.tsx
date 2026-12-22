import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { formatMoney, formatQuantity } from '../../lib/format';
import type { PurchaseItem } from './api';

/** The lines of a purchase as recorded (snapshots: later price changes don't alter them). */
export function PurchaseLines({ items, currency }: { items: PurchaseItem[]; currency?: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[40rem] text-sm">
        <thead className="text-muted-foreground">
          <tr>
            <th scope="col" className="py-2 pr-3 text-left font-medium">
              Product
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Quantity
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Cost
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Selling
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Line cost
            </th>
            <th scope="col" className="py-2 pl-3 text-right font-medium">
              Line selling
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {items.map((item) => (
            <tr key={item.id}>
              <td className="py-2.5 pr-3">
                <Link to={`/products/${item.productId}`} className="font-medium text-foreground hover:underline">
                  {item.productName}
                </Link>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  {item.createdProduct ? (
                    <Badge tone="blue">New product</Badge>
                  ) : (
                    item.previousCostPrice !== undefined &&
                    item.previousCostPrice !== null &&
                    (Number(item.previousCostPrice) !== Number(item.unitCost) ||
                      Number(item.previousSellingPrice) !== Number(item.sellingPrice)) && (
                      <span>
                        Was {formatMoney(item.previousCostPrice, currency)} / {formatMoney(item.previousSellingPrice, currency)}
                      </span>
                    )
                  )}
                </div>
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums">{formatQuantity(item.quantity, item.unit)}</td>
              <td className="px-3 py-2.5 text-right tabular-nums">{formatMoney(item.unitCost, currency)}</td>
              <td className="px-3 py-2.5 text-right tabular-nums">{formatMoney(item.sellingPrice, currency)}</td>
              <td className="px-3 py-2.5 text-right tabular-nums">{formatMoney(item.lineCost, currency)}</td>
              <td className="py-2.5 pl-3 text-right tabular-nums">{formatMoney(item.lineSelling, currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
