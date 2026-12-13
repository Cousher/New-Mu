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

test('Unified Box Fusion cost (3x Box + 1x Chaos + tier*2000 Zen) & Crywolf +10% Chaos Machine bonus', () => {
  const session = makeSession('dk');
  session.authChar.zen = 20000;
  session.authChar.jewels = { bless: 10, soul: 10, chaos: 5, life: 2, harmony: 2 };
  session.authChar.inventory = [
    { uid: 'b1', isBox: true, slot: 'box', boxTier: 2, name: 'Box of Kundun +2', rarity: 'rare', value: 100 },
    { uid: 'b2', isBox: true, slot: 'box', boxTier: 2, name: 'Box of Kundun +2', rarity: 'rare', value: 100 },
    { uid: 'b3', isBox: true, slot: 'box', boxTier: 2, name: 'Box of Kundun +2', rarity: 'rare', value: 100 }
  ];

  // Tier 2 fusion = 1 Chaos + 4000 Zen -> yields Box +3
  const fuseRes = executeEconomyAction(session, { action: 'fuse_boxes', tier: 2 }, null);
  assert.equal(fuseRes.ok, true);
  assert.equal(session.authChar.zen, 16000, 'Tier 2 Box fusion must cost exactly 2*2000 = 4000 Zen');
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

test('Quest acceptance supports accepting 6+ quests cleanly and credits retroactive open_box & talk_npc', async () => {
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
  const { ZONES } = await import('../src/data/world.js');
  const rhea = ZONES.elbeland.npcs.find(n => n.id === 'npc_rhea');
  const farTalk = executeEconomyAction(session, { action: 'npc_talk', npcId: 'npc_rhea' }, null);
  assert.equal(farTalk.ok, false, 'npc_talk from another zone must be rejected (Fase 5 zero-trust)');
  assert.equal(session.authChar.talkedNpcs.npc_rhea, undefined);
  session.zoneId = 'elbeland';
  session.x = rhea.x + 3;
  session.z = rhea.z - 2;
  const nearTalk = executeEconomyAction(session, { action: 'npc_talk', npcId: 'npc_rhea' }, null);
  assert.equal(nearTalk.ok, true, `npc_talk next to the NPC must succeed: ${nearTalk.msg}`);
  session.authChar.completedQuests.q_lor_1 = true;
  delete session.authChar.activeQuests.q_lor_1;
  const talkQuestRes = executeEconomyAction(session, { action: 'quest_accept', questId: 'q_main_2' }, null);
  assert.equal(talkQuestRes.ok, true);
  assert.equal(session.authChar.activeQuests.q_main_2.progress, 1, 'talk_npc quest should credit already-spoken NPC');
});

test('Phase 1 Economy: allowedClasses equip guard, Pet Panda bonuses, Hybrid 60/40 vs Boss Smart Loot & Shadow Phantom Buff', async () => {
  const { generateItem, createPetItem, createTrinketItem, canClassEquipItem } = await import('../src/data/items.js');
  const { ZONES } = await import('../src/data/world.js');
  const session = makeSession('dk');
  const char = session.authChar;

  // 1. Wrong-class item cannot be equipped by DK
  const dwStaff = generateItem({ level: 12, classId: 'dw', slot: 'weapon', rarity: 'rare', bind: 'BoE' });
  char.inventory.push(dwStaff);
  const badEquip = executeEconomyAction(session, { action: 'equip_item', itemUid: dwStaff.uid }, null);
  assert.equal(badEquip.ok, false, 'DK must not be able to equip a DW-only staff');

  // 2. Equip Pet Panda + Balrog Heart Trinket
  const panda = createPetItem('panda');
  const heart = createTrinketItem('balrog_heart');
  char.inventory.push(panda, heart);
  assert.equal(executeEconomyAction(session, { action: 'equip_item', itemUid: panda.uid }, null).ok, true);
  assert.equal(executeEconomyAction(session, { action: 'equip_item', itemUid: heart.uid }, null).ok, true);
  assert.equal(char.equipment.pet.petId, 'panda');
  assert.equal(char.equipment.trinket.trinketId, 'balrog_heart');

  // 3. Pet Panda boosts XP & Zen by +18% on authoritative mob kill
  const dummyMob = { tplId: 'budge_dragon', name: 'Budge Dragon', level: 2, rank: 'normal', xp: 100, zen: 100, x: 5, z: 5 };
  const rewardWithPanda = applyServerMobReward(session, dummyMob, ZONES.lorencia, 0, null, () => 0.99);
  assert.equal(rewardWithPanda.xpGain, 118, 'Pet Panda should grant +18% XP');
  assert.equal(rewardWithPanda.zenGain, 148, 'Pet Panda +18% Zen × Budge Dragon spot 1.25x = 148');

  // 4. Hybrid Loot: open-world normal mobs drop cross-class BoE items (~40%), bosses ALWAYS drop player-class Smart Loot
  let otherClassDrops = 0;
  let normalGearDrops = 0;
  let seq = 0;
  const detRng = () => {
    seq = (seq * 1664525 + 1013904223) >>> 0;
    return seq / 0x100000000;
  };
  for (let i = 0; i < 60; i++) {
    const res = applyServerMobReward(session, { tplId: 'skeleton_war', name: 'Skeleton', level: 10, rank: 'normal', xp: 10, zen: 10, x: 5, z: 5 }, ZONES.lorencia, 0, null, detRng);
    for (const d of res.drops) {
      if (d.kind === 'item' && d.item && d.item.slot !== 'ring' && d.item.slot !== 'trinket' && d.item.slot !== 'pet') {
        normalGearDrops++;
        if (!canClassEquipItem(d.item, 'dk')) {
          otherClassDrops++;
          assert.equal(d.item.bind, 'BoE', 'Cross-class open-world drops must always be BoE (tradeable / stashable)');
        }
      }
    }
  }
  assert.ok(normalGearDrops >= 10 && otherClassDrops >= 1, `Expected open-world hybrid cross-class drops, got ${otherClassDrops}/${normalGearDrops}`);

  // Boss drops must ALWAYS be usable by player's class (100% Smart Loot!)
  for (let i = 0; i < 20; i++) {
    const bRes = applyServerMobReward(session, { tplId: 'balrog_boss', name: 'Balrog', level: 30, rank: 'boss', xp: 500, zen: 500, x: 5, z: 5 }, ZONES.losttower, 0, null, detRng);
    for (const d of bRes.drops) {
      if (d.kind === 'item' && d.item) {
        assert.equal(canClassEquipItem(d.item, 'dk'), true, `Boss Smart Loot [${d.item.name}] must always be equippable by player class`);
      }
    }
  }

  // 5. Shadow Phantom Soldier Buff: allowed Lv.1..25 in Lorencia, blocked in Kalima and blocked at Lv.26+
  char.level = 10;
  session.zoneId = 'lorencia';
  const buffOk = executeEconomyAction(session, { action: 'phantom_buff' }, null);
  assert.equal(buffOk.ok, true);
  assert.equal(buffOk.buff?.id, 'phantom_bless');
  assert.ok(session.phantomBuffUntil > Date.now());

  session.zoneId = 'kalima';
  const buffWrongZone = executeEconomyAction(session, { action: 'phantom_buff' }, null);
  assert.equal(buffWrongZone.ok, false, 'Cannot claim Shadow Phantom buff inside Kalima Raid');

  session.zoneId = 'lorencia';
  char.level = 26;
  const buffTooHigh = executeEconomyAction(session, { action: 'phantom_buff' }, null);
  assert.equal(buffTooHigh.ok, false, 'Shadow Phantom buff must cap at Lv.25');
});

test('Phase 1 WorldSim: Authoritative Trinket on-hit proc & MU S6 Set Party (+10% XP for 3+ distinct classes)', async () => {
  const { WorldSim } = await import('../server/worldSim.js');
  const { createTrinketItem } = await import('../src/data/items.js');

  const p1 = makeSession('dk');
  p1.id = 'p_dk'; p1.name = 'TankDK'; p1.classId = 'dk';
  p1.authChar.equipment.trinket = createTrinketItem('balrog_heart');
  const p2 = makeSession('dw');
  p2.id = 'p_dw'; p2.name = 'MageDW'; p2.classId = 'dw';
  const p3 = makeSession('fe');
  p3.id = 'p_fe'; p3.name = 'ElfFE'; p3.classId = 'fe';

  const players = new Map([[p1.id, p1], [p2.id, p2], [p3.id, p3]]);
  const sent = [];
  const world = new WorldSim({
    broadcastZone: () => {},
    broadcastAll: () => {},
    sendToPlayer: (pid, msg) => sent.push({ pid, msg }),
    getPlayersInZone: (zId) => [...players.values()].filter(p => p.zoneId === zId),
    getPlayerById: (id) => players.get(id) || null,
    getPartyMemberIds: () => ['p_dk', 'p_dw', 'p_fe'],
    onMobKillReward: (p, mob, zoneDef, partyBonus, opts) => ({
      xpGain: Math.round(mob.xp * (1 + partyBonus)),
      zenGain: mob.zen,
      drops: [],
      opts
    })
  });

  const mob = world.zones.lorencia.mobs.find(m => !m.dead);
  assert.ok(mob, 'Lorencia should have live mobs');
  p1.x = mob.x + 1; p1.z = mob.z + 1;
  mob.hp = 999999;

  // Deterministic rng=0.01 guarantees Balrog Heart 20% proc fires!
  const hitRes = world.handleMobDamage(p1, { mobUid: mob.uid, skillIdx: 0 }, () => 0.01);
  assert.equal(hitRes.ok, true);
  assert.equal(hitRes.procTriggered, 'balrog_nova', 'Balrog Heart Trinket proc must trigger authoritatively on hit');

  // Kill mob with 3 distinct classes in party -> Set Party Bonus (+10% extra XP!)
  mob.hp = 1;
  p1.skillLastCast = {};
  world.handleMobDamage(p1, { mobUid: mob.uid, skillIdx: 0 }, () => 0.5);
  const dkReward = sent.find(e => e.pid === 'p_dk' && e.msg.t === 'mob_reward');
  assert.ok(dkReward, 'Party member should receive mob_reward');
  assert.equal(dkReward.msg.setPartyBonus, true, '3 distinct classes in same-zone party must activate Set Party Bonus');
  assert.ok(dkReward.msg.partyBonus >= 0.60, `Expected partyBonus >= 0.60 with 3-class Set Party, got ${dkReward.msg.partyBonus}`);
});

test('Phase 2 & 3 Economy: Harmony 3-Way Exclusivity, 380 PvP, Sockets, Wardrobe/Transmog, Gremory Overflow, Professions & Moss', async () => {
  const { grantEventReward } = await import('../server/economy.js');
  const { RealmDB } = await import('../server/db.js');
  const { RESOURCE_NODES } = await import('../src/data/world.js');
  const { generateItem } = await import('../src/data/items.js');
  const os = await import('node:os');
  const path = await import('node:path');
  const fs = await import('node:fs');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'newmu-p23-'));
  const db = new RealmDB({ dataDir: tmpDir });
  const reg = await db.register('wardrobe_hero', 'StrongPass123!', { playerName: 'SirWardrobe', classId: 'dk', factionId: 'alliance' });
  assert.equal(reg.ok, true);

  const session = makeSession('dk');
  session.accountKey = 'wardrobe_hero';
  session.isGuest = false;
  session.authChar = reg.account.character;
  session.zoneId = 'lorencia';
  const char = session.authChar;
  char.level = 50;
  char.zen = 50000;
  char.jewels = { bless: 5, soul: 5, chaos: 15, life: 5, harmony: 5 };
  char.seedSpheres = { fire: 2, water: 2, ice: 2, wind: 2, lightning: 2, earth: 2 };

  // 1. MU S6 3-Way Exclusivity: Harmony blocked on Ancient and Socket, allowed on normal
  const ancItem = { uid: 'anc_1', slot: 'armor', name: 'Hyon Dragon Armor', setId: 'set_dragon', rarity: 'epic', iLvl: 65, plus: 9, ancientSet: 'Hyon', stats: { armor: 80 }, excOptions: [] };
  const sockItem = { uid: 'sock_1', slot: 'weapon', name: 'Flameberge', modelKey: 'sword_flameberge', rarity: 'epic', iLvl: 85, plus: 9, isSocket: true, sockets: [null, null, null], stats: { ap: 110 }, excOptions: [] };
  const item380 = { uid: 'p380_1', slot: 'armor', name: 'Dragon Knight Armor', setId: 'set_dragon_knight', rarity: 'epic', iLvl: 82, plus: 9, item380: true, stats: { armor: 120 }, excOptions: [] };
  char.inventory.push(ancItem, sockItem, item380);
  db.setCharacterTrusted('wardrobe_hero', char);

  const harmAnc = executeEconomyAction(session, { action: 'apply_harmony', itemUid: 'anc_1' }, db);
  assert.equal(harmAnc.ok, false, 'Ancient items must reject Jewel of Harmony');
  const harmSock = executeEconomyAction(session, { action: 'apply_harmony', itemUid: 'sock_1' }, db);
  assert.equal(harmSock.ok, false, 'Socket items must reject Jewel of Harmony');

  // 2. PvP 380 purple option activation (deterministic rng=0.05 guarantees success!)
  const res380 = executeEconomyAction(session, { action: 'apply_pvp380', itemUid: 'p380_1' }, db, () => 0.05);
  assert.equal(res380.ok, true);
  const saved380 = res380.character.inventory.find(i => i.uid === 'p380_1');
  assert.ok(saved380?.pvp380Opt?.label, 'PvP 380 option must be attached and persisted');

  // 3. Socket insertion (3 Seed Spheres -> activates Socket Bonus!)
  assert.equal(executeEconomyAction(session, { action: 'socket_insert', itemUid: 'sock_1', socketIdx: 0, sphereKey: 'fire' }, db).ok, true);
  assert.equal(executeEconomyAction(session, { action: 'socket_insert', itemUid: 'sock_1', socketIdx: 1, sphereKey: 'lightning' }, db).ok, true);
  const s3 = executeEconomyAction(session, { action: 'socket_insert', itemUid: 'sock_1', socketIdx: 2, sphereKey: 'ice' }, db);
  assert.equal(s3.ok, true);
  const savedSock = s3.character.inventory.find(i => i.uid === 'sock_1');
  assert.ok(savedSock?.socketBonus, 'Inserting 3rd Seed Sphere must activate Socket Bonus');

  // 4. Account-wide Wardrobe + Transmog (free hideHelm + 150 Zen per paid skin, blocks unowned)
  const wardrobe = db.getAccountWardrobe('wardrobe_hero');
  assert.ok(wardrobe.sets.includes('set_dragon_knight'), 'DB should auto-unlock set_dragon_knight into Account Wardrobe');
  const tmUnowned = executeEconomyAction(session, { action: 'transmog_apply', transmog: { armor: 'set_nonexistent_xyz' } }, db);
  assert.equal(tmUnowned.ok, false, 'Unowned transmog appearance must be blocked');

  const zenBeforeFree = s3.character.zen;
  const tmFree = executeEconomyAction(session, { action: 'transmog_apply', transmog: { hideHelm: true } }, db);
  assert.equal(tmFree.ok, true);
  assert.equal(tmFree.character.zen, zenBeforeFree, 'hideHelm must be free');
  assert.equal(tmFree.character.transmog.hideHelm, true);

  const tmPaid = executeEconomyAction(session, { action: 'transmog_apply', transmog: { armor: 'set_dragon_knight' } }, db);
  assert.equal(tmPaid.ok, true);
  assert.equal(tmPaid.character.zen, zenBeforeFree - 150, 'Applying 1 skin override should cost 150 Zen');
  assert.equal(tmPaid.character.transmog.armor, 'set_dragon_knight');

  // Second character on same account inherits the exact same Account Wardrobe!
  const alt = db.createAccountCharacter('wardrobe_hero', { playerName: 'AltElf', classId: 'fe', factionId: 'alliance' });
  assert.equal(alt.ok, true);
  assert.ok(db.getAccountWardrobe('wardrobe_hero').sets.includes('set_dragon_knight'), 'Account Wardrobe must persist across characters');
  // Switch active character back to SirWardrobe for remaining actions
  db.selectCharacter('wardrobe_hero', reg.account.activeCharId);

  // 5. Harvesting 3D Nodes (range, cooldown, materials & profession XP) + Profession Crafting
  const lorNode = RESOURCE_NODES.find(n => n.zoneId === 'lorencia');
  assert.ok(lorNode);
  session.x = lorNode.x + 2;
  session.z = lorNode.z + 2;
  const harv1 = executeEconomyAction(session, { action: 'harvest_node', nodeId: lorNode.id }, db, () => 0.1);
  assert.equal(harv1.ok, true);
  assert.ok(harv1.cooldownMs >= 30000);
  assert.ok(harv1.character.materials.herb >= 1 && harv1.character.professions.herbalism >= 2);
  const harvCd = executeEconomyAction(session, { action: 'harvest_node', nodeId: lorNode.id }, db);
  assert.equal(harvCd.ok, false, 'Immediate re-harvest of same node must be blocked by cooldown');

  // Profession Craft: Weapon Oil (Alchemy) + Fire Seed Sphere (Jewelcraft)
  const liveChar = db.getAccount('wardrobe_hero').character;
  liveChar.materials = { ore: 10, crystal: 5, herb: 10, essence: 5 };
  db.setCharacterTrusted('wardrobe_hero', liveChar);
  const oilRes = executeEconomyAction(session, { action: 'profession_craft', recipeId: 'alch_weapon_oil' }, db);
  assert.equal(oilRes.ok, true);
  assert.equal(oilRes.buff?.id, 'weapon_oil');
  assert.ok(session.weaponOilUntil > Date.now(), 'Weapon Oil buff must set authoritative session.weaponOilUntil');
  const prevFire = oilRes.character.seedSpheres.fire || 0;
  const jcRes = executeEconomyAction(session, { action: 'profession_craft', recipeId: 'jc_seed_fire' }, db);
  assert.equal(jcRes.ok, true);
  assert.equal(jcRes.character.seedSpheres.fire, prevFire + 1);

  // 6. Mercader Moss Gamble + Gremory Case Automatic Overflow when Bag is 32/32
  const fullChar = db.getAccount('wardrobe_hero').character;
  while (fullChar.inventory.length < 32) {
    fullChar.inventory.push(generateItem({ level: 5, classId: 'dk', slot: 'ring', rarity: 'common' }));
  }
  db.setCharacterTrusted('wardrobe_hero', fullChar);
  assert.equal(fullChar.inventory.length, 32);
  const zenBeforeMoss = fullChar.zen;
  const mossRes = executeEconomyAction(session, { action: 'moss_gamble', chestId: 'moss_weapon' }, db, () => 0.05);
  assert.equal(mossRes.ok, true);
  assert.equal(mossRes.character.zen, zenBeforeMoss - 1800);
  assert.ok(mossRes.boxReveal?.item, 'Moss gamble must return boxReveal payload');
  assert.equal(mossRes.character.gremory.length, 1, 'Full bag (32/32) must route Moss reward into Gremory Case overflow');

  // Event reward overflow into Gremory too
  const evRes = grantEventReward(session, {
    source: 'Chaos Castle',
    zen: 500,
    items: [generateItem({ level: 40, classId: 'dk', slot: 'armor', rarity: 'epic' })]
  }, db);
  assert.equal(evRes.character.gremory.length, 2, 'Event reward overflow should append to Gremory Case');

  // Claim fails while bag is still 32/32, succeeds after freeing 2 slots!
  assert.equal(executeEconomyAction(session, { action: 'gremory_claim_all' }, db).ok, false);
  const roomChar = db.getAccount('wardrobe_hero').character;
  roomChar.inventory.splice(0, 2);
  db.setCharacterTrusted('wardrobe_hero', roomChar);
  const claimAll = executeEconomyAction(session, { action: 'gremory_claim_all' }, db);
  assert.equal(claimAll.ok, true);
  assert.equal(claimAll.character.gremory.length, 0);
  assert.equal(claimAll.character.inventory.length, 32);

  db.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('Phase 4 Economy: Warband Mentors (+30% cap), Heroic Paths, Apex Respec, Catalyst, M+ Rating/Portals, Prey & Trading Post', async () => {
  const os = await import('node:os');
  const { RealmDB } = await import('../server/db.js');
  const { ZONES } = await import('../src/data/world.js');
  const { generateItem } = await import('../src/data/items.js');
  const { grantEventReward } = await import('../server/economy.js');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mu-phase4-eco-'));
  const db = new RealmDB({ dataDir: tmpDir });

  const reg = await db.register('midnight_acc', 'StrongPass#123', {
    playerName: 'LowbieAlt',
    classId: 'dk',
    factionId: 'alliance'
  });
  assert.equal(reg.ok, true);
  const lowCharId = reg.account.activeCharId;

  // 1. Warband Mentors: +10% XP per Lv.60 character up to +30% max
  assert.equal(db.getWarbandMentorInfo('midnight_acc').xpBonus, 0);
  for (let i = 1; i <= 4; i++) {
    const cRes = db.createAccountCharacter('midnight_acc', { playerName: `Mentor${i}`, classId: 'dw', factionId: 'alliance' });
    assert.equal(cRes.ok, true);
    db.selectCharacter('midnight_acc', cRes.character.charId);
    const mChar = db.getAccount('midnight_acc').character;
    mChar.level = 60;
    db.setCharacterTrusted('midnight_acc', mChar);
  }
  const mentorInfo = db.getWarbandMentorInfo('midnight_acc');
  assert.equal(mentorInfo.count, 4);
  assert.equal(mentorInfo.xpBonus, 0.30, 'Warband Mentor XP bonus must cap at +30%');

  // Switch back to Lv.1 LowbieAlt and verify +30% Mentor + +15% Seasonal XP on mob kill
  db.selectCharacter('midnight_acc', lowCharId);
  const session = {
    id: 'sess_p4',
    accountKey: 'midnight_acc',
    zoneId: 'noria',
    x: 0,
    z: 0,
    hp: 400,
    maxHp: 400,
    mp: 200,
    maxMp: 200,
    sd: 200,
    maxSd: 200,
    authChar: db.getAccount('midnight_acc').character,
    pendingDrops: new Map()
  };
  const mobKill = applyServerMobReward(session, {
    tplId: 'goblin_scout', name: 'Goblin', level: 8, rank: 'normal', xp: 100, zen: 50, x: 0, z: 0
  }, ZONES.noria, 0, db, () => 0.99, { seasonalActive: true });
  assert.ok(mobKill.xpGain >= 140, `Expected Mentor (+30%) + Seasonal (+15%) XP >= 140, got ${mobKill.xpGain}`);

  // 2. Heroic Paths (Lv.20+) & Apex Talents (Lv.45+ / 4 ranks + full refund on respec)
  assert.equal(executeEconomyAction(session, { action: 'select_heroic_path', pathId: 'slayer_crimson' }, db).ok, false, 'Blocked under Lv.20');
  const ch = db.getAccount('midnight_acc').character;
  ch.level = 48;
  ch.zen = 50000;
  ch.talentPoints = 3;
  ch.masterPoints = 2;
  const armor9 = generateItem({ level: 36, classId: 'dk', slot: 'armor', rarity: 'rare', plus: 9 });
  armor9.uid = 'cat_arm_1';
  armor9.luck = true;
  armor9.harmonyOpt = { id: 'h1', label: '+25 DEF' };
  ch.inventory.push(armor9);
  db.setCharacterTrusted('midnight_acc', ch);

  const hpOk = executeEconomyAction(session, { action: 'select_heroic_path', pathId: 'slayer_crimson' }, db);
  assert.equal(hpOk.ok, true);
  assert.equal(hpOk.character.heroicPath, 'slayer_crimson');

  for (let r = 1; r <= 4; r++) {
    const apRes = executeEconomyAction(session, { action: 'invest_apex' }, db);
    assert.equal(apRes.ok, true);
    assert.equal(apRes.character.apexPoints, r);
  }
  assert.equal(executeEconomyAction(session, { action: 'invest_apex' }, db).ok, false, '5th Apex rank must be blocked');
  const respec = executeEconomyAction(session, { action: 'respec_talents' }, db);
  assert.equal(respec.ok, true);
  assert.equal(respec.character.apexPoints, 0);
  assert.equal(respec.character.talentPoints, 3);
  assert.equal(respec.character.masterPoints, 2);

  // 3. Weekly Ancient Catalyst (+9 Harmony armor -> Hyon's Great Dragon +9, consumes weekly charge)
  const cat1 = executeEconomyAction(session, { action: 'catalyst_convert', itemUid: 'cat_arm_1' }, db);
  assert.equal(cat1.ok, true);
  const converted = cat1.character.inventory.find(i => i.uid === 'cat_arm_1');
  assert.equal(converted.ancientSet, 'Hyon');
  assert.equal(converted.plus, 9);
  assert.equal(converted.luck, true);
  assert.equal(converted.harmonyOpt, null);
  assert.equal(cat1.character.catalyst.charges, 0);
  assert.equal(executeEconomyAction(session, { action: 'catalyst_convert', itemUid: 'cat_arm_1' }, db).ok, false, '0 charges blocks Catalyst');

  // 4. Mythic+ Rating Milestones (500 / 1000 / 1500) & +10 Dungeon Teleport Portals
  for (const zId of ['bloodcastle', 'kalima', 'kanturu']) {
    const mRes = grantEventReward(session, {
      source: `${zId} M+10`,
      zen: 1000,
      xp: 500,
      traderCoins: 25,
      mythicZoneId: zId,
      mythicClearedLevel: 10,
      timed: true,
      remainSec: 120
    }, db);
    assert.equal(mRes.character.keystone.portals[zId], true, `+10 timed ${zId} must unlock dungeon portal`);
  }
  const afterMPlus = db.getAccount('midnight_acc').character;
  assert.ok(afterMPlus.keystone.rating >= 1500, `Expected rating >= 1500, got ${afterMPlus.keystone.rating}`);
  assert.equal(afterMPlus.catalyst.charges, 1, '500 M+ milestone grants +1 bonus Catalyst charge');
  assert.ok(afterMPlus.unlockedTitles.includes('Campeón Mítico') && afterMPlus.unlockedTitles.includes('Señor de las Piedras'));
  assert.ok(db.getAccountWardrobe('midnight_acc').wings.includes('wing_storm'), '1500 M+ milestone unlocks Wing of Storm in Account Wardrobe');

  // 5. Prey Contracts: accept -> 4 open-world kills -> triggerPreyAmbush -> Stalker kill completes contract
  const preyStart = executeEconomyAction(session, { action: 'prey_start', contractId: 'prey_normal', zoneId: 'noria' }, db);
  assert.equal(preyStart.ok, true);
  let ambushTriggered = false;
  for (let k = 0; k < 4; k++) {
    const r = applyServerMobReward(session, { tplId: 'goblin_scout', name: 'Goblin', level: 10, rank: 'normal', xp: 80, zen: 40, x: 0, z: 0 }, ZONES.noria, 0, db, () => 0.99);
    if (r.triggerPreyAmbush) ambushTriggered = true;
  }
  assert.equal(ambushTriggered, true, '4th kill in contract zone must trigger Prey Stalker ambush');
  const coinsBeforePrey = db.getAccount('midnight_acc').character.traderCoins;
  const stalkerKill = applyServerMobReward(session, {
    tplId: 'prey_stalker_normal', name: 'Acechador', isPreyStalker: true, level: 14, rank: 'elite', xp: 350, zen: 300, x: 0, z: 0
  }, ZONES.noria, 0, db, () => 0.99);
  assert.ok(stalkerKill.preyCompleted, 'Killing Prey Stalker must complete contract');
  assert.equal(stalkerKill.character.prey, null);
  assert.equal(stalkerKill.character.traderCoins, coinsBeforePrey + 20);

  // 6. Cosmetic Trading Post (titles & Account Wardrobe appearances, blocks duplicate buys)
  const tpTitle = executeEconomyAction(session, { action: 'buy_trading_post', shopId: 'tp_winter_title' }, db);
  assert.equal(tpTitle.ok, true);
  assert.ok(tpTitle.character.unlockedTitles.includes('Caminante del Invierno'));
  assert.equal(executeEconomyAction(session, { action: 'buy_trading_post', shopId: 'tp_winter_title' }, db).ok, false, 'Duplicate cosmetic purchase blocked');

  const tpWing = executeEconomyAction(session, { action: 'buy_trading_post', shopId: 'tp_wing_eternal' }, db);
  assert.equal(tpWing.ok, true);
  assert.ok(db.getAccountWardrobe('midnight_acc').wings.includes('wing_eternal'));

  db.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

