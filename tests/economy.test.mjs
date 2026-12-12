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
  assert.equal(openRes.boxReveal.boxName, boxDrop.item.name);
  assert.equal(openRes.boxReveal.box?.name, boxDrop.item.name);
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

test('MU Helper applies 75% XP / 80% Zen, grants NO Kingdom Vault progress, and charges Zen maintenance via helper_tick', () => {
  const sActive = makeSession('dk');
  const sHelper = makeSession('dk');
  const mob = { uid: 'm1', tplId: 'spider', name: 'Araña', rank: 'normal', level: 5, xp: 100, zen: 100, x: 2, z: 2 };

  const rAct = applyServerMobReward(sActive, mob, { id: 'lorencia', repFaction: 'lorencia' }, 0, null, () => 0.99, { helperActive: false });
  const rHlp = applyServerMobReward(sHelper, mob, { id: 'lorencia', repFaction: 'lorencia' }, 0, null, () => 0.99, { helperActive: true });

  assert.equal(rAct.xpGain, 100);
  assert.equal(rHlp.xpGain, 75, 'MU Helper must award 75% XP');
  assert.equal(rAct.zenGain, 100);
  assert.equal(rHlp.zenGain, 80, 'MU Helper must award 80% Zen');
  assert.equal(sActive.authChar.vault.progress.hunt, 1, 'Active kill must advance Vault hunt track');
  assert.equal(sHelper.authChar.vault.progress.hunt, 0, 'MU Helper kill must NOT advance Vault hunt track');

  // Helper Zen maintenance tick
  sHelper.authChar.level = 10; // fee = 15 + 10*4 = 55 Zen/min
  sHelper.authChar.zen = 60;
  const tick1 = executeEconomyAction(sHelper, { action: 'helper_tick' }, null);
  assert.equal(tick1.ok, true);
  assert.equal(sHelper.authChar.zen, 5);
  assert.equal(tick1.stopHelper, undefined);

  // Force next tick past rate limit -> insufficient Zen stops Helper
  sHelper.lastHelperTickAt = 0;
  const tick2 = executeEconomyAction(sHelper, { action: 'helper_tick' }, null);
  assert.equal(tick2.ok, false);
  assert.equal(tick2.stopHelper, true, 'Insufficient Zen must trigger stopHelper');
});

test('Kingdom Vault unlocks daily rewards from active play & allows claiming exactly once per UTC cycle', () => {
  const session = makeSession('fe');
  const normalMob = { uid: 'm_n', tplId: 'budge_dragon', name: 'Budge Dragon', rank: 'normal', level: 3, xp: 40, zen: 40, x: 1, z: 1 };
  const bossMob = { uid: 'm_b', tplId: 'lich_elite', name: 'Lich Élite', rank: 'boss', level: 10, xp: 200, zen: 200, x: 1, z: 1 };

  // 12 active normal kills unlock slot 0 (hunt)
  for (let i = 0; i < 12; i++) {
    applyServerMobReward(session, normalMob, { id: 'lorencia', repFaction: 'lorencia' }, 0, null, () => 0.99, { helperActive: false });
  }
  assert.equal(session.authChar.vault.progress.hunt, 12);
  assert.ok(session.authChar.vault.options.some(o => o.slotIndex === 0 && o.trackId === 'hunt'));

  // 1 active boss kill unlocks slot 1 (boss)
  const bossRew = applyServerMobReward(session, bossMob, { id: 'lorencia', repFaction: 'lorencia' }, 0, null, () => 0.99, { helperActive: false });
  assert.equal(bossRew.vaultUnlocked, true);
  assert.ok(session.authChar.vault.options.some(o => o.slotIndex === 1 && o.trackId === 'boss'));

  // Locked slot 2 cannot be claimed
  const badClaim = executeEconomyAction(session, { action: 'claim_vault', slotIndex: 2 }, null);
  assert.equal(badClaim.ok, false);

  // Claim slot 1 (jewels + zen)
  const blessBefore = session.authChar.jewels.bless;
  const zenBefore = session.authChar.zen;
  const claimOk = executeEconomyAction(session, { action: 'claim_vault', slotIndex: 1 }, null);
  assert.equal(claimOk.ok, true);
  assert.equal(session.authChar.vault.claimed, true);
  assert.ok(session.authChar.jewels.bless > blessBefore);
  assert.ok(session.authChar.zen > zenBefore);

  // Second claim in same UTC cycle MUST fail
  const claimDup = executeEconomyAction(session, { action: 'claim_vault', slotIndex: 0 }, null);
  assert.equal(claimDup.ok, false);
});

