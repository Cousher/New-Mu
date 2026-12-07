// Configuración PM2 para producción en VPS
// Uso: pm2 start deploy/ecosystem.config.cjs && pm2 save
module.exports = {
  apps: [
    {
      name: 'mu-cronicas-lorencia',
      script: 'server/index.js',
      instances: 1,
      exec_mode: 'fork',
      max_memory_restart: '320M',
      env: {
        NODE_ENV: 'production_strict',
        PORT: 4173,
        HOST: '127.0.0.1'
      }
    }
  ]
};
