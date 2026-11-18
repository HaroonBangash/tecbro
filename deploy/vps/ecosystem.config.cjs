// The two parts of the Tecbro site, kept running by PM2.
// SITE is the address people use; change it here and run: pm2 restart all --update-env
const SITE = 'https://tecbro.co';
module.exports = {
  apps: [
    {
      name: 'tecbro-api',
      cwd: '/srv/tecbro/app/server',
      script: 'src/index.js',
      node_args: '--disable-warning=ExperimentalWarning',
      env: { NODE_ENV: 'production', PORT: '4000', WEB_ORIGIN: SITE, PUBLIC_WEB_URL: SITE, PAYMENT_PROVIDER: 'demo' },
      max_memory_restart: '1G',
    },
    {
      name: 'tecbro-web',
      cwd: '/srv/tecbro/app/web',
      script: 'node_modules/next/dist/bin/next',
      args: 'start -p 3000 -H 127.0.0.1',
      env: { NODE_ENV: 'production', SITE_URL: SITE, API_URL: 'http://127.0.0.1:4000' },
      max_memory_restart: '2G',
    },
  ],
};
