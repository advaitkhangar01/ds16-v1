// server/index.js
// Main Express entry point — DS16 backend server

const dotenv = require('dotenv');
const path = require('path');
const dotenvPath = path.join(__dirname, '.env');
if (process.env.NODE_ENV === 'test') {
  dotenv.config({ path: path.join(__dirname, '.env.test'), override: true });
} else {
  dotenv.config({ path: dotenvPath, override: true });
}
const express = require('express');
const rateLimit = require('express-rate-limit');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const authRoutes = require('./routes/auth');
const attendanceRoutes = require('./routes/attendance');
const projectsRoutes = require('./routes/projects');
const dashboardRoutes = require('./routes/dashboard');
const vendorRoutes = require('./routes/vendors');
const clientRoutes = require('./routes/clients');
const documentsRoutes = require('./routes/documents');
const { router: tasksRoutes, cleanupOldTasks } = require('./routes/tasks');
const settingsRoutes = require('./routes/settings');
const financeRoutes = require('./routes/finances');
const accountingRoutes = require('./routes/accounting');
const invoiceRoutes = require('./routes/invoices');
const monthlyCloseRoutes = require('./routes/monthlyClose');
const dailyReportsRoutes = require('./routes/dailyReports');

const leaveRoutes = require('./routes/leaves');
const reportsRoutes = require('./routes/reports');
const staffRoutes = require('./routes/staff');
const notificationsRoutes = require('./routes/notifications');
const responsibilitiesRoutes = require('./routes/responsibilities');
const { cleanupOldNotifications } = require('./utils/notifier');

const app = express();

// Trust reverse proxy (Nginx on VPS) for accurate IP rate limiting and geo checks
app.set('trust proxy', 1);

// Security headers
app.use(helmet());

// CORS — in development allow all origins; in production use whitelist
const isDev = process.env.NODE_ENV !== 'production';
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (curl, Postman, same-server)
      if (!origin) return callback(null, true);
      // In development: allow everything
      if (isDev) return callback(null, true);
      // In production: check whitelist
      if (allowedOrigins.includes(origin)) return callback(null, true);
      return callback(null, false); // proper CORS rejection (not a 500)
    },
    credentials: true,
  })
);

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// CSRF protection for cookie-authenticated state-changing requests
const { csrfOriginProtection } = require('./middleware/csrf');
app.use('/api', csrfOriginProtection);

// Rate limiting — login endpoint only (brute-force protection)
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,                   // max 10 attempts per window
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please try again after 15 minutes.' },
  skip: () => process.env.NODE_ENV === 'test', // skip in tests
});
app.use('/api/auth/login', loginLimiter);

// Request logging (combined in prod, dev in dev)
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// Track shutdown state for readiness probes
let isShuttingDown = false;
const uploadsRootDir = process.env.UPLOADS_DIR
  ? path.resolve(process.env.UPLOADS_DIR)
  : path.join(__dirname, 'uploads');

// Liveness check — process event loop is responsive (no external dependency)
app.get('/api/health/live', (req, res) => {
  res.status(200).json({
    status: 'alive',
    service: 'DS16 API',
    time: new Date().toISOString(),
  });
});

// Readiness check — verifies DB connectivity and shared uploads storage
async function checkReadiness() {
  const pool = require('./db');
  const fs = require('fs');
  const checks = {
    database: 'unknown',
    storage: 'unknown',
  };

  if (isShuttingDown) {
    return { ready: false, checks: { database: 'shutting_down', storage: 'shutting_down' } };
  }

  try {
    await Promise.race([
      pool.query('SELECT 1'),
      new Promise((_, reject) => setTimeout(() => reject(new Error('DB readiness timeout')), 3000)),
    ]);
    checks.database = 'ok';
  } catch {
    checks.database = 'error';
  }

  try {
    fs.accessSync(uploadsRootDir, fs.constants.R_OK | fs.constants.W_OK);
    checks.storage = 'ok';
  } catch {
    checks.storage = 'error';
  }

  const ready = checks.database === 'ok' && checks.storage === 'ok';
  return { ready, checks };
}

