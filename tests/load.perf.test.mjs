import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { createGameServer } from '../server/app.js';

function openClient(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    let authed = false;
    let authResolve = null;
    ws.onmessage = e => {
      try {
        const msg = JSON.parse(String(e.data));
        if (msg.t === 'auth_ok') {
          authed = true;
          authResolve?.(msg);
        }
      } catch {}
    };
    ws.onopen = () => resolve({
      ws,
      authGuest(name) {
        return new Promise((res, rej) => {
          if (authed) return res();
          const t = setTimeout(() => rej(new Error('auth timeout')), 5000);
          authResolve = m => { clearTimeout(t); res(m); };
          ws.send(JSON.stringify({ t: 'auth_guest', name, classId: 'dk', factionId: 'alliance' }));
        });
      },
      send(obj) {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj));
      },
      close() {
        try { ws.close(); } catch {}
      }
    });
    ws.onerror = reject;
  });
}

test('Load & Performance CI benchmark: 36 concurrent players moving at 10Hz keep event loop p99 < 80ms and reuse SQLite stmt/account caches', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mu-load-perf-'));
  const app = createGameServer({
    port: 0,
    host: '127.0.0.1',
    dataDir: tmpDir,
    dbFileName: 'load.sqlite',
    allowSourceFallback: false,
    maxConnectionsPerIp: 64
  });
  const { port } = await app.start();
  const wsUrl = `ws://127.0.0.1:${port}/ws`;
  const clients = [];
  const h = monitorEventLoopDelay({ resolution: 10 });

  try {
    // 1. Verify prepared-statement & account LRU cache warm-up on SQLite
    const reg = await app.db.register('cacheuser', 'password123');
    assert.equal(reg.ok, true);
    const a1 = app.db.getAccount('cacheuser');
    const a2 = app.db.getAccount('cacheuser');
    assert.equal(a1.username, a2.username);
    assert.ok(app.db._stmtCache.size >= 3, 'Prepared statements should be cached and reused');
    assert.equal(app.db._accountCache.has('cacheuser'), true, 'Active account should be cached in memory');
    // Verify mutation invalidates cache cleanly
    app.db.setCharacterTrusted('cacheuser', { ...a1.character, zen: 7777 });
    assert.equal(app.db.getAccount('cacheuser').character.zen, 7777, 'Write-through invalidation must return fresh Zen');

    // 2. Connect 36 concurrent WebSocket players and simulate 10Hz movement bursts
    const COUNT = 36;
    for (let i = 0; i < COUNT; i++) {
      const c = await openClient(wsUrl);
      await c.authGuest(`Runner${i}`);
      clients.push(c);
    }
    const authenticatedCount = [...app.onlinePlayers.values()].filter(p => p.authenticated).length;
    assert.equal(authenticatedCount, COUNT, 'All 36 load-test players must remain connected');

    h.enable();
    for (let step = 0; step < 12; step++) {
      const angle = step * 0.35;
      for (let i = 0; i < clients.length; i++) {
        clients[i].send({
          t: 'move',
          zoneId: 'lorencia',
          x: 10 + Math.cos(angle + i * 0.2) * 3.5,
          y: 0,
          z: 4 + Math.sin(angle + i * 0.2) * 3.5,
          yaw: angle,
          isMoving: true,
          sprinting: false
        });
      }
      await new Promise(r => setTimeout(r, 100));
    }
    h.disable();

    const p99Ms = h.percentile(99) / 1e6;
    assert.ok(p99Ms < 80, `Event loop p99 latency under 36-player 10Hz load must stay < 80ms (got ${p99Ms.toFixed(1)}ms)`);
    assert.equal(clients.every(c => c.ws.readyState === WebSocket.OPEN), true, 'Zero unexpected disconnects under load');
  } finally {
    for (const c of clients) c.close();
    await app.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
