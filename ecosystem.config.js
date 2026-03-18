module.exports = {
  apps: [{
    name: 'bharatbooks',
    script: 'server/index.js',
    interpreter: 'node',
    interpreter_args: '--no-deprecation',
    cwd: __dirname,
    env_production: {
      NODE_ENV: 'production',
      PORT: 5000
    },
    watch: false,
    restart_delay: 3000,
    max_restarts: 10,
    log_date_format: 'YYYY-MM-DD HH:mm:ss'
  }]
};
