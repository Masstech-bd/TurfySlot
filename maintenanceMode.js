const writeMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const authSessionPaths = new Set(['/api/auth/login', '/api/auth/logout', '/api/auth/refresh']);
const paymentCallbackPaths = new Set([
  '/api/payments/sslcommerz/ipn',
  '/api/payments/sslcommerz/success',
  '/api/payments/sslcommerz/fail',
  '/api/payments/sslcommerz/cancel',
  '/api/payments/surjopay/success',
  '/api/payments/surjopay/webhook',
  '/api/payments/surjopay/cancel',
  '/api/payments/uddoktapay/success',
  '/api/payments/uddoktapay/cancel',
  '/api/payments/uddoktapay/webhook',
]);

export const isMaintenanceExemptRequest = ({ method, path }) => {
  const normalizedPath = String(path || '').split('?')[0];
  return method === 'OPTIONS'
    || !normalizedPath.startsWith('/api/')
    || !writeMethods.has(String(method || '').toUpperCase())
    || normalizedPath === '/api/admin'
    || normalizedPath.startsWith('/api/admin/')
    || authSessionPaths.has(normalizedPath)
    || paymentCallbackPaths.has(normalizedPath)
    || /^\/api\/payments\/(surjopay|uddoktapay)\/verify$/.test(normalizedPath);
};

export const createMaintenanceModeMiddleware = ({ readEnabled }) => async (req, res, next) => {
  if (isMaintenanceExemptRequest(req)) return next();
  try {
    const enabled = await readEnabled();
    if (enabled === false || enabled === undefined) return next();
    if (enabled !== true) throw new Error('Maintenance mode setting is not a boolean.');
  } catch (error) {
    console.error('Maintenance mode check failed:', error.message);
    return res.status(503).json({
      success: false,
      code: 'MAINTENANCE_CHECK_UNAVAILABLE',
      message: 'The service is temporarily unable to verify its operating mode.',
    });
  }
  return res.status(503).json({
    success: false,
    code: 'MAINTENANCE_MODE',
    message: 'The platform is temporarily read-only while maintenance is in progress. Please try again later.',
  });
};
