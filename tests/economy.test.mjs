import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createAuthoritativeStarterCharacter } from '../shared/rules.js';
import { applyServerMobReward, executeEconomyAction } from '../server/economy.js';
import { SHOP_CATALOG } from '../src/data/items.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function makeSession(classId = 'dk') {
  const char = createAuthoritativeStarterCharacter({
    playerName: 'Aldric',
    classId,
    factionId: 'alliance'
  });
  return {
    id: 'sess_test',
    accountKey: null,
    zoneId: 'lorencia',
    x: 0,
    z: 0,
    hp: 300,
    maxHp: 300,
    mp: 150,
    maxMp: 150,
    sd: 120,
    maxSd: 120,
    authChar: char,
    pendingDrops: new Map()
  };
}

test('Authoritative server mob reward rolls drops, prevents double-pickup & opens Box of Kundun', () => {
  const session = makeSession('dk');
  const mob = {
    uid: 'smob_boss_1',
    tplId: 'gorgon_boss',
    name: 'Gorgon',
    rank: 'boss',
    level: 25,
    xp: 420,
    zen: 500,
    x: 1,
    z: 1
  };
  const reward = applyServerMobReward(session, mob, { id: 'lorencia', repFaction: 'lorencia' }, null, () => 0.2);
  assert.ok(reward.xpGain > 0);
  assert.ok(reward.zenGain > 0);
  assert.ok(reward.drops.length >= 2, 'Boss kill should roll box + gear + jewel drops');

  const boxDrop = reward.drops.find(d => d.kind === 'box');
  assert.ok(boxDrop, 'Boss must drop a Box of Kundun');

  // Pickup server-owned drop
  const pick1 = executeEconomyAction(session, { action: 'pickup_drop', dropUid: boxDrop.uid }, null);
  assert.equal(pick1.ok, true);
  assert.ok(session.authChar.inventory.some(i => i.uid === boxDrop.item.uid));

  // Replay / duplicate pickup MUST fail
  const pick2 = executeEconomyAction(session, { action: 'pickup_drop', dropUid: boxDrop.uid }, null);
  assert.equal(pick2.ok, false);

  // Open Box of Kundun server-side
  const openRes = executeEconomyAction(session, { action: 'open_box', itemUid: boxDrop.item.uid }, null, () => 0.4);
  assert.equal(openRes.ok, true);
  assert.ok(openRes.boxReveal, 'Opening box should return boxReveal summary');
  assert.equal(session.authChar.inventory.some(i => i.uid === boxDrop.item.uid), false, 'Opened box must be consumed');
});

test('Chaos Machine +9 -> +15 enforces jewel/Zen costs and Harmony protection on failure', () => {
  const session = makeSession('dk');
  const weapon = session.authChar.equipment.weapon;
  assert.ok(weapon, 'Starter character must have equipped weapon');
  weapon.plus = 9;
  session.authChar.zen = 50000;
  session.authChar.jewels = { bless: 10, soul: 10, chaos: 10, life: 5, harmony: 5 };

  // Guaranteed success (rng = 0.01 < success rate)
  const okUp = executeEconomyAction(session, {
    action: 'chaos_upgrade', itemUid: weapon.uid, useHarmony: false
  }, null, () => 0.01);
  assert.equal(okUp.ok, true);
  assert.equal(weapon.plus, 10);

  // Failure WITH Harmony keeps +10 protected and spends 1 Harmony
  const harmBefore = session.authChar.jewels.harmony;
  const failProtected = executeEconomyAction(session, {
    action: 'chaos_upgrade', itemUid: weapon.uid, useHarmony: true
  }, null, () => 0.99);
  assert.equal(failProtected.ok, false);
  assert.equal(weapon.plus, 10, 'Harmony must protect item plus level on Chaos failure');
  assert.equal(session.authChar.jewels.harmony, harmBefore - 1);

  // Failure WITHOUT Harmony drops plus by 1 (down to floor +9)
  const failRaw = executeEconomyAction(session, {
    action: 'chaos_upgrade', itemUid: weapon.uid, useHarmony: false
  }, null, () => 0.99);
  assert.equal(failRaw.ok, false);
  assert.equal(weapon.plus, 9);
});

test('Shop purchases, stat allocation & respec enforce Zen and statPoint invariants', () => {
  const session = makeSession('dw');
  const firstShop = SHOP_CATALOG[0];
  session.authChar.zen = firstShop.cost + 500;
  session.authChar.statPoints = 10;

  const buyOk = executeEconomyAction(session, { action: 'buy_shop', shopId: firstShop.id }, null);
  assert.equal(buyOk.ok, true);
  assert.equal(session.authChar.zen, 500);

  // Insufficient Zen purchase fails
  session.authChar.zen = 1;
  const buyFail = executeEconomyAction(session, { action: 'buy_shop', shopId: firstShop.id }, null);
  assert.equal(buyFail.ok, false);

  // Allocate 5 ENE, then clamp over-allocation, then respec
  const inv1 = executeEconomyAction(session, { action: 'invest_stat', statKey: 'ene', amount: 5 }, null);
  assert.equal(inv1.ok, true);
  assert.equal(session.authChar.muStats.ene, 5);
  assert.equal(session.authChar.statPoints, 5);

  const invOver = executeEconomyAction(session, { action: 'invest_stat', statKey: 'ene', amount: 50 }, null);
  assert.equal(invOver.ok, true);
  assert.equal(session.authChar.muStats.ene, 10, 'Allocation must clamp to available statPoints');
  assert.equal(session.authChar.statPoints, 0);

  session.authChar.zen = 1000;
  const respec = executeEconomyAction(session, { action: 'respec_stats' }, null);
  assert.equal(respec.ok, true);
  assert.equal(session.authChar.muStats.ene, 0);
  assert.equal(session.authChar.statPoints, 10);
});

test('Service Worker activate cleanup only deletes new-mu-* caches and preserves sibling origin apps (kani-casino)', async () => {
  const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const listeners = new Map();
  const deleted = [];
  const store = new Set([
    'kani-casino-v1',
    'workbox-precache-v2-https://crixus.com.ar/',
    'new-mu-3d-assets-v9',
    'new-mu-3d-assets-v11',
    'new-mu-3d-assets-v12'
  ]);

  const sandbox = {
    self: {
      location: { origin: 'https://crixus.com.ar' },
      registration: { scope: 'https://crixus.com.ar/mu/' },
      skipWaiting: () => Promise.resolve(),
      clients: { claim: () => Promise.resolve() },
      addEventListener: (ev, fn) => listeners.set(ev, fn)
    },
    caches: {
      keys: async () => [...store],
      delete: async k => { deleted.push(k); store.delete(k); return true; },
      open: async () => ({ match: async () => null, put: async () => {} })
    },
    URL
  };
  vm.runInNewContext(swSrc, sandbox);

  const activateFn = listeners.get('activate');
  assert.ok(activateFn, 'sw.js must register an activate listener');

  let waited = null;
  activateFn({ waitUntil: p => { waited = p; } });
  await waited;

  assert.ok(deleted.includes('new-mu-3d-assets-v9'), 'Old new-mu-* cache must be deleted');
  assert.ok(deleted.includes('new-mu-3d-assets-v11'), 'Previous new-mu-* cache must be deleted');
  assert.equal(deleted.includes('kani-casino-v1'), false, 'Sibling app cache kani-casino-v1 MUST NOT be deleted!');
  assert.equal(deleted.includes('workbox-precache-v2-https://crixus.com.ar/'), false, 'Sibling workbox cache MUST NOT be deleted!');
  assert.ok(store.has('kani-casino-v1'));
});
