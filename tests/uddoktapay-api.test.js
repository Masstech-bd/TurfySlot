import test from 'node:test';
import assert from 'node:assert/strict';
import { getUddoktapayCheckoutEndpoint, getUddoktapayCheckoutHttpErrorMessage, getUddoktapayErrorMessage, getUddoktapayPaymentUrl, matchesUddoktapayBookingReference, normalizeUddoktapayApiBaseUrl, uddoktapayApiUrl } from '../server/uddoktapayApi.js';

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

test('uses the documented checkout-v2 endpoint for live and sandbox', () => {
  const baseUrl = 'https://pay.turfyslot.com/api';
  assert.equal(uddoktapayApiUrl(baseUrl, getUddoktapayCheckoutEndpoint()), 'https://pay.turfyslot.com/api/checkout-v2');
  assert.equal(uddoktapayApiUrl('https://sandbox.uddoktapay.com/api', getUddoktapayCheckoutEndpoint()), 'https://sandbox.uddoktapay.com/api/checkout-v2');
});

test('accepts a UddoktaPay payment URL without requiring a boolean status field', () => {
  assert.equal(getUddoktapayPaymentUrl({ payment_url: 'https://pay.example/invoice/123' }), 'https://pay.example/invoice/123');
  assert.equal(getUddoktapayPaymentUrl({ status: 'success', payment_url: ' https://pay.example/invoice/123 ' }), 'https://pay.example/invoice/123');
  assert.equal(getUddoktapayPaymentUrl({ status: true }), null);
});

test('allows verified invoice references linked locally when optional booking metadata is omitted', () => {
  const transactionId = 'booking-transaction-123';
  assert.equal(matchesUddoktapayBookingReference({}, transactionId), true);
  assert.equal(matchesUddoktapayBookingReference({ metadata: { order_id: '' } }, transactionId), true);
  assert.equal(matchesUddoktapayBookingReference({ metadata: { order_id: transactionId } }, transactionId), true);
  assert.equal(matchesUddoktapayBookingReference({ metadata: { order_id: 'different-transaction' } }, transactionId), false);
});

test('sanitizes and limits UddoktaPay error messages for checkout feedback', () => {
  assert.equal(
    getUddoktapayErrorMessage({ message: 'Invalid key: abcdefghijklmnopqrstuvwxyz0123456789\nhelp@example.com; phone 01712345678' }),
    'Invalid key: [value redacted] [email redacted]; phone [phone redacted]',
  );
  assert.equal(getUddoktapayErrorMessage({ message: 'message '.repeat(40) }).length, 200);
  assert.equal(getUddoktapayErrorMessage({ message: { detail: 'not plain text' } }), '');
});

test('exposes a sanitized provider message for rejected HTTP checkout responses', () => {
  assert.equal(
    getUddoktapayCheckoutHttpErrorMessage(422, { message: 'Invalid key: contact help@example.com' }),
    'UddoktaPay rejected checkout (HTTP 422): Invalid key: contact [email redacted]',
  );
  assert.equal(
    getUddoktapayCheckoutHttpErrorMessage(503, null),
    'UddoktaPay checkout request failed (HTTP 503).',
  );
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
