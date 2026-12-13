import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { escapeHtml, sanitizePlainText, cleanPlayerText, evaluateChatSpam } from '../shared/escape.js';
import { RealmDB } from '../server/db.js';
import { AuthRateLimiter, isEnvAdmin, isReservedAccountName, SECURITY_HEADERS } from '../server/security.js';
import { validateClientMessage } from '../shared/protocol.js';
import { validateMoveStep, sanitizeCharacterSave, createAuthoritativeStarterCharacter } from '../shared/rules.js';
import { createGameServer } from '../server/app.js';

const tmp = prefix => fs.mkdtempSync(path.join(os.tmpdir(), prefix));

test('escapeHtml neutraliza payloads XSS típicos (img onerror, script, atributos)', () => {
  const p1 = escapeHtml('<img src=x onerror=fetch(1)>');
  assert.equal(p1.includes('<'), false);
  assert.equal(p1, '&lt;img src=x onerror=fetch(1)&gt;');
  const p2 = escapeHtml('<script>alert("x")</script>');
  assert.equal(/<script/i.test(p2), false);
  assert.equal(escapeHtml(`" onmouseover='x'`), '&quot; onmouseover=&#39;x&#39;');
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(undefined), '');
  assert.equal(escapeHtml(42), '42');
  assert.equal(sanitizePlainText('hola\u0000\u0007   mundo'), 'hola mundo');
});

test('evaluateChatSpam bloquea duplicados, floods y normaliza MAYÚSCULAS', () => {
  const tr = {};
  const t0 = 1_000_000;
  assert.equal(evaluateChatSpam(tr, 'hola reino', t0).ok, true);
  const dup = evaluateChatSpam(tr, 'HOLA reino', t0 + 1000);
  assert.equal(dup.ok, false);
  assert.equal(dup.reason, 'duplicate');
  assert.ok(dup.msg);
  // Tras la ventana de duplicado vuelve a permitirse
  assert.equal(evaluateChatSpam(tr, 'hola reino', t0 + 5000).ok, true);

  const fl = {};
  for (let i = 0; i < 4; i++) assert.equal(evaluateChatSpam(fl, `msg ${i}`, t0 + i * 100).ok, true);
  const flood = evaluateChatSpam(fl, 'msg 5', t0 + 500);
  assert.equal(flood.ok, false);
  assert.equal(flood.reason, 'flood');

  const caps = evaluateChatSpam({}, 'VENDO ALAS NIVEL DOS BARATAS', t0);
  assert.equal(caps.ok, true);
  assert.equal(caps.text, 'Vendo alas nivel dos baratas');
  assert.equal(evaluateChatSpam({}, '   ', t0).ok, false);
});

test('RealmDB: sin cuentas admin por defecto, nombres reservados bloqueados, admin solo por config', async () => {
  const dir = tmp('mu-sec-db-');
  const db = new RealmDB({ dataDir: dir, dbFileName: 'sec.sqlite' });
  try {
    for (const name of ['admin', 'gm', 'root', 'Administrador', 'webzen']) {
      const r = await db.register(name, 'pass1234', { playerName: name, classId: 'dk', factionId: 'alliance' });
      assert.equal(r.ok, false, `"${name}" debe estar reservado`);
    }
    const r = await db.register('cousher', 'pass1234', { playerName: 'Cou', classId: 'dk', factionId: 'alliance' });
    assert.equal(r.ok, true);
    assert.equal(!!r.account.isAdmin, false, 'Sin ADMIN_ACCOUNTS nadie es admin');
  } finally {
    db.close();
  }

  const dir2 = tmp('mu-sec-db2-');
  const db2 = new RealmDB({ dataDir: dir2, dbFileName: 'sec2.sqlite', adminAccounts: ['cousher', 'admin'] });
  try {
    const r = await db2.register('cousher', 'pass1234', { playerName: 'Cou', classId: 'dk', factionId: 'alliance' });
    assert.equal(r.ok, true);
    assert.equal(!!r.account.isAdmin, true, 'Admin configurado explícitamente');
    const rAdm = await db2.register('admin', 'pass1234', { playerName: 'Adm', classId: 'dw', factionId: 'alliance' });
    assert.equal(rAdm.ok, true, 'Un nombre reservado configurado como admin sí puede registrarse');
    const rGm = await db2.register('gm', 'pass1234', { playerName: 'Gm', classId: 'dw', factionId: 'alliance' });
    assert.equal(rGm.ok, false);
  } finally {
    db2.close();
  }

  assert.equal(isReservedAccountName('ROOT'), true);
  assert.equal(isReservedAccountName('heroe'), false);
  assert.equal(isReservedAccountName('admin', new Set(['admin'])), false);
});

test('AuthRateLimiter.getClientIp solo confía en X-Forwarded-For detrás de proxy loopback', () => {
  const rl = new AuthRateLimiter();
  const viaProxy = { socket: { remoteAddress: '127.0.0.1' }, headers: { 'x-forwarded-for': '1.2.3.4, 9.9.9.9' } };
  assert.equal(rl.getClientIp(viaProxy), '9.9.9.9', 'Usa el último salto (el que añade nginx)');
  const direct = { socket: { remoteAddress: '203.0.113.7' }, headers: { 'x-forwarded-for': '1.1.1.1' } };
  if (process.env.TRUST_PROXY !== '1') {
    assert.equal(rl.getClientIp(direct), '203.0.113.7', 'Cliente directo no puede falsear su IP');
  }
  // Bloqueo por fuerza bruta
  const ip = '198.51.100.1';
  for (let i = 0; i < 8; i++) rl.recordFailure(ip);
  assert.equal(rl.check(ip).allowed, false);
});

