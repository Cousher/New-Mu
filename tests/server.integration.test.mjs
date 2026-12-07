import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createGameServer } from '../server/index.js';

function connectWs(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const inbox = [];
    const waiters = [];
    ws.onmessage = e => {
      const msg = JSON.parse(String(e.data));
      const idx = waiters.findIndex(w => w.pred(msg));
      if (idx >= 0) {
        const w = waiters.splice(idx, 1)[0];
        clearTimeout(w.timer);
        w.resolve(msg);
      } else {
        inbox.push(msg);
      }
    };
    ws.waitFor = (pred, timeoutMs = 4000) => {
      const i = inbox.findIndex(pred);
      if (i >= 0) return Promise.resolve(inbox.splice(i, 1)[0]);
      return new Promise((res, rej) => {
        const timer = setTimeout(() => rej(new Error('WS waitFor timeout')), timeoutMs);
        waiters.push({ pred, resolve: res, timer });
      });
    };
    ws.sendJson = obj => ws.send(JSON.stringify(obj));
    ws.onopen = () => resolve(ws);
    ws.onerror = err => reject(err);
  });
}

test('End-to-end hardened HTTP + WebSocket server security, authoritative combat, guilds & direct trade', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mu-srv-test-'));
  const app = createGameServer({ port: 0, host: '127.0.0.1', dataDir: tmpDir, dbFileName: 'int.sqlite', allowSourceFallback: false });
  const { port } = await app.start();
  const baseHttp = `http://127.0.0.1:${port}`;
  const wsUrl = `ws://127.0.0.1:${port}/ws`;

  let wsAdmin, wsHero, wsGuest;
  try {
    // 1. HTTP Security & Compression checks
    const health = await fetch(`${baseHttp}/health`).then(r => r.json());
    assert.equal(health.ok, true);
    assert.equal(health.db, 'sqlite');

    for (const secretPath of ['/.git/HEAD', '/server/index.js', '/scripts/mu-import-maps.mjs', '/deploy/ecosystem.config.cjs', '/package.json', '/Dockerfile']) {
      const r = await fetch(`${baseHttp}${secretPath}`);
      assert.equal(r.status, 403, `Secret path ${secretPath} must return 403`);
    }

    const assetRes = await fetch(`${baseHttp}/assets/maps/lorencia/terrain.bin`);
    assert.equal(assetRes.status, 200);
    assert.match(assetRes.headers.get('cache-control') || '', /immutable/);

    // 2. Connect Admin & Normal Hero over real WebSocket
    wsAdmin = await connectWs(wsUrl);
    await wsAdmin.waitFor(m => m.t === 'hello');
    wsAdmin.sendJson({
      t: 'auth_register', username: 'admin', password: 'secretpassword',
      character: {
        playerName: 'AdminKing', classId: 'dk', factionId: 'alliance', zen: 1000,
        inventory: [{ uid: 'adm_sw_1', name: 'Hoja Real', slot: 'weapon', rarity: 'epic', plus: 7, value: 400, bind: 'BoE' }]
      }
    });
    const admOk = await wsAdmin.waitFor(m => m.t === 'auth_ok');
    assert.equal(admOk.isAdmin, true);

    wsHero = await connectWs(wsUrl);
    await wsHero.waitFor(m => m.t === 'hello');
    wsHero.sendJson({
      t: 'auth_register', username: 'hero1', password: 'heropassword',
      character: { playerName: 'HeroOne', classId: 'dk', factionId: 'alliance', zen: 1000, inventory: [] }
    });
    const heroOk = await wsHero.waitFor(m => m.t === 'auth_ok');
    assert.equal(heroOk.isAdmin, false);
    const snap = await wsHero.waitFor(m => m.t === 'zone_snap');
    assert.equal(snap.zoneId, 'lorencia');

    // 3. Unique guest name protection (cannot spoof existing account/player name)
    wsGuest = await connectWs(wsUrl);
    await wsGuest.waitFor(m => m.t === 'hello');
    wsGuest.sendJson({ t: 'auth_guest', name: 'HeroOne', classId: 'dw', factionId: 'legion' });
    const guestOk = await wsGuest.waitFor(m => m.t === 'auth_ok');
    assert.notEqual(guestOk.assignedName.toLowerCase(), 'heroone', 'Guest name collision must be disambiguated');

    // 4. Non-admin cannot invoke trigger_invasion or admin_cmd
    wsHero.sendJson({ t: 'trigger_invasion', zoneId: 'lorencia' });
    const denyInv = await wsHero.waitFor(m => m.t === 'chat' && /Administradores/i.test(m.text));
    assert.ok(denyInv.text.includes('Administradores'));

    // 5. Speed-hack detection -> server sends pos_correct rubberband!
    wsHero.sendJson({ t: 'move', zoneId: 'lorencia', x: 220, y: 2, z: 220, yaw: 0, isMoving: true, sprinting: true });
    const corr = await wsHero.waitFor(m => m.t === 'pos_correct');
    assert.ok(Math.hypot(corr.x - 220, corr.z - 220) > 100, 'Server rubberbanded speed-hack teleport');

    // 6. Authoritative Mob Combat: hacked dmg=35000 is ignored, real Lv.1 damage applied!
    const targetMob = app.world.zones.lorencia.mobs.find(m => !m.dead);
    const prevHp = targetMob.hp;
    // Place hero right next to mob on server for valid range test
    const heroSess = [...app.world.zones.lorencia.mobs].length ? app.world.cb.getPlayerById(heroOk.id) : null;
    heroSess.x = targetMob.x + 2;
    heroSess.z = targetMob.z;
    wsHero.sendJson({ t: 'mob_hit', mobUid: targetMob.uid, dmg: 35000, skillIdx: 0, castSeq: 1 });
    const hitFloat = await wsHero.waitFor(m => m.t === 'float_text');
    const numericDmg = parseInt(hitFloat.text, 10);
    assert.ok(numericDmg > 0 && numericDmg < 250, `Hacked 35000 dmg must be replaced by server Lv1 dmg, got ${numericDmg}`);
    assert.ok(prevHp - targetMob.hp === numericDmg || targetMob.dead);

    // 7. Full Authoritative Direct Trade with Double Confirmation between Admin & Hero
    wsAdmin.sendJson({ t: 'trade_request', targetId: heroOk.id });
    const trInv = await wsHero.waitFor(m => m.t === 'trade_invite');
    wsHero.sendJson({ t: 'trade_accept', tradeId: trInv.tradeId });
    await wsAdmin.waitFor(m => m.t === 'trade_state');
    await wsHero.waitFor(m => m.t === 'trade_state');

    wsAdmin.sendJson({ t: 'trade_update', zen: 0, itemUids: ['adm_sw_1'] });
    await wsHero.waitFor(m => m.t === 'trade_state' && m.theirs.items.length === 1);
    wsHero.sendJson({ t: 'trade_update', zen: 200, itemUids: [] });
    await wsAdmin.waitFor(m => m.t === 'trade_state' && m.theirs.zen === 200);

    wsAdmin.sendJson({ t: 'trade_lock' });
    wsHero.sendJson({ t: 'trade_lock' });
    await wsAdmin.waitFor(m => m.t === 'trade_state' && m.mine.locked && m.theirs.locked);

    wsAdmin.sendJson({ t: 'trade_confirm' });
    wsHero.sendJson({ t: 'trade_confirm' });
    const doneHero = await wsHero.waitFor(m => m.t === 'trade_complete');
    assert.equal(doneHero.zen, 800);
    assert.ok(doneHero.inventory.some(i => i.uid === 'adm_sw_1'));

    // 8. Admin Metrics Endpoint protected by token
    const unauthMetrics = await fetch(`${baseHttp}/api/admin/metrics`);
    assert.equal(unauthMetrics.status, 403);
    const authMetrics = await fetch(`${baseHttp}/api/admin/metrics`, {
      headers: { 'x-admin-token': admOk.sessionToken }
    }).then(r => r.json());
    assert.equal(authMetrics.ok, true);
    assert.ok(authMetrics.security.antiCheatAlerts >= 1);
  } finally {
    wsAdmin?.close();
    wsHero?.close();
    wsGuest?.close();
    await app.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
