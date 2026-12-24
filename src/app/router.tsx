import { lazy, type ComponentType } from 'react';
import { Navigate, type RouteObject } from 'react-router-dom';
import { ForcedChangePasswordPage } from '../features/auth/ForcedChangePasswordPage';
import { RequireAuth, RequirePasswordChanged, RequireRole, RoleHomeRedirect } from '../features/auth/guards';
import { LoginPage } from '../features/auth/LoginPage';
import { SystemStatusPage } from '../features/system/SystemStatusPage';
import { AppLayout } from './layout/AppLayout';
import { NotFoundPage } from './NotFoundPage';
import { RouteErrorPage } from './RouteErrorPage';

/**
 * Pages behind sign-in are loaded on demand, so each role only downloads its
 * own screens (and the chart library only comes with the pages that draw
 * charts). AppLayout shows a spinner while a page loads; a page that fails
 * to load (e.g. after a new deploy) shows RouteErrorPage.
 */
function lazyPage<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) {
  return lazy(() => load().then((module) => ({ default: module[name] })));
}

const OverviewPage = lazyPage(() => import('../features/admin/OverviewPage'), 'OverviewPage');
const TenantsPage = lazyPage(() => import('../features/admin/TenantsPage'), 'TenantsPage');
const CreateTenantPage = lazyPage(() => import('../features/admin/CreateTenantPage'), 'CreateTenantPage');
const TenantDetailPage = lazyPage(() => import('../features/admin/TenantDetailPage'), 'TenantDetailPage');
const DashboardPage = lazyPage(() => import('../features/reports/DashboardPage'), 'DashboardPage');
const PurchasesPage = lazyPage(() => import('../features/purchases/PurchasesPage'), 'PurchasesPage');
const NewPurchasePage = lazyPage(() => import('../features/purchases/NewPurchasePage'), 'NewPurchasePage');
const ImportPurchasePage = lazyPage(() => import('../features/purchases/ImportPurchasePage'), 'ImportPurchasePage');
const PurchaseDetailPage = lazyPage(() => import('../features/purchases/PurchaseDetailPage'), 'PurchaseDetailPage');
const ProductFormPage = lazyPage(() => import('../features/products/ProductFormPage'), 'ProductFormPage');
const ProductDetailPage = lazyPage(() => import('../features/products/ProductDetailPage'), 'ProductDetailPage');
const InventoryPage = lazyPage(() => import('../features/inventory/InventoryPage'), 'InventoryPage');
const DebtorsPage = lazyPage(() => import('../features/debtors/DebtorsPage'), 'DebtorsPage');
const PayablesPage = lazyPage(() => import('../features/payables/PayablesPage'), 'PayablesPage');
const ExpensesPage = lazyPage(() => import('../features/accounting/ExpensesPage'), 'ExpensesPage');
const CapitalLoansPage = lazyPage(() => import('../features/accounting/CapitalLoansPage'), 'CapitalLoansPage');
const OpeningBalancesPage = lazyPage(() => import('../features/accounting/OpeningBalancesPage'), 'OpeningBalancesPage');
const ProfitLossPage = lazyPage(() => import('../features/accounting/ProfitLossPage'), 'ProfitLossPage');
const BalanceSheetPage = lazyPage(() => import('../features/accounting/BalanceSheetPage'), 'BalanceSheetPage');
const RatiosPage = lazyPage(() => import('../features/accounting/RatiosPage'), 'RatiosPage');
const StyleGuidePage = lazyPage(() => import('../features/design/StyleGuidePage'), 'StyleGuidePage');
const SalesPage = lazyPage(() => import('../features/sales/SalesPage'), 'SalesPage');
const SaleDetailPage = lazyPage(() => import('../features/sales/SaleDetailPage'), 'SaleDetailPage');
const NewSalePage = lazyPage(() => import('../features/sales/NewSalePage'), 'NewSalePage');
const MySalesPage = lazyPage(() => import('../features/sales/MySalesPage'), 'MySalesPage');
const MySummaryPage = lazyPage(() => import('../features/sales/MySummaryPage'), 'MySummaryPage');
const SalesPersonsPage = lazyPage(() => import('../features/staff/SalesPersonsPage'), 'SalesPersonsPage');
const ProfilePage = lazyPage(() => import('../features/account/ProfilePage'), 'ProfilePage');

