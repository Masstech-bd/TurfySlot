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
type ManualIncome = {
  id: string;
  amount: number;
  income_date: string;
  category: string;
  description: string;
  turf_id?: string | null;
};
type Trend = { period: string; booking_count: number; income: number; manual_income: number; expenses: number };
type AnalyticsReport = {
  summary: { booking_count: number; income: number; manual_income: number; expenses: number; net: number; estimated_profit: number };
  trends: Trend[];
  revenueByTurf: Array<{ turf_id: string; turf_name: string; booking_count: number; revenue: number }>;
  peakBookingHours: Array<{ hour: string; booking_count: number }>;
  paymentMethods: Array<{ method: string; booking_count: number; amount: number }>;
  expenses: Expense[];
  manualIncomes: ManualIncome[];
};
type Props = {
  role: 'owner' | 'admin';
  turfs: Turf[];
  owners?: User[];
};

const categories = ['utilities', 'maintenance', 'staff', 'supplies', 'rent', 'marketing', 'other'];
const incomeCategories = ['rental', 'food_and_drink', 'equipment', 'other'];
const emptyReport: AnalyticsReport = {
  summary: { booking_count: 0, income: 0, manual_income: 0, expenses: 0, net: 0, estimated_profit: 0 },
  trends: [], revenueByTurf: [], peakBookingHours: [], paymentMethods: [], expenses: [], manualIncomes: [],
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
  <section className="analytics-chart-card min-w-0 rounded-2xl border border-white/10 bg-[#0A1E14] p-4 sm:p-5">
    <h3 className="text-sm font-bold text-white">{title}</h3>
    {subtitle && <p className="mt-1 text-[11px] text-white/55">{subtitle}</p>}
    <div className="mt-4">{children}</div>
  </section>
);

