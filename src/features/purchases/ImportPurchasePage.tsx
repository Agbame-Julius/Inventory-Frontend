import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button, buttonClassName } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { PageHeader } from '../../components/ui/States';
import { TextField } from '../../components/ui/TextField';
import { ApiError } from '../../lib/api/http';
import { todayIn } from '../../lib/dates';
import { formatMoney, formatQuantity } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import { productKeys, inventoryKeys } from '../products/api';
import { downloadImportTemplate, importPurchase, purchaseKeys, type ImportHeader, type ImportReport } from './api';

const MAX_BYTES = 5 * 1024 * 1024;

/**
 * A purchase from Excel: the invoice number and date here, one invoice line
 * per spreadsheet row. The file is checked first; nothing is saved until the
 * admin confirms, and then the whole purchase is saved or nothing.
 */
export function ImportPurchasePage() {
  const { user } = useAuth();
  const currency = user?.currencyCode;
  const today = todayIn(user?.tenantTimezone);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [header, setHeader] = useState<ImportHeader>({ invoiceNumber: '', purchaseDate: today, supplierName: '' });
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const template = useMutation({
    mutationFn: downloadImportTemplate,
    onError: () => toast.error('Could not download the template'),
  });
  const check = useMutation({
    mutationFn: (selected: File) => importPurchase(selected, header, true),
    onSuccess: setReport,
    onError: (error) => setProblem(error instanceof ApiError ? error.message : 'The file could not be checked'),
  });
  const commit = useMutation({
    mutationFn: (selected: File) => importPurchase(selected, header, false),
    onSuccess: (result) => {
      if (!result.imported || !result.purchase) {
        // Something changed since the check (e.g. the invoice was entered meanwhile)
        setReport(result);
        return;
      }
      void queryClient.invalidateQueries({ queryKey: purchaseKeys.all });
      void queryClient.invalidateQueries({ queryKey: productKeys.all });
      void queryClient.invalidateQueries({ queryKey: productKeys.categories });
      void queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
      queryClient.setQueryData(purchaseKeys.detail(result.purchase.id), result.purchase);
      toast.success(`Invoice ${result.purchase.invoiceNumber} recorded from Excel`);
      navigate(`/purchases/${result.purchase.id}`);
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Import failed'),
  });

  const headerMissing = header.invoiceNumber.trim() === '';
  const start = (selected: File | null) => {
    setReport(null);
    setProblem(null);
    check.reset();
    if (!selected) {
      setFile(null);
      return;
    }
    if (!selected.name.toLowerCase().endsWith('.xlsx')) {
      setFile(null);
      setProblem('Choose an Excel file ending in .xlsx (in Excel: File → Save As → Excel Workbook).');
      return;
    }
    if (selected.size > MAX_BYTES) {
      setFile(null);
      setProblem('The file is larger than 5 MB. Split it into smaller purchases.');
      return;
    }
    setFile(selected);
    if (!headerMissing) {
      check.mutate(selected);
    }
  };
  const changeHeader = (change: Partial<ImportHeader>) => {
    setHeader((h) => ({ ...h, ...change }));
    setReport(null);
  };

  const ready = report !== null && report.errors.length === 0 && report.validRows > 0;
  const totalCost = report?.rows.reduce((sum, r) => sum + Number(r.quantity) * Number(r.unitCost), 0) ?? 0;

  return (
    <div className="mx-auto max-w-4xl">
      <Link to="/purchases" className="text-sm font-medium text-primary hover:underline">
        ← Purchases
      </Link>
      <div className="mt-2">
        <PageHeader
          title="Import a purchase from Excel"
          description="For long invoices: one row per product, checked before anything is saved."
        />
      </div>

      <div className="space-y-6">
        <Card title="1. Download the template">
          <p className="text-sm text-muted-foreground">
            Required: product name, quantity, cost price, selling price and low-stock level. A name that matches a
            product (ignoring case and spaces) restocks it and replaces its prices; a new name creates the product, with
            the optional unit, category and SKU.
          </p>
          <Button variant="secondary" className="mt-4" loading={template.isPending} onClick={() => template.mutate()}>
            Download template (.xlsx)
          </Button>
        </Card>

        <Card title="2. The invoice">
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField
              label="Invoice number"
              value={header.invoiceNumber}
              autoComplete="off"
              onChange={(e) => changeHeader({ invoiceNumber: e.target.value })}
            />
            <TextField
              label="Purchase date"
              type="date"
              max={today}
              value={header.purchaseDate}
              onChange={(e) => changeHeader({ purchaseDate: e.target.value })}
            />
            <TextField
              label="Supplier (optional)"
              value={header.supplierName}
              autoComplete="off"
              onChange={(e) => changeHeader({ supplierName: e.target.value })}
            />
          </div>
        </Card>

        <Card title="3. Upload your file" description="Nothing is saved until you confirm.">
          <input
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            aria-label="Excel file"
            className="block w-full text-sm text-muted-foreground file:mr-4 file:min-h-11 file:rounded-lg file:border-0 file:bg-primary-soft file:px-4 file:font-medium file:text-primary hover:file:bg-primary-soft"
            onChange={(e) => start(e.target.files?.[0] ?? null)}
          />
          {file && !report && !check.isPending && (
            <Button
              className="mt-4"
              variant="secondary"
              disabled={headerMissing}
              onClick={() => check.mutate(file)}
            >
              Check the file
            </Button>
          )}
          {file && headerMissing && <p className="mt-3 text-sm text-muted-foreground">Enter the invoice number to check the file.</p>}
          {check.isPending && <p className="mt-3 text-sm text-muted-foreground">Checking {file?.name}…</p>}
          {problem && (
            <div className="mt-4">
              <Alert>{problem}</Alert>
            </div>
          )}
        </Card>

        {report && report.errors.length > 0 && (
          <Card title={`${report.errors.length} problem${report.errors.length === 1 ? '' : 's'} to fix`}>
            <Alert>
              Nothing was saved. Fix these and check again.
              {report.totalRows > 0 && ` (${report.validRows} of ${report.totalRows} rows are fine.)`}
            </Alert>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Row</th>
                    <th className="py-2 pr-4 font-medium">Column</th>
                    <th className="py-2 font-medium">Problem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {report.errors.map((error, index) => (
                    <tr key={`${error.row}-${error.column}-${index}`}>
                      <td className="py-2 pr-4 tabular-nums">{error.row === 0 ? 'Invoice' : error.row}</td>
                      <td className="py-2 pr-4">{error.column ?? '—'}</td>
                      <td className="py-2 text-danger">{error.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {ready && file && (
          <Card title={`4. Save invoice ${header.invoiceNumber.trim()}`}>
            {report.newCategories.length > 0 && (
              <Alert tone="info">New categories will be created: {report.newCategories.join(', ')}</Alert>
            )}
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[36rem] text-left text-sm">
                <thead className="text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Product</th>
                    <th className="py-2 pr-4 text-right font-medium">Quantity</th>
                    <th className="py-2 pr-4 text-right font-medium">Cost</th>
                    <th className="py-2 text-right font-medium">Selling</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {report.rows.map((row) => (
                    <tr key={row.row}>
                      <td className="py-2 pr-4">
                        {row.productName}{' '}
                        {row.newProduct ? <Badge tone="blue">New</Badge> : <Badge tone="green">Restock</Badge>}
                      </td>
                      <td className="py-2 pr-4 text-right tabular-nums">{formatQuantity(row.quantity, row.unit)}</td>
                      <td className="py-2 pr-4 text-right tabular-nums">{formatMoney(row.unitCost, currency)}</td>
                      <td className="py-2 text-right tabular-nums">{formatMoney(row.sellingPrice, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {report.validRows > report.rows.length && (
                <p className="mt-2 text-sm text-muted-foreground">…and {report.validRows - report.rows.length} more.</p>
              )}
            </div>
            <p className="mt-4 text-sm text-muted-foreground">
              {report.validRows} line{report.validRows === 1 ? '' : 's'}, {report.newProducts} new product
              {report.newProducts === 1 ? '' : 's'}
              {report.validRows === report.rows.length ? ` · total cost ${formatMoney(totalCost, currency)}` : ''}
            </p>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Link to="/purchases" className={buttonClassName('secondary')}>
                Cancel
              </Link>
              <Button loading={commit.isPending} onClick={() => commit.mutate(file)}>
                Save purchase
              </Button>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
