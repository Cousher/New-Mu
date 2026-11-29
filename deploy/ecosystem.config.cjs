// Configuración PM2 (si el VPS del casino usa PM2 en lugar de Docker)
// Uso: pm2 start deploy/ecosystem.config.cjs && pm2 save
module.exports = {
  apps: [
    {
      name: 'mu-cronicas-lorencia',
      script: 'server/index.js',
      instances: 1,
      exec_mode: 'fork',
      max_memory_restart: '256M',
      env: {
        PORT: 4173,
        HOST: '127.0.0.1'
      }
    }
  ]
};