const IncomeExpenseChart: React.FC<{ rows: Trend[]; showManualIncome: boolean }> = ({ rows, showManualIncome }) => {
  if (!rows.length) return <p className="py-12 text-center text-xs text-white/45">No report data for this period.</p>;
  const width = 620;
  const height = 220;
  const padX = 34;
  const padY = 18;
  const maximum = Math.max(1, ...rows.flatMap((row) => showManualIncome ? [row.income, row.manual_income, row.expenses] : [row.income, row.expenses]));
  const x = (index: number) => padX + (rows.length === 1 ? (width - padX * 2) / 2 : index * (width - padX * 2) / (rows.length - 1));
  const y = (value: number) => height - padY - (value / maximum) * (height - padY * 2);
  const path = (key: 'income' | 'manual_income' | 'expenses') => rows.map((row, index) => `${index ? 'L' : 'M'} ${x(index)} ${y(row[key])}`).join(' ');
  const labelIndexes = new Set([0, Math.floor((rows.length - 1) / 2), rows.length - 1]);
  return <div>
    <div className="mb-3 flex flex-wrap gap-4 text-[10px] text-white/70">
      <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#C8FF5E]" />Booking income</span>
      {showManualIncome && <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-violet-400" />Manual income</span>}
      <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-sky-400" />Expenses</span>
    </div>
    <svg role="img" aria-label="Income and expenses over time" viewBox={`0 0 ${width} ${height + 28}`} className="analytics-chart-svg h-48 w-full overflow-visible">
      {[0, 0.5, 1].map((fraction) => <line key={fraction} x1={padX} x2={width - padX} y1={padY + fraction * (height - padY * 2)} y2={padY + fraction * (height - padY * 2)} stroke="rgba(255,255,255,.1)" />)}
      <path d={path('income')} fill="none" stroke="#C8FF5E" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      {showManualIncome && <path d={path('manual_income')} fill="none" stroke="#c084fc" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />}
      <path d={path('expenses')} fill="none" stroke="#38bdf8" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      {rows.map((row, index) => <g key={row.period}>
        <circle cx={x(index)} cy={y(row.income)} r="3.5" fill="#C8FF5E" />
        {showManualIncome && <circle cx={x(index)} cy={y(row.manual_income)} r="3.5" fill="#c084fc" />}
        <circle cx={x(index)} cy={y(row.expenses)} r="3.5" fill="#38bdf8" />
        {labelIndexes.has(index) && <text x={x(index)} y={height + 17} textAnchor="middle" fill="#aab7ae" fontSize="10">{shortPeriod(row.period)}</text>}
      </g>)}
    </svg>
    <div className="analytics-table-wrap mt-2 overflow-x-auto">
      <table className="analytics-detail-table w-full min-w-[400px] text-left text-[11px] text-white/70">
        <thead><tr className="border-b border-white/10 text-white/45"><th className="py-2">Period</th><th>Booking income</th>{showManualIncome && <th>Manual income</th>}<th>Expenses</th><th>Bookings</th></tr></thead>
        <tbody>{rows.map((row) => <tr key={row.period} className="border-b border-white/5"><td className="py-2">{row.period}</td><td>{formatMoney(row.income)}</td>{showManualIncome && <td>{formatMoney(row.manual_income)}</td>}<td>{formatMoney(row.expenses)}</td><td>{row.booking_count}</td></tr>)}</tbody>
      </table>
    </div>
  </div>;
};

const BarChart: React.FC<{ rows: Array<{ label: string; value: number; detail?: string }>; currency?: boolean; emptyText: string }> = ({ rows, currency = false, emptyText }) => {
  if (!rows.length) return <p className="py-10 text-center text-xs text-white/45">{emptyText}</p>;
  const maximum = Math.max(1, ...rows.map((row) => row.value));
  return <div className="analytics-bar-chart space-y-3">
    {rows.map((row) => <div key={row.label} className="analytics-bar-row grid grid-cols-[minmax(75px,1fr)_3fr_auto] items-center gap-2 text-[10px] sm:gap-3 sm:text-xs">
      <span className="analytics-bar-label truncate text-white/75" title={row.label}>{row.label}</span>
      <span className="analytics-bar-track h-2.5 overflow-hidden rounded-full bg-white/10"><span className="analytics-bar-fill block h-full rounded-full bg-[#C8FF5E]" style={{ width: `${Math.max(row.value > 0 ? 2 : 0, row.value / maximum * 100)}%` }} /></span>
      <span className="analytics-bar-value min-w-12 text-right font-semibold text-white">{currency ? formatMoney(row.value) : row.value}{row.detail ? <small className="block text-white/40">{row.detail}</small> : null}</span>
    </div>)}
    <div className="analytics-table-wrap max-h-44 overflow-y-auto overflow-x-auto pt-2">
      <table className="analytics-detail-table w-full min-w-[320px] text-left text-[11px] text-white/70">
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
  return <div className="analytics-payment-breakdown space-y-3">
    <div role="img" aria-label="Payment method amounts as a proportional stacked bar" className="analytics-payment-stack flex h-4 overflow-hidden rounded-full bg-white/10">
      {rows.map((row, index) => <span key={row.method} style={{ width: `${total ? row.amount * 100 / total : 0}%`, backgroundColor: shades[index % shades.length] }} />)}
    </div>
    <div className="analytics-table-wrap max-h-56 overflow-y-auto overflow-x-auto">
      <table className="analytics-detail-table w-full min-w-[360px] text-left text-[11px] text-white/70">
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
  const [todaySummary, setTodaySummary] = useState(emptyReport.summary);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState('');
  const [expenseForm, setExpenseForm] = useState({ amount: '', expenseDate: today, category: 'other', description: '', turfId: '' });
  const [editingIncomeId, setEditingIncomeId] = useState('');
  const [incomeForm, setIncomeForm] = useState({ amount: '', incomeDate: today, category: 'rental', description: '', turfId: '' });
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
      const currentReportRequest = apiFetch(`${apiBase}/financial-analytics?${query.toString()}`);
      const needsSeparateTodaySummary = role === 'owner' && (range.from !== currentToday || range.to !== currentToday);
      const todayQuery = new URLSearchParams({ from: currentToday, to: currentToday, granularity: 'daily' });
      if (turfId) todayQuery.set('turfId', turfId);
      const [response, todayResponse] = await Promise.all([
        currentReportRequest,
        needsSeparateTodaySummary ? apiFetch(`${apiBase}/financial-analytics?${todayQuery.toString()}`) : currentReportRequest,
      ]);
      const result = await response.json();
      const todayResult = todayResponse === response ? result : await todayResponse.json();
      if (!response.ok || !result?.success || !result?.data) throw new Error(result?.message || 'Unable to load analytics.');
      if (!todayResponse.ok || !todayResult?.success || !todayResult?.data) throw new Error(todayResult?.message || 'Unable to load today’s analytics.');
      setReport({
        ...emptyReport,
        ...result.data,
        summary: { ...emptyReport.summary, ...result.data.summary },
        expenses: Array.isArray(result.data.expenses) ? result.data.expenses : [],
        manualIncomes: Array.isArray(result.data.manualIncomes) ? result.data.manualIncomes : [],
      });
      setTodaySummary(todayResult.data.summary || emptyReport.summary);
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
  const resetIncome = () => {
    setEditingIncomeId('');
    setIncomeForm({ amount: '', incomeDate: getBDDateString(), category: 'rental', description: '', turfId: '' });
  };
  const saveIncome = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const response = await apiFetch(`/api/owner/manual-incomes${editingIncomeId ? `/${encodeURIComponent(editingIncomeId)}` : ''}`, {
        method: editingIncomeId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: Number(incomeForm.amount), incomeDate: incomeForm.incomeDate, category: incomeForm.category,
          description: incomeForm.description, turfId: incomeForm.turfId || null,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result?.success) throw new Error(result?.message || 'Unable to save manual income.');
      resetIncome();
      await refresh();
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'Unable to save manual income.'); }
    finally { setSaving(false); }
  };
  const deleteIncome = async (incomeId: string) => {
    if (!window.confirm('Delete this manual income record?')) return;
    try {
      const response = await apiFetch(`/api/owner/manual-incomes/${encodeURIComponent(incomeId)}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok || !result?.success) throw new Error(result?.message || 'Unable to delete manual income.');
      await refresh();
    } catch (deleteError) { setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete manual income.'); }
  };
  const beginEditIncome = (income: ManualIncome) => {
    setEditingIncomeId(income.id);
    setIncomeForm({ amount: String(income.amount), incomeDate: income.income_date, category: income.category, description: income.description, turfId: income.turf_id || '' });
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
    const reportScope = selectedTurf || selectedOwner || (role === 'owner' ? 'All owned turfs' : 'Platform-wide');
    const generatedAt = new Intl.DateTimeFormat('en-BD', {
      dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dhaka',
    }).format(new Date());
    printWindow.document.open();
    printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Financial analytics · TurfySlot</title><style>
      @page{size:A4 landscape;margin:12mm}
      *{box-sizing:border-box}
      body{margin:0;background:#f2f5f2;color:#18251d;font:12px/1.45 Inter,Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      .report-page{max-width:1320px;margin:0 auto;padding:24px}
      .report-masthead{display:flex;align-items:center;justify-content:space-between;gap:18px;padding:0 0 14px;border-bottom:1px solid #dbe3dc}
      .brand{display:flex;align-items:center;gap:10px;color:#183122;font-size:16px;font-weight:800;letter-spacing:-.03em}
      .brand-mark{display:grid;width:34px;height:34px;place-items:center;border-radius:11px;background:#173c28;color:#d8ff83;font-size:13px;letter-spacing:0}
      .masthead-label,.eyebrow{color:#60816a;font-size:9px;font-weight:800;letter-spacing:.16em;text-transform:uppercase}
      .generated-at{color:#718078;font-size:10px;text-align:right}
      .report-intro{display:flex;align-items:flex-end;justify-content:space-between;gap:20px;padding:20px 0 16px}
      .report-intro h1{margin:4px 0 5px;color:#183122;font-size:28px;line-height:1.1;letter-spacing:-.04em}
      .report-intro p{margin:0;color:#6a776f;font-size:11px}
      .report-scope{flex:none;padding:8px 12px;border:1px solid #dbe5d8;border-radius:999px;background:#f8fbf6;color:#35503c;font-size:10px;font-weight:700}
      .report-meta{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:16px}
      .meta-item{padding:9px 12px;border:1px solid #e1e7e1;border-radius:10px;background:#fff}
      .meta-label{display:block;margin-bottom:3px;color:#839087;font-size:8px;font-weight:800;letter-spacing:.12em;text-transform:uppercase}
      .meta-value{color:#25382b;font-size:10px;font-weight:700}
      .analytics-print-root{display:flex;flex-direction:column;gap:12px}
      .analytics-screen-header,.analytics-print-root .no-print{display:none!important}
      .analytics-summary-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
      .analytics-summary-card{min-width:0;padding:13px 15px;border:1px solid #e0e7e0;border-top:3px solid #759b42;border-radius:11px;background:#fff}
      .analytics-summary-label{color:#748177;font-size:8px;font-weight:800;letter-spacing:.1em;text-transform:uppercase}
      .analytics-summary-value{margin-top:5px;color:#1c3928;font-size:20px;font-weight:800;letter-spacing:-.03em}
      .analytics-chart-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
      .analytics-print-root section{min-width:0;margin:0;padding:14px;border:1px solid #e0e7e0;border-radius:12px;background:#fff!important;break-inside:avoid}
      .analytics-chart-card h3,.analytics-expenses-card h3,.analytics-income-card h3{margin:0;color:#1b3525;font-size:12px;font-weight:800}
      .analytics-chart-card p,.analytics-expenses-card p,.analytics-income-card p{margin:4px 0 0;color:#718078;font-size:9px}
      .analytics-chart-card>div{margin-top:10px}
      .analytics-chart-svg{display:block;width:100%;height:auto;max-height:220px;overflow:visible}
      .analytics-chart-svg text{fill:#69786f!important;font-family:Arial,sans-serif}
      .analytics-chart-svg line{stroke:#e2e8e2!important}
      .analytics-table-wrap{max-height:none!important;margin-top:8px;overflow:visible!important}
      .analytics-detail-table{width:100%;min-width:0!important;border-collapse:collapse;color:#33443a;font-size:9px}
      .analytics-detail-table th{padding:7px 6px;border-bottom:1px solid #dce5dc;background:#f5f8f4;color:#657369;font-size:8px;font-weight:800;text-transform:uppercase}
      .analytics-detail-table td{padding:7px 6px;border-bottom:1px solid #edf1ed;color:#35443a}
      .analytics-detail-table tbody tr:nth-child(even){background:#fafcf9}
      .analytics-bar-chart{display:flex;flex-direction:column;gap:8px}
      .analytics-bar-row{display:grid;grid-template-columns:minmax(90px,1fr) 2fr auto;align-items:center;gap:9px;color:#425147;font-size:9px}
      .analytics-bar-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#526158}
      .analytics-bar-track{height:8px;overflow:hidden;border-radius:99px;background:#edf2eb}
      .analytics-bar-fill{height:100%;border-radius:99px;background:#8fb84e}
      .analytics-bar-value{min-width:52px;color:#24392b;text-align:right;font-size:9px;font-weight:800}
      .analytics-bar-value small{display:block;color:#839087;font-size:8px;font-weight:500}
      .analytics-payment-stack{display:flex;height:12px;overflow:hidden;border-radius:99px;background:#edf2eb}
      .analytics-payment-breakdown td:first-child{text-transform:capitalize}
      .analytics-expenses-card{margin-top:0!important}
      .analytics-expenses-card>div:last-child{margin-top:10px;border-color:#e0e7e0!important;border-radius:10px}
      .analytics-expenses-card .analytics-detail-table{font-size:9px}
      .analytics-expenses-card td:nth-child(3){max-width:340px;white-space:normal;overflow-wrap:anywhere}
      .analytics-print-root .text-white,.analytics-print-root .text-white\\/70,.analytics-print-root .text-white\\/75{color:#35443a!important}
      .analytics-print-root .text-white\\/45,.analytics-print-root .text-white\\/50,.analytics-print-root .text-white\\/55,.analytics-print-root .text-white\\/60{color:#718078!important}
      .analytics-print-root .text-\\[\\#C8FF5E\\]{color:#527d31!important}
      .analytics-print-root .bg-\\[\\#C8FF5E\\]{background:#8fb84e!important}
      .analytics-print-root .bg-sky-400{background:#54a9c5!important}
      .analytics-print-root .border-white\\/5,.analytics-print-root .border-white\\/10{border-color:#e2e8e2!important}
      .analytics-print-root .bg-white\\/10{background:#edf2eb!important}
      .report-footer{display:flex;justify-content:space-between;margin-top:14px;padding-top:9px;border-top:1px solid #dbe3dc;color:#819087;font-size:8px}
      @media print{body{background:#fff}.report-page{max-width:none;padding:0}.analytics-print-root{gap:9px}.analytics-print-root section{break-inside:avoid}.report-footer{position:static}}
      @media screen and (max-width:800px){.report-page{padding:16px}.report-intro{align-items:flex-start;flex-direction:column}.report-meta{grid-template-columns:1fr}.analytics-summary-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.analytics-chart-grid{grid-template-columns:1fr}}
      </style></head><body><main class="report-page">
      <div class="report-masthead"><div class="brand"><span class="brand-mark">TS</span><span>TurfySlot</span><span class="masthead-label">Business insights</span></div><div class="generated-at">Prepared ${escapeHtml(generatedAt)}</div></div>
      <header class="report-intro"><div><div class="eyebrow">Financial analytics report</div><h1>Financial performance</h1><p>Booking income, operating costs and payment activity for the selected period.</p></div><span class="report-scope">${escapeHtml(reportScope)}</span></header>
      <div class="report-meta"><div class="meta-item"><span class="meta-label">Report period</span><span class="meta-value">${escapeHtml(from)} — ${escapeHtml(to)}</span></div><div class="meta-item"><span class="meta-label">Income basis</span><span class="meta-value">${escapeHtml(incomeLabel)}</span></div><div class="meta-item"><span class="meta-label">Filters</span><span class="meta-value">${selectedFilters || 'No additional filters'}</span></div></div>
      <section class="analytics-print-root">${markup}</section>
      <footer class="report-footer"><span>TurfySlot · Financial analytics</span><span>Amounts shown in BDT · Generated ${escapeHtml(generatedAt)}</span></footer>
      </main><script>window.addEventListener('load',()=>setTimeout(()=>window.print(),250));</script></body></html>`);
    printWindow.document.close();
  };

  const maxTrend = Math.max(1, ...report.trends.map((row) => row.booking_count));
  const visibleTurfOptions = visibleTurfs;
  const ownerName = owners.find((owner) => owner.id === ownerId)?.name;
  const heading = role === 'owner' ? 'Owner Financial Analytics' : 'Platform Financial Analytics';
  const isPlatformReport = role === 'admin' && !ownerId && !turfId;
  const isOwnerReport = role === 'owner' || !isPlatformReport;
  const incomeLabel = isPlatformReport ? 'Platform income' : 'Owner booking earnings';
  const statementIncome = report.summary.income + (isOwnerReport ? report.summary.manual_income : 0);

  return <div ref={printRoot} className="analytics-print-root space-y-5">
    <div className="analytics-screen-header flex flex-col gap-3 border-b border-white/10 pb-4 lg:flex-row lg:items-end lg:justify-between">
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

    {error && <div role="alert" className="no-print rounded-xl border border-rose-500/30 bg-rose-950/30 p-3 text-sm text-rose-200">{error}</div>}
    {loading && <div role="status" className="no-print text-xs text-white/55">Loading analytics…</div>}

    <div className="analytics-summary-grid grid grid-cols-2 gap-3 xl:grid-cols-3">
      {[
        { label: role === 'owner' ? 'Booking income' : incomeLabel, value: report.summary.income, color: 'text-[#C8FF5E]' },
        ...(isOwnerReport ? [{ label: 'Manual income', value: report.summary.manual_income, color: 'text-violet-300' }] : []),
        { label: 'Recorded expenses', value: report.summary.expenses, color: 'text-sky-300' },
        { label: 'Net after expenses', value: report.summary.net, color: report.summary.net >= 0 ? 'text-emerald-300' : 'text-rose-300' },
        { label: 'Estimated profit', value: report.summary.estimated_profit, color: report.summary.estimated_profit >= 0 ? 'text-emerald-300' : 'text-rose-300' },
        { label: 'Bookings in period', value: report.summary.booking_count, color: 'text-white', count: true },
      ].map((card) => <div key={card.label} className="analytics-summary-card min-w-0 rounded-2xl border border-white/10 bg-[#0A1E14] p-3 sm:p-4">
        <div className="analytics-summary-label text-[9px] uppercase tracking-wide text-white/45 sm:text-[10px]">{card.label}</div>
        <div className={`analytics-summary-value mt-2 truncate text-base font-black sm:text-xl ${card.color}`}>{card.count ? card.value : formatMoney(card.value)}</div>
      </div>)}
    </div>

    <section aria-labelledby="profit-loss-heading" className="analytics-pnl-card rounded-2xl border border-white/10 bg-[#0A1E14] p-4 sm:p-5">
      <div>
        <h3 id="profit-loss-heading" className="text-sm font-bold text-white">Profit and Loss Statement</h3>
        <p className="mt-1 text-[11px] text-white/50">{from} — {to} · Estimated profit is based only on recorded expenses.</p>
      </div>
      <div className="analytics-table-wrap mt-3 overflow-x-auto rounded-xl border border-white/10">
        <table className="analytics-detail-table w-full min-w-[320px] text-left text-xs text-white/75">
          <tbody>
            <tr className="border-b border-white/5"><th scope="row" className="p-3 font-medium">{incomeLabel}</th><td className="p-3 text-right">{formatMoney(report.summary.income)}</td></tr>
            {isOwnerReport && <tr className="border-b border-white/5"><th scope="row" className="p-3 font-medium">Manual income</th><td className="p-3 text-right">{formatMoney(report.summary.manual_income)}</td></tr>}
            <tr className="border-b border-white/10 font-semibold"><th scope="row" className="p-3">Total income</th><td className="p-3 text-right">{formatMoney(statementIncome)}</td></tr>
            <tr className="border-b border-white/10"><th scope="row" className="p-3 font-medium">Recorded operating expenses</th><td className="p-3 text-right">{formatMoney(report.summary.expenses)}</td></tr>
            <tr className="font-black"><th scope="row" className="p-3">Estimated profit</th><td className={`p-3 text-right ${report.summary.estimated_profit >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>{formatMoney(report.summary.estimated_profit)}</td></tr>
          </tbody>
        </table>
      </div>
      {role === 'admin' && isOwnerReport && <p className="mt-2 text-[10px] text-white/45">Owner earnings and manual income are shown only for this filtered report; they are not added to platform-wide revenue.</p>}
    </section>

    {role === 'owner' && <section aria-labelledby="today-analytics-heading" className="space-y-3">
      <div>
        <h3 id="today-analytics-heading" className="text-sm font-bold text-white">Today at a glance</h3>
        <p className="mt-1 text-[11px] text-white/50">{today} · Estimated profit uses recorded expenses only.</p>
      </div>
      <div className="analytics-summary-grid grid grid-cols-2 gap-3 xl:grid-cols-5">
        {[
          { label: 'Bookings today', value: todaySummary.booking_count, color: 'text-white', count: true },
          { label: 'Owner earnings today', value: todaySummary.income, color: 'text-[#C8FF5E]' },
          { label: 'Manual income today', value: todaySummary.manual_income, color: 'text-violet-300' },
          { label: 'Recorded expenses today', value: todaySummary.expenses, color: 'text-sky-300' },
          { label: 'Estimated profit today', value: todaySummary.estimated_profit, color: todaySummary.estimated_profit >= 0 ? 'text-emerald-300' : 'text-rose-300' },
        ].map((card) => <div key={card.label} className="analytics-summary-card min-w-0 rounded-2xl border border-white/10 bg-[#0A1E14] p-3 sm:p-4">
          <div className="analytics-summary-label text-[9px] uppercase tracking-wide text-white/45 sm:text-[10px]">{card.label}</div>
          <div className={`analytics-summary-value mt-2 truncate text-base font-black sm:text-xl ${card.color}`}>{card.count ? card.value : formatMoney(card.value)}</div>
        </div>)}
      </div>
    </section>}

    <div className="analytics-chart-grid grid grid-cols-1 gap-4 xl:grid-cols-2">
      <ChartCard title="Income vs expenses" subtitle={isOwnerReport ? 'Booking income, manual income, and recorded expenses by period.' : 'Recorded platform income and manually entered expenses by period.'}>
        <IncomeExpenseChart rows={report.trends} showManualIncome={isOwnerReport} />
      </ChartCard>
      <ChartCard title="Booking trends" subtitle="Booking volume by selected date bucket; cancellation/refund bookings are included.">
        {report.trends.length ? <div className="space-y-3">
          {report.trends.map((row) => <div key={row.period} className="flex items-center gap-2 text-[10px] sm:gap-3 sm:text-xs">
            <span className="w-20 shrink-0 truncate text-white/60">{shortPeriod(row.period)}</span>
            <span className="h-3 flex-1 overflow-hidden rounded-full bg-white/10"><span className="block h-full rounded-full bg-sky-400" style={{ width: `${Math.max(row.booking_count ? 2 : 0, row.booking_count / maxTrend * 100)}%` }} /></span>
            <span className="w-8 text-right font-semibold text-white">{row.booking_count}</span>
          </div>)}
          <div className="analytics-table-wrap max-h-44 overflow-y-auto overflow-x-auto">
            <table className="analytics-detail-table w-full min-w-[300px] text-left text-[11px] text-white/70"><thead><tr className="border-b border-white/10 text-white/45"><th className="py-2">Period</th><th>Bookings</th><th>Income</th></tr></thead><tbody>{report.trends.map((row) => <tr key={`detail-${row.period}`} className="border-b border-white/5"><td className="py-2">{row.period}</td><td>{row.booking_count}</td><td>{formatMoney(row.income)}</td></tr>)}</tbody></table>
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

    {role === 'owner' && <section className="analytics-income-card rounded-2xl border border-white/10 bg-[#0A1E14] p-4 sm:p-5">
      <div>
        <h3 className="text-sm font-bold text-white">Manual income</h3>
        <p className="mt-1 text-[11px] text-white/50">Record non-booking income. These entries are separate from booking earnings and do not affect your wallet.</p>
      </div>
      <form onSubmit={saveIncome} className="no-print mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-6">
        <input required type="number" min="0.01" step="0.01" value={incomeForm.amount} onChange={(event) => setIncomeForm({ ...incomeForm, amount: event.target.value })} placeholder="Amount (৳)" aria-label="Manual income amount" className="rounded-xl border border-white/10 bg-[#07130c] px-3 py-2 text-sm text-white" />
        <input required type="date" value={incomeForm.incomeDate} onChange={(event) => setIncomeForm({ ...incomeForm, incomeDate: event.target.value })} aria-label="Manual income date" className="rounded-xl border border-white/10 bg-[#07130c] px-3 py-2 text-sm text-white" />
        <select value={incomeForm.category} onChange={(event) => setIncomeForm({ ...incomeForm, category: event.target.value })} aria-label="Manual income category" className="rounded-xl border border-white/10 bg-[#07130c] px-3 py-2 text-sm capitalize text-white">{incomeCategories.map((category) => <option key={category} value={category}>{category.replaceAll('_', ' & ')}</option>)}</select>
        <select value={incomeForm.turfId} onChange={(event) => setIncomeForm({ ...incomeForm, turfId: event.target.value })} aria-label="Manual income turf" className="rounded-xl border border-white/10 bg-[#07130c] px-3 py-2 text-sm text-white"><option value="">Business-wide</option>{turfs.map((turf) => <option key={turf.id} value={turf.id}>{turf.name}</option>)}</select>
        <input required maxLength={500} value={incomeForm.description} onChange={(event) => setIncomeForm({ ...incomeForm, description: event.target.value })} placeholder="Description" aria-label="Manual income description" className="min-w-0 rounded-xl border border-white/10 bg-[#07130c] px-3 py-2 text-sm text-white sm:col-span-2" />
        <button disabled={saving} type="submit" className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#C8FF5E] px-3 py-2 text-xs font-bold text-[#0A1E14] disabled:opacity-50"><Plus className="h-4 w-4" />{saving ? 'Saving…' : editingIncomeId ? 'Update income' : 'Add income'}</button>
        {editingIncomeId && <button type="button" onClick={resetIncome} className="rounded-xl border border-white/15 px-3 py-2 text-xs text-white">Cancel edit</button>}
      </form>
      <div className="analytics-table-wrap mt-4 overflow-x-auto rounded-xl border border-white/10">
        <table className="analytics-detail-table w-full min-w-[620px] text-left text-[11px] text-white/75">
          <thead className="bg-white/[0.03] text-white/45"><tr><th className="p-3">Date</th><th className="p-3">Category</th><th className="p-3">Description</th><th className="p-3">Turf</th><th className="p-3 text-right">Amount</th><th className="no-print p-3">Actions</th></tr></thead>
          <tbody>{report.manualIncomes.map((item) => <tr key={item.id} className="border-t border-white/5"><td className="p-3">{item.income_date}</td><td className="p-3 capitalize">{item.category.replaceAll('_', ' & ')}</td><td className="max-w-64 truncate p-3" title={item.description}>{item.description}</td><td className="p-3">{turfs.find((turf) => turf.id === item.turf_id)?.name || (item.turf_id ? 'Turf' : 'Business-wide')}</td><td className="p-3 text-right">{formatMoney(Number(item.amount))}</td><td className="no-print p-3"><div className="flex justify-end gap-2"><button type="button" onClick={() => beginEditIncome(item)} className="text-[#C8FF5E] hover:underline">Edit</button><button type="button" onClick={() => void deleteIncome(item.id)} aria-label="Delete manual income" className="text-rose-300"><Trash2 className="h-4 w-4" /></button></div></td></tr>)}
            {!report.manualIncomes.length && <tr><td colSpan={6} className="p-6 text-center text-white/40">No manual income records for this period.</td></tr>}</tbody>
        </table>
      </div>
    </section>}

    <section className="analytics-expenses-card rounded-2xl border border-white/10 bg-[#0A1E14] p-4 sm:p-5">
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
      <div className="analytics-table-wrap mt-4 overflow-x-auto rounded-xl border border-white/10">
        <table className="analytics-detail-table w-full min-w-[620px] text-left text-[11px] text-white/75">
          <thead className="bg-white/[0.03] text-white/45"><tr><th className="p-3">Date</th><th className="p-3">Category</th><th className="p-3">Description</th><th className="p-3">Turf</th><th className="p-3 text-right">Amount</th>{(role === 'owner' || isPlatformExpenseScope) && <th className="no-print p-3">Actions</th>}</tr></thead>
          <tbody>{report.expenses.map((expense) => <tr key={expense.id} className="border-t border-white/5"><td className="p-3">{expense.expense_date}</td><td className="p-3 capitalize">{expense.category}</td><td className="max-w-64 truncate p-3" title={expense.description}>{expense.description}</td><td className="p-3">{turfs.find((turf) => turf.id === expense.turf_id)?.name || (expense.turf_id ? 'Turf' : 'Business / platform')}</td><td className="p-3 text-right">{formatMoney(Number(expense.amount))}</td>{(role === 'owner' || isPlatformExpenseScope) && <td className="no-print p-3"><div className="flex justify-end gap-2"><button type="button" onClick={() => beginEdit(expense)} className="text-[#C8FF5E] hover:underline">Edit</button><button type="button" onClick={() => void deleteExpense(expense.id)} aria-label="Delete expense" className="text-rose-300"><Trash2 className="h-4 w-4" /></button></div></td>}</tr>)}
          {!report.expenses.length && <tr><td colSpan={6} className="p-6 text-center text-white/40">No recorded expenses for this period.</td></tr>}</tbody>
        </table>
      </div>
    </section>
  </div>;
};
