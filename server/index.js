// MU: Crónicas de Lorencia — Production Entry Point (Works under Node CLI, PM2 fork/cluster & Docker)
import { createGameServer } from './app.js';

const app = createGameServer();
app.start().then(({ host, port }) => {
  console.log(`[MU-S6-WoW] Authoritative Server listening on http://${host}:${port} (WebSocket /ws, DB: ${app.db.engine})`);
});

function shutdown(sig) {
  console.log(`[MU-S6-WoW] Received ${sig}, shutting down cleanly...`);
  app.stop().then(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref?.();
}

// Last line of defence: log unexpected errors instead of letting one bad message take the realm down.
process.on('unhandledRejection', err => {
  console.error('[MU-S6-WoW] Unhandled rejection:', err?.stack || err);
});
process.on('uncaughtException', err => {
  console.error('[MU-S6-WoW] Uncaught exception:', err?.stack || err);
});

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
