import { Link, useSearchParams } from 'react-router-dom';
import { FileSpreadsheet, History, Package, Plus } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { PageHeader } from '../../components/ui/States';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/Tabs';
import { AllProductsTab } from './AllProductsTab';
import { PurchaseHistoryTab } from './PurchaseHistoryTab';

type Tab = 'products' | 'history';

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
        description="Products are added and restocked by recording the supplier's invoice, paid now or on credit."
        actions={
          <>
            <Button variant="secondary" asChild>
              <Link to="/purchases/import">
                <FileSpreadsheet aria-hidden />
                Import from Excel
              </Link>
            </Button>
            <Button asChild>
              <Link to="/purchases/new">
                <Plus aria-hidden />
                New purchase
              </Link>
            </Button>
          </>
        }
      />

      <Tabs value={tab} onValueChange={(value) => setParams(value === 'products' ? {} : { tab: value }, { replace: true })}>
        <TabsList label="Purchases">
          <TabsTrigger value="products">
            <Package aria-hidden />
            All products
          </TabsTrigger>
          <TabsTrigger value="history">
            <History aria-hidden />
            Purchase history
          </TabsTrigger>
        </TabsList>
        <TabsContent value="products" className="mt-6">
          <AllProductsTab />
        </TabsContent>
        <TabsContent value="history" className="mt-6">
          <PurchaseHistoryTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
