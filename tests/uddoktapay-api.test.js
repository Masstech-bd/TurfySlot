import test from 'node:test';
import assert from 'node:assert/strict';
import { getUddoktapayCheckoutEndpoint, getUddoktapayPaymentUrl, normalizeUddoktapayApiBaseUrl, uddoktapayApiUrl } from '../server/uddoktapayApi.js';

test('preserves a configured UddoktaPay API path when constructing endpoint URLs', () => {
  const baseUrl = normalizeUddoktapayApiBaseUrl('https://pay.turfyslot.com/api/');
  assert.equal(baseUrl, 'https://pay.turfyslot.com/api');
  assert.equal(uddoktapayApiUrl(baseUrl, '/checkout-v2'), 'https://pay.turfyslot.com/api/checkout-v2');
});

test('keeps origin-only settings compatible with the existing /api endpoint path', () => {
  assert.equal(
    uddoktapayApiUrl('https://pay.turfyslot.com', 'verify-payment'),
    'https://pay.turfyslot.com/api/verify-payment',
  );
});

test('uses the configured production checkout endpoint and preserves the sandbox endpoint', () => {
  const baseUrl = 'https://pay.turfyslot.com/api';
  assert.equal(uddoktapayApiUrl(baseUrl, getUddoktapayCheckoutEndpoint(false)), 'https://pay.turfyslot.com/api/checkout');
  assert.equal(uddoktapayApiUrl('https://sandbox.uddoktapay.com/api', getUddoktapayCheckoutEndpoint(true)), 'https://sandbox.uddoktapay.com/api/checkout-v2');
});

test('accepts a UddoktaPay payment URL without requiring a boolean status field', () => {
  assert.equal(getUddoktapayPaymentUrl({ payment_url: 'https://pay.example/invoice/123' }), 'https://pay.example/invoice/123');
  assert.equal(getUddoktapayPaymentUrl({ status: 'success', payment_url: ' https://pay.example/invoice/123 ' }), 'https://pay.example/invoice/123');
  assert.equal(getUddoktapayPaymentUrl({ status: true }), null);
});

test('rejects insecure or ambiguous UddoktaPay API base URLs', () => {
  for (const value of [
    'http://pay.turfyslot.com/api',
    'https://user:pass@pay.turfyslot.com/api',
    'https://pay.turfyslot.com/api?key=value',
    'https://pay.turfyslot.com/api#refund',
    'not a URL',
  ]) {
    assert.throws(() => normalizeUddoktapayApiBaseUrl(value));
  }
});
