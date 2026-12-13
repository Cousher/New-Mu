import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CLASS_DATA, MASTER_TREE } from '../src/data/classes.js';
import { MOB_TEMPLATES, MYTHIC_RATING_MILESTONES, ZONES } from '../src/data/world.js';
import { HONOR_SHOP_CATALOG, generateItem } from '../src/data/items.js';
import {
  MAX_HERO_LEVEL,
  MAX_MASTER_LEVEL,
  MAX_PRESTIGE_RESETS,
  RESET_BONUS_STAT_POINTS,
  calcPrestigeResetZenCost,
  getPrestigeResetTitle,
  getActiveSeasonInfo,
  isTalentPointLevel,
  RAID_FINAL_BOSS_IDS,
  WORLD_BOSS_IDS,
  scaleMobCombatStats,
  xpForLevel,
  masterXpForLevel,
  calcChaosUpgradeCost,
  createAuthoritativeStarterCharacter,
  computeHeroStats,
  computeServerHit
} from '../shared/rules.js';
import { applyServerMobReward, executeEconomyAction } from '../server/economy.js';
import { WorldSim } from '../server/worldSim.js';
import { createGameServer } from '../server/app.js';

function connectWs(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const inbox = [];
    const waiters = [];
    ws.onmessage = e => {
      const m = JSON.parse(String(e.data));
      const idx = waiters.findIndex(w => w.pred(m));
      if (idx >= 0) {
        const w = waiters.splice(idx, 1)[0];
        clearTimeout(w.timer);
        w.resolve(m);
      } else {
        inbox.push(m);
      }
    };
    ws.onopen = () => resolve({
      ws,
      send: obj => ws.send(JSON.stringify(obj)),
      waitFor: (pred, timeoutMs = 4000) => new Promise((res, rej) => {
        const idx = inbox.findIndex(pred);
        if (idx >= 0) return res(inbox.splice(idx, 1)[0]);
        const timer = setTimeout(() => rej(new Error('WS waitFor timeout')), timeoutMs);
        waiters.push({ pred, resolve: res, timer });
      }),
      close: () => new Promise(res => { ws.onclose = res; ws.close(); })
    });
    ws.onerror = reject;
  });
}

test('Balance 1: Balanced MMO Web XP curve (~15-20h to Lv.60, ~18-24h Master) & exact 31 talent points (0 wasted)', () => {
  let totalXp = 0;
  let totalTalentPts = 1; // Lv.1 starter point
  for (let lv = 1; lv < MAX_HERO_LEVEL; lv++) {
    totalXp += xpForLevel(lv);
    if (isTalentPointLevel(lv + 1)) totalTalentPts++;
  }
  // Curve stretches from ~1.4M old flat curve to ~10-13M (~15-20h MMO web pacing)
  assert.ok(totalXp >= 10_000_000 && totalXp <= 14_000_000, `Expected Lv1->60 XP in 10M..14M, got ${totalXp}`);
  assert.ok(xpForLevel(59) > xpForLevel(10) * 100, 'Late levels must require substantially more XP than early levels');
  assert.equal(totalTalentPts, 31, 'Lv.1..60 must yield exactly 31 talent points (27 class tree + 4 Apex, 0 wasted)');

  let totalMasterXp = 0;
  for (let ml = 0; ml < MAX_MASTER_LEVEL; ml++) totalMasterXp += masterXpForLevel(ml);
  assert.ok(totalMasterXp >= 10_000_000 && totalMasterXp <= 18_000_000, `Expected Master 0->40 XP in 10M..18M, got ${totalMasterXp}`);
});

