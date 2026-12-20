export const normalizeUddoktapayApiBaseUrl = (value) => {
  let parsed;
  try { parsed = new URL(String(value || '').trim()); }
  catch { throw new Error('Enter a valid UddoktaPay API base URL.'); }

  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error('UddoktaPay API base URL must use HTTPS and cannot include credentials, a query, or a fragment.');
  }

  const pathname = parsed.pathname.replace(/\/+$/, '') || '/api';
  return `${parsed.origin}${pathname}`;
};

export const uddoktapayApiUrl = (baseUrl, endpoint) => (
  `${normalizeUddoktapayApiBaseUrl(baseUrl)}/${String(endpoint).replace(/^\/+/, '')}`
);

export const getUddoktapayPaymentUrl = (response) => {
  const paymentUrl = response && typeof response.payment_url === 'string'
    ? response.payment_url.trim()
    : '';
  return paymentUrl || null;
};

export const matchesUddoktapayBookingReference = (verified, transactionId) => {
  const orderId = verified?.metadata?.order_id;
  return orderId == null || String(orderId).trim() === '' || String(orderId).trim() === String(transactionId);
};

export const getUddoktapayErrorMessage = (response) => {
  const message = response && typeof response.message === 'string'
    ? response.message.trim()
    : '';
  return message
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[email redacted]')
    .replace(/(?:\+?880|0)?1[3-9]\d{8}/g, '[phone redacted]')
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, '[value redacted]')
    .slice(0, 200);
};

export const getUddoktapayCheckoutHttpErrorMessage = (status, response) => {
  const httpStatus = Number.isInteger(status) ? status : 502;
  const providerMessage = getUddoktapayErrorMessage(response);
  return providerMessage
    ? `UddoktaPay rejected checkout (HTTP ${httpStatus}): ${providerMessage}`
    : `UddoktaPay checkout request failed (HTTP ${httpStatus}).`;
};

export const getUddoktapayCheckoutEndpoint = () => 'checkout-v2';
