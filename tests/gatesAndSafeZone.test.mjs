import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createGameServer } from '../server/app.js';
import { ZONES, LOUIS_PHYSICAL_GATES, LOUIS_ZONE_WARPS, findGateById, findWarpById } from '../src/data/world.js';
import { registerMuTerrainBuffer, isMuWalkable } from '../src/engine/muMapData.js';

function connectWs(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const msgs = [];
    ws.addEventListener('message', ev => {
      try { msgs.push(JSON.parse(String(ev.data))); } catch {}
    });
    ws.addEventListener('open', () => resolve({
      ws,
      msgs,
      send(obj) { ws.send(JSON.stringify(obj)); },
      async waitFor(pred, timeoutMs = 4000) {
        const t0 = Date.now();
        while (Date.now() - t0 < timeoutMs) {
          const idx = msgs.findIndex(pred);
          if (idx >= 0) return msgs.splice(idx, 1)[0];
          await new Promise(r => setTimeout(r, 15));
        }
        throw new Error('Timeout waiting for WS message');
      }
    }));
    ws.addEventListener('error', reject);
  });
}

test('All 73 Louis S6 Update 43 Gate.txt physical gates and Move.txt warps have 100% walkable coordinates in terrain.bin', () => {
  assert.ok(LOUIS_PHYSICAL_GATES.length >= 70, `Expected >= 70 Louis physical gates, got ${LOUIS_PHYSICAL_GATES.length}`);

  const loaded = new Set();
  const ensureTerrain = zId => {
    if (loaded.has(zId)) return;
    loaded.add(zId);
    const p = path.join('assets', 'maps', zId, 'terrain.bin');
    if (fs.existsSync(p)) registerMuTerrainBuffer(zId, fs.readFileSync(p));
  };

  // Verify Lost Tower has all 6 sequential floor-to-floor gates + Devias exit + Icarus summit exit
  const ltGates = (ZONES.losttower.portals || []).filter(p => p.isLouisGate);
  assert.equal(ltGates.length, 8, 'Lost Tower must expose all 8 official Gate.txt portals (LT1->7, Devias, Icarus)');
  assert.equal(ltGates.filter(g => g.sameMap).length, 6, 'Lost Tower must expose 6 internal same-map floor portals');

  // Verify Dungeon has 6 internal same-map floor portals + Lorencia exit
  const dunGates = (ZONES.dungeon.portals || []).filter(p => p.isLouisGate);
  assert.equal(dunGates.filter(g => g.sameMap).length, 6, 'Dungeon must expose 6 internal same-map portals (D1<->D2<->D3)');

  // Verify Swamp of Calmness has 8 internal portals connecting Plaza <-> 4 Elemental Wings
  const swpGates = (ZONES.swamp.portals || []).filter(p => p.isLouisGate);
  assert.equal(swpGates.filter(g => g.sameMap).length, 8, 'Swamp of Calmness must expose 8 internal wing portals');

  for (const gate of LOUIS_PHYSICAL_GATES) {
    assert.ok(ZONES[gate.zoneId], `Unknown source zone ${gate.zoneId}`);
    assert.ok(ZONES[gate.target], `Unknown target zone ${gate.target}`);
    assert.ok((ZONES[gate.zoneId].portals || []).some(p => p.id === gate.id), `Gate ${gate.id} missing from ZONES.${gate.zoneId}.portals`);
    ensureTerrain(gate.zoneId);
    ensureTerrain(gate.target);
    assert.equal(isMuWalkable(gate.zoneId, gate.x, gate.z), true, `Gate ${gate.id} entrance not walkable in ${gate.zoneId}`);
    assert.equal(isMuWalkable(gate.target, gate.destX, gate.destZ), true, `Gate ${gate.id} destination not walkable in ${gate.target}`);
  }

  for (const [zId, list] of Object.entries(LOUIS_ZONE_WARPS)) {
    assert.ok(ZONES[zId], `Unknown warp zone ${zId}`);
    ensureTerrain(zId);
    for (const w of list) {
      assert.equal(isMuWalkable(zId, w.x, w.z), true, `Warp ${w.id} not walkable in ${zId}`);
    }
  }
});

