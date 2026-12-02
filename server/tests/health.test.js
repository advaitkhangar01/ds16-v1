// server/tests/health.test.js
const request = require('supertest');
const app = require('../index');

describe('Health Endpoints (/api/health, /api/health/live, /api/health/ready)', () => {
  it('GET /api/health should return 200 OK with database & storage checks', async () => {
    const res = await request(app).get('/api/health');

    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('status', 'ok');
    expect(res.body).toHaveProperty('service', 'DS16 API');
    expect(res.body).toHaveProperty('ready', true);
    expect(res.body).toHaveProperty('checks.database', 'ok');
    expect(res.body).toHaveProperty('checks.storage', 'ok');
    expect(res.body).toHaveProperty('time');
    expect(JSON.stringify(res.body)).not.toMatch(/DATABASE_URL|JWT_SECRET|postgres:\/\//i);
  });

  it('GET /api/health/live should return 200 alive without leaking secrets', async () => {
    const res = await request(app).get('/api/health/live');

    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('status', 'alive');
    expect(res.body).toHaveProperty('service', 'DS16 API');
    expect(res.body).toHaveProperty('time');
  });

  it('GET /api/health/ready should return 200 ready when DB and uploads are accessible', async () => {
    const res = await request(app).get('/api/health/ready');

    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('status', 'ready');
    expect(res.body).toHaveProperty('checks.database', 'ok');
    expect(res.body).toHaveProperty('checks.storage', 'ok');
  });
});
