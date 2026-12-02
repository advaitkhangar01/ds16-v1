// server/tests/etagAndCsrf.test.js
const express = require('express');
const request = require('supertest');
const path = require('path');
const { privateETag } = require('../utils/responseCache');
const { csrfOriginProtection } = require('../middleware/csrf');
const { generateImageDerivatives, resolveDerivativeIfAvailable } = require('../utils/mediaOptimizer');

describe('Private ETag Caching, CSRF Protection, and Media Optimizer', () => {
  describe('privateETag middleware', () => {
    const app = express();
    app.get('/data', privateETag({ maxAge: 15 }), (req, res) => {
      res.json({ items: [1, 2, 3] });
    });

    it('should return ETag, Vary, and private Cache-Control, then 304 on If-None-Match', async () => {
      const res1 = await request(app).get('/data');
      expect(res1.statusCode).toBe(200);
      expect(res1.headers.etag).toMatch(/^W\/"/);
      expect(res1.headers['cache-control']).toBe('private, max-age=15, must-revalidate');
      expect(res1.headers.vary).toContain('Authorization');

      const res2 = await request(app)
        .get('/data')
        .set('If-None-Match', res1.headers.etag);
      expect(res2.statusCode).toBe(304);
    });
  });

  describe('csrfOriginProtection middleware', () => {
    const app = express();
    app.use(express.json());
    app.use('/api', csrfOriginProtection);
    app.post('/api/mutate', (req, res) => res.json({ ok: true }));

    it('should reject cross-site cookie-authenticated POST without Bearer token', async () => {
      const res = await request(app)
        .post('/api/mutate')
        .set('Cookie', 'ds16_token=fake.jwt.token')
        .set('Origin', 'https://evil.example.com')
        .set('Sec-Fetch-Site', 'cross-site')
        .send({ test: 1 });

      expect(res.statusCode).toBe(403);
    });

    it('should allow Bearer-authenticated POST even with Origin header', async () => {
      const res = await request(app)
        .post('/api/mutate')
        .set('Authorization', 'Bearer fake.jwt.token')
        .set('Cookie', 'ds16_token=fake.jwt.token')
        .set('Origin', 'https://crm.designstudio16.co.in')
        .send({ test: 1 });

      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual({ ok: true });
    });
  });

  describe('mediaOptimizer safety', () => {
    it('should skip non-raster files without throwing', async () => {
      const result = await generateImageDerivatives('/nonexistent/plan.pdf');
      expect(result.generated).toBe(false);
      expect(result.reason).toBe('non_raster');
    });

    it('should block path traversal in resolveDerivativeIfAvailable', () => {
      const uploadsRoot = path.resolve(__dirname, '../uploads');
      const res = resolveDerivativeIfAvailable(path.join(uploadsRoot, '../../etc/passwd.jpg'), 'thumb', uploadsRoot);
      expect(res).toBeNull();
    });
  });
});