test('Cabeceras de seguridad: CSP estricta, sin framing y nosniff', () => {
  const csp = SECURITY_HEADERS['Content-Security-Policy'];
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /script-src 'self'(;|$)/, 'Sin unsafe-inline/eval en scripts');
  assert.doesNotMatch(csp, /script-src[^;]*unsafe/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /form-action 'self'/);
  assert.match(csp, /connect-src[^;]*blob:/, 'GLTFLoader necesita blob: para texturas embebidas en .glb');
  assert.equal(SECURITY_HEADERS['X-Frame-Options'], 'DENY');
  assert.equal(SECURITY_HEADERS['X-Content-Type-Options'], 'nosniff');
});

test('HTTP real: los estáticos servidos llevan CSP + X-Frame-Options', async () => {
  const dir = tmp('mu-sec-http-');
  const app = createGameServer({ port: 0, host: '127.0.0.1', dataDir: dir, dbFileName: 'http.sqlite', allowSourceFallback: true });
  const { port } = await app.start();
  try {
    const res = await fetch(`http://127.0.0.1:${port}/assets/maps/lorencia/terrain.bin`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-security-policy') || '', /frame-ancestors 'none'/);
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    await res.arrayBuffer();
  } finally {
    await app.stop();
  }
});

test('Teletransportes autoritativos: el cliente no puede auto-concederse un portal/zona ni saltar lejos del destino fijado', () => {
  const a = { x: 0, z: 0 };
  const far = { x: 400, z: 400 };
  for (const reason of ['portal', 'zone', 'respawn']) {
    assert.equal(validateMoveStep(a, far, 0.1, { teleportReason: reason }).ok, false, `${reason} sin grant debe fallar`);
    assert.equal(validateMoveStep(a, far, 0.1, { teleportReason: reason, serverTeleportGrant: true }).ok, false, `${reason} sin destino fijo del servidor debe fallar`);
    assert.equal(validateMoveStep(a, { x: 405, z: 402 }, 0.1, { teleportReason: reason, serverTeleportGrant: true, serverTeleportTarget: far }).ok, true, `${reason} dentro de 10u del destino fijado debe pasar`);
    assert.equal(validateMoveStep(a, { x: 150, z: 150 }, 0.1, { teleportReason: reason, serverTeleportGrant: true, serverTeleportTarget: far }).ok, false, `${reason} a 250u del destino fijado debe fallar`);
  }
  assert.equal(validateMoveStep(a, { x: 60, z: 0 }, 0.1, { teleportReason: 'blink' }).ok, false, 'Blink limitado a 20u');
  assert.equal(validateMoveStep(a, { x: 3, z: 0 }, 0.2).ok, true);
});

test('sanitizeCharacterSave ignora zoneId / visitedZones / Zen enviados por el cliente', () => {
  const prev = createAuthoritativeStarterCharacter({ playerName: 'Heroe', classId: 'dk', factionId: 'alliance' });
  prev.zoneId = 'lorencia';
  prev.visitedZones = { lorencia: true };
  const hacked = {
    ...prev,
    zoneId: 'kanturu',
    visitedZones: { lorencia: true, kanturu: true, icarus: true },
    zen: 99_999_999,
    level: 400
  };
  const out = sanitizeCharacterSave(prev, hacked);
  assert.equal(out.zoneId, 'lorencia');
  assert.equal(!!out.visitedZones.kanturu, false);
  assert.equal(!!out.visitedZones.icarus, false);
  assert.equal(out.zen, prev.zen);
  assert.equal(out.level, prev.level);
});

test('Defensa en profundidad: cleanPlayerText neutraliza HTML en protocolo y servidor', () => {
  const payload = '<img src=x onerror="fetch(`//e.vil/`)">';
  assert.doesNotMatch(cleanPlayerText(payload, 72), /[<>"'`]/);

  const lfg = validateClientMessage({ t: 'lfg_post', note: payload, activity: '<svg/onload=x()>' });
  assert.equal(lfg.ok, true);
  assert.doesNotMatch(lfg.msg.note, /[<>"'`]/);
  assert.doesNotMatch(lfg.msg.activity, /[<>]/);

  const guild = validateClientMessage({ t: 'guild_create', name: '<svg/onload=a()>', tag: 'AB' });
  assert.doesNotMatch(guild.msg.name, /[<>]/);

  const create = validateClientMessage({ t: 'char_create', name: '<svg/onload=a()>', classId: 'dk', factionId: 'alliance' });
  assert.doesNotMatch(create.msg.name, /[<>]/);

  const starter = createAuthoritativeStarterCharacter({ playerName: '<b>Evil</b>', classId: 'dk', factionId: 'alliance' });
  assert.doesNotMatch(starter.playerName, /[<>]/);
});

test('Nombres oficiales reservados completos y evaluación en vivo de ADMIN_ACCOUNTS', () => {
  for (const name of ['admin', 'mod', 'server', 'servidor', 'support', 'soporte', 'staff']) {
    assert.equal(isReservedAccountName(name), true, `${name} debe estar reservado`);
  }
  assert.equal(isReservedAccountName('marcel'), false);

  const prevEnv = process.env.ADMIN_ACCOUNTS;
  try {
    process.env.ADMIN_ACCOUNTS = '';
    assert.equal(isEnvAdmin('livegm'), false);
    process.env.ADMIN_ACCOUNTS = 'LiveGM, otro';
    assert.equal(isEnvAdmin('livegm'), true);
    assert.equal(isEnvAdmin('otro'), true);
    assert.equal(isEnvAdmin('admin'), false);
  } finally {
    if (prevEnv === undefined) delete process.env.ADMIN_ACCOUNTS;
    else process.env.ADMIN_ACCOUNTS = prevEnv;
  }
});
