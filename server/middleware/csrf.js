// server/middleware/csrf.js
// Origin/Referer CSRF protection for cookie-authenticated state-changing requests.
// Requests using explicit Authorization: Bearer headers are immune to CSRF and pass through.

const { parseCookies } = require('./auth');

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function getAllowedOrigins() {
  return (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
}

function extractOriginFromReferer(referer) {
  if (!referer) return null;
  try {
    return new URL(referer).origin;
  } catch {
    return null;
  }
}

/**
 * Validates Origin/Referer on state-changing requests that rely on the ds16_token cookie
 * without a Bearer Authorization header.
 */
function csrfOriginProtection(req, res, next) {
  if (!STATE_CHANGING_METHODS.has(req.method)) {
    return next();
  }

  // Bearer token requests are not automatically sent by browsers on cross-site forms/submits
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return next();
  }

  // Only enforce when a session cookie is actually present
  const cookies = parseCookies(req.headers.cookie);
  if (!cookies.ds16_token) {
    return next();
  }

  // Block explicit cross-site fetches in modern browsers
  const secFetchSite = req.headers['sec-fetch-site'];
  if (secFetchSite === 'cross-site') {
    return res.status(403).json({ error: 'Cross-site cookie request rejected' });
  }

  const origin = req.headers.origin || extractOriginFromReferer(req.headers.referer);
  if (!origin) {
    if (process.env.NODE_ENV === 'production') {
      return res.status(403).json({ error: 'Missing Origin/Referer for cookie-authenticated mutation' });
    }
    return next();
  }

  const host = req.get('host');
  const expectedSameOrigin = host ? `${req.protocol}://${host}` : null;
  const allowedOrigins = getAllowedOrigins();

  if (
    origin === expectedSameOrigin ||
    allowedOrigins.includes(origin) ||
    (process.env.NODE_ENV !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))
  ) {
    return next();
  }

  return res.status(403).json({ error: 'CSRF origin validation failed' });
}

module.exports = { csrfOriginProtection };