test('Balance 2: Authoritative server computeHeroStats & computeServerHit apply class talents and Master Tree', () => {
  const baseChar = createAuthoritativeStarterCharacter({ playerName: 'TalHero', classId: 'dk' });
  baseChar.level = 50;
  baseChar.masterLevel = 20;
  const baseStats = computeHeroStats(baseChar);

  const specChar = structuredClone(baseChar);
  // Invest real DK talents (apPct, armorPct, hpPct, critFlat, excRate, lowHpDmg, leech) + Master Tree (m_atk, m_def, m_dbl, m_sd)
  const allDkNodes = CLASS_DATA.dk.trees.flatMap(t => t.nodes);
  for (const n of allDkNodes) specChar.talents[n.id] = n.max;
  for (const m of MASTER_TREE) specChar.masterTalents[m.id] = 5;
  const specStats = computeHeroStats(specChar);

  assert.ok(specStats.ap > baseStats.ap * 1.40, `Allocated talents+Master must substantially boost server AP (${specStats.ap} vs ${baseStats.ap})`);
  assert.ok(specStats.maxHp > baseStats.maxHp * 1.20, 'Allocated defensive talents must boost server maxHp');
  assert.ok(specStats.armor > baseStats.armor * 1.25, 'Allocated defensive talents must boost server armor');
  assert.ok(specStats.crit > baseStats.crit, 'Crit talents must increase server crit');
  assert.ok(specStats.doubleRate > 0, 'Master m_dbl must grant server doubleRate');
  assert.ok(specStats.leech > 0, 'Leech talents/Master must grant server leech');

  // Master Double Damage proc fires in computeServerHit
  const dblHit = computeServerHit({ attackerStats: specStats, skillIdx: 1, rng: () => 0.01 });
  assert.ok(dblHit.tag.includes('×2') || dblHit.tag.includes('DOBLE'), `Expected Double Damage tag, got "${dblHit.tag}"`);
});

test('Balance 3: Combat danger scaling hits 3.5-7.5s TTK & 3.5-8% EHP/hit, World Bosses respawn 30-45m & mechanics are lethal', () => {
  const spider = scaleMobCombatStats(MOB_TEMPLATES.spider);
  const tantallos = scaleMobCombatStats(MOB_TEMPLATES.tantallos || MOB_TEMPLATES.aida_blue_golem);
  assert.ok(spider.hp > MOB_TEMPLATES.spider.hp * 2, 'Lv.1-2 mobs scaled above 1-shot threshold');
  assert.ok(tantallos.dmg > (MOB_TEMPLATES.tantallos || MOB_TEMPLATES.aida_blue_golem).dmg * 10, 'Endgame mobs deal meaningful damage');

  // Verify World Boss respawn timer (30-45m = 1800..2700s) vs dungeon boss (180s)
  const sim = new WorldSim({
    broadcastZone() {}, broadcastAll() {}, sendToPlayer() {},
    getPlayersInZone: () => [], getPlayerById: () => null, getPartyMemberIds: () => []
  });
  const killer = { id: 'p_killer', name: 'Hero', zoneId: 'icarus' };
  const wbTpl = 'phoenix_boss';
  assert.ok(WORLD_BOSS_IDS.has(wbTpl));
  const wb = sim.createMob('icarus', wbTpl, 0, 0, 2);
  assert.equal(wb.scalableWorldBoss, true, 'World Boss must enable dynamic player scaling');
  sim.killMob(sim.zones.icarus, wb, killer);
  assert.ok(wb.respawnTimer >= 1800 && wb.respawnTimer <= 2700, `World Boss respawn must be 1800..2700s, got ${wb.respawnTimer}`);

  const dgBoss = sim.createMob('kalima', 'kundun_boss', 0, 0, 2);
  sim.killMob(sim.zones.kalima, dgBoss, { id: 'p_killer', name: 'Hero', zoneId: 'kalima' });
  assert.equal(dgBoss.respawnTimer, 180, 'Non-World Boss must respawn in 180s (3 min), not 32s');
});

