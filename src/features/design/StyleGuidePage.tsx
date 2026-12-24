import { useState } from 'react';
import { toast } from 'sonner';
import { Banknote, HandCoins, Inbox, Plus, Trash2, TrendingUp } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { DataTable, type Column } from '../../components/ui/DataTable';
import { DateRangePicker, type RangeValue } from '../../components/ui/DateRangePicker';
import { DropdownMenuItem, RowActions } from '../../components/ui/DropdownMenu';
import { Modal } from '../../components/ui/Modal';
import { MoneyText } from '../../components/ui/MoneyText';
import { Skeleton, SkeletonCards } from '../../components/ui/Skeleton';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge, type Status } from '../../components/ui/StatusBadge';
import { EmptyState, ErrorState, PageHeader } from '../../components/ui/States';
import { SegmentedControl, Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/Tabs';
import { PasswordField, SelectField, TextAreaField, TextField } from '../../components/ui/TextField';
import { ThemeToggle } from '../../components/ui/ThemeToggle';
import { ApiError } from '../../lib/api/http';
import { periodRange, todayIn } from '../../lib/dates';

const TOKENS = [
  ['background', 'Page'],
  ['card', 'Card'],
  ['muted', 'Muted'],
  ['border', 'Border'],
  ['foreground', 'Text'],
  ['muted-foreground', 'Muted text'],
  ['primary', 'Primary'],
  ['primary-soft', 'Primary tint'],
  ['success', 'Success'],
  ['warning', 'Warning'],
  ['danger', 'Danger'],
  ['info', 'Info'],
] as const;

const STATUSES: Status[] = ['PAID', 'PARTIALLY_PAID', 'OUTSTANDING', 'OVERDUE', 'VOIDED', 'IN_STOCK', 'LOW', 'OUT', 'ACTIVE', 'INACTIVE'];

interface Row {
  id: string;
  customer: string;
  total: number;
  balance: number;
  status: Status;
}

const ROWS: Row[] = [
  { id: '1', customer: 'Abena Kyei', total: 125, balance: 100, status: 'OVERDUE' },
  { id: '2', customer: 'Kwesi Appiah', total: 80, balance: 30, status: 'PARTIALLY_PAID' },
  { id: '3', customer: 'Yaa Pokua', total: 42.5, balance: 0, status: 'PAID' },
];

/** Development only (/design): the design tokens and every shared component, in both themes. */
export function StyleGuidePage() {
  const today = todayIn();
  const [period, setPeriod] = useState<RangeValue>({ choice: 'month', range: periodRange('month') });
  const [modal, setModal] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [segment, setSegment] = useState('outstanding');

  const columns: Column<Row>[] = [
    { key: 'customer', header: 'Customer', cell: (r) => r.customer },
    { key: 'total', header: 'Total', align: 'right', cell: (r) => <MoneyText value={r.total} currency="GHS" /> },
    {
      key: 'balance',
      header: 'Balance',
      align: 'right',
      cell: (r) => <MoneyText value={r.balance} currency="GHS" tone={r.balance > 0 ? 'danger' : 'success'} />,
    },
    { key: 'status', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Style guide"
        description="Design tokens and shared components. Development builds only."
        actions={<ThemeToggle className="border border-input" />}
      />

      <Card title="Colour tokens" description="Every text and background pair meets WCAG AA in light and dark.">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {TOKENS.map(([token, label]) => (
            <div key={token}>
              <div className="h-14 rounded-lg border border-border" style={{ background: `var(--${token})` }} />
              <p className="mt-1.5 text-sm font-medium">{label}</p>
              <p className="font-mono text-xs text-muted-foreground">--{token}</p>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Typography" description="Inter, with tabular figures for numbers.">
        <div className="space-y-2">
          <p className="text-2xl font-semibold tracking-tight">Page title · 24/semibold</p>
          <p className="text-base font-semibold">Card title · 16/semibold</p>
          <p className="text-sm">Body · 14/regular — the quick brown fox jumps over the lazy dog.</p>
          <p className="text-sm text-muted-foreground">Muted · 14/regular</p>
          <p className="text-2xl font-semibold tabular-nums">
            <MoneyText value={1234567.8} currency="GHS" />
          </p>
        </div>
      </Card>

      <Card title="Buttons">
        <div className="flex flex-wrap gap-2">
          <Button>
            <Plus aria-hidden /> Primary
          </Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="soft">Soft</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">
            <Trash2 aria-hidden /> Danger
          </Button>
          <Button loading>Saving</Button>
          <Button disabled>Disabled</Button>
          <Button size="sm">Small</Button>
          <Button size="lg">Large</Button>
        </div>
      </Card>

      <Card title="Badges">
        <div className="flex flex-wrap gap-2">
          {STATUSES.map((s) => (
            <StatusBadge key={s} status={s} />
          ))}
          <Badge tone="indigo">Indigo</Badge>
          <Badge>Neutral</Badge>
        </div>
      </Card>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Stat cards</h2>
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <StatCard label="Revenue" icon={TrendingUp} value={<MoneyText value={15586} currency="GHS" />} trend={{ change: 0.124, label: 'vs previous 30 days' }} />
          <StatCard label="Cash collected" icon={Banknote} value={<MoneyText value={14919.7} currency="GHS" />} trend={{ change: -0.05 }} />
          <StatCard label="Outstanding credit" icon={HandCoins} tone="warning" value={<MoneyText value={830.7} currency="GHS" />} note="GH₵ 558.80 overdue" />
        </dl>
        <SkeletonCards count={4} />
      </section>

      <Card title="Form controls">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Customer name" placeholder="e.g. Abena Kyei" />
          <TextField label="Phone number" error="Enter a valid phone number" defaultValue="12ab" />
          <PasswordField label="Password" hint="At least 8 characters." />
          <SelectField label="Paid by">
            <option>Cash</option>
            <option>Mobile money</option>
          </SelectField>
          <TextAreaField label="Note" labelNote="optional" />
          <div>
            <p className="mb-1.5 text-sm font-medium">Period</p>
            <DateRangePicker value={period} onChange={setPeriod} today={today} allowAll />
          </div>
        </div>
        <div className="mt-4 space-y-3">
          <SegmentedControl
            label="Status"
            value={segment}
            onChange={setSegment}
            options={[
              { value: 'outstanding', label: 'Outstanding' },
              { value: 'overdue', label: 'Overdue' },
              { value: 'paid', label: 'Paid' },
            ]}
          />
          <Tabs defaultValue="a">
            <TabsList label="Example tabs">
              <TabsTrigger value="a">By customer</TabsTrigger>
              <TabsTrigger value="b">By sale</TabsTrigger>
            </TabsList>
            <TabsContent value="a" className="pt-3 text-sm text-muted-foreground">
              First tab
            </TabsContent>
            <TabsContent value="b" className="pt-3 text-sm text-muted-foreground">
              Second tab
            </TabsContent>
          </Tabs>
        </div>
      </Card>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Data table (cards below 768 px)</h2>
        <DataTable
          label="Example debts"
          columns={columns}
          rows={ROWS}
          rowKey={(r) => r.id}
          rowActions={(r) => (
            <RowActions label={`Actions for ${r.customer}`}>
              <DropdownMenuItem onSelect={() => toast.success(`Payment for ${r.customer}`)}>
                <HandCoins aria-hidden /> Record payment
              </DropdownMenuItem>
            </RowActions>
          )}
          mobileCard={(r) => (
            <div className="flex justify-between">
              <span className="font-medium">{r.customer}</span>
              <StatusBadge status={r.status} />
            </div>
          )}
        />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <EmptyState icon={Inbox} title="Nothing to show" action={<Button size="sm">Add one</Button>}>
          An empty state says what is missing and what to do.
        </EmptyState>
        <ErrorState error={new ApiError(500, 'The server is not responding.', 'INTERNAL_ERROR')} onRetry={() => toast('Retrying…')} />
      </div>

      <Card title="Alerts, feedback and dialogs">
        <div className="space-y-3">
          <Alert tone="info">Information</Alert>
          <Alert tone="success">Saved</Alert>
          <Alert tone="warning" title="Abena Kyei already owes">GH₵ 282.80 on 5 unpaid sales.</Alert>
          <Alert tone="error">Something went wrong.</Alert>
          <Skeleton className="h-4 w-1/2" />
          <div className="flex flex-wrap gap-2 pt-2">
            <Button variant="secondary" onClick={() => toast.success('Payment recorded')}>
              Toast
            </Button>
            <Button variant="secondary" onClick={() => setModal(true)}>
              Dialog
            </Button>
            <Button variant="danger" onClick={() => setConfirm(true)}>
              Confirm
            </Button>
          </div>
        </div>
      </Card>

      <Modal open={modal} onClose={() => setModal(false)} title="Record payment" description="Receipt #42 · Abena Kyei">
        <TextField label="Amount" defaultValue="100.00" />
        <div className="mt-4 flex justify-end">
          <Button onClick={() => setModal(false)}>Record payment</Button>
        </div>
      </Modal>
      <ConfirmDialog
        open={confirm}
        title="Void this sale?"
        confirmLabel="Void sale"
        tone="danger"
        onCancel={() => setConfirm(false)}
        onConfirm={() => setConfirm(false)}
      >
        The sale stays on record marked as voided.
      </ConfirmDialog>
    </div>
  );
}
