import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import * as Tooltip from '@radix-ui/react-tooltip';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from 'recharts';
import { ArrowDownRight, ArrowUpRight, CircleHelp, Info, Lightbulb, Minus } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DateRangePicker, type RangeValue } from '../../components/ui/DateRangePicker';
import { Modal } from '../../components/ui/Modal';
import { SkeletonCards, SkeletonRows } from '../../components/ui/Skeleton';
import { ErrorState, PageHeader } from '../../components/ui/States';
import { cn } from '../../lib/cn';
import { useChartColors } from '../../lib/chartTheme';
import { periodRange, todayIn } from '../../lib/dates';
import { formatDate } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import { accountingKeys, fetchRatioTrend, fetchRatios, type Ratio, type RatioReport, type RatioStatus } from './api';
import { formatRatio } from './shared';

const STATUS: Record<RatioStatus, { label: string; className: string; dot: string }> = {
  HEALTHY: { label: 'Healthy', className: 'bg-success-soft text-success', dot: 'bg-success' },
  WATCH: { label: 'Watch', className: 'bg-warning-soft text-warning', dot: 'bg-warning' },
  CONCERN: { label: 'Concern', className: 'bg-danger-soft text-danger', dot: 'bg-danger' },
};

/**
 * Financial ratios for a period, each with a plain explanation, its formula,
 * a Healthy / Watch / Concern status and the change since the period before.
 * Pick a ratio to see it month by month over the last year.
 */
export function RatiosPage() {
  const { user } = useAuth();
  const zone = user?.tenantTimezone;
  const today = todayIn(zone);
  const [period, setPeriod] = useState<RangeValue>({ choice: 'month', range: periodRange('month', zone) });
  const [selected, setSelected] = useState('currentRatio');
  const [help, setHelp] = useState(false);
  const range = period.range ?? { from: today, to: today };
  const query = useQuery({
    queryKey: accountingKeys.ratios(range.from, range.to),
    queryFn: () => fetchRatios(range.from, range.to),
    placeholderData: keepPreviousData,
  });
  const report = query.data;
  const all = report?.groups.flatMap((g) => g.ratios) ?? [];
  const chosen = all.find((r) => r.key === selected);

  return (
    <Tooltip.Provider delayDuration={200}>
      <div className="space-y-6">
        <PageHeader
          title="Financial ratios"
          description="Quick health checks worked out from your balance sheet and profit and loss."
          actions={
            <div className="flex flex-wrap gap-2">
              <DateRangePicker value={period} onChange={setPeriod} today={today} timeZone={zone} options={['month', 'last30', 'week', 'today']} />
              <Button variant="secondary" onClick={() => setHelp(true)}>
                <CircleHelp aria-hidden /> How to read these
              </Button>
            </div>
          }
        />

        {query.isPending ? (
          <SkeletonCards count={6} />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          report && (
            <>
              <Card className="border-primary/30 bg-primary-soft/40">
                <div className="flex gap-3">
                  <Lightbulb className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                  <div>
                    <h2 className="font-semibold">What this means for your business</h2>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(report.from)} – {formatDate(report.to)} ({report.days} days)
                    </p>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                      {report.summary.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </Card>

              {report.groups.map((group) => (
                <section key={group.key} aria-labelledby={`group-${group.key}`} className="space-y-3">
                  <h2 id={`group-${group.key}`} className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                    {group.title}
                  </h2>
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {group.ratios.map((ratio) => (
                      <RatioCard key={ratio.key} ratio={ratio} currency={report.currency} selected={ratio.key === selected} onSelect={() => setSelected(ratio.key)} />
                    ))}
                  </div>
                </section>
              ))}

              {chosen && <TrendCard ratio={chosen} to={range.to} currency={report.currency} />}
            </>
          )
        )}

        <HelpDialog open={help} onClose={() => setHelp(false)} report={report} />
      </div>
    </Tooltip.Provider>
  );
}