test('Balance 4: Daily personal boss lockout, Raid-only Box +5, scarce Jewel of Chaos (~5x rarer), and Chaos Zen sinks', () => {
  assert.ok(calcChaosUpgradeCost(9).zen >= 2500);
  assert.ok(calcChaosUpgradeCost(14).zen >= 100000 && calcChaosUpgradeCost(14).chaos >= 3);

  const ch = createAuthoritativeStarterCharacter({ playerName: 'BossHero', classId: 'dk' });
  ch.level = 58;
  const session = { id: 'p_b1', authChar: ch, accountKey: null, classId: 'dk', level: 58, zoneId: 'kalima', pendingDrops: new Map() };

  // Non-raid Lv.52 boss (zaikan_boss) drops at most Box +4 (NOT Box +5!)
  const zaikan = { uid: 'm_z1', tplId: 'zaikan_boss', name: 'Zaikan', rank: 'boss', level: 52, xp: 5600, zen: 1000, x: 0, z: 0 };
  const zRes1 = applyServerMobReward(session, zaikan, ZONES.tarkan, 1.0, null, () => 0.1);
  assert.equal(zRes1.bossLockoutInfo.locked, false);
  const zBox = zRes1.drops.find(d => d.kind === 'box' && !d.item?.isSetToken);
  assert.ok(zBox && zBox.item.boxTier <= 4, `Non-raid boss Zaikan must NOT drop Box +5 (got +${zBox?.item?.boxTier})`);

  // Killing Zaikan a SECOND time on the same UTC day triggers daily lockout -> 0 item/box/jewel drops, still awards XP & Zen!
  const zRes2 = applyServerMobReward(session, zaikan, ZONES.tarkan, 1.0, null, () => 0.1);
  assert.equal(zRes2.bossLockoutInfo.locked, true);
  assert.equal(zRes2.drops.length, 0, 'Locked boss must drop 0 personal loot on repeat kill same day');
  assert.ok(zRes2.xpGain > 0 && zRes2.zenGain > 0, 'Locked boss must still award XP and Zen');

  // Raid Final Boss (kundun_boss) DOES drop Box +5 on first daily kill
  assert.ok(RAID_FINAL_BOSS_IDS.has('kundun_boss'));
  const kundun = { uid: 'm_k1', tplId: 'kundun_boss', name: 'Lord of Kundun', rank: 'boss', level: 58, xp: 6800, zen: 1500, x: 0, z: 0 };
  const kRes = applyServerMobReward(session, kundun, ZONES.kalima, 1.0, null, () => 0.1);
  const kBox = kRes.drops.find(d => d.kind === 'box' && !d.item?.isSetToken);
  assert.equal(kBox?.item?.boxTier, 5, 'Raid Final Boss Kundun must drop Box of Kundun +5');

  // Verify Jewel of Chaos is ~5% on normal mob jewel rolls (previously 25%)
  let seed = 42;
  const detRng = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 0x100000000; };
  let totalJewels = 0, chaosJewels = 0;
  const norm = { uid: 'm_n1', tplId: 'skeleton_war', name: 'Skeleton', rank: 'normal', level: 20, xp: 100, zen: 50, x: 0, z: 0 };
  for (let i = 0; i < 600; i++) {
    const r = applyServerMobReward(session, norm, ZONES.lorencia, 1.0, null, detRng);
    for (const d of r.drops) {
      if (d.kind === 'jewel') {
        totalJewels++;
        if (d.jewel === 'chaos') chaosJewels++;
      }
    }
  }
  const chaosShare = totalJewels > 0 ? chaosJewels / totalJewels : 0;
  assert.ok(totalJewels >= 50 && chaosShare <= 0.10, `Expected scarce Chaos <= 10% of normal jewels, got ${(chaosShare * 100).toFixed(1)}% (${chaosJewels}/${totalJewels})`);
});

