import test from 'node:test';
import assert from 'node:assert/strict';
import { createMaintenanceModeMiddleware, isMaintenanceExemptRequest } from '../maintenanceMode.js';

const response = () => ({
  statusCode: 200,
  body: null,
  status(code) { this.statusCode = code; return this; },
  json(body) { this.body = body; return this; },
});

test('maintenance mode blocks application writes but leaves reads, admin, auth sessions, and verified callbacks available', async () => {
  const blockedResponse = response();
  let nextCalled = false;
  const middleware = createMaintenanceModeMiddleware({ readEnabled: async () => true });
  await middleware({ method: 'POST', path: '/api/player/bookings' }, blockedResponse, () => { nextCalled = true; });
  assert.equal(blockedResponse.statusCode, 503);
  assert.equal(blockedResponse.body.code, 'MAINTENANCE_MODE');
  assert.equal(nextCalled, false);

  for (const request of [
    { method: 'GET', path: '/api/turfs' },
    { method: 'POST', path: '/api/admin/settings/maintenance_mode_enabled' },
    { method: 'POST', path: '/api/auth/login' },
    { method: 'POST', path: '/api/payments/sslcommerz/ipn' },
    { method: 'GET', path: '/api/payments/surjopay/success' },
    { method: 'POST', path: '/api/payments/uddoktapay/verify' },
  ]) {
    assert.equal(isMaintenanceExemptRequest(request), true, `${request.method} ${request.path} should remain available`);
  }
  assert.equal(isMaintenanceExemptRequest({ method: 'POST', path: '/api/payments/sslcommerz/init' }), false);
});

test('maintenance guard fails closed when it cannot read the configured mode', async () => {
  const result = response();
  let nextCalled = false;
  const middleware = createMaintenanceModeMiddleware({ readEnabled: async () => { throw new Error('database unavailable'); } });
  await middleware({ method: 'POST', path: '/api/owner/bookings/manual' }, result, () => { nextCalled = true; });
  assert.equal(result.statusCode, 503);
  assert.equal(result.body.code, 'MAINTENANCE_CHECK_UNAVAILABLE');
  assert.equal(nextCalled, false);
});

test('maintenance guard passes writes when the mode is off', async () => {
  const result = response();
  let nextCalled = false;
  const middleware = createMaintenanceModeMiddleware({ readEnabled: async () => false });
  await middleware({ method: 'POST', path: '/api/player/bookings' }, result, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.equal(result.statusCode, 200);
});
