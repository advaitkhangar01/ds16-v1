const dotenv = require('dotenv');
const path = require('path');
const dotenvPath = path.join(__dirname, '..', '.env');
if (process.env.NODE_ENV === 'test') {
  dotenv.config({ path: path.join(__dirname, '..', '.env.test'), override: true });
} else {
  dotenv.config({ path: dotenvPath, override: true });
}
const { Pool } = require('pg');

const connectionString = process.env.NODE_ENV === 'test'
  ? process.env.TEST_DATABASE_URL
  : process.env.DATABASE_URL;

if (process.env.NODE_ENV === 'test') {
  if (!connectionString) {
    throw new Error('TEST_DATABASE_URL must be configured in server/.env.test before database-backed tests can run.');
  }
  let testDatabaseName;
  try {
    testDatabaseName = decodeURIComponent(new URL(connectionString).pathname.slice(1));
  } catch (_) {
    throw new Error('TEST_DATABASE_URL must be a valid PostgreSQL connection URL.');
  }
  if (!/(^|[_-])test([_-]|$)/i.test(testDatabaseName)) {
    throw new Error(`Refusing to run tests against non-test database "${testDatabaseName}". Use a dedicated *_test database.`);
  }
}

const pool = new Pool({
  connectionString,
  max: process.env.DB_POOL_MAX ? parseInt(process.env.DB_POOL_MAX, 10) : 8,
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 5000,
  ssl: (process.env.NODE_ENV === 'production' && !connectionString.includes('localhost') && !connectionString.includes('127.0.0.1'))
    ? { rejectUnauthorized: false }
    : false,
  options: "-c timezone=Asia/Kolkata",
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL error on idle client:', err);
});

// Note: Timezone is set at the connection level via pool options, and role-level fallback is wrapped in a safe catch.

// Test connection on startup (disabled in tests)
if (process.env.NODE_ENV !== 'test') {
  pool.query('SELECT NOW()', (err) => {
    if (err) {
      console.error('❌ DB connection failed:', err.message);
    } else {
      console.log('✅ Connected to PostgreSQL');
    }
  });
}

module.exports = pool;