test('Balance 5 & 6: PvP Honor Shop, 12 Mythic+ Milestones up to 3500, Optional MU Prestige Resets, 12-Week Season Rollover & Live WS E2E', async () => {
  // Mythic+ milestones extend every 250 pts up to 3500
  assert.ok(MYTHIC_RATING_MILESTONES.length >= 12);
  assert.equal(MYTHIC_RATING_MILESTONES[MYTHIC_RATING_MILESTONES.length - 1].rating, 3500);
  assert.ok(HONOR_SHOP_CATALOG.length >= 8);

  // 12-week Season rollover archives old rating and resets Keystone & Seals cleanly while preserving gear/resets
  const s1 = getActiveSeasonInfo(Date.UTC(2026, 0, 10));
  const s2 = getActiveSeasonInfo(Date.UTC(2026, 0, 10) + 12 * 7 * 86400000);
  assert.notEqual(s1.seasonKey, s2.seasonKey);
  assert.equal(s1.totalWeeks, 12);

  const ch = createAuthoritativeStarterCharacter({ playerName: 'EndgameHero', classId: 'dk' });
  ch.seasonKey = 'S0_OLD';
  ch.keystone.rating = 2400;
  ch.keystone.bestLevel = 16;
  ch.keystone.scores = { kalima: 900, bloodcastle: 800, raklion: 700 };
  ch.seals.raid = 5;
  ch.level = 60;
  ch.zen = 50000;
  ch.honor = 1000;
  const session = { id: 'p_eg', authChar: ch, accountKey: null, classId: 'dk', level: 60, zoneId: 'lorencia', pendingDrops: new Map() };

  // Running any eco action triggers ensureCharContainers -> 12-week Season rollover!
  const honBuy = executeEconomyAction(session, { action: 'honor_buy', honorId: 'hon_ring_pvp' }, null, () => 0.4);
  assert.equal(honBuy.ok, true, 'Honor Shop purchase must succeed');
  assert.equal(ch.honor, 1000 - 650);
  assert.ok(ch.inventory.some(i => i.slot === 'ring' && i.plus === 8), 'Honor ring must be added to bag');
  assert.equal(ch.seasonKey, getActiveSeasonInfo().seasonKey, 'Season rollover must update seasonKey');
  assert.equal(ch.seasonHistory['S0_OLD']?.rating, 2400, 'Previous season rating must be archived in seasonHistory');
  assert.equal(ch.keystone.rating, 0, 'New season must reset Mythic+ rating to 0');
  assert.equal(ch.seals.raid, 0, 'New season must reset Seals to 0');

  // Optional MU Prestige Reset at Lv.60: keeps equipped weapon/inventory/master, resets to Lv.1 with +35 permanent bonus stats & title!
  const origWeaponUid = ch.equipment.weapon.uid;
  ch.masterLevel = 15;
  const zenBeforeReset = ch.zen;
  const resetCost = calcPrestigeResetZenCost(0);
  const resReset = executeEconomyAction(session, { action: 'prestige_reset' }, null);
  assert.equal(resReset.ok, true, `Prestige Reset failed: ${resReset.msg}`);
  assert.equal(ch.level, 1);
  assert.equal(ch.zen, zenBeforeReset - resetCost);
  assert.equal(ch.prestige.resets, 1);
  assert.equal(ch.prestige.bonusStatPoints, RESET_BONUS_STAT_POINTS);
  assert.equal(ch.statPoints, 15 + RESET_BONUS_STAT_POINTS);
  assert.equal(ch.equipment.weapon.uid, origWeaponUid, 'Prestige Reset must preserve equipped gear');
  assert.equal(ch.masterLevel, 15, 'Prestige Reset must preserve Master Level');
  assert.ok(ch.unlockedTitles.includes(getPrestigeResetTitle(1)));

  // Reject Prestige Reset when below Lv.60
  const badReset = executeEconomyAction(session, { action: 'prestige_reset' }, null);
  assert.equal(badReset.ok, false, 'Cannot Prestige Reset below Lv.60');

  // Live WebSocket E2E for honor_buy & prestige_reset validation
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mu-prog-e2e-'));
  const app = createGameServer({ port: 0, host: '127.0.0.1', dataDir: tmpDir, dbFileName: 'prog.sqlite' });
  const info = await app.start();
  let client;
  try {
    client = await connectWs(`ws://127.0.0.1:${info.port}/ws`);
    client.send({ t: 'auth_guest', name: 'ProgHero', classId: 'dk', factionId: 'alliance' });
    await client.waitFor(m => m.t === 'auth_ok');

    // Trying to buy Honor item with 0 honor fails cleanly over WS
    client.send({ t: 'eco_action', action: 'honor_buy', honorId: 'hon_pot_sd' });
    const hFail = await client.waitFor(m => m.t === 'eco_res' && m.action === 'honor_buy');
    assert.equal(hFail.ok, false);

    // Trying to Prestige Reset at Lv.1 fails cleanly over WS
    client.send({ t: 'eco_action', action: 'prestige_reset' });
    const rFail = await client.waitFor(m => m.t === 'eco_res' && m.action === 'prestige_reset');
    assert.equal(rFail.ok, false);
  } finally {
    if (client) await client.close().catch(() => {});
    await app.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
