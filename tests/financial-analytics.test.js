import test from 'node:test';
import assert from 'node:assert/strict';

process.env.DB_PROVIDER = 'mongodb';
process.env.MONGODB_CONN = 'mongodb://127.0.0.1:27017/turfyslot-test';
const { buildFinancialAnalytics, normalizeReportExpenseInput, normalizeReportIncomeInput } = await import('../database/provider.js');

const bookings = [
  {
    id: 'online-1', turf_id: 'turf-1', turf_name: 'North Field', booking_date: '2026-12-02',
    start_time: '18:00', status: 'confirmed', booking_source: 'online', payment_status: 'paid',
    net_owner_amount: 1000, commission_amount: 0, platform_fee_amount: 50, total_payable: 1075,
    payment_gateway: 'sslcommerz', payment_method: 'sslcommerz',
  },
  {
    id: 'manual-1', turf_id: 'turf-2', turf_name: 'South Field', booking_date: '2026-12-03',
    start_time: '20:00', status: 'completed', booking_source: 'manual_owner', payment_status: 'paid',
    manual_payment_status: 'partial', manual_payment_method: 'cash', payment_amount: 500,
    net_owner_amount: 800, commission_amount: 0, platform_fee_amount: 40, total_payable: 840,
  },
  {
    id: 'unpaid-1', turf_id: 'turf-1', turf_name: 'North Field', booking_date: '2026-12-03',
    start_time: '10:00', status: 'confirmed', booking_source: 'online', payment_status: 'pending',
    net_owner_amount: 900, commission_amount: 0, platform_fee_amount: 45, total_payable: 967.5,
    payment_gateway: 'uddoktapay',
  },
  {
    id: 'cancelled-1', turf_id: 'turf-1', turf_name: 'North Field', booking_date: '2026-12-03',
    start_time: '09:00', status: 'cancelled', booking_source: 'online', payment_status: 'paid',
    net_owner_amount: 0, commission_amount: 0, platform_fee_amount: 0,
  },
];
const expenses = [
  { expense_date: '2026-12-02', amount: '100.00' },
  { expense_date: '2026-12-03', amount: '50.00' },
];
const manualIncomes = [
  { income_date: '2026-12-02', amount: '300.00', category: 'rental' },
  { income_date: '2026-12-03', amount: '75.50', category: 'food_and_drink' },
];

test('aggregates owner income, expenses, trends and payment methods without counting unpaid bookings', () => {
  const report = buildFinancialAnalytics({ bookings, expenses, granularity: 'daily', platformReport: false });

  assert.deepEqual(report.summary, { booking_count: 4, income: 1800, manual_income: 0, expenses: 150, net: 1650, estimated_profit: 1650 });
  assert.equal(report.trends.length, 2);
  assert.equal(report.trends[1].booking_count, 3);
  assert.equal(report.revenueByTurf.find((turf) => turf.turf_id === 'turf-1').revenue, 1000);
  assert.deepEqual(report.peakBookingHours, [{ hour: '18', booking_count: 1 }, { hour: '20', booking_count: 1 }]);
  assert.deepEqual(report.paymentMethods.map((method) => [method.method, method.amount]), [['sslcommerz', 1075], ['cash', 500]]);
});

test('uses platform fees as global admin income and aggregates monthly periods', () => {
  const report = buildFinancialAnalytics({ bookings, expenses, granularity: 'monthly', platformReport: true });

  assert.equal(report.summary.income, 90);
  assert.equal(report.summary.manual_income, 0);
  assert.equal(report.summary.estimated_profit, -60);
  assert.equal(report.trends.length, 1);
  assert.equal(report.trends[0].period, '2026-12');
  assert.equal(report.trends[0].booking_count, 4);
});

test('keeps owner-recorded manual income separate and includes it only in estimated profit', () => {
  const report = buildFinancialAnalytics({ bookings, expenses, manualIncomes, granularity: 'daily', platformReport: false });
  assert.deepEqual(report.summary, {
    booking_count: 4, income: 1800, manual_income: 375.5, expenses: 150, net: 1650, estimated_profit: 2025.5,
  });
  assert.equal(report.trends[0].income, 1000);
  assert.equal(report.trends[0].manual_income, 300);
  assert.equal(report.trends[0].expenses, 100);
});

test('validates manually recorded expense inputs and rejects impossible dates', () => {
  assert.deepEqual(normalizeReportExpenseInput({
    amount: '125.50', expenseDate: '2026-12-07', category: 'maintenance', description: 'Fence repair',
  }), {
    amount: 125.5, expense_date: '2026-12-07', category: 'maintenance', description: 'Fence repair',
  });

  assert.equal(normalizeReportExpenseInput({
    amount: '1.15', expenseDate: '2026-12-07', category: 'other', description: 'Supplies',
  }).amount, 1.15);
  assert.throws(() => normalizeReportExpenseInput({
    amount: 0, expenseDate: '2026-12-07', category: 'other', description: 'Invalid',
  }), /greater than zero/);
  assert.throws(() => normalizeReportExpenseInput({
    amount: '1.001', expenseDate: '2026-12-07', category: 'other', description: 'Invalid precision',
  }), /two decimal places/);
  assert.throws(() => normalizeReportExpenseInput({
    amount: 1, expenseDate: '2026-02-30', category: 'other', description: 'Invalid date',
  }), /valid expense date/);
});

test('validates manually recorded income inputs and rejects invalid categories and dates', () => {
  assert.deepEqual(normalizeReportIncomeInput({
    amount: '125.50', incomeDate: '2026-12-07', category: 'rental', description: 'Pitch rental',
  }), {
    amount: 125.5, income_date: '2026-12-07', category: 'rental', description: 'Pitch rental',
  });
  assert.throws(() => normalizeReportIncomeInput({
    amount: '1.001', incomeDate: '2026-12-07', category: 'rental', description: 'Invalid precision',
  }), /two decimal places/);
  assert.throws(() => normalizeReportIncomeInput({
    amount: 1, incomeDate: '2026-02-30', category: 'rental', description: 'Invalid date',
  }), /valid income date/);
  assert.throws(() => normalizeReportIncomeInput({
    amount: 1, incomeDate: '2026-12-07', category: 'utilities', description: 'Invalid category',
  }), /valid income category/);
});