test('Unified Box Fusion cost (3x Box + 1x Chaos + tier*400 Zen) & Crywolf +10% Chaos Machine bonus', () => {
  const session = makeSession('dk');
  session.authChar.zen = 5000;
  session.authChar.jewels = { bless: 10, soul: 10, chaos: 5, life: 2, harmony: 2 };
  session.authChar.inventory = [
    { uid: 'b1', isBox: true, slot: 'box', boxTier: 2, name: 'Box of Kundun +2', rarity: 'rare', value: 100 },
    { uid: 'b2', isBox: true, slot: 'box', boxTier: 2, name: 'Box of Kundun +2', rarity: 'rare', value: 100 },
    { uid: 'b3', isBox: true, slot: 'box', boxTier: 2, name: 'Box of Kundun +2', rarity: 'rare', value: 100 }
  ];

  // Tier 2 fusion = 1 Chaos + 800 Zen -> yields Box +3
  const fuseRes = executeEconomyAction(session, { action: 'fuse_boxes', tier: 2 }, null);
  assert.equal(fuseRes.ok, true);
  assert.equal(session.authChar.zen, 4200, 'Tier 2 Box fusion must cost exactly 2*400 = 800 Zen');
  assert.equal(session.authChar.jewels.chaos, 4);
  assert.ok(session.authChar.inventory.some(i => i.isBox && i.boxTier === 3));

  // Crywolf +10% turns +9->+10 (base 85% without luck) into 95%: rng=0.90 fails without Crywolf, succeeds WITH Crywolf!
  const w = session.authChar.equipment.weapon;
  w.plus = 9;
  w.luck = false;
  const noBless = executeEconomyAction(session, { action: 'chaos_upgrade', itemUid: w.uid, useHarmony: true }, null, () => 0.90, { crywolfBlessing: false });
  assert.equal(noBless.ok, false, 'rng=0.90 should fail at 85% without Crywolf blessing');
  const withBless = executeEconomyAction(session, { action: 'chaos_upgrade', itemUid: w.uid, useHarmony: false }, null, () => 0.90, { crywolfBlessing: true });
  assert.equal(withBless.ok, true, 'rng=0.90 should succeed at 95% WITH Crywolf +10% blessing');
  assert.equal(w.plus, 10);
});

test('Quest acceptance supports accepting 6+ quests cleanly and credits retroactive open_box & talk_npc', () => {
  const session = makeSession('dk');
  // Open starter box first -> retroactive credit for q_side_box
  const starterBox = session.authChar.inventory.find(i => i?.isBox);
  assert.ok(starterBox, 'Starter character must have a Box of Kundun +1');
  const openRes = executeEconomyAction(session, { action: 'open_box', itemUid: starterBox.uid }, null, () => 0.5);
  assert.equal(openRes.ok, true);

  // Accept 6 quests in sequence (beyond the starter 2 = 8 total active quests)
  for (const qId of ['q_side_hanzo', 'q_side_pasi', 'q_side_box', 'q_chaos_1', 'q_main_3', 'q_pvp_1']) {
    const res = executeEconomyAction(session, { action: 'quest_accept', questId: qId }, null);
    assert.equal(res.ok, true, `Should accept ${qId}: ${res.msg}`);
    assert.ok(session.authChar.activeQuests[qId], `${qId} must be in activeQuests`);
  }
  assert.equal(session.authChar.activeQuests.q_side_box.progress, 1, 'q_side_box should retroactively reflect opened box');

  // Complete q_side_box
  const compBox = executeEconomyAction(session, { action: 'quest_complete', questId: 'q_side_box' }, null);
  assert.equal(compBox.ok, true);
  assert.equal(session.authChar.completedQuests.q_side_box, true);

  // Talk to npc_rhea first, complete q_lor_1 prerequisite, then accept talk_npc quest q_main_2 -> immediately ready
  executeEconomyAction(session, { action: 'npc_talk', npcId: 'npc_rhea' }, null);
  session.authChar.completedQuests.q_lor_1 = true;
  delete session.authChar.activeQuests.q_lor_1;
  const talkQuestRes = executeEconomyAction(session, { action: 'quest_accept', questId: 'q_main_2' }, null);
  assert.equal(talkQuestRes.ok, true);
  assert.equal(session.authChar.activeQuests.q_main_2.progress, 1, 'talk_npc quest should credit already-spoken NPC');
});

