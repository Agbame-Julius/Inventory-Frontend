import { useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatMoney, formatNumber } from '../../lib/format';
import { formatDay } from '../../lib/dates';
import type { Granularity, TrendPoint } from './api';

// Categorical slots 1 and 2 of the validated chart palette (blue, orange). Orange is under 3:1
// against white, so the chart always offers its numbers as a table too.
const REVENUE = '#257de0';
const PROFIT = '#f47230';

const monthFormat = new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric', timeZone: 'UTC' });

export function periodLabel(periodStart: string, granularity: Granularity): string {
  if (granularity === 'MONTH') {
    return monthFormat.format(new Date(`${periodStart}T00:00:00Z`));
  }
  return granularity === 'WEEK' ? `Week of ${formatDay(periodStart)}` : formatDay(periodStart);
}

/** Revenue (bars) and profit (line) per day, week or month, on one money axis. */
export function TrendChart({ trend, granularity, currency }: { trend: TrendPoint[]; granularity: Granularity; currency?: string }) {
  const [asTable, setAsTable] = useState(false);
  const data = trend.map((p) => ({
    ...p,
    label: periodLabel(p.periodStart, granularity),
    revenue: Number(p.revenue),
    profit: Number(p.profit),
  }));
  const unit = granularity === 'DAY' ? 'day' : granularity === 'WEEK' ? 'week' : 'month';

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-sm text-slate-500">Per {unit}</p>
        <button type="button" className="text-sm font-medium text-brand-700 hover:underline" onClick={() => setAsTable((v) => !v)}>
          {asTable ? 'Show chart' : 'Show as table'}
        </button>
      </div>
      {asTable ? (
        <div className="max-h-80 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-white">
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="py-2 font-medium">{unit[0]!.toUpperCase() + unit.slice(1)}</th>
                <th className="py-2 text-right font-medium">Sales</th>
                <th className="py-2 text-right font-medium">Revenue</th>
                <th className="py-2 text-right font-medium">Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.map((d) => (
                <tr key={d.periodStart}>
                  <td className="py-2">{d.label}</td>
                  <td className="py-2 text-right tabular-nums">{formatNumber(d.saleCount)}</td>
                  <td className="py-2 text-right tabular-nums">{formatMoney(d.revenue, currency)}</td>
                  <td className="py-2 text-right tabular-nums">{formatMoney(d.profit, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="h-72" role="img" aria-label={`Revenue and profit per ${unit}`}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barCategoryGap="25%">
              <CartesianGrid vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: '#cbd5e1' }} tick={{ fontSize: 12, fill: '#64748b' }} minTickGap={16} />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={64}
                tick={{ fontSize: 12, fill: '#64748b' }}
                tickFormatter={(v: number) => formatNumber(v)}
              />
              <Tooltip
                cursor={{ fill: '#f1f5f9' }}
                formatter={(value, name) => [formatMoney(Number(value), currency), name]}
                labelStyle={{ color: '#0f172a', fontWeight: 600 }}
                contentStyle={{ borderRadius: 8, borderColor: '#e2e8f0', fontSize: 13 }}
              />
              <Legend
                iconType="circle"
                iconSize={8}
                wrapperStyle={{ fontSize: 13 }}
                formatter={(value) => <span style={{ color: '#334155' }}>{value}</span>}
              />
              <Bar dataKey="revenue" name="Revenue" fill={REVENUE} radius={[4, 4, 0, 0]} maxBarSize={32} />
              <Line
                dataKey="profit"
                name="Profit"
                type="monotone"
                stroke={PROFIT}
                strokeWidth={2}
                dot={data.length <= 31 ? { r: 4, fill: PROFIT, stroke: '#fff', strokeWidth: 2 } : false}
                activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
