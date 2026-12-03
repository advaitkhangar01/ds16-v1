// ecosystem.config.cjs
// PM2 Cluster Configuration for Zero-Downtime DS16 Deployments

const path = require('path');

const appDir = process.env.DS16_APP_DIR || __dirname;

module.exports = {
  apps: [
    {
      name: process.env.DS16_PM2_APP || 'ds16-api',
      cwd: path.join(appDir, 'server'),
      script: 'index.js',
      exec_mode: 'cluster',
      instances: parseInt(process.env.DS16_PM2_INSTANCES || '2', 10),
      wait_ready: true,
      listen_timeout: 15000,
      kill_timeout: 16000,
      max_restarts: 10,
      min_uptime: '10s',
      autorestart: true,
      watch: false,
      env: {
        NODE_ENV: 'production',
        PORT: process.env.PORT || 3001,
        SHUTDOWN_TIMEOUT_MS: '15000'
      }
    }
  ]
};
