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

export const getUddoktapayCheckoutEndpoint = (isSandbox) => (
  isSandbox ? 'checkout-v2' : 'checkout'
);