app.get('/api/health/ready', async (req, res) => {
  const { ready, checks } = await checkReadiness();
  res.status(ready ? 200 : 503).json({
    status: ready ? 'ready' : 'not_ready',
    service: 'DS16 API',
    checks,
    time: new Date().toISOString(),
  });
});

// Healthz endpoint — returns app status, DB connectivity, ENGINE_VERSION and RULESET_VERSION
app.get('/healthz', async (req, res) => {
  const { ready, checks } = await checkReadiness();
  const { ENGINE_VERSION, BUSINESS_RULE_VERSION } = require('./services/feasibilityEngine');
  const engineVersion = process.env.ENGINE_VERSION || ENGINE_VERSION;
  const rulesetVersion = process.env.RULESET_VERSION || BUSINESS_RULE_VERSION;
  res.status(ready ? 200 : 503).json({
    status: ready ? 'ok' : 'error',
    ready,
    database: checks.database,
    storage: checks.storage,
    checks,
    engineVersion,
    rulesetVersion,
    ENGINE_VERSION: engineVersion,
    RULESET_VERSION: rulesetVersion,
    time: new Date().toISOString(),
    service: 'DS16 API',
  });
});

// Backward-compatible health check (verifies readiness)
app.get('/api/health', async (req, res) => {
  const { ready, checks } = await checkReadiness();
  const { ENGINE_VERSION, BUSINESS_RULE_VERSION } = require('./services/feasibilityEngine');
  const engineVersion = process.env.ENGINE_VERSION || ENGINE_VERSION;
  const rulesetVersion = process.env.RULESET_VERSION || BUSINESS_RULE_VERSION;
  res.status(ready ? 200 : 503).json({
    status: ready ? 'ok' : 'error',
    ready,
    checks,
    engineVersion,
    rulesetVersion,
    time: new Date().toISOString(),
    service: 'DS16 API',
  });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/projects', projectsRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/vendors', vendorRoutes);
app.use('/api/clients', clientRoutes);
app.use('/api/documents', documentsRoutes);
app.use('/api/tasks', tasksRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/finances', financeRoutes);
app.use('/api/accounting', accountingRoutes);
app.use('/api/invoices', invoiceRoutes);
app.use('/api/monthly-close', monthlyCloseRoutes);
app.use('/api/daily-reports', dailyReportsRoutes);

app.use('/api/leaves', leaveRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/responsibilities', responsibilitiesRoutes);

// 404 handler for API routes
app.all(/\/api\/.*/, (req, res) => {
  res.status(404).json({ error: `Route ${req.method} ${req.originalUrl} not found` });
});

// Serve frontend in production (or if built locally)
const clientDistPath = path.join(__dirname, '../client/dist');
const uploadsPath = uploadsRootDir;
const projectsUploadsPath = path.join(uploadsPath, 'projects');

// Ensure upload directories exist
const fs = require('fs');
if (!fs.existsSync(uploadsPath)) fs.mkdirSync(uploadsPath, { recursive: true });
if (!fs.existsSync(projectsUploadsPath)) fs.mkdirSync(projectsUploadsPath, { recursive: true });

const { authenticate } = require('./middleware/auth');
const { resolveDerivativeIfAvailable } = require('./utils/mediaOptimizer');

// Secure media delivery with authentication, traversal prevention, and safe headers
app.use('/uploads', authenticate, (req, res) => {
  let relativePath = '';
  try {
    relativePath = decodeURIComponent(req.path);
  } catch {
    relativePath = req.path;
  }

  const safeRelativePath = path.normalize(relativePath).replace(/^(\.\.[\/\\])+/, '');
  const resolvedPath = path.resolve(uploadsPath, '.' + safeRelativePath);

  if (!resolvedPath.startsWith(uploadsPath + path.sep) && resolvedPath !== uploadsPath) {
    return res.status(403).json({ error: 'Access denied: invalid file path' });
  }

  if (!fs.existsSync(resolvedPath) || fs.statSync(resolvedPath).isDirectory()) {
    return res.status(404).json({ error: 'File not found' });
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.setHeader('Vary', 'Authorization, Cookie');

  const ext = path.extname(resolvedPath).toLowerCase();
  const filename = path.basename(resolvedPath);

  // Serve WebP derivative if requested via ?variant=thumb|preview and available
  const variant = typeof req.query?.variant === 'string' ? req.query.variant : null;
  const derivativePath = resolveDerivativeIfAvailable(resolvedPath, variant, uploadsPath);
  if (derivativePath) {
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Content-Disposition', `inline; filename="${path.basename(derivativePath)}"`);
    return res.sendFile(derivativePath);
  }

  // Force download for executable or script-bearing file formats (HTML, SVG, XML)
  if (['.svg', '.html', '.htm', '.xml'].includes(ext)) {
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  } else {
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
  }

  return res.sendFile(resolvedPath);
});
app.use(express.static(clientDistPath));

// Catch-all route to serve React app for non-API requests
app.get(/(.*)/, (req, res) => {
  res.sendFile(path.join(clientDistPath, 'index.html'));
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message });
});

const PORT = process.env.PORT || 3000;
let httpServer = null;
const backgroundHandles = [];

if (process.env.NODE_ENV !== 'test') {
  httpServer = app.listen(PORT, () => {
    console.log(`🚀 DS16 API running on port ${PORT} (${process.env.NODE_ENV || 'development'})`);
    if (typeof process.send === 'function') {
      process.send('ready');
    }
  });
}

// Background Tasks - Controlled by DS16_SCHEDULER_ENABLED and PostgreSQL advisory locks (disabled in tests)
const schedulerEnabled = process.env.DS16_SCHEDULER_ENABLED !== 'false' && process.env.NODE_ENV !== 'test';
const { startMonthlyCloseScheduler, stopScheduler, runWithAdvisoryLock } = require('./utils/scheduler');

if (schedulerEnabled) {
  startMonthlyCloseScheduler();

  if (cleanupOldTasks) {
    const runTaskCleanup = () => runWithAdvisoryLock('cleanup_old_tasks', cleanupOldTasks);
    backgroundHandles.push(setInterval(runTaskCleanup, 24 * 60 * 60 * 1000));
    backgroundHandles.push(setTimeout(runTaskCleanup, 5000));
  }

  backgroundHandles.push(
    setInterval(() => runWithAdvisoryLock('cleanup_old_notifications', cleanupOldNotifications), 24 * 60 * 60 * 1000)
  );
  backgroundHandles.push(
    setTimeout(() => runWithAdvisoryLock('cleanup_old_notifications', cleanupOldNotifications), 10000)
  );
}

// Graceful shutdown for zero-downtime blue/green & PM2 reloads
async function gracefulShutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`🛑 [${signal}] Graceful shutdown initiated...`);

  stopScheduler();
  for (const handle of backgroundHandles) {
    clearInterval(handle);
    clearTimeout(handle);
  }

  const timeoutMs = parseInt(process.env.SHUTDOWN_TIMEOUT_MS || '15000', 10);
  const forceTimer = setTimeout(() => {
    console.error('⚠️ Graceful shutdown timed out; forcing exit.');
    process.exit(1);
  }, timeoutMs);
  forceTimer.unref();

  try {
    if (httpServer) {
      await new Promise((resolve) => httpServer.close(resolve));
    }
    const pool = require('./db');
    await pool.end();
    clearTimeout(forceTimer);
    console.log('✅ Graceful shutdown complete.');
    process.exit(0);
  } catch (err) {
    console.error('❌ Error during graceful shutdown:', err);
    process.exit(1);
  }
}

if (process.env.NODE_ENV !== 'test') {
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}

module.exports = app;