export const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage />, errorElement: <RouteErrorPage /> },
  { path: '/status', element: <SystemStatusPage />, errorElement: <RouteErrorPage /> },
  {
    element: <RequireAuth />,
    errorElement: <RouteErrorPage />,
    children: [
      { path: '/change-password', element: <ForcedChangePasswordPage /> },
      {
        element: <RequirePasswordChanged />,
        children: [
          {
            element: <AppLayout />,
            errorElement: <RouteErrorPage />,
            children: [
              { path: '/', element: <RoleHomeRedirect /> },
              { path: '/profile', element: <ProfilePage /> },
              {
                element: <RequireRole roles={['SUPER_ADMIN']} />,
                children: [
                  { path: '/admin', element: <OverviewPage /> },
                  { path: '/admin/tenants', element: <TenantsPage /> },
                  { path: '/admin/tenants/new', element: <CreateTenantPage /> },
                  { path: '/admin/tenants/:tenantId', element: <TenantDetailPage /> },
                ],
              },
              {
                element: <RequireRole roles={['TENANT_ADMIN']} />,
                children: [
                  { path: '/dashboard', element: <DashboardPage /> },
                  { path: '/purchases', element: <PurchasesPage /> },
                  { path: '/purchases/new', element: <NewPurchasePage /> },
                  { path: '/purchases/import', element: <ImportPurchasePage /> },
                  { path: '/purchases/:purchaseId', element: <PurchaseDetailPage /> },
                  // Products are listed on the Purchases page now (old bookmarks still work)
                  { path: '/products', element: <Navigate to="/purchases" replace /> },
                  { path: '/products/:productId', element: <ProductDetailPage /> },
                  { path: '/products/:productId/edit', element: <ProductFormPage /> },
                  { path: '/inventory', element: <InventoryPage /> },
                  // The Stock page is now Inventory (old bookmarks still work)
                  { path: '/stock', element: <Navigate to="/inventory" replace /> },
                  { path: '/payables', element: <PayablesPage /> },
                  { path: '/sales', element: <SalesPage /> },
                  { path: '/sales/:saleId', element: <SaleDetailPage /> },
                  { path: '/sales-persons', element: <SalesPersonsPage /> },
                  { path: '/expenses', element: <ExpensesPage /> },
                  { path: '/capital-loans', element: <CapitalLoansPage /> },
                  { path: '/accounting/opening-balances', element: <OpeningBalancesPage /> },
                  { path: '/reports/profit-loss', element: <ProfitLossPage /> },
                  { path: '/reports/balance-sheet', element: <BalanceSheetPage /> },
                  { path: '/reports/ratios', element: <RatiosPage /> },
                ],
              },
              {
                element: <RequireRole roles={['SALES_PERSON']} />,
                children: [
                  { path: '/my-sales', element: <MySalesPage /> },
                  { path: '/my-sales/:saleId', element: <SaleDetailPage /> },
                  { path: '/my-summary', element: <MySummaryPage /> },
                ],
              },
              {
                // Both can ring up a sale; the admin often serves at the counter too.
                element: <RequireRole roles={['SALES_PERSON', 'TENANT_ADMIN']} />,
                children: [
                  { path: '/sell', element: <NewSalePage /> },
                  // Admin: every credit sale; sales person: only their own (the API enforces it)
                  { path: '/debtors', element: <DebtorsPage /> },
                  { path: '/debtors/sales/:saleId', element: <SaleDetailPage /> },
                ],
              },
              // Development only: the component library and design tokens.
              ...(import.meta.env.DEV ? [{ path: '/design', element: <StyleGuidePage /> }] : []),
            ],
          },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
];
