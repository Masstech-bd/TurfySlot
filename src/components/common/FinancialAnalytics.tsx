import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, CalendarDays, Download, Plus, Trash2 } from 'lucide-react';
import type { Turf, User } from '../../types';
import { getBDDateString } from '../../utils/datetime';
import { apiFetch } from '../../utils/apiClient';

type ReportPeriod = 'daily' | 'monthly' | 'yearly' | 'custom';
type Expense = {
  id: string;
  amount: number;
  expense_date: string;
  category: string;
  description: string;
  turf_id?: string | null;
};
type Trend = { period: string; booking_count: number; income: number; expenses: number };
type AnalyticsReport = {
  summary: { booking_count: number; income: number; expenses: number; net: number };
  trends: Trend[];
  revenueByTurf: Array<{ turf_id: string; turf_name: string; booking_count: number; revenue: number }>;
  peakBookingHours: Array<{ hour: string; booking_count: number }>;
  paymentMethods: Array<{ method: string; booking_count: number; amount: number }>;
  expenses: Expense[];
};
type Props = {
  role: 'owner' | 'admin';
  turfs: Turf[];
  owners?: User[];
};

const categories = ['utilities', 'maintenance', 'staff', 'supplies', 'rent', 'marketing', 'other'];
const emptyReport: AnalyticsReport = {
  summary: { booking_count: 0, income: 0, expenses: 0, net: 0 },
  trends: [], revenueByTurf: [], peakBookingHours: [], paymentMethods: [], expenses: [],
};
const formatMoney = (value: number) => `৳${Number(value || 0).toLocaleString('en-BD', { maximumFractionDigits: 2 })}`;
const monthStart = (date: string) => `${date.slice(0, 7)}-01`;
const yearStart = (date: string) => `${date.slice(0, 4)}-01-01`;
const nextPeriod = (period: ReportPeriod, now: string) => {
  if (period === 'daily') return { from: now, to: now, granularity: 'daily' };
  if (period === 'yearly') return { from: yearStart(now), to: now, granularity: 'monthly' };
  return { from: monthStart(now), to: now, granularity: 'daily' };
};
const shortPeriod = (period: string) => period.length === 10
  ? new Date(`${period}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  : period;

const ChartCard: React.FC<{ title: string; subtitle?: string; children: React.ReactNode }> = ({ title, subtitle, children }) => (
  <section className="min-w-0 rounded-2xl border border-white/10 bg-[#0A1E14] p-4 sm:p-5">
    <h3 className="text-sm font-bold text-white">{title}</h3>
    {subtitle && <p className="mt-1 text-[11px] text-white/55">{subtitle}</p>}
    <div className="mt-4">{children}</div>
  </section>
);

const IncomeExpenseChart: React.FC<{ rows: Trend[] }> = ({ rows }) => {
  if (!rows.length) return <p className="py-12 text-center text-xs text-white/45">No report data for this period.</p>;
  const width = 620;
  const height = 220;
  const padX = 34;
  const padY = 18;
  const maximum = Math.max(1, ...rows.flatMap((row) => [row.income, row.expenses]));
  const x = (index: number) => padX + (rows.length === 1 ? (width - padX * 2) / 2 : index * (width - padX * 2) / (rows.length - 1));
  const y = (value: number) => height - padY - (value / maximum) * (height - padY * 2);
  const path = (key: 'income' | 'expenses') => rows.map((row, index) => `${index ? 'L' : 'M'} ${x(index)} ${y(row[key])}`).join(' ');
  const labelIndexes = new Set([0, Math.floor((rows.length - 1) / 2), rows.length - 1]);
  return <div>
    <div className="mb-3 flex flex-wrap gap-4 text-[10px] text-white/70">
      <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#C8FF5E]" />Income</span>
      <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-sky-400" />Expenses</span>
    </div>
    <svg role="img" aria-label="Income and expenses over time" viewBox={`0 0 ${width} ${height + 28}`} className="h-48 w-full overflow-visible">
      {[0, 0.5, 1].map((fraction) => <line key={fraction} x1={padX} x2={width - padX} y1={padY + fraction * (height - padY * 2)} y2={padY + fraction * (height - padY * 2)} stroke="rgba(255,255,255,.1)" />)}
      <path d={path('income')} fill="none" stroke="#C8FF5E" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      <path d={path('expenses')} fill="none" stroke="#38bdf8" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      {rows.map((row, index) => <g key={row.period}>
        <circle cx={x(index)} cy={y(row.income)} r="3.5" fill="#C8FF5E" />
        <circle cx={x(index)} cy={y(row.expenses)} r="3.5" fill="#38bdf8" />
        {labelIndexes.has(index) && <text x={x(index)} y={height + 17} textAnchor="middle" fill="#aab7ae" fontSize="10">{shortPeriod(row.period)}</text>}
      </g>)}
    </svg>
    <div className="mt-2 overflow-x-auto">
      <table className="w-full min-w-[400px] text-left text-[11px] text-white/70">
        <thead><tr className="border-b border-white/10 text-white/45"><th className="py-2">Period</th><th>Income</th><th>Expenses</th><th>Bookings</th></tr></thead>
        <tbody>{rows.map((row) => <tr key={row.period} className="border-b border-white/5"><td className="py-2">{row.period}</td><td>{formatMoney(row.income)}</td><td>{formatMoney(row.expenses)}</td><td>{row.booking_count}</td></tr>)}</tbody>
      </table>
    </div>
  </div>;
};

const BarChart: React.FC<{ rows: Array<{ label: string; value: number; detail?: string }>; currency?: boolean; emptyText: string }> = ({ rows, currency = false, emptyText }) => {
  if (!rows.length) return <p className="py-10 text-center text-xs text-white/45">{emptyText}</p>;
  const maximum = Math.max(1, ...rows.map((row) => row.value));
  return <div className="space-y-3">
    {rows.map((row) => <div key={row.label} className="grid grid-cols-[minmax(75px,1fr)_3fr_auto] items-center gap-2 text-[10px] sm:gap-3 sm:text-xs">
      <span className="truncate text-white/75" title={row.label}>{row.label}</span>
      <span className="h-2.5 overflow-hidden rounded-full bg-white/10"><span className="block h-full rounded-full bg-[#C8FF5E]" style={{ width: `${Math.max(row.value > 0 ? 2 : 0, row.value / maximum * 100)}%` }} /></span>
      <span className="min-w-12 text-right font-semibold text-white">{currency ? formatMoney(row.value) : row.value}{row.detail ? <small className="block text-white/40">{row.detail}</small> : null}</span>
    </div>)}
    <div className="max-h-44 overflow-y-auto overflow-x-auto pt-2">
      <table className="w-full min-w-[320px] text-left text-[11px] text-white/70">
        <thead><tr className="border-b border-white/10 text-white/45"><th className="py-2">Turf / hour</th><th>{currency ? 'Revenue' : 'Bookings'}</th><th>Details</th></tr></thead>
        <tbody>{rows.map((row) => <tr key={`detail-${row.label}`} className="border-b border-white/5"><td className="py-2">{row.label}</td><td>{currency ? formatMoney(row.value) : row.value}</td><td>{row.detail || '—'}</td></tr>)}</tbody>
      </table>
    </div>
  </div>;
};

const PaymentBreakdown: React.FC<{ rows: AnalyticsReport['paymentMethods'] }> = ({ rows }) => {
  if (!rows.length) return <p className="py-10 text-center text-xs text-white/45">No paid bookings for this period.</p>;
  const shades = ['#C8FF5E', '#38bdf8', '#fbbf24', '#c084fc', '#fb7185', '#34d399'];
  const total = rows.reduce((sum, item) => sum + item.amount, 0);
  return <div className="space-y-3">
    <div role="img" aria-label="Payment method amounts as a proportional stacked bar" className="flex h-4 overflow-hidden rounded-full bg-white/10">
      {rows.map((row, index) => <span key={row.method} style={{ width: `${total ? row.amount * 100 / total : 0}%`, backgroundColor: shades[index % shades.length] }} />)}
    </div>
    <div className="max-h-56 overflow-y-auto overflow-x-auto">
      <table className="w-full min-w-[360px] text-left text-[11px] text-white/70">
        <thead><tr className="border-b border-white/10 text-white/45"><th className="py-2">Payment method</th><th>Bookings</th><th>Amount</th><th>Share</th></tr></thead>
        <tbody>{rows.map((row, index) => <tr key={row.method} className="border-b border-white/5"><td className="py-2"><span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: shades[index % shades.length] }} />{row.method.replaceAll('_', ' ')}</td><td>{row.booking_count}</td><td>{formatMoney(row.amount)}</td><td>{(total ? row.amount * 100 / total : 0).toFixed(1)}%</td></tr>)}</tbody>
      </table>
    </div>
  </div>;
};

export const FinancialAnalytics: React.FC<Props> = ({ role, turfs, owners = [] }) => {
  const [period, setPeriod] = useState<ReportPeriod>('monthly');
  const today = getBDDateString();
  const [from, setFrom] = useState(monthStart(today));
  const [to, setTo] = useState(today);
  const [ownerId, setOwnerId] = useState('');
  const [turfId, setTurfId] = useState('');
  const [report, setReport] = useState<AnalyticsReport>(emptyReport);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState('');
  const [expenseForm, setExpenseForm] = useState({ amount: '', expenseDate: today, category: 'other', description: '', turfId: '' });
  const printRoot = useRef<HTMLDivElement>(null);
  const isPlatformExpenseScope = role === 'admin' && !ownerId && !turfId;
  const visibleTurfs = useMemo(() => turfs.filter((turf) => role === 'owner' || !ownerId || turf.ownerId === ownerId), [turfs, role, ownerId]);
  const apiBase = role === 'owner' ? '/api/owner' : '/api/admin';

  const refresh = async () => {
    setLoading(true);
    setError('');
    try {
      const currentToday = getBDDateString();
      const range = period === 'custom' ? { from, to, granularity: from.slice(0, 7) === to.slice(0, 7) ? 'daily' : 'monthly' } : nextPeriod(period, currentToday);
      if (!range.from || !range.to || range.from > range.to) throw new Error('Choose a valid date range.');
      const query = new URLSearchParams({ from: range.from, to: range.to, granularity: range.granularity });
      if (role === 'admin' && ownerId) query.set('ownerId', ownerId);
      if (turfId) query.set('turfId', turfId);
      const response = await apiFetch(`${apiBase}/financial-analytics?${query.toString()}`);
      const result = await response.json();
      if (!response.ok || !result?.success || !result?.data) throw new Error(result?.message || 'Unable to load analytics.');
      setReport({ ...emptyReport, ...result.data, expenses: Array.isArray(result.data.expenses) ? result.data.expenses : [] });
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load analytics.');
    } finally { setLoading(false); }
  };

  useEffect(() => { void refresh(); }, [role, period, from, to, ownerId, turfId]);

  const resetExpense = () => {
    setEditingExpenseId('');
    setExpenseForm({ amount: '', expenseDate: getBDDateString(), category: 'other', description: '', turfId: '' });
  };
  const saveExpense = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const response = await apiFetch(`${apiBase}/expenses${editingExpenseId ? `/${encodeURIComponent(editingExpenseId)}` : ''}`, {
        method: editingExpenseId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: Number(expenseForm.amount), expenseDate: expenseForm.expenseDate, category: expenseForm.category, description: expenseForm.description, turfId: expenseForm.turfId || null }),
      });
      const result = await response.json();
      if (!response.ok || !result?.success) throw new Error(result?.message || 'Unable to save expense.');
      resetExpense();
      await refresh();
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'Unable to save expense.'); }
    finally { setSaving(false); }
  };
  const deleteExpense = async (expenseId: string) => {
    if (!window.confirm('Delete this expense record?')) return;
    try {
      const response = await apiFetch(`${apiBase}/expenses/${encodeURIComponent(expenseId)}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok || !result?.success) throw new Error(result?.message || 'Unable to delete expense.');
      await refresh();
    } catch (deleteError) { setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete expense.'); }
  };
  const beginEdit = (expense: Expense) => {
    setEditingExpenseId(expense.id);
    setExpenseForm({ amount: String(expense.amount), expenseDate: expense.expense_date, category: expense.category, description: expense.description, turfId: expense.turf_id || '' });
  };
  const printReport = () => {
    const markup = printRoot.current?.innerHTML;
    if (!markup) return;
    const printWindow = window.open('', '_blank');
    if (!printWindow) { setError('Allow pop-ups to print or save this report as PDF.'); return; }
    printWindow.opener = null;
    const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[character] || character);
    const selectedOwner = owners.find((owner) => owner.id === ownerId)?.name;
    const selectedTurf = turfs.find((turf) => turf.id === turfId)?.name;
    const selectedFilters = [selectedOwner, selectedTurf].filter(Boolean).map(escapeHtml).join(' · ');
    printWindow.document.open();
    printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Financial analytics</title><style>
      @page{size:A4 landscape;margin:12mm}*{box-sizing:border-box}body{font:12px Arial,sans-serif;color:#14231a;margin:0}h1{font-size:22px;margin:0 0 5px}h2,h3{font-size:14px;color:#14231a}p{color:#58665d}.analytics-print-root{display:block}.analytics-print-root section{background:#fff!important;border:1px solid #ccd5ce!important;border-radius:8px;margin:12px 0;padding:12px;break-inside:avoid}.analytics-print-root section h3{color:#14231a}.analytics-print-root section p,.analytics-print-root section span,.analytics-print-root section td,.analytics-print-root section th{color:#26352c!important}.analytics-print-root section svg text{fill:#26352c!important}.analytics-print-root section svg line{stroke:#dbe2dc!important}.analytics-print-root .no-print{display:none!important}.analytics-print-root table{width:100%;border-collapse:collapse;font-size:10px}.analytics-print-root th,.analytics-print-root td{text-align:left;padding:5px;border-bottom:1px solid #dbe2dc}.analytics-print-root .bg-white\\/10{background:#dbe2dc!important}.analytics-print-root .bg-\\[\\#C8FF5E\\]{background:#537d00!important}.analytics-print-root .bg-sky-400{background:#1681ad!important}.analytics-print-root .text-white{color:#14231a!important}.analytics-print-root .text-white\\/70{color:#26352c!important}.analytics-print-root .border-white\\/5,.analytics-print-root .border-white\\/10{border-color:#dbe2dc!important}.analytics-print-root .text-\\[\\#C8FF5E\\]{color:#537d00!important}@media print{body{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
      </style></head><body><h1>TurfySlot Financial Analytics</h1><p>Report period: ${escapeHtml(from)} to ${escapeHtml(to)}${selectedFilters ? ` · ${selectedFilters}` : ''}</p><main class="analytics-print-root">${markup}</main><script>window.addEventListener('load',()=>setTimeout(()=>window.print(),200));</script></body></html>`);
    printWindow.document.close();
  };

  const maxTrend = Math.max(1, ...report.trends.map((row) => row.booking_count));
  const visibleTurfOptions = visibleTurfs;
  const ownerName = owners.find((owner) => owner.id === ownerId)?.name;
  const heading = role === 'owner' ? 'Owner Financial Analytics' : 'Platform Financial Analytics';
  const incomeLabel = role === 'admin' && !ownerId && !turfId ? 'Platform income' : 'Owner income';

  return <div ref={printRoot} className="space-y-5">
    <div className="flex flex-col gap-3 border-b border-white/10 pb-4 lg:flex-row lg:items-end lg:justify-between">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-black text-white"><BarChart3 className="h-5 w-5 text-[#C8FF5E]" />{heading}</h2>
        <p className="mt-1 text-xs text-white/55">Detailed booking income, recorded expenses, and payment activity.</p>
      </div>
      <button type="button" onClick={printReport} className="no-print inline-flex w-fit items-center gap-2 rounded-xl border border-white/15 bg-[#0A1E14] px-3 py-2 text-xs font-bold text-white hover:border-[#C8FF5E]">
        <Download className="h-4 w-4" />Print / Save PDF
      </button>
    </div>

    <div className="no-print grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
      <label className="text-[11px] text-white/60">Report period
        <select value={period} onChange={(event) => {
          const value = event.target.value as ReportPeriod;
          setPeriod(value);
          if (value !== 'custom') {
            const range = nextPeriod(value, getBDDateString());
            setFrom(range.from); setTo(range.to);
          }
        }} className="mt-1 w-full rounded-xl border border-white/10 bg-[#07130c] px-3 py-2.5 text-sm text-white">
          <option value="daily">Daily</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option><option value="custom">Custom date range</option>
        </select>
      </label>
      <label className="text-[11px] text-white/60">From
        <input type="date" disabled={period !== 'custom'} value={from} max={to} onChange={(event) => setFrom(event.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-[#07130c] px-3 py-2.5 text-sm text-white disabled:opacity-60" />
      </label>
      <label className="text-[11px] text-white/60">To
        <input type="date" disabled={period !== 'custom'} value={to} min={from} onChange={(event) => setTo(event.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-[#07130c] px-3 py-2.5 text-sm text-white disabled:opacity-60" />
      </label>
      {role === 'admin' ? <label className="text-[11px] text-white/60">Filter by owner
        <select value={ownerId} onChange={(event) => { setOwnerId(event.target.value); setTurfId(''); }} className="mt-1 w-full rounded-xl border border-white/10 bg-[#07130c] px-3 py-2.5 text-sm text-white">
          <option value="">All platform</option>{owners.map((owner) => <option key={owner.id} value={owner.id}>{owner.name}</option>)}
        </select>
      </label> : null}
      <label className="text-[11px] text-white/60">Turf
        <select value={turfId} onChange={(event) => setTurfId(event.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-[#07130c] px-3 py-2.5 text-sm text-white">
          <option value="">All {role === 'owner' ? 'my turfs' : 'turfs'}</option>{visibleTurfOptions.map((turf) => <option key={turf.id} value={turf.id}>{turf.name}</option>)}
        </select>
      </label>
      <p className="flex items-end gap-2 pb-2 text-[11px] text-white/45"><CalendarDays className="h-4 w-4" />{from} — {to}{ownerName ? ` · ${ownerName}` : ''}</p>
    </div>

    {error && <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-3 text-sm text-rose-200">{error}</div>}
    {loading && <div role="status" className="text-xs text-white/55">Loading analytics…</div>}

    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {[
        { label: incomeLabel, value: report.summary.income, color: 'text-[#C8FF5E]' },
        { label: 'Recorded expenses', value: report.summary.expenses, color: 'text-sky-300' },
        { label: 'Net after expenses', value: report.summary.net, color: report.summary.net >= 0 ? 'text-emerald-300' : 'text-rose-300' },
        { label: 'Bookings in period', value: report.summary.booking_count, color: 'text-white', count: true },
      ].map((card) => <div key={card.label} className="min-w-0 rounded-2xl border border-white/10 bg-[#0A1E14] p-3 sm:p-4">
        <div className="text-[9px] uppercase tracking-wide text-white/45 sm:text-[10px]">{card.label}</div>
        <div className={`mt-2 truncate text-base font-black sm:text-xl ${card.color}`}>{card.count ? card.value : formatMoney(card.value)}</div>
      </div>)}
    </div>

    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <ChartCard title="Income vs expenses" subtitle="Recorded booking income and manually entered expenses by period.">
        <IncomeExpenseChart rows={report.trends} />
      </ChartCard>
      <ChartCard title="Booking trends" subtitle="Booking volume by selected date bucket; cancellation/refund bookings are included.">
        {report.trends.length ? <div className="space-y-3">
          {report.trends.map((row) => <div key={row.period} className="flex items-center gap-2 text-[10px] sm:gap-3 sm:text-xs">
            <span className="w-20 shrink-0 truncate text-white/60">{shortPeriod(row.period)}</span>
            <span className="h-3 flex-1 overflow-hidden rounded-full bg-white/10"><span className="block h-full rounded-full bg-sky-400" style={{ width: `${Math.max(row.booking_count ? 2 : 0, row.booking_count / maxTrend * 100)}%` }} /></span>
            <span className="w-8 text-right font-semibold text-white">{row.booking_count}</span>
          </div>)}
          <div className="max-h-44 overflow-y-auto overflow-x-auto">
            <table className="w-full min-w-[300px] text-left text-[11px] text-white/70"><thead><tr className="border-b border-white/10 text-white/45"><th className="py-2">Period</th><th>Bookings</th><th>Income</th></tr></thead><tbody>{report.trends.map((row) => <tr key={`detail-${row.period}`} className="border-b border-white/5"><td className="py-2">{row.period}</td><td>{row.booking_count}</td><td>{formatMoney(row.income)}</td></tr>)}</tbody></table>
          </div>
        </div> : <p className="py-10 text-center text-xs text-white/45">No booking trend for this period.</p>}
      </ChartCard>
      <ChartCard title="Revenue by turf" subtitle="Based on saved owner-attributable earnings or platform revenue for the selected scope.">
        <BarChart rows={report.revenueByTurf.map((row) => ({ label: row.turf_name, value: Number(row.revenue), detail: `${row.booking_count} bookings` }))} currency emptyText="No revenue by turf for this period." />
      </ChartCard>
      <ChartCard title="Peak booking hours" subtitle="Bookings grouped by their local session start hour.">
        <BarChart rows={report.peakBookingHours.map((row) => ({ label: `${String(Number(row.hour) % 12 || 12).padStart(2, '0')}:00 ${Number(row.hour) >= 12 ? 'PM' : 'AM'}`, value: Number(row.booking_count), detail: 'bookings' }))} emptyText="No booking times for this period." />
      </ChartCard>
      <ChartCard title="Payment method breakdown" subtitle="Booking count and recorded amount by online gateway or manual payment method.">
        <PaymentBreakdown rows={report.paymentMethods} />
      </ChartCard>
    </div>

    <section className="rounded-2xl border border-white/10 bg-[#0A1E14] p-4 sm:p-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div><h3 className="text-sm font-bold text-white">Recorded expenses</h3><p className="mt-1 text-[11px] text-white/50">{role === 'owner' ? 'Add costs for your business or an individual turf.' : ownerId || turfId ? 'Owner expenses for the selected scope are view-only.' : 'Record platform operating costs; these are not inferred from payment fees.'}</p></div>
        {isPlatformExpenseScope && <span className="text-[10px] text-white/45">Platform-level</span>}
      </div>
      {(role === 'owner' || isPlatformExpenseScope) && <form onSubmit={saveExpense} className="no-print mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-6">
        <input required type="number" min="0.01" step="0.01" value={expenseForm.amount} onChange={(event) => setExpenseForm({ ...expenseForm, amount: event.target.value })} placeholder="Amount (৳)" aria-label="Expense amount" className="rounded-xl border border-white/10 bg-[#07130c] px-3 py-2 text-sm text-white" />
        <input required type="date" value={expenseForm.expenseDate} onChange={(event) => setExpenseForm({ ...expenseForm, expenseDate: event.target.value })} aria-label="Expense date" className="rounded-xl border border-white/10 bg-[#07130c] px-3 py-2 text-sm text-white" />
        <select value={expenseForm.category} onChange={(event) => setExpenseForm({ ...expenseForm, category: event.target.value })} aria-label="Expense category" className="rounded-xl border border-white/10 bg-[#07130c] px-3 py-2 text-sm capitalize text-white">{categories.map((category) => <option key={category} value={category}>{category}</option>)}</select>
        {role === 'owner' && <select value={expenseForm.turfId} onChange={(event) => setExpenseForm({ ...expenseForm, turfId: event.target.value })} aria-label="Expense turf" className="rounded-xl border border-white/10 bg-[#07130c] px-3 py-2 text-sm text-white"><option value="">Business-wide</option>{turfs.map((turf) => <option key={turf.id} value={turf.id}>{turf.name}</option>)}</select>}
        <input required maxLength={500} value={expenseForm.description} onChange={(event) => setExpenseForm({ ...expenseForm, description: event.target.value })} placeholder="Description" aria-label="Expense description" className="min-w-0 rounded-xl border border-white/10 bg-[#07130c] px-3 py-2 text-sm text-white sm:col-span-2" />
        <button disabled={saving} type="submit" className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#C8FF5E] px-3 py-2 text-xs font-bold text-[#0A1E14] disabled:opacity-50"><Plus className="h-4 w-4" />{saving ? 'Saving…' : editingExpenseId ? 'Update expense' : 'Add expense'}</button>
        {editingExpenseId && <button type="button" onClick={resetExpense} className="rounded-xl border border-white/15 px-3 py-2 text-xs text-white">Cancel edit</button>}
      </form>}
      <div className="mt-4 overflow-x-auto rounded-xl border border-white/10">
        <table className="w-full min-w-[620px] text-left text-[11px] text-white/75">
          <thead className="bg-white/[0.03] text-white/45"><tr><th className="p-3">Date</th><th className="p-3">Category</th><th className="p-3">Description</th><th className="p-3">Turf</th><th className="p-3 text-right">Amount</th>{(role === 'owner' || isPlatformExpenseScope) && <th className="no-print p-3">Actions</th>}</tr></thead>
          <tbody>{report.expenses.map((expense) => <tr key={expense.id} className="border-t border-white/5"><td className="p-3">{expense.expense_date}</td><td className="p-3 capitalize">{expense.category}</td><td className="max-w-64 truncate p-3" title={expense.description}>{expense.description}</td><td className="p-3">{turfs.find((turf) => turf.id === expense.turf_id)?.name || (expense.turf_id ? 'Turf' : 'Business / platform')}</td><td className="p-3 text-right">{formatMoney(Number(expense.amount))}</td>{(role === 'owner' || isPlatformExpenseScope) && <td className="no-print p-3"><div className="flex justify-end gap-2"><button type="button" onClick={() => beginEdit(expense)} className="text-[#C8FF5E] hover:underline">Edit</button><button type="button" onClick={() => void deleteExpense(expense.id)} aria-label="Delete expense" className="text-rose-300"><Trash2 className="h-4 w-4" /></button></div></td>}</tr>)}
          {!report.expenses.length && <tr><td colSpan={6} className="p-6 text-center text-white/40">No recorded expenses for this period.</td></tr>}</tbody>
        </table>
      </div>
    </section>
  </div>;
};
