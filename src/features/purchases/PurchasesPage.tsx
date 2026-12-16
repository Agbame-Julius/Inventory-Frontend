import { Link, useSearchParams } from 'react-router-dom';
import { buttonClassName } from '../../components/ui/Button';
import { PlusIcon } from '../../components/ui/Icons';
import { PageHeader } from '../../components/ui/States';
import { AllProductsTab } from './AllProductsTab';
import { PurchaseHistoryTab } from './PurchaseHistoryTab';

const TABS = [
  { id: 'products', label: 'All Products' },
  { id: 'history', label: 'Purchase History' },
] as const;
type Tab = (typeof TABS)[number]['id'];

/**
 * Products come in through purchases: the products you have and what that
 * stock is worth, and the supplier invoices that brought it in.
 * The tab is kept in the URL (?tab=history) so it survives a reload.
 */
export function PurchasesPage() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'history' ? 'history' : 'products';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Purchases"
        description="Products are added and restocked by recording the supplier's invoice."
        actions={
          <>
            <Link to="/purchases/import" className={buttonClassName('secondary')}>
              Import from Excel
            </Link>
            <Link to="/purchases/new" className={buttonClassName()}>
              <PlusIcon /> New Purchase
            </Link>
          </>
        }
      />

      <div role="tablist" aria-label="Purchases" className="flex gap-1 border-b border-slate-200">
        {TABS.map((t) => (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => setParams(t.id === 'products' ? {} : { tab: t.id }, { replace: true })}
            className={`-mb-px min-h-11 border-b-2 px-4 text-sm font-medium ${
              tab === t.id
                ? 'border-brand-700 text-brand-800'
                : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'products' ? <AllProductsTab /> : <PurchaseHistoryTab />}
      </div>
    </div>
  );
}
