import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { createGameServer } from '../server/app.js';
import { RealmDB } from '../server/db.js';
import { grantAbyssClearReward } from '../server/economy.js';
import { createAuthoritativeStarterCharacter } from '../shared/rules.js';
import { LOUIS_CUSTOM_SKINS, SET_LABELS, normalizeSkinId } from '../src/data/items.js';

function tmp(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function connectWs(port) {
  return new Promise((resolve, reject) => {
    const key = crypto.randomBytes(16).toString('base64');
    const req = http.request({
      hostname: '127.0.0.1',
      port,
      path: '/ws',
      headers: {
        Upgrade: 'websocket',
        Connection: 'Upgrade',
        'Sec-WebSocket-Key': key,
        'Sec-WebSocket-Version': '13'
      }
    });
    req.on('upgrade', (res, socket, head) => {
      let buf = head && head.length ? Buffer.from(head) : Buffer.alloc(0);
      const msgs = [];
      const waiters = [];

      const flushWaiters = () => {
        for (let i = waiters.length - 1; i >= 0; i--) {
          const w = waiters[i];
          const idx = msgs.findIndex(w.pred);
          if (idx >= 0) {
            const [hit] = msgs.splice(idx, 1);
            clearTimeout(w.timer);
            waiters.splice(i, 1);
            w.resolve(hit);
          }
        }
      };

      const parse = () => {
        while (buf.length >= 2) {
          const b0 = buf[0];
          const b1 = buf[1];
          const op = b0 & 0x0f;
          const masked = (b1 & 0x80) !== 0;
          let len = b1 & 0x7f;
          let off = 2;
          if (len === 126) {
            if (buf.length < 4) return;
            len = buf.readUInt16BE(2);
            off = 4;
          } else if (len === 127) {
            if (buf.length < 10) return;
            len = Number(buf.readBigUInt64BE(2));
            off = 10;
          }
          const mOff = masked ? 4 : 0;
          if (buf.length < off + mOff + len) return;
          const payload = buf.subarray(off + mOff, off + mOff + len);
          buf = buf.subarray(off + mOff + len);
          if (op === 1) {
            try {
              msgs.push(JSON.parse(payload.toString('utf8')));
              flushWaiters();
            } catch {}
          } else if (op === 8) {
            socket.end();
            return;
          }
        }
      };

      socket.on('data', chunk => {
        buf = Buffer.concat([buf, chunk]);
        parse();
      });
      parse();

      const sendJson = obj => {
        const data = Buffer.from(JSON.stringify(obj), 'utf8');
        const mask = crypto.randomBytes(4);
        const hdr = data.length < 126
          ? Buffer.from([0x81, 0x80 | data.length])
          : Buffer.from([0x81, 0x80 | 126, (data.length >> 8) & 0xff, data.length & 0xff]);
        const maskedData = Buffer.alloc(data.length);
        for (let i = 0; i < data.length; i++) maskedData[i] = data[i] ^ mask[i & 3];
        socket.write(Buffer.concat([hdr, mask, maskedData]));
      };

      const waitFor = (pred, timeoutMs = 4000) => {
        const idx = msgs.findIndex(pred);
        if (idx >= 0) return Promise.resolve(msgs.splice(idx, 1)[0]);
        return new Promise((resW, rejW) => {
          const timer = setTimeout(() => {
            const wi = waiters.indexOf(entry);
            if (wi >= 0) waiters.splice(wi, 1);
            rejW(new Error('WS waitFor timeout'));
          }, timeoutMs);
          const entry = { pred, resolve: resW, timer };
          waiters.push(entry);
        });
      };

      resolve({ socket, msgs, sendJson, waitFor, close: () => { try { socket.destroy(); } catch {} } });
    });
    req.on('error', reject);
    req.end();
  });
}

test('Audit 13 dic [Alto #1]: el permiso de teletransporte tras cambio de zona no permite saltar 250u lejos del spawn', async () => {
  const dir = tmp('mu-sec2-tp-');
  const app = createGameServer({ port: 0, host: '127.0.0.1', dataDir: dir, dbFileName: 'tp.sqlite', allowSourceFallback: false });
  const { port } = await app.start();
  let ws;
  try {
    ws = await connectWs(port);
    ws.sendJson({ t: 'auth_register', username: 'tpuser', password: 'password123', playerName: 'JumpTest', classId: 'dk', factionId: 'alliance' });
    await ws.waitFor(m => m.t === 'auth_ok');
    // Elevate level to enter Noria cleanly
    const acc = app.db.getAccount('tpuser');
    app.db.setCharacterTrusted('tpuser', { ...acc.character, level: 25 });
    const sess = [...app.onlinePlayers.values()].find(p => p.accountKey === 'tpuser');
    sess.level = 25;

    ws.sendJson({ t: 'zone_travel', zoneId: 'noria' });
    await ws.waitFor(m => m.t === 'zone_snap' && m.zoneId === 'noria');
    assert.ok(sess.allowTeleportUntil > Date.now(), 'Debe existir grant al entrar a Noria');

    // Attempt 250u teleport exploit while the 4.5s grant is active!
    ws.sendJson({ t: 'move', zoneId: 'noria', x: sess.x + 250, y: 0, z: sess.z + 250, teleportReason: 'zone' });
    const corr = await ws.waitFor(m => m.t === 'pos_correct');
    assert.equal(corr.zoneId, 'noria');
    assert.ok(Math.hypot(sess.x - corr.x, sess.z - corr.z) < 1, 'Servidor debe rechazar el salto de 250u');
    assert.ok(Math.hypot(sess.x - (sess.serverTeleportTarget?.x ?? corr.x), sess.z - (sess.serverTeleportTarget?.z ?? corr.z)) <= 10);
  } finally {
    ws?.close();
    await app.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Audit 13 dic [Alto #2 + Medio #3]: combos sin secuencia se rechazan, skillIdx -1 y ranuras buff/blink no pegan', async () => {
  const dir = tmp('mu-sec2-combo-');
  const app = createGameServer({ port: 0, host: '127.0.0.1', dataDir: dir, dbFileName: 'combo.sqlite', allowSourceFallback: false });
  const { port } = await app.start();
  let ws;
  try {
    ws = await connectWs(port);
    ws.sendJson({ t: 'auth_register', username: 'combodk', password: 'password123', playerName: 'BladeTest', classId: 'dk', factionId: 'alliance' });
    await ws.waitFor(m => m.t === 'auth_ok');
    const sess = [...app.onlinePlayers.values()].find(p => p.accountKey === 'combodk');
    const mob = app.world.zones.lorencia.mobs.find(m => !m.dead);
    assert.ok(mob);
    sess.x = mob.x;
    sess.z = mob.z;
    sess.mp = 200;
    const hpStart = mob.hp;

    // 1) Forged combo with zero prior skills MUST be rejected!
    const fakeCombo = app.world.handleMobDamage(sess, { mobUid: mob.uid, skillIdx: 2, isCombo: true, castSeq: 100 });
    assert.equal(fakeCombo.ok, false);
    assert.equal(fakeCombo.reason, 'combo_unearned');
    assert.equal(mob.hp, hpStart);

    // 2) Buff slots 4 (Swell Life) & 5 (Fortress) MUST be rejected as attack channels!
    const buff4 = app.world.handleMobDamage(sess, { mobUid: mob.uid, skillIdx: 4, castSeq: 101 });
    assert.equal(buff4.ok, false);
    assert.equal(buff4.reason, 'non_damage_skill');
    const buff5 = app.world.handleMobDamage(sess, { mobUid: mob.uid, skillIdx: 5, castSeq: 102 });
    assert.equal(buff5.ok, false);
    assert.equal(buff5.reason, 'non_damage_skill');

    // 3) skillIdx -1 normalizes to 0 and CANNOT bypass slot 0 cooldown!
    const hit0 = app.world.handleMobDamage(sess, { mobUid: mob.uid, skillIdx: 0, castSeq: 103 });
    assert.equal(hit0.ok, true);
    const negHit = app.world.handleMobDamage(sess, { mobUid: mob.uid, skillIdx: -1, castSeq: 104 });
    assert.equal(negHit.ok, false, 'skillIdx -1 debe compartir cooldown con 0 y no abrir un canal extra');

    // 4) Legitimate DK combo sequence [0 -> 1 -> 2] EARNS combo detonation!
    mob.hp = mob.maxHp;
    sess.skillLastCast = {};
    sess.lastGcdAt = 0;
    sess.comboState = null;
    assert.equal(app.world.handleMobDamage(sess, { mobUid: mob.uid, skillIdx: 0, castSeq: 201 }).ok, true);
    sess.lastGcdAt = 0;
    assert.equal(app.world.handleMobDamage(sess, { mobUid: mob.uid, skillIdx: 1, castSeq: 202 }).ok, true);
    sess.lastGcdAt = 0;
    assert.equal(app.world.handleMobDamage(sess, { mobUid: mob.uid, skillIdx: 2, castSeq: 203 }).ok, true);
    const realCombo = app.world.handleMobDamage(sess, { mobUid: mob.uid, skillIdx: 2, isCombo: true, castSeq: 204 });
    assert.equal(realCombo.ok, true, 'Combo legítimo tras secuencia [0,1,2] debe aceptarse');

    // Immediately trying a second combo without rebuilding sequence must fail
    const secondCombo = app.world.handleMobDamage(sess, { mobUid: mob.uid, skillIdx: 2, isCombo: true, castSeq: 205 });
    assert.equal(secondCombo.ok, false);
    assert.equal(secondCombo.reason, 'combo_unearned');
  } finally {
    ws?.close();
    await app.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Audit 13 dic [Medio #4 + #5]: tope diario de Abismos y bloqueo remoto de los 5 eventos desde otra zona', async () => {
  const dir = tmp('mu-sec2-events-');
  const app = createGameServer({ port: 0, host: '127.0.0.1', dataDir: dir, dbFileName: 'ev.sqlite', allowSourceFallback: false });
  const { port } = await app.start();
  let ws;
  try {
    ws = await connectWs(port);
    ws.sendJson({ t: 'auth_register', username: 'evspam', password: 'password123', playerName: 'EvTester', classId: 'dw', factionId: 'alliance' });
    await ws.waitFor(m => m.t === 'auth_ok');

    // Sitting in Lorencia: attempting to trigger any of the 5 zone events must be blocked!
    for (const trig of ['trigger_devilsquare', 'trigger_chaoscastle', 'trigger_illusiontemple', 'trigger_doppelganger', 'trigger_imperialguardian']) {
      ws.sendJson({ t: trig });
      const denied = await ws.waitFor(m => m.t === 'chat' && /Debes entrar primero/i.test(m.text));
      assert.ok(denied, `${trig} desde Lorencia debe ser rechazado`);
    }

    // Abyss daily lock: 1st clear of Tier 1 grants loot; 2nd clear same day is dailyLocked (0 extra loot/zen/seals)
    const char = createAuthoritativeStarterCharacter({ playerName: 'AbyssHero', classId: 'dk', factionId: 'alliance' });
    char.level = 45;
    const fakeSess = { authChar: char, accountKey: null, level: 45 };
    const r1 = grantAbyssClearReward(fakeSess, 1, null, () => 0.4);
    assert.equal(r1.dailyLocked, false);
    assert.ok(r1.item && r1.zen > 0);
    const r2 = grantAbyssClearReward(fakeSess, 1, null, () => 0.4);
    assert.equal(r2.dailyLocked, true);
    assert.equal(r2.dailyReason, 'tier_claimed');
    assert.equal(r2.item, null);
    assert.equal(r2.zen, 0);
    // Daily cap across distinct tiers: claims 2 & 3 succeed, 4th distinct tier same day hits daily_cap!
    assert.equal(grantAbyssClearReward(fakeSess, 2, null, () => 0.4).dailyLocked, false);
    assert.equal(grantAbyssClearReward(fakeSess, 3, null, () => 0.4).dailyLocked, false);
    const r4 = grantAbyssClearReward(fakeSess, 4, null, () => 0.4);
    assert.equal(r4.dailyLocked, true);
    assert.equal(r4.dailyReason, 'daily_cap');
  } finally {
    ws?.close();
    await app.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Audit 13 dic [Medio #6 + Bajo #10 + Legal]: caducidad de token 30d, nombres reservados en héroes/invitados y skins renombradas', async () => {
  const dir = tmp('mu-sec2-db-');
  const db = new RealmDB({ dataDir: dir, dbFileName: 'tok.sqlite' });
  try {
    const reg = await db.register('validplayer', 'password123');
    assert.equal(reg.ok, true);
    const tok = reg.account.sessionToken;
    // Fresh token works
    assert.equal(db.loginWithToken(tok).ok, true);
    // Expired token (>30 days) fails
    const after31Days = Date.now() + 31 * 24 * 60 * 60 * 1000;
    const exp = db.loginWithToken(tok, after31Days);
    assert.equal(exp.ok, false);
    assert.equal(exp.tokenInvalid, true);

    // Reserved staff names blocked on character creation
    for (const badHero of ['Admin', 'GM', 'Moderador', 'Game Master']) {
      const c = db.createAccountCharacter('validplayer', { playerName: badHero, classId: 'dk', factionId: 'alliance' });
      assert.equal(c.ok, false, `Hero name "${badHero}" must be rejected`);
    }
    const okHero = db.createAccountCharacter('validplayer', { playerName: 'Valerius', classId: 'dk', factionId: 'alliance' });
    assert.equal(okHero.ok, true);
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }

  // Guest name impersonation test on live server
  const dir2 = tmp('mu-sec2-guest-');
  const app = createGameServer({ port: 0, host: '127.0.0.1', dataDir: dir2, dbFileName: 'g.sqlite', allowSourceFallback: false });
  const { port } = await app.start();
  let ws;
  try {
    ws = await connectWs(port);
    ws.sendJson({ t: 'auth_guest', name: 'Admin', classId: 'dk', factionId: 'alliance' });
    const ok = await ws.waitFor(m => m.t === 'auth_ok');
    assert.ok(!/^admin/i.test(ok.name), `Guest name must not impersonate Admin, got "${ok.name}"`);
  } finally {
    ws?.close();
    await app.stop();
    fs.rmSync(dir2, { recursive: true, force: true });
  }

  // Copyrighted skin names removed from player-facing catalogs, legacy aliases still migrate cleanly
  const skinDump = JSON.stringify({ LOUIS_CUSTOM_SKINS, SET_LABELS });
  assert.doesNotMatch(skinDump, /sasuke|freddy/i, 'No copyrighted anime/movie skin names in player-facing catalogs');
  assert.equal(normalizeSkinId('skin_sasuke'), 'skin_shadow_shinobi');
  assert.equal(normalizeSkinId('skin_freddy'), 'skin_crimson_nightmare');
});