test('Authoritative WS server handles Lost Tower multi-floor same-map gates, LT7->Icarus border gate, Move.txt warps & blocks remote gate abuse', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mu-gates-e2e-'));
  const app = createGameServer({ port: 0, host: '127.0.0.1', dataDir: tmpDir, dbFileName: 'test.sqlite' });
  const info = await app.start();
  let client = null;
  try {
    client = await connectWs(`ws://127.0.0.1:${info.port}/ws`);
    client.send({ t: 'auth_guest', name: 'GateExplorer', classId: 'dk', factionId: 'alliance' });
    const ok = await client.waitFor(m => m.t === 'auth_ok');
    const sess = app.onlinePlayers.get(ok.id);
    sess.level = 55;
    if (sess.authChar) sess.authChar.level = 55;

    // 1. Travel to Lost Tower Floor 1
    client.send({ t: 'zone_travel', zoneId: 'losttower', via: 'map' });
    await client.waitFor(m => m.t === 'zone_snap' && m.zoneId === 'losttower');
    assert.equal(sess.zoneId, 'losttower');

    // 2. Remote abuse check: trying to use LT1->LT2 gate_30 while still at LT1 spawn (far away) MUST be rejected!
    const startX = sess.x;
    const startZ = sess.z;
    client.send({ t: 'zone_travel', zoneId: 'losttower', via: 'portal', gateId: 'gate_30' });
    await new Promise(r => setTimeout(r, 80));
    assert.equal(sess.x, startX, 'Remote gate_30 travel must be rejected when not near gate');
    assert.equal(sess.z, startZ);

    // 3. Standing directly at LT1->LT2 gate_30 and entering it teleports player to exact LT2 coordinates!
    const gate30 = findGateById('losttower', 'gate_30');
    sess.x = gate30.x;
    sess.z = gate30.z;
    client.msgs.length = 0;
    client.send({ t: 'zone_travel', zoneId: 'losttower', via: 'portal', gateId: 'gate_30' });
    const pos2 = await client.waitFor(m => m.t === 'pos_correct' && m.zoneId === 'losttower');
    assert.ok(Math.hypot(pos2.x - gate30.destX, pos2.z - gate30.destZ) < 0.2, 'Must land at exact LT2 gate destination');
    assert.ok(Math.hypot(sess.x - gate30.destX, sess.z - gate30.destZ) < 0.2);

    // 4. Using Move.txt warp lt_7 jumps to Lost Tower 7; then walking through gate_62 enters Icarus at exact arrival tile!
    const warpLt7 = findWarpById('losttower', 'lt_7');
    client.msgs.length = 0;
    client.send({ t: 'zone_travel', zoneId: 'losttower', via: 'map', warpId: 'lt_7' });
    const pos7 = await client.waitFor(m => m.t === 'pos_correct' && m.zoneId === 'losttower');
    assert.ok(Math.hypot(pos7.x - warpLt7.x, pos7.z - warpLt7.z) < 0.2, 'Must land at exact LT7 warp coordinates');

    const gate62 = findGateById('losttower', 'gate_62');
    sess.x = gate62.x;
    sess.z = gate62.z;
    client.msgs.length = 0;
    client.send({ t: 'zone_travel', zoneId: 'icarus', via: 'portal', gateId: 'gate_62' });
    const icaSnap = await client.waitFor(m => m.t === 'zone_snap' && m.zoneId === 'icarus');
    assert.equal(icaSnap.zoneId, 'icarus');
    assert.ok(Math.hypot(sess.x - gate62.destX, sess.z - gate62.destZ) < 0.2, 'LT7->Icarus gate must land at exact Icarus arrival tile');
  } finally {
    try { client?.ws?.close(); } catch {}
    await app.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
