module.exports = {
  apps: [
    {
      name: 'amanah-dev',
      script: 'node_modules/next/dist/bin/next',
      args: 'start -p 3002',
      env: {
        NODE_ENV: 'production',
        AUTH_TRUST_HOST: 'true',
      },
      time: true, // enables timestamps
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
    },
    {
      name: 'amanah-worker',
      script: 'workers/worker.ts',
      interpreter: 'node',
      interpreter_args: '--loader ts-node/esm',
      env: {
        NODE_ENV: 'production',
      },
      time: true, // enables timestamps
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
    },
    {
      name: 'amanah-video-worker',
      script: 'workers/videoWorker.ts',
      interpreter: 'node',
      interpreter_args: '--loader ts-node/esm',
      env: {
        NODE_ENV: 'production',
      },
      time: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
    },
    {
      name: 'amanah-moderation-service',
      script: 'main.py',
      cwd: './services/moderation',
      interpreter: require('path').resolve(__dirname, '.venv-moderation/bin/python'),
      env: {
        PORT: '8000',
        HOST: '127.0.0.1',
      },
      time: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
    },
    {
      name: 'aggregate-video-analytics',
      script: 'scripts/aggregate-video-analytics.mjs',
      interpreter: 'node',
      cron_restart: '0 2 * * *', // 02:00 daily
      autorestart: false,
      watch: false,
      env: {
        NODE_ENV: 'production',
      },
      time: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
    },
    {
      name: 'aggregate-user-metrics',
      script: 'scripts/aggregate-user-metrics.mjs',
      interpreter: 'node',
      cron_restart: '0 3 * * *', // 03:00 daily — runs after video analytics
      autorestart: false,
      watch: false,
      env: {
        NODE_ENV: 'production',
      },
      time: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
    },
    {
      name: 'aggregate-retention-metrics',
      script: 'scripts/aggregate-retention-metrics.mjs',
      interpreter: 'node',
      cron_restart: '30 3 * * *', // 03:30 daily — runs after user metrics
      autorestart: false,
      watch: false,
      env: {
        NODE_ENV: 'production',
      },
      time: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
    },
    {
      name: 'aggregate-ad-metrics',
      script: 'scripts/aggregate-ad-metrics.mjs',
      interpreter: 'node',
      cron_restart: '0 4 * * *', // 04:00 daily — runs after retention metrics
      autorestart: false,
      watch: false,
      env: {
        NODE_ENV: 'production',
      },
      time: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
    },
    {
      name: 'expire-suspensions',
      script: 'scripts/expire-suspensions.mjs',
      interpreter: 'node',
      // Hourly: auto-restore users whose temporary suspension window has ended.
      cron_restart: '5 * * * *',
      autorestart: false,
      watch: false,
      env: {
        NODE_ENV: 'production',
        // APP_URL / CRON_SECRET come from the process environment / .env loaded by the script.
      },
    {
      name: 'purge-deleted-accounts',
      script: 'scripts/purge-deleted-accounts.mjs',
      interpreter: 'node',
      // Daily: permanently delete accounts whose 14-day deletion grace period has ended.
      cron_restart: '20 3 * * *',
      autorestart: false,
      watch: false,
      env: {
        NODE_ENV: 'production',
        // APP_URL / CRON_SECRET come from the process environment / .env loaded by the script.
      },
      time: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
    },
  ],
};
