// PM2 Blue-Green Ecosystem Configuration for DS16
// Supports zero-downtime deployment across two distinct ports:
//   - ds16-blue  (PORT 3002)
//   - ds16-green (PORT 3004)
//
// Usage:
//   PORT=3004 RELEASE_DIR=/var/www/ds16-releases/release-xxx pm2 start deploy/ecosystem.blue-green.config.js --only ds16-green --env production
//
// Note: Multi-worker mode (instances: 2) should ONLY be enabled after scheduler
// advisory locks and DB pool limits (DB_POOL_MAX <= 8 per worker) are verified.

const path = require('path');

const releaseDir = process.env.RELEASE_DIR || path.resolve(__dirname, '..');
const serverDir = path.join(releaseDir, 'server');
const uploadsDir = process.env.UPLOADS_DIR || '/var/www/ds16-shared/uploads';
const workers = process.env.DS16_WORKERS ? parseInt(process.env.DS16_WORKERS, 10) : 1;
const execMode = workers > 1 ? 'cluster' : 'fork';

function createAppConfig(name, port) {
  return {
    name,
    script: 'index.js',
    cwd: serverDir,
    instances: workers,
    exec_mode: execMode,
    watch: false,
    max_memory_restart: '750M',
    wait_ready: true,
    listen_timeout: 12000,
    kill_timeout: 15000,
    autorestart: true,
    max_restarts: 10,
    min_uptime: '10s',
    env_production: {
      NODE_ENV: 'production',
      PORT: port,
      UPLOADS_DIR: uploadsDir,
      DS16_SCHEDULER_ENABLED: 'true',
      SHUTDOWN_TIMEOUT_MS: '12000',
    },
    error_file: `/var/log/ds16/${name}-error.log`,
    out_file: `/var/log/ds16/${name}-out.log`,
    merge_logs: true,
    log_date_format: 'YYYY-MM-DD HH:mm:ss',
  };
}

module.exports = {
  apps: [
    createAppConfig('ds16-blue', parseInt(process.env.BLUE_PORT || '3002', 10)),
    createAppConfig('ds16-green', parseInt(process.env.GREEN_PORT || '3004', 10)),
  ],
};
