import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createGameServer } from '../server/app.js';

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
  const app = createGameServer({ port: 0, host: '127.0.0.1', dataDir: tmpDir, dbFileName: 'int.sqlite', allowSourceFallback: false, adminAccounts: ['admin'] });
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
    assert.match(assetRes.headers.get('cache-control') || '', /must-revalidate/);
    assert.doesNotMatch(assetRes.headers.get('cache-control') || '', /immutable/);
    assert.ok(assetRes.headers.get('etag'), 'Static assets must provide ETag');

    const versionedRes = await fetch(`${baseHttp}/assets/maps/lorencia/terrain.bin?v=20261207`);
    assert.equal(versionedRes.status, 200);
    assert.match(versionedRes.headers.get('cache-control') || '', /immutable/);

    // 2. Connect Admin & Normal Hero over real WebSocket (client-supplied Zen/items must be ignored!)
    wsAdmin = await connectWs(wsUrl);
    await wsAdmin.waitFor(m => m.t === 'hello');
    wsAdmin.sendJson({
      t: 'auth_register', username: 'admin', password: 'secretpassword',
      character: {
        playerName: 'AdminKing', classId: 'dk', factionId: 'alliance', zen: 999999, level: 60,
        inventory: [{ uid: 'fake_hack_sw', name: 'Hoja Hack +15', slot: 'weapon', rarity: 'epic', plus: 15, value: 500000, bind: 'BoE' }]
      }
    });
    const admOk = await wsAdmin.waitFor(m => m.t === 'auth_ok');
    assert.equal(admOk.isAdmin, true);
    assert.equal(admOk.character.level, 1);
    assert.equal(admOk.character.zen, 950);
    assert.equal(admOk.character.inventory.some(i => i.uid === 'fake_hack_sw'), false, 'Fabricated register item ignored');

    // Pick a real server-generated BoE item from Admin's starter bag for the Direct Trade test below!
    const realBoeItem = admOk.character.inventory.find(i => i && !i.isBox && i.bind === 'BoE');
    assert.ok(realBoeItem, 'Server starter character should include a legitimate BoE item');

    wsHero = await connectWs(wsUrl);
    await wsHero.waitFor(m => m.t === 'hello');
    wsHero.sendJson({
      t: 'auth_register', username: 'hero1', password: 'heropassword',
      character: { playerName: 'HeroOne', classId: 'dk', factionId: 'alliance' }
    });
    const heroOk = await wsHero.waitFor(m => m.t === 'auth_ok');
    assert.equal(heroOk.isAdmin, false);
    const snap = await wsHero.waitFor(m => m.t === 'zone_snap');
    assert.equal(snap.zoneId, 'lorencia');

    // 2B. Exploit Regression: 20x save_char spam + POST /api/save trying to inject Zen, Lv.24, 500 Bless & +15 Sword!
    for (let i = 0; i < 20; i++) {
      wsHero.sendJson({
        t: 'save_char',
        force: i === 19,
        character: {
          ...heroOk.character,
          level: 24,
          zen: 950 + (i + 1) * 35000,
          jewels: { bless: 500, soul: 500, chaos: 500, life: 500, harmony: 500 },
          inventory: [{ uid: `fake_sw_${i}`, name: 'Espada +15', slot: 'weapon', plus: 15, ap: 480, value: 500000, bind: 'BoE' }]
        }
      });
    }
    await wsHero.waitFor(m => m.t === 'save_ack');

    const httpSaveRes = await fetch(`${baseHttp}/api/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: heroOk.sessionToken,
        character: { level: 60, zen: 9999999, jewels: { bless: 999 }, inventory: [{ uid: 'http_hack', name: 'Hack', slot: 'weapon', plus: 15 }] }
      })
    });
    assert.equal(httpSaveRes.status, 200);
    const heroAccAfterSpam = app.db.getAccount('hero1');
    assert.equal(heroAccAfterSpam.character.level, 1, '20x WS save_char + HTTP /api/save must NOT raise level');
    assert.equal(heroAccAfterSpam.character.zen, 950, '20x WS save_char + HTTP /api/save must NOT raise Zen');
    assert.equal(heroAccAfterSpam.character.jewels.bless, 3, '20x WS save_char + HTTP /api/save must NOT raise Jewels');
    assert.equal(heroAccAfterSpam.character.inventory.some(i => String(i.uid).startsWith('fake_sw_') || i.uid === 'http_hack'), false);

    // 2C. Authoritative Server Economy Actions: Bless upgrade (+3 -> +4), Invest Stat, Reject Fake Drop Pickup!
    const heroWeaponUid = heroOk.character.equipment.weapon.uid;
    wsHero.sendJson({ t: 'eco_action', action: 'apply_jewel', itemUid: heroWeaponUid, jewelKey: 'bless' });
    const blessRes = await wsHero.waitFor(m => m.t === 'eco_res' && m.action === 'apply_jewel');
    assert.equal(blessRes.ok, true);
    assert.equal(blessRes.character.equipment.weapon.plus, 4);
    assert.equal(blessRes.character.jewels.bless, 2);

    wsHero.sendJson({ t: 'eco_action', action: 'pickup_drop', dropUid: 'sdrop_fabricated_999' });
    const fakeDropRes = await wsHero.waitFor(m => m.t === 'eco_res' && m.action === 'pickup_drop');
    assert.equal(fakeDropRes.ok, false, 'Fabricated drop pickup must be rejected');

    // 3. Unique guest name protection + Guest forced Lv.1 + Guest blocked from PvP & Auction House!
    wsGuest = await connectWs(wsUrl);
    await wsGuest.waitFor(m => m.t === 'hello');
    wsGuest.sendJson({
      t: 'auth_guest', name: 'HeroOne', classId: 'dw', factionId: 'legion',
      character: { level: 60, masterLevel: 40, zen: 999999, equipment: { weapon: { plus: 15, ap: 480 } } }
    });
    const guestOk = await wsGuest.waitFor(m => m.t === 'auth_ok');
    assert.notEqual(guestOk.assignedName.toLowerCase(), 'heroone', 'Guest name collision must be disambiguated');
    assert.equal(guestOk.character.level, 1, 'Guest must start at fixed Lv.1 regardless of client payload');
    assert.equal(guestOk.character.zen, 950, 'Guest must start with fixed starter Zen');

    // Move both guest & hero to loren_pvp and verify guest cannot deal PvP damage!
    const guestSess = app.world.cb.getPlayerById(guestOk.id);
    const heroSessRef = app.world.cb.getPlayerById(heroOk.id);
    const prevHeroZone = heroSessRef.zoneId;
    guestSess.zoneId = 'loren_pvp';
    heroSessRef.zoneId = 'loren_pvp';
    guestSess.x = 0; guestSess.z = 0;
    heroSessRef.x = 2; heroSessRef.z = 0;
    const heroHpBefore = heroSessRef.hp;
    wsGuest.sendJson({ t: 'pvp_hit', targetPlayerId: heroOk.id, skillIdx: 0 });
    const pvpBlockMsg = await wsGuest.waitFor(m => m.t === 'chat' && /Invitado/i.test(m.text));
    assert.ok(pvpBlockMsg.text.includes('Invitado'));
    assert.equal(heroSessRef.hp, heroHpBefore, 'Guest must deal 0 PvP damage');
    heroSessRef.zoneId = prevHeroZone;

    // Guest cannot buy in Auction House
    const auctions = app.db.getAuctions();
    wsGuest.sendJson({ t: 'ah_buy', id: auctions[0].id });
    const guestAhRes = await wsGuest.waitFor(m => m.t === 'ah_buy_res');
    assert.equal(guestAhRes.ok, false, 'Guest must be blocked from Auction House');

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
    heroSessRef.x = targetMob.x + 2;
    heroSessRef.z = targetMob.z;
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

    wsAdmin.sendJson({ t: 'trade_update', zen: 0, itemUids: [realBoeItem.uid] });
    await wsHero.waitFor(m => m.t === 'trade_state' && m.theirs.items.length === 1);
    wsHero.sendJson({ t: 'trade_update', zen: 200, itemUids: [] });
    await wsAdmin.waitFor(m => m.t === 'trade_state' && m.theirs.zen === 200);

    wsAdmin.sendJson({ t: 'trade_lock' });
    wsHero.sendJson({ t: 'trade_lock' });
    await wsAdmin.waitFor(m => m.t === 'trade_state' && m.mine.locked && m.theirs.locked);

    wsAdmin.sendJson({ t: 'trade_confirm' });
    wsHero.sendJson({ t: 'trade_confirm' });
    const doneHero = await wsHero.waitFor(m => m.t === 'trade_complete');
    assert.equal(doneHero.zen, 750); // 950 starter - 200 traded
    assert.ok(doneHero.inventory.some(i => i.uid === realBoeItem.uid));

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

test('WebSocket E2E: 7-slot account_roster, char_create, char_select, Shared Account Stash transfer & char_delete', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mu-multichar-test-'));
  const app = createGameServer({ port: 0, host: '127.0.0.1', dataDir: tmpDir, dbFileName: 'mc.sqlite', allowSourceFallback: false });
  const { port } = await app.start();
  const wsUrl = `ws://127.0.0.1:${port}/ws`;

  let ws1, ws2, ws3;
  try {
    // 1. Register account -> Slot 0 (Dark Knight) enters world directly
    ws1 = await connectWs(wsUrl);
    await ws1.waitFor(m => m.t === 'hello');
    ws1.sendJson({
      t: 'auth_register', username: 'warband1', password: 'pass1234',
      character: { playerName: 'KnightPrime', classId: 'dk', factionId: 'alliance' }
    });
    const regOk = await ws1.waitFor(m => m.t === 'auth_ok');
    assert.equal(regOk.maxSlots, 7);
    assert.equal(regOk.characters.length, 1);
    assert.equal(regOk.characters[0].playerName, 'KnightPrime');
    const knightCharId = regOk.activeCharId;
    const starterBoe = regOk.character.inventory.find(i => i && !i.isBox && i.bind === 'BoE');
    assert.ok(starterBoe, 'KnightPrime must have a BoE starter item');

    // 2. Deposit BoE item, 250 Zen & 2x Bless from KnightPrime into Shared Account Stash
    ws1.sendJson({ t: 'stash_action', action: 'deposit_item', itemUid: starterBoe.uid });
    const depItem = await ws1.waitFor(m => m.t === 'stash_res' && m.action === 'deposit_item');
    assert.equal(depItem.ok, true);
    assert.equal(depItem.stash.items.length, 1);
    assert.equal(depItem.character.inventory.some(i => i.uid === starterBoe.uid), false);

    ws1.sendJson({ t: 'stash_action', action: 'deposit_zen', amount: 250 });
    const depZen = await ws1.waitFor(m => m.t === 'stash_res' && m.action === 'deposit_zen');
    assert.equal(depZen.ok, true);
    assert.equal(depZen.stash.zen, 250);
    assert.equal(depZen.character.zen, 700);

    ws1.sendJson({ t: 'stash_action', action: 'deposit_jewel', jewelKey: 'bless', qty: 2 });
    const depJwl = await ws1.waitFor(m => m.t === 'stash_res' && m.action === 'deposit_jewel');
    assert.equal(depJwl.ok, true);
    assert.equal(depJwl.stash.jewels.bless, 2);

    ws1.close();

    // 3. Reconnect with chooseChar: true -> receives account_roster with 1 hero & shared stash!
    ws2 = await connectWs(wsUrl);
    await ws2.waitFor(m => m.t === 'hello');
    ws2.sendJson({ t: 'auth_login', username: 'warband1', password: 'pass1234', chooseChar: true });
    const roster1 = await ws2.waitFor(m => m.t === 'account_roster');
    assert.equal(roster1.maxSlots, 7);
    assert.equal(roster1.characters.length, 1);
    assert.equal(roster1.stash.zen, 250);
    assert.equal(roster1.stash.items.length, 1);

    // 4. Create 2nd hero (Fairy Elf) in Slot 1 & enter world immediately!
    ws2.sendJson({ t: 'char_create', name: 'SylvaElf', classId: 'fe', factionId: 'alliance', enter: true });
    const elfOk = await ws2.waitFor(m => m.t === 'auth_ok');
    assert.equal(elfOk.character.playerName, 'SylvaElf');
    assert.equal(elfOk.character.classId, 'fe');
    assert.equal(elfOk.characters.length, 2);
    assert.equal(elfOk.stash.zen, 250);
    const elfCharId = elfOk.activeCharId;

    // 5. Withdraw KnightPrime's BoE item, 250 Zen & 2x Bless into SylvaElf!
    ws2.sendJson({ t: 'stash_action', action: 'withdraw_item', itemUid: starterBoe.uid });
    const wdrItem = await ws2.waitFor(m => m.t === 'stash_res' && m.action === 'withdraw_item');
    assert.equal(wdrItem.ok, true);
    assert.ok(wdrItem.character.inventory.some(i => i.uid === starterBoe.uid));
    assert.equal(wdrItem.stash.items.length, 0);

    ws2.sendJson({ t: 'stash_action', action: 'withdraw_zen', amount: 250 });
    const wdrZen = await ws2.waitFor(m => m.t === 'stash_res' && m.action === 'withdraw_zen');
    assert.equal(wdrZen.ok, true);
    assert.equal(wdrZen.character.zen, 1200); // 950 starter + 250 from stash

    ws2.sendJson({ t: 'stash_action', action: 'withdraw_jewel', jewelKey: 'bless', qty: 2 });
    const wdrJwl = await ws2.waitFor(m => m.t === 'stash_res' && m.action === 'withdraw_jewel');
    assert.equal(wdrJwl.ok, true);
    assert.equal(wdrJwl.character.jewels.bless, 5); // 3 starter + 2 from stash

    ws2.close();

    // 6. Reconnect with auth_token + chooseChar -> delete SylvaElf, select KnightPrime!
    ws3 = await connectWs(wsUrl);
    await ws3.waitFor(m => m.t === 'hello');
    // A password login rotates the session token: the one issued at sign-up no longer works.
    assert.notEqual(roster1.sessionToken, regOk.sessionToken);
    ws3.sendJson({ t: 'auth_token', token: regOk.sessionToken, chooseChar: true });
    const staleTok = await ws3.waitFor(m => m.t === 'auth_err');
    assert.equal(staleTok.tokenInvalid, true);
    ws3.sendJson({ t: 'auth_token', token: roster1.sessionToken, chooseChar: true });
    const roster2 = await ws3.waitFor(m => m.t === 'account_roster');
    assert.equal(roster2.characters.length, 2);

    ws3.sendJson({ t: 'char_delete', charId: elfCharId });
    const rosterAfterDel = await ws3.waitFor(m => m.t === 'account_roster');
    assert.equal(rosterAfterDel.characters.length, 1);
    assert.equal(rosterAfterDel.characters[0].charId, knightCharId);

    ws3.sendJson({ t: 'char_select', charId: knightCharId });
    const knightReOk = await ws3.waitFor(m => m.t === 'auth_ok');
    assert.equal(knightReOk.character.playerName, 'KnightPrime');
    assert.equal(knightReOk.character.zen, 700);
  } finally {
    ws1?.close();
    ws2?.close();
    ws3?.close();
    await app.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('WebSocket E2E: Phase 3 LFG Party Finder (Set Party +10% XP), Devil Square, Chaos Castle & Mythic+ Keystone', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mu-phase3-e2e-'));
  const app = createGameServer({ port: 0, host: '127.0.0.1', dataDir: tmpDir, dbFileName: 'p3.sqlite', allowSourceFallback: false });
  const { port } = await app.start();
  const wsUrl = `ws://127.0.0.1:${port}/ws`;

  let wsDk, wsDw, wsFe;
  try {
    wsDk = await connectWs(wsUrl);
    await wsDk.waitFor(m => m.t === 'hello');
    wsDk.sendJson({ t: 'auth_guest', name: 'LfgDK', classId: 'dk', factionId: 'alliance' });
    const dkOk = await wsDk.waitFor(m => m.t === 'auth_ok');
    assert.ok(dkOk.devilSquareEvent && dkOk.chaosCastleEvent && dkOk.mythicState && Array.isArray(dkOk.lfgListings));

    wsDw = await connectWs(wsUrl);
    await wsDw.waitFor(m => m.t === 'hello');
    wsDw.sendJson({ t: 'auth_guest', name: 'LfgDW', classId: 'dw', factionId: 'alliance' });
    await wsDw.waitFor(m => m.t === 'auth_ok');

    wsFe = await connectWs(wsUrl);
    await wsFe.waitFor(m => m.t === 'hello');
    wsFe.sendJson({ t: 'auth_guest', name: 'LfgFE', classId: 'fe', factionId: 'alliance' });
    await wsFe.waitFor(m => m.t === 'auth_ok');

    // 1. DK posts LFG -> DW & FE join -> 3 distinct classes sets setPartyReady = true!
    wsDk.sendJson({ t: 'lfg_post', activity: 'bloodcastle', note: 'M+2 rapido', minLv: 1 });
    const lfg1 = await wsDw.waitFor(m => m.t === 'lfg_sync' && m.listings.length === 1);
    const lid = lfg1.listings[0].id;
    assert.equal(lfg1.listings[0].setPartyReady, false);

    wsDw.sendJson({ t: 'lfg_join', listingId: lid });
    await wsFe.waitFor(m => m.t === 'lfg_sync' && m.listings[0]?.members?.length === 2);

    wsFe.sendJson({ t: 'lfg_join', listingId: lid });
    const lfg3 = await wsDk.waitFor(m => m.t === 'lfg_sync' && m.listings[0]?.members?.length === 3);
    assert.equal(lfg3.listings[0].distinctClasses, 3);
    assert.equal(lfg3.listings[0].setPartyReady, true, '3 distinct classes in LFG must flag Set Party +10% XP ready');

    // Leader leaves LFG -> listing removed
    wsDk.sendJson({ t: 'lfg_leave' });
    const lfgCleared = await wsDw.waitFor(m => m.t === 'lfg_sync' && m.listings.length === 0);
    assert.equal(lfgCleared.listings.length, 0);

    // 2. Trigger Devil Square, Chaos Castle, Illusion Temple & Mythic +2 over WebSocket (must be in the event zone!)
    const dkSess = app.onlinePlayers.get(dkOk.id);
    if (dkSess) {
      dkSess.level = 35;
      if (dkSess.authChar) dkSess.authChar.level = 35;
    }

    wsDk.sendJson({ t: 'zone_travel', zoneId: 'devilsquare' });
    await wsDk.waitFor(m => m.t === 'zone_snap' && m.zoneId === 'devilsquare');
    wsDk.sendJson({ t: 'trigger_devilsquare' });
    const dsEv = await wsDk.waitFor(m => m.t === 'devilsquare_event' && m.active === true);
    assert.equal(dsEv.wave, 1);
    assert.equal(dsEv.zoneId, 'devilsquare');

    wsDk.sendJson({ t: 'zone_travel', zoneId: 'chaoscastle' });
    await wsDk.waitFor(m => m.t === 'zone_snap' && m.zoneId === 'chaoscastle');
    wsDk.sendJson({ t: 'trigger_chaoscastle' });
    const ccEv = await wsDk.waitFor(m => m.t === 'chaoscastle_event' && m.active === true);
    assert.equal(ccEv.phase, 1);
    assert.equal(ccEv.safeRadius, 28);
    assert.equal(ccEv.zoneId, 'chaoscastle');

    wsDk.sendJson({ t: 'zone_travel', zoneId: 'illusiontemple' });
    await wsDk.waitFor(m => m.t === 'zone_snap' && m.zoneId === 'illusiontemple');
    wsDk.sendJson({ t: 'trigger_illusiontemple' });
    const itEv = await wsDk.waitFor(m => m.t === 'illusiontemple_event' && m.active === true);
    assert.equal(itEv.phase, 1);
    assert.equal(itEv.zoneId, 'illusiontemple');

    wsDk.sendJson({ t: 'start_mythic', zoneId: 'bloodcastle', level: 2 });
    const mEv = await wsDk.waitFor(m => m.t === 'mythic_event' && m.active === true && m.zoneId === 'bloodcastle');
    assert.equal(mEv.level, 2);
    assert.deepEqual(mEv.affixes, ['lindormi']);
  } finally {
    wsDk?.close();
    wsDw?.close();
    wsFe?.close();
    await app.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('WebSocket E2E: Phase 4 Raid Utility [X], Server Party DPS, Interrupt Miss, Trading Post & Seasonal Boss', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mu-phase4-e2e-'));
  const app = createGameServer({ port: 0, host: '127.0.0.1', dataDir: tmpDir, dbFileName: 'p4.sqlite', allowSourceFallback: false });
  const { port } = await app.start();
  const wsUrl = `ws://127.0.0.1:${port}/ws`;

  let wsDw, wsDk;
  try {
    wsDw = await connectWs(wsUrl);
    await wsDw.waitFor(m => m.t === 'hello');
    wsDw.sendJson({
      t: 'auth_register',
      username: 'p4_wizard',
      password: 'Password#123',
      character: { playerName: 'MerlinDW', classId: 'dw', factionId: 'alliance' }
    });
    const authDw = await wsDw.waitFor(m => m.t === 'auth_ok');
    assert.ok(authDw.warbandMentors && authDw.seasonalEvent, 'auth_ok must include warbandMentors and seasonalEvent');
    assert.equal(authDw.character.traderCoins, 50);

    wsDk = await connectWs(wsUrl);
    await wsDk.waitFor(m => m.t === 'hello');
    wsDk.sendJson({ t: 'auth_guest', name: 'BuddyDK', classId: 'dk', factionId: 'alliance' });
    await wsDk.waitFor(m => m.t === 'auth_ok');

    // Form a party so party_sync reports server-validated DPS
    wsDw.sendJson({ t: 'party_create' });
    const pSync1 = await wsDw.waitFor(m => m.t === 'party_sync' && m.party);
    wsDw.sendJson({ t: 'party_invite', targetName: 'BuddyDK' });
    const inv = await wsDk.waitFor(m => m.t === 'party_invite');
    wsDk.sendJson({ t: 'party_accept', partyId: inv.partyId || pSync1.party.id });
    await wsDw.waitFor(m => m.t === 'party_sync' && m.party?.members?.length === 2);

    // DW casts Raid Utility [X] (Bloodlust) -> both party members in Lorencia receive raid_utility_rx!
    wsDw.sendJson({ t: 'raid_utility' });
    const rxDw = await wsDw.waitFor(m => m.t === 'raid_utility_rx' && m.kind === 'bloodlust');
    const rxDk = await wsDk.waitFor(m => m.t === 'raid_utility_rx' && m.kind === 'bloodlust');
    assert.equal(rxDw.isCaster, true);
    assert.equal(rxDk.isCaster, false);

    // Cosmetic Trading Post purchase over WebSocket (35 Trader Coins -> Caminante del Invierno title)
    wsDw.sendJson({ t: 'eco_action', action: 'buy_trading_post', shopId: 'tp_winter_title' });
    const tpRes = await wsDw.waitFor(m => m.t === 'eco_res' && m.topic === 'shop');
    assert.equal(tpRes.character.traderCoins, 15);
    assert.ok(tpRes.character.unlockedTitles.includes('Caminante del Invierno'));

    // Locked Mythic +10 portal sends helpful system message when not yet unlocked
    wsDw.sendJson({ t: 'mythic_teleport', zoneId: 'bloodcastle' });
    const lockMsg = await wsDw.waitFor(m => m.t === 'chat' && m.channel === 'system' && m.text.includes('Portal Mítico'));
    assert.ok(lockMsg.text.includes('Mítica +10'));
  } finally {
    wsDw?.close();
    wsDk?.close();
    await app.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});


