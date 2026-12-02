// server/utils/responseCache.js
// Stateless HTTP ETag & conditional request (304 Not Modified) middleware for private API responses.
// Safe across multiple workers and blue-green instances without shared memory or Redis.

const crypto = require('crypto');

/**
 * Computes a weak ETag from a JSON-serializable payload.
 */
function computeETag(body) {
  const payload = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  const hash = crypto.createHash('sha256').update(payload).digest('base64url').slice(0, 20);
  return `W/"${hash}"`;
}

/**
 * Middleware that adds Cache-Control: private and ETag/304 support to GET responses.
 * @param {Object} options
 * @param {number} [options.maxAge=0] - Max-age in seconds (0 = private, no-cache, must-revalidate)
 */
function privateETag({ maxAge = 0 } = {}) {
  const cacheHeader =
    maxAge > 0
      ? `private, max-age=${maxAge}, must-revalidate`
      : 'private, no-cache, must-revalidate';

  return (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return next();
    }

    const originalJson = res.json.bind(res);
    res.json = (data) => {
      if (res.statusCode >= 200 && res.statusCode < 300 && data !== undefined) {
        const etag = computeETag(data);
        res.setHeader('Cache-Control', cacheHeader);
        res.setHeader('Vary', 'Authorization, Cookie');
        res.setHeader('ETag', etag);

        const ifNoneMatch = req.headers['if-none-match'];
        if (ifNoneMatch && ifNoneMatch.split(',').map((s) => s.trim()).includes(etag)) {
          return res.status(304).end();
        }
      }
      return originalJson(data);
    };

    next();
  };
}

module.exports = { computeETag, privateETag };
