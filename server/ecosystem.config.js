// PM2 Ecosystem - DS16 Backend (Reconciled Safe Configuration)
// Default matches current single-instance fork mode on port 3002.
// For blue-green or 2-worker deployments, use deploy/ecosystem.blue-green.config.js.

module.exports = {
  apps: [
    {
      name: process.env.PM2_APP_NAME || 'ds16-final',
      script: 'index.js',
      cwd: __dirname,
      instances: process.env.PM2_INSTANCES ? parseInt(process.env.PM2_INSTANCES, 10) : 1,
      exec_mode: process.env.PM2_EXEC_MODE || 'fork',
      watch: false,
      max_memory_restart: '750M',
      wait_ready: true,
      listen_timeout: 10000,
      kill_timeout: 15000,
      shutdown_with_message: true,
      env: {
        NODE_ENV: 'development',
        PORT: 3001,
      },
      env_production: {
        NODE_ENV: 'production',
        PORT: process.env.PORT ? parseInt(process.env.PORT, 10) : 3002,
        DS16_SCHEDULER_ENABLED: 'true',
      },
      error_file: './logs/err.log',
      out_file: './logs/out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
    },
  ],
};