function RatioCard({ ratio, currency, selected, onSelect }: { ratio: Ratio; currency: string; selected: boolean; onSelect: () => void }) {
  const status = ratio.status ? STATUS[ratio.status] : null;
  const TrendIcon = ratio.trend === 'UP' ? ArrowUpRight : ratio.trend === 'DOWN' ? ArrowDownRight : Minus;
  return (
    <article
      className={cn(
        'rounded-xl border bg-card p-4 shadow-card transition-colors',
        selected ? 'border-primary ring-1 ring-primary' : 'border-border hover:border-primary/40',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
          {ratio.name}
          <Tooltip.Root>
            <Tooltip.Trigger asChild>
              <button type="button" className="rounded text-muted-foreground hover:text-foreground" aria-label={`Formula for ${ratio.name}: ${ratio.formula}`}>
                <Info className="size-3.5" aria-hidden />
              </button>
            </Tooltip.Trigger>
            <Tooltip.Portal>
              <Tooltip.Content sideOffset={6} className="z-50 max-w-xs rounded-lg border border-border bg-popover px-3 py-2 text-xs text-foreground shadow-lg">
                <p className="font-medium">{ratio.formula}</p>
                {ratio.thresholds && <p className="mt-1 text-muted-foreground">{ratio.thresholds}</p>}
              </Tooltip.Content>
            </Tooltip.Portal>
          </Tooltip.Root>
        </h3>
        {status && (
          <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', status.className)}>
            <span className={cn('size-1.5 rounded-full', status.dot)} aria-hidden />
            {status.label}
          </span>
        )}
      </div>
      <p className={cn('mt-2 text-2xl font-semibold tabular-nums', ratio.value == null && 'text-muted-foreground')}>
        {formatRatio(ratio.value, ratio.unit, currency)}
      </p>
      {ratio.value == null && ratio.unavailableReason && <p className="text-xs text-muted-foreground">{ratio.unavailableReason}</p>}
      {ratio.trend && ratio.previousValue !== null && ratio.previousValue !== undefined && (
        <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
          <span
            className={cn(
              'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-medium',
              ratio.trendGood === true && 'bg-success-soft text-success',
              ratio.trendGood === false && 'bg-danger-soft text-danger',
              (ratio.trendGood === null || ratio.trendGood === undefined) && 'bg-muted',
            )}
          >
            <TrendIcon className="size-3" aria-hidden />
            <span className="sr-only">{ratio.trend === 'UP' ? 'up' : ratio.trend === 'DOWN' ? 'down' : 'no change'}</span>
          </span>
          from {formatRatio(ratio.previousValue, ratio.unit, currency)} the period before
        </p>
      )}
      <p className="mt-2 text-sm text-muted-foreground">{ratio.explanation}</p>
      <button type="button" onClick={onSelect} aria-pressed={selected} className="mt-3 text-sm font-medium text-primary hover:underline">
        {selected ? 'Showing the trend' : 'Show the trend'}
      </button>
    </article>
  );
}

function TrendCard({ ratio, to, currency }: { ratio: Ratio; to: string; currency: string }) {
  const colors = useChartColors();
  const [asTable, setAsTable] = useState(false);
  const trend = useQuery({ queryKey: accountingKeys.trend(ratio.key, to), queryFn: () => fetchRatioTrend(ratio.key, to) });
  const unit = ratio.unit;
  const points = trend.data?.points ?? [];
  return (
    <Card
      title={`${ratio.name}: last 12 months`}
      description="One point per month (the current month up to the end of the period). Gaps are months where it couldn't be worked out."
      actions={
        <button type="button" className="text-sm font-medium text-primary hover:underline" onClick={() => setAsTable((v) => !v)}>
          {asTable ? 'Show as chart' : 'Show as table'}
        </button>
      }
    >
      {trend.isPending ? (
        <SkeletonRows rows={4} />
      ) : trend.isError ? (
        <ErrorState error={trend.error} onRetry={() => void trend.refetch()} compact />
      ) : asTable ? (
        <table className="w-full text-sm">
          <caption className="sr-only">{ratio.name} by month</caption>
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wider text-muted-foreground">
              <th scope="col" className="py-2 font-medium">
                Month
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                {ratio.name}
              </th>
            </tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.from} className="border-b border-border/50">
                <th scope="row" className="py-1.5 text-left font-normal">
                  {p.label}
                </th>
                <td className="py-1.5 text-right tabular-nums">{formatRatio(p.value, unit, currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="h-64" role="img" aria-label={`${ratio.name} by month: ${points.map((p) => `${p.label} ${formatRatio(p.value, unit, currency)}`).join(', ')}`}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={colors.grid} vertical={false} />
              <XAxis dataKey="label" tick={{ fill: colors.tick, fontSize: 12 }} axisLine={{ stroke: colors.axis }} tickLine={false} />
              <YAxis
                width={64}
                tick={{ fill: colors.tick, fontSize: 12 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) => formatRatio(v, unit, currency)}
              />
              <ChartTooltip
                formatter={(v: number) => [formatRatio(v, unit, currency), ratio.name]}
                cursor={{ stroke: colors.axis }}
                contentStyle={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: 8, color: colors.text }}
              />
              <Line type="monotone" dataKey="value" stroke={colors.revenue} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, stroke: colors.surface }} activeDot={{ r: 5 }} connectNulls={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

function HelpDialog({ open, onClose, report }: { open: boolean; onClose: () => void; report?: RatioReport }) {
  return (
    <Modal open={open} onClose={onClose} size="lg" title="How to read the ratios" description="Each ratio in plain words, how it is worked out and what counts as healthy.">
      <div className="space-y-5 text-sm">
        <p className="text-muted-foreground">
          Ratios that use balances (what you own and owe) take them at the end of the period. "Average" means the balance at the start plus the balance at the end, divided by two.
          Turnovers and returns are judged on their yearly equivalent, so a month and a year are judged alike. A ratio shows N/A when it would divide by zero, with the reason.
        </p>
        {report?.groups.map((group) => (
          <section key={group.key}>
            <h3 className="mb-2 font-semibold">{group.title}</h3>
            <dl className="space-y-3">
              {group.ratios.map((r) => (
                <div key={r.key} className="rounded-lg border border-border p-3">
                  <dt className="font-medium">{r.name}</dt>
                  <dd className="mt-1">{r.explanation}</dd>
                  <dd className="mt-1 text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">Formula:</span> {r.formula}
                  </dd>
                  {r.thresholds && <dd className="mt-0.5 text-xs text-muted-foreground">{r.thresholds}</dd>}
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Modal>
  );
}
