import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAddonSnapshots,
  calculateAddonTotal,
  getAvailableAddonStock,
  normalizeAddonSelections,
} from '../database/addons.js';
import { calculateBookingAmounts, calculateCancellationRefund } from '../database/pricing.js';

test('selected add-ons are validated, snapshotted from the catalog, and totaled', () => {
  const addonA = '00000000-0000-4000-8000-000000000001';
  const addonB = '00000000-0000-4000-8000-000000000002';
  const selections = normalizeAddonSelections([
    { addonId: addonB, quantity: 2 },
    { addonId: addonA, quantity: 1 },
  ]);
  const snapshots = buildAddonSnapshots({
    selections,
    catalog: [
      { id: addonA, name: 'Ball rental', price: '125.00', stock_quantity: 3, is_active: true },
      { id: addonB, name: 'Bibs', price: 50, stock_quantity: null, is_active: true },
    ],
  });

  assert.deepEqual(snapshots.map(({ addon_id, addon_name_snapshot, addon_price_snapshot, quantity, total_price }) => ({
    addon_id, addon_name_snapshot, addon_price_snapshot, quantity, total_price,
  })), [
    { addon_id: addonA, addon_name_snapshot: 'Ball rental', addon_price_snapshot: 125, quantity: 1, total_price: 125 },
    { addon_id: addonB, addon_name_snapshot: 'Bibs', addon_price_snapshot: 50, quantity: 2, total_price: 100 },
  ]);
  assert.equal(calculateAddonTotal(snapshots), 225);
});

test('add-on selection rejects invalid quantities, duplicates, inactive and unavailable items', () => {
  const ball = '00000000-0000-4000-8000-000000000001';
  assert.throws(() => normalizeAddonSelections([{ addonId: ball, quantity: 0 }]), /positive whole-number quantity/);
  assert.throws(() => normalizeAddonSelections([
    { addonId: ball, quantity: 1 }, { addonId: ball, quantity: 2 },
  ]), /more than once/);
  assert.throws(() => buildAddonSnapshots({
    selections: [{ addonId: ball, quantity: 1 }],
    catalog: [{ id: ball, name: 'Ball', price: 20, is_active: false }],
  }), /unavailable/);
  assert.throws(() => buildAddonSnapshots({
    selections: [{ addonId: ball, quantity: 2 }],
    catalog: [{ id: ball, name: 'Ball', price: 20, stock_quantity: 3, is_active: true }],
    reservedQuantities: new Map([[ball, 2]]),
  }), /Not enough stock/);
});

test('public stock availability preserves unlimited stock and clamps exhausted stock to zero', () => {
  assert.equal(getAvailableAddonStock(null, 50), null);
  assert.equal(getAvailableAddonStock(4, 2), 2);
  assert.equal(getAvailableAddonStock(4, 5), 0);
});

test('combined booking prices apply platform and gateway fees to turf plus add-ons', () => {
  assert.deepEqual(calculateBookingAmounts({
    baseAmount: 1000, addonTotal: 250, platformRate: 5, gatewayRate: 2.5,
  }), {
    commissionAmount: 0,
    platformFeeAmount: 62.5,
    gatewayFeeAmount: 31.25,
    netOwnerAmount: 1250,
    totalPayable: 1343.75,
  });
  assert.deepEqual(
    calculateBookingAmounts({ baseAmount: 1000, platformRate: 5, gatewayRate: 2.5 }),
    calculateBookingAmounts({ baseAmount: 1000, addonTotal: 0, platformRate: 5, gatewayRate: 2.5 }),
  );
});

test('cancellation refunds include the add-on subtotal and retain existing fee rules', () => {
  assert.deepEqual(calculateCancellationRefund({
    baseAmount: 1000, addonTotal: 250, platformFeeAmount: 62.5,
    gatewayFeeAmount: 31.25, totalPayable: 1343.75, refundPercentage: 50,
  }), { refundAmount: 625, turfPriceRefunded: 625 });
  assert.deepEqual(calculateCancellationRefund({
    baseAmount: 1000, addonTotal: 250, platformFeeAmount: 62.5,
    gatewayFeeAmount: 31.25, totalPayable: 1343.75, refundPercentage: 50, isManual: true,
  }), { refundAmount: 593.75, turfPriceRefunded: 625 });
});
