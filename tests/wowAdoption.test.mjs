import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  CLASS_DATA,
  HEROIC_PATHS,
  APEX_TALENTS
} from '../src/data/classes.js';
import {
  ZONES,
  MYTHIC_AFFIXES,
  SEASONAL_EVENTS,
  MOB_TEMPLATES,
  getActiveMythicAffixes,
  getMythicAffixesForLevel,
  LEGACY_RETURN_ROTATION,
  LEGACY_RETURN_COSMETIC,
  getActiveLegacyReturnEvent,
  getLegacyReturnXpBonus,
  ABYSS_MAX_TIER,
  ABYSS_LOOT_MAX_PLUS,
  ABYSS_TIERS,
  COMPANION_ROLES
} from '../src/data/world.js';
import {
  SHOP_CATALOG,
  TRADING_POST_CATALOG,
  PROFESSION_RECIPES,
  SET_TOKEN_GROUPS,
  BOSS_TOKEN_SLOTS,
  getTokenGroupForClass,
  createSetTokenItem,
  redeemSetTokenItem,
  generateItem
} from '../src/data/items.js';
import {
  MAX_MYTHIC_LEVEL,
  MAX_MYTHIC_LOOT_LEVEL,
  VAULT_MAX_PLUS,
  LEGACY_KILLS_PER_RUN,
  SEAL_ORDER,
  SEAL_TIERS,
  SEAL_WEEKLY_ALLOWANCE,
  SEAL_EXCHANGE_RATIO,
  applyDiminishingReturns,
  calcWorldBossHpMultiplier,
  calcCumulativeSealCap,
  calcMythicRunScore,
  getVaultCycleKey,
  getWeekNumber,
  createAuthoritativeStarterCharacter,
  computeHeroStats
} from '../shared/rules.js';
import {
  grantSealWithCap,
  advanceVaultProgress,
  executeEconomyAction,
  applyServerMobReward,
  grantAbyssClearReward
} from '../server/economy.js';
import { WorldSim, MIN_SERVER_GCD_MS } from '../server/worldSim.js';
import { createGameServer } from '../server/app.js';

function makeSimHarness(initialPlayers = []) {
  const players = new Map();
  for (const p of initialPlayers) players.set(p.id, p);
  const broadcasts = [];
  const direct = [];
  const sim = new WorldSim({
    getPlayersInZone: zId => [...players.values()].filter(p => p.zoneId === zId),
    getPlayerById: id => players.get(id) || null,
    getPartyMemberIds: id => {
      const p = players.get(id);
      if (!p?.partyId) return [id];
      return [...players.values()].filter(x => x.partyId === p.partyId).map(x => x.id);
    },
    broadcastZone: (zId, pkt) => broadcasts.push({ scope: zId, pkt }),
    broadcastAll: pkt => broadcasts.push({ scope: 'all', pkt }),
    sendToPlayer: (id, pkt) => direct.push({ id, pkt })
  });
  return { sim, players, broadcasts, direct };
}

function makeSimPlayer(id, classId = 'dk', zoneId = 'lorencia', x = 50, z = 50, extraChar = {}) {
  const authChar = {
    ...createAuthoritativeStarterCharacter({ playerName: `Hero_${id}`, classId, factionId: 'alliance' }),
    level: 50,
    ...extraChar
  };
  const stats = computeHeroStats(authChar);
  return {
    id,
    accountKey: `acc_${id}`,
    isGuest: false,
    name: authChar.playerName,
    classId,
    factionId: 'alliance',
    zoneId,
    x,
    y: 0,
    z,
    hp: stats.maxHp,
    maxHp: stats.maxHp,
    mp: stats.maxMp,
    maxMp: stats.maxMp,
    sd: stats.maxSd,
    maxSd: stats.maxSd,
    partyId: null,
    authChar
  };
}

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

test('Bloque 0: Zero visible Blizzard/WoW/Grinch trademarks in player-facing data catalogs', () => {
  const forbidden = /\b(wow|blizzard|lindormi|grinch|midnight|bloodlust|battle rez|heroísmo|azeroth|world of warcraft)\b/i;
  const visibleTexts = [];

  for (const cls of Object.values(CLASS_DATA)) {
    visibleTexts.push(cls.name, cls.desc, cls.raidUtility?.name, cls.raidUtility?.desc);
  }
  for (const list of Object.values(HEROIC_PATHS)) {
    for (const hp of list) visibleTexts.push(hp.name, hp.subtitle, hp.desc, hp.mechanic?.label);
  }
  for (const ap of Object.values(APEX_TALENTS)) {
    visibleTexts.push(ap.name, ap.desc, ap.capstoneDesc, ap.capstoneMechanic?.label);
  }
  for (const af of Object.values(MYTHIC_AFFIXES)) {
    visibleTexts.push(af.name, af.desc);
  }
  for (const ev of SEASONAL_EVENTS) {
    visibleTexts.push(ev.name, ev.desc, ev.bossName, ev.title);
  }
  visibleTexts.push(MOB_TEMPLATES.winter_grinch?.name);
  for (const s of SHOP_CATALOG) visibleTexts.push(s.name, s.desc);
  for (const tp of TRADING_POST_CATALOG) visibleTexts.push(tp.name, tp.desc, tp.title);
  for (const rec of PROFESSION_RECIPES) visibleTexts.push(rec.name, rec.desc);

  for (const txt of visibleTexts) {
    if (!txt) continue;
    assert.equal(forbidden.test(String(txt)), false, `Forbidden trademark found in player-facing text: "${txt}"`);
  }
});

test('Punto 7: Soft Diminishing Returns curves are linear below softCap, smooth above, and bounded by hardCap', () => {
  // Linear below softCap
  assert.equal(applyDiminishingReturns(30, 45, 70, 85), 30);
  assert.equal(applyDiminishingReturns(45, 45, 70, 85), 45);
  // Smooth & monotonic above softCap, strictly below raw
  const at65 = applyDiminishingReturns(65, 45, 70, 85);
  const at95 = applyDiminishingReturns(95, 45, 70, 85);
  const at200 = applyDiminishingReturns(200, 45, 70, 85);
  assert.ok(at65 > 45 && at65 < 65, `Expected smooth DR between 45 and 65, got ${at65}`);
  assert.ok(at95 > at65 && at95 < 85, `Expected monotonic DR below hardCap, got ${at95}`);
  assert.ok(at200 <= 85, `HardCap 85 must be respected, got ${at200}`);

  // computeHeroStats enforces DR on extreme endgame gear/talents
  const char = createAuthoritativeStarterCharacter({ playerName: 'DrHero', classId: 'dk', factionId: 'alliance' });
  char.level = 60;
  char.muStats = { str: 80, agi: 260, vit: 80, ene: 40, cmd: 0 };
  char.equipment.weapon = generateItem({ level: 60, classId: 'dk', slot: 'weapon', rarity: 'legendary', plus: 15, origin: 'raid' });
  char.equipment.weapon.excOpts = ['Daño Excelente +10%', 'Daño Excelente +10%', 'Velocidad de Ataque +7'];
  char.equipment.armor = generateItem({ level: 60, classId: 'dk', slot: 'armor', rarity: 'legendary', plus: 15, origin: 'raid' });
  char.equipment.armor.excOpts = ['Reducción de Daño +4%', 'Reducción de Daño +4%', 'Reducción de Daño +4%', 'Reducción de Daño +4%'];
  const stats = computeHeroStats(char);
  assert.ok(stats.crit <= 85, `Crit must respect hardCap 85, got ${stats.crit}`);
  assert.ok(stats.excRate <= 78, `ExcRate must respect hardCap 78, got ${stats.excRate}`);
  assert.ok(stats.dmgRed <= 0.68, `DmgRed must respect hardCap 0.68, got ${stats.dmgRed}`);
});

test('Punto 1: All 14 Heroic Paths & 7 Apex Talents declare real mechanics and trigger authoritatively in WorldSim', () => {
  // Verify catalog completeness
  let pathCount = 0;
  for (const [cid, list] of Object.entries(HEROIC_PATHS)) {
    assert.equal(list.length, 2, `Class ${cid} must have 2 Heroic Paths`);
    for (const hp of list) {
      pathCount++;
      assert.ok(hp.mechanic && hp.mechanic.kind && hp.mechanic.label, `Heroic Path ${hp.id} missing mechanic`);
    }
    assert.ok(APEX_TALENTS[cid]?.capstoneMechanic?.kind, `Apex Talent for ${cid} missing capstoneMechanic`);
  }
  assert.equal(pathCount, 14);

  // Locate concrete paths for each mechanical family
  const findPath = kind => {
    for (const [cid, list] of Object.entries(HEROIC_PATHS)) {
      const hit = list.find(p => p.mechanic?.kind === kind);
      if (hit) return { classId: cid, path: hit };
    }
    return null;
  };

  // A) execute_burst (<30% HP deals extra damage)
  const execSpec = findPath('execute_burst');
  assert.ok(execSpec, 'Must have an execute_burst Heroic Path');
  const pExec = makeSimPlayer('exec1', execSpec.classId, 'lorencia', 50, 50, { heroicPath: execSpec.path.id });
  const hExec = makeSimHarness([pExec]);
  const mobExec = hExec.sim.zones.lorencia.mobs[0];
  mobExec.dead = false;
  mobExec.evading = false;
  mobExec.x = 52;
  mobExec.z = 50;
  mobExec.maxHp = 10000;
  mobExec.hp = 9500; // above threshold
  const hitHigh = hExec.sim.handleMobDamage(pExec, { mobUid: mobExec.uid, skillIdx: 0, castSeq: 1 }, () => 0.99);
  assert.equal(hitHigh.ok, true);
  // Reset cooldown & put mob below execute threshold
  pExec.skillLastCast = {};
  mobExec.hp = 2000; // 20% <= 30%
  const hitLow = hExec.sim.handleMobDamage(pExec, { mobUid: mobExec.uid, skillIdx: 0, castSeq: 2 }, () => 0.99);
  assert.equal(hitLow.ok, true);
  assert.ok(hitLow.dmg > hitHigh.dmg, `execute_burst should boost damage below 30% HP (${hitLow.dmg} > ${hitHigh.dmg})`);

  // B) interrupt_cdr (interrupting a boss cast emits cd_reduce packet & shaves cooldown)
  const intSpec = findPath('interrupt_cdr');
  assert.ok(intSpec, 'Must have an interrupt_cdr Heroic Path');
  const intSkillIdx = CLASS_DATA[intSpec.classId].skills.findIndex(sk => sk.interrupt);
  assert.ok(intSkillIdx >= 0, `Class ${intSpec.classId} must have an interrupt skill`);
  const pInt = makeSimPlayer('int1', intSpec.classId, 'lorencia', 50, 50, { heroicPath: intSpec.path.id });
  pInt.skillLastCast = { s_1: { at: Date.now(), seq: 1 } };
  const hInt = makeSimHarness([pInt]);
  const mobInt = hInt.sim.zones.lorencia.mobs[0];
  mobInt.dead = false;
  mobInt.evading = false;
  mobInt.x = 52;
  mobInt.z = 50;
  mobInt.maxHp = 50000;
  mobInt.hp = 50000;
  mobInt.casting = { name: 'Ritual Mortal', elapsed: 0.4, castTime: 2.0, interruptible: true };
  const prevCastAt = pInt.skillLastCast.s_1.at;
  const intRes = hInt.sim.handleMobDamage(pInt, { mobUid: mobInt.uid, skillIdx: intSkillIdx, interrupt: true, castSeq: 10 }, () => 0.99);
  assert.equal(intRes.ok, true);
  assert.equal(mobInt.casting, null, 'Boss cast should be interrupted');
  assert.ok(pInt.skillLastCast.s_1.at < prevCastAt, 'interrupt_cdr should shave cooldown timestamps');
  assert.ok(hInt.direct.some(d => d.id === pInt.id && d.pkt.t === 'cd_reduce'), 'interrupt_cdr must emit cd_reduce packet');

  // C) combo_ground_zone + step() tick damage
  const zoneSpec = findPath('combo_ground_zone');
  assert.ok(zoneSpec, 'Must have a combo_ground_zone Heroic Path');
  const pZone = makeSimPlayer('zone1', zoneSpec.classId, 'lorencia', 50, 50, { heroicPath: zoneSpec.path.id });
  const hZone = makeSimHarness([pZone]);
  const mobZone = hZone.sim.zones.lorencia.mobs[0];
  mobZone.dead = false;
  mobZone.evading = false;
  mobZone.x = 52;
  mobZone.z = 50;
  mobZone.maxHp = 50000;
  mobZone.hp = 50000;
  const comboSeqSteps = CLASS_DATA[zoneSpec.classId]?.combo?.seq || [0, 1, 2];
  for (let i = 0; i < comboSeqSteps.length; i++) {
    pZone.lastGcdAt = 0;
    const stepRes = hZone.sim.handleMobDamage(pZone, { mobUid: mobZone.uid, skillIdx: comboSeqSteps[i], isCombo: false, castSeq: 10 + i }, () => 0.99);
    assert.equal(stepRes.ok, true);
  }
  const comboRes = hZone.sim.handleMobDamage(pZone, { mobUid: mobZone.uid, skillIdx: comboSeqSteps[comboSeqSteps.length - 1], isCombo: true, castSeq: 20 }, () => 0.99);
  assert.equal(comboRes.ok, true);
  assert.ok(hZone.sim.zones.lorencia.heroZones.length >= 1, 'Combo should spawn a ticking Heroic ground zone');
  const hpAfterCombo = mobZone.hp;
  hZone.sim.step(1.1);
  assert.ok(mobZone.hp < hpAfterCombo, 'Heroic ground zone should deal AoE tick damage during step()');

  // D) overheal_to_sd in handleAllySupport (Fairy Elf has maxHealPct > 0)
  const ohPath = (HEROIC_PATHS.fe || []).find(p => p.mechanic?.kind === 'overheal_to_sd');
  assert.ok(ohPath, 'Fairy Elf must have an overheal_to_sd Heroic Path');
  const pHeal = makeSimPlayer('heal1', 'fe', 'lorencia', 50, 50, { heroicPath: ohPath.id });
  pHeal.partyId = 'party_oh';
  const pAlly = makeSimPlayer('ally1', 'dk', 'lorencia', 52, 50);
  pAlly.partyId = 'party_oh';
  pAlly.hp = pAlly.maxHp; // Full HP -> 100% overheal!
  pAlly.sd = 0;
  const hHeal = makeSimHarness([pHeal, pAlly]);
  const supRes = hHeal.sim.handleAllySupport(pHeal, { healPct: 0.25 });
  assert.equal(supRes.ok, true);
  assert.ok(pAlly.sd > 0, `overheal_to_sd should convert excess healing into SD shield (got sd=${pAlly.sd})`);

  // E) Apex Rank 4 capstone (DK combo_burst_sd grants SD on combo)
  const pApex = makeSimPlayer('apex1', 'dk', 'lorencia', 50, 50, { apexPoints: 4 });
  pApex.sd = 0;
  const hApex = makeSimHarness([pApex]);
  const mobApex = hApex.sim.zones.lorencia.mobs[0];
  mobApex.dead = false;
  mobApex.evading = false;
  mobApex.x = 52;
  mobApex.z = 50;
  mobApex.maxHp = 50000;
  mobApex.hp = 50000;
  for (let i = 0; i < 3; i++) {
    pApex.lastGcdAt = 0;
    assert.equal(hApex.sim.handleMobDamage(pApex, { mobUid: mobApex.uid, skillIdx: i, isCombo: false, castSeq: 25 + i }, () => 0.99).ok, true);
  }
  const apexCombo = hApex.sim.handleMobDamage(pApex, { mobUid: mobApex.uid, skillIdx: 2, isCombo: true, castSeq: 30 }, () => 0.99);
  assert.equal(apexCombo.ok, true);
  assert.ok(pApex.sd > 0, `DK Apex R4 combo_burst_sd should restore SD on combo (got sd=${pApex.sd})`);
});

test('Punto 3: Weekly Vault scales reward quality with real activity difficulty and caps plus at VAULT_MAX_PLUS', () => {
  const monday = Date.UTC(2026, 11, 14, 12, 0, 0);
  const thursday = monday + 3 * 86400000;
  const nextMonday = monday + 7 * 86400000;
  assert.match(getVaultCycleKey(monday), /^W\d+$/);
  assert.equal(getVaultCycleKey(monday), getVaultCycleKey(thursday), 'Same UTC week shares Vault cycle key');
  assert.notEqual(getVaultCycleKey(monday), getVaultCycleKey(nextMonday), 'Next UTC week rolls Vault cycle key');

  // Low-level Lorencia farming vs High-level Raid/Mythic+ Vault claim
  const nowMs = Date.now();
  const lowChar = createAuthoritativeStarterCharacter({ playerName: 'LowFarm', classId: 'dk', factionId: 'alliance' });
  lowChar.level = 50;
  const highChar = createAuthoritativeStarterCharacter({ playerName: 'HighMyth', classId: 'dk', factionId: 'alliance' });
  highChar.level = 50;
  const bossChar = createAuthoritativeStarterCharacter({ playerName: 'BossVault', classId: 'dk', factionId: 'alliance' });
  bossChar.level = 55;

  advanceVaultProgress(lowChar, 'hunt', 12, 4, nowMs);
  advanceVaultProgress(highChar, 'hunt', 12, 60, nowMs);
  advanceVaultProgress(bossChar, 'boss', 2, 55, nowMs);

  const lowClaim = executeEconomyAction({ authChar: lowChar }, { action: 'claim_vault', slotIndex: 0 }, null);
  assert.equal(lowClaim.ok, true);
  const highClaim = executeEconomyAction({ authChar: highChar }, { action: 'claim_vault', slotIndex: 0 }, null);
  assert.equal(highClaim.ok, true);
  const bossClaim = executeEconomyAction({ authChar: bossChar }, { action: 'claim_vault', slotIndex: 1 }, null);
  assert.equal(bossClaim.ok, true);

  const lowItem = lowChar.inventory[lowChar.inventory.length - 1];
  const highItem = highChar.inventory[highChar.inventory.length - 1];
  assert.ok(highItem.plus <= VAULT_MAX_PLUS, `Vault reward plus (${highItem.plus}) must never exceed VAULT_MAX_PLUS (${VAULT_MAX_PLUS})`);
  assert.ok(highItem.plus > lowItem.plus || highItem.iLvl > lowItem.iLvl, 'High-difficulty Vault must strictly outscale low-level farming');
  assert.ok((bossChar.seals.raid || 0) > 0 || (bossChar.seals.mythic || 0) > 0, 'Claiming Boss Vault should award difficulty Seals');
});

test('Punto 4: Mythic+ weekly affix rotation, +11..+20 prestige scoring & progressive death timer (-5s vs -15s)', () => {
  const weekA = Date.UTC(2026, 11, 14, 12, 0, 0);
  const weekAPlus3d = weekA + 3 * 86400000;
  const weekB = weekA + 7 * 86400000;
  assert.deepEqual(getActiveMythicAffixes(weekA), getActiveMythicAffixes(weekAPlus3d), 'Affixes stay fixed within the same UTC week');
  assert.notDeepEqual(getActiveMythicAffixes(weekA), getActiveMythicAffixes(weekB), 'Affixes rotate on the next UTC week');
  assert.equal(getMythicAffixesForLevel(20, weekA).length, 3, 'Prestige +20 keeps full 3-affix set');

  const score10 = calcMythicRunScore(MAX_MYTHIC_LOOT_LEVEL, true, 120);
  const score15 = calcMythicRunScore(15, true, 120);
  const score20 = calcMythicRunScore(MAX_MYTHIC_LEVEL, true, 120);
  assert.ok(score15 > score10 && score20 > score15, 'Prestige levels +11..+20 must award higher Mythic Rating');

  // Progressive death timer penalty in WorldSim (-5s for +2..+6, -15s for +7..+20)
  const pM4 = makeSimPlayer('m4', 'dk', 'bloodcastle', 10, 10);
  const hM4 = makeSimHarness([pM4]);
  const start4 = hM4.sim.startMythicRun('bloodcastle', 4, pM4);
  assert.equal(start4.ok, true);
  hM4.sim.mythicRuns.bloodcastle.remain = 400;
  pM4.hp = 10;
  pM4.sd = 0;
  hM4.sim.applyMobDamageToPlayer(pM4, 5000, 'Guardián', { noDodge: true });
  assert.equal(hM4.sim.mythicRuns.bloodcastle.remain, 395, 'Mythic +4 death must deduct 5s');

  const pM9 = makeSimPlayer('m9', 'dk', 'kalima', 10, 10);
  const hM9 = makeSimHarness([pM9]);
  const start9 = hM9.sim.startMythicRun('kalima', 9, pM9);
  assert.equal(start9.ok, true);
  hM9.sim.mythicRuns.kalima.remain = 400;
  pM9.hp = 10;
  pM9.sd = 0;
  hM9.sim.applyMobDamageToPlayer(pM9, 5000, 'Kundun', { noDodge: true });
  assert.equal(hM9.sim.mythicRuns.kalima.remain, 385, 'Mythic +9 death must deduct 15s');
});

test('Punto 2: Difficulty Seals enforce cumulative weekly catch-up cap, safe +1 up to origin cap, and 3->1 exchange', () => {
  const char = createAuthoritativeStarterCharacter({ playerName: 'SealHero', classId: 'dk', factionId: 'alliance' });
  char.zen = 20000;
  const wk0 = Date.UTC(2026, 11, 14, 12, 0, 0);
  char.sealCap = { startWeek: getWeekNumber(wk0), earned: { world: 0, dungeon: 0, mythic: 0, raid: 0 } };
  char.seals = { world: 0, dungeon: 0, mythic: 0, raid: 0 };

  // Week 1 cap = 6
  const g1 = grantSealWithCap(char, 'world', 10, wk0);
  assert.equal(g1.granted, SEAL_WEEKLY_ALLOWANCE);
  assert.equal(g1.capped, true);
  assert.equal(char.seals.world, 6);

  // Two weeks later -> cumulative cap = 18 (automatic catch-up!)
  const wk2 = wk0 + 14 * 86400000;
  assert.equal(calcCumulativeSealCap(char.sealCap.startWeek, wk2), 18);
  const g2 = grantSealWithCap(char, 'world', 6, wk2);
  assert.equal(g2.granted, 6);
  assert.equal(char.seals.world, 12);

  // Safe upgrade on a World-origin item (+5 -> +6 allowed, +6 -> +7 blocked!)
  const worldItem = generateItem({ level: 10, classId: 'dk', slot: 'weapon', rarity: 'uncommon', plus: 5, origin: 'world' });
  char.inventory.push(worldItem);

  const upOk = executeEconomyAction({ authChar: char }, { action: 'seal_upgrade', itemUid: worldItem.uid }, null);
  assert.equal(upOk.ok, true);
  assert.equal(worldItem.plus, 6, 'World Seal must safely upgrade +5 -> +6 with 0% break');

  const upBlocked = executeEconomyAction({ authChar: char }, { action: 'seal_upgrade', itemUid: worldItem.uid }, null);
  assert.equal(upBlocked.ok, false, 'World-origin item must be blocked past +6 safe cap');
  assert.equal(worldItem.plus, 6);

  // 3 -> 1 Seal Exchange (world -> dungeon)
  const beforeWorld = char.seals.world;
  const exch = executeEconomyAction({ authChar: char }, { action: 'seal_exchange', fromTier: 'world' }, null);
  assert.equal(exch.ok, true);
  assert.equal(char.seals.world, beforeWorld - SEAL_EXCHANGE_RATIO);
  assert.equal(char.seals.dungeon, 1);

  // Max tier (raid) cannot be exchanged further
  char.seals.raid = 9;
  const exchMax = executeEconomyAction({ authChar: char }, { action: 'seal_exchange', fromTier: 'raid' }, null);
  assert.equal(exchMax.ok, false);
});

test('Punto 5: Boss Bad Luck Protection increments pity on trinket miss and resets to 0 on drop', () => {
  const char = createAuthoritativeStarterCharacter({ playerName: 'PityHero', classId: 'dk', factionId: 'alliance' });
  char.level = 55;
  const bossMob = {
    uid: 'boss_kundun_1',
    tplId: 'kundun_boss',
    name: 'Lord of Kundun',
    level: 50,
    rank: 'boss',
    xp: 500,
    zen: 200,
    x: 10,
    z: 10
  };
  const session = { authChar: char, zoneId: 'kalima', accountKey: null, helperEnabled: false, pendingDrops: new Map() };

  // Roll high rng (0.95) -> miss trinket (base 0.38) -> bossPity increments
  const r1 = applyServerMobReward(session, bossMob, ZONES.kalima, 1.0, null, () => 0.95);
  assert.equal(char.bossPity.kundun_boss, 1);
  assert.equal(r1.bossPityInfo?.dropped, false);

  // Simulate next UTC day & 5 misses -> chance is now 0.38 + 0.50 = 0.88!
  char.bossDailyLocks.killed = {};
  char.bossPity.kundun_boss = 5;
  // With rng = 0.80 (would have failed base 0.38, succeeds with pity 0.88!)
  const rDrop = applyServerMobReward(session, bossMob, ZONES.kalima, 1.0, null, () => 0.80);
  assert.equal(rDrop.bossPityInfo?.dropped, true, 'Accumulated Bad Luck Protection must trigger signature boss drop');
  assert.equal(char.bossPity.kundun_boss, 0, 'Pity counter must reset to 0 after drop');
});

test('Punto 6: Dynamic Non-Linear World Boss Scaling (1..40 players) preserves HP ratio in WorldSim', () => {
  assert.equal(calcWorldBossHpMultiplier(1), 1);
  const m5 = calcWorldBossHpMultiplier(5);
  const m20 = calcWorldBossHpMultiplier(20);
  const m40 = calcWorldBossHpMultiplier(40);
  assert.ok(m5 > 1 && m5 < 5, `5-player multiplier must be sublinear (got ${m5})`);
  assert.ok(m20 > m5 && m20 < 20, `20-player multiplier must be sublinear (got ${m20})`);
  assert.ok(m40 > m20 && m40 < 40, `40-player multiplier must be sublinear (got ${m40})`);

  const p1 = makeSimPlayer('wb1', 'dk', 'devias', 20, 20);
  const h = makeSimHarness([p1]);
  const spawned = h.sim.spawnSeasonalBoss(p1, { force: true });
  assert.equal(spawned.ok, true);
  const zId = spawned.event?.zoneId || 'devias';
  const boss = h.sim.zones[zId].mobs.find(m => m.isSeasonalBoss && !m.dead);
  assert.ok(boss && boss.scalableWorldBoss, 'Seasonal boss must be flagged scalableWorldBoss');
  const soloMax = boss.maxHp;
  boss.hp = Math.round(boss.maxHp * 0.5); // 50% HP remaining

  // 4 more players arrive -> total 5 players in boss zone
  for (let i = 2; i <= 5; i++) {
    h.players.set(`wb${i}`, makeSimPlayer(`wb${i}`, 'dw', zId, 22 + i, 20));
  }
  h.sim.updateWorldBossScaling(zId, boss);
  assert.ok(boss.maxHp > soloMax, 'Boss maxHp should scale up with 5 players');
  const ratio = boss.hp / boss.maxHp;
  assert.ok(Math.abs(ratio - 0.5) < 0.03, `Boss HP ratio must be preserved across dynamic scaling (got ${ratio})`);
});

test('Punto 10 & E2E WebSocket: Alt Free Mode (Lv.60 Mentor auto-skips tutorial & unlocks open-world travel) + live Seal eco_action', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mu-wow-adopt-'));
  const app = createGameServer({ port: 0, host: '127.0.0.1', dataDir: tmpDir, dbFileName: 'adopt.sqlite', allowSourceFallback: false });
  const { port } = await app.start();
  const wsUrl = `ws://127.0.0.1:${port}/ws`;

  let wsVeteran, wsAlt, wsNewbie;
  try {
    // 1. Fresh account without Lv.60 mentor -> Lv.1 blocked from Tarkan (minLv 30)
    wsNewbie = await connectWs(wsUrl);
    await wsNewbie.waitFor(m => m.t === 'hello');
    wsNewbie.sendJson({
      t: 'auth_register', username: 'newbieuser', password: 'password123',
      character: { playerName: 'NovatoUno', classId: 'dk', factionId: 'alliance' }
    });
    const newOk = await wsNewbie.waitFor(m => m.t === 'auth_ok');
    assert.equal(newOk.character.tutorial?.done, false);
    assert.equal(newOk.warbandMentors?.freeMode, false);

    wsNewbie.sendJson({ t: 'zone_travel', zoneId: 'tarkan' });
    const blockedChat = await wsNewbie.waitFor(m => m.t === 'chat' && /Requiere al menos Nivel/i.test(m.text || ''));
    assert.ok(blockedChat, 'Lv.1 without Lv.60 mentor must be blocked from Tarkan');

    // 2. Veteran account -> promote Main to Lv.60 -> reconnect to lobby -> create Lv.1 Alt -> tutorial auto-done & Tarkan unlocked!
    wsVeteran = await connectWs(wsUrl);
    await wsVeteran.waitFor(m => m.t === 'hello');
    wsVeteran.sendJson({
      t: 'auth_register', username: 'vetuser', password: 'password123',
      character: { playerName: 'MentorMain', classId: 'dk', factionId: 'alliance' }
    });
    await wsVeteran.waitFor(m => m.t === 'auth_ok');

    // Promote main hero to Lv.60 directly in authoritative DB
    const vetAcc = app.db.getAccount('vetuser');
    assert.ok(vetAcc?.character);
    app.db.setCharacterTrusted('vetuser', { ...vetAcc.character, level: 60 });

    const mentorInfo = app.db.getWarbandMentorInfo('vetuser');
    assert.equal(mentorInfo.count, 1);
    assert.equal(mentorInfo.freeMode, true);
    wsVeteran.close();

    // Reconnect in character lobby to create Lv.1 Alt
    wsAlt = await connectWs(wsUrl);
    await wsAlt.waitFor(m => m.t === 'hello');
    wsAlt.sendJson({ t: 'auth_login', username: 'vetuser', password: 'password123', chooseChar: true });
    const roster = await wsAlt.waitFor(m => m.t === 'account_roster');
    assert.equal(roster.warbandMentors?.freeMode, true);

    wsAlt.sendJson({ t: 'char_create', name: 'AltLibre', classId: 'dw', factionId: 'alliance', enter: true });
    const altOk = await wsAlt.waitFor(m => m.t === 'auth_ok');
    assert.equal(altOk.character.playerName, 'AltLibre');
    assert.equal(altOk.character.level, 1);
    assert.equal(altOk.character.tutorial?.done, true, 'Alt of Lv.60 account must auto-skip beginner tutorial');
    assert.equal(altOk.warbandMentors?.freeMode, true);

    // Travel straight to open-world Tarkan at Lv.1 via Alt Free Mode!
    wsAlt.sendJson({ t: 'zone_travel', zoneId: 'tarkan' });
    const zSnap = await wsAlt.waitFor(m => m.t === 'zone_snap' && m.zoneId === 'tarkan');
    assert.equal(zSnap.zoneId, 'tarkan', 'Alt Free Mode must unlock open-world Tarkan at Lv.1');

    // 3. Test live WebSocket Seal Safe Upgrade & 3->1 Exchange
    const altAcc = app.db.getAccount('vetuser');
    const starterWeapon = altAcc.character.equipment.weapon;
    const oldPlus = starterWeapon.plus;
    app.db.setCharacterTrusted('vetuser', {
      ...altAcc.character,
      seals: { world: 5, dungeon: 0, mythic: 0, raid: 0 },
      zen: 5000
    });

    wsAlt.sendJson({ t: 'eco_action', action: 'seal_upgrade', itemUid: starterWeapon.uid });
    const upRes = await wsAlt.waitFor(m => m.t === 'eco_res' && m.action === 'seal_upgrade');
    assert.equal(upRes.ok, true);
    assert.equal(upRes.character.equipment.weapon.plus, oldPlus + 1);

    wsAlt.sendJson({ t: 'eco_action', action: 'seal_exchange', fromTier: 'world' });
    const exRes = await wsAlt.waitFor(m => m.t === 'eco_res' && m.action === 'seal_exchange');
    assert.equal(exRes.ok, true);
    assert.equal(exRes.character.seals.dungeon, 1);

    // 4. Live WebSocket E2E: Solo Abyss enforces Kalima minimum level, tier lock, role switch & leave
    wsAlt.sendJson({ t: 'start_abyss', tier: 1, role: 'healer' });
    const lowLvMsg = await wsAlt.waitFor(m => m.t === 'chat' && /Requiere al menos Nivel 30/i.test(m.text));
    assert.ok(lowLvMsg, 'Lv.1 character must NOT bypass Kalima minimum level via start_abyss');

    // Elevate alt to Lv.30 so it legitimately qualifies for Kalima Abyss Tier 1
    const altAccAfter = app.db.getAccount('vetuser');
    app.db.setCharacterTrusted('vetuser', { ...altAccAfter.character, level: 30 });
    const altSess = [...app.onlinePlayers.values()].find(p => p.accountKey === 'vetuser');
    if (altSess) { altSess.level = 30; altSess.authChar = app.db.getAccount('vetuser').character; }

    wsAlt.sendJson({ t: 'start_abyss', tier: 5, role: 'tank' });
    const lockedMsg = await wsAlt.waitFor(m => m.t === 'chat' && /Nivel 1 primero/i.test(m.text));
    assert.ok(lockedMsg, 'Must reject Abyss tiers above unlockedTier');

    wsAlt.sendJson({ t: 'start_abyss', tier: 1, role: 'healer' });
    const abStart = await wsAlt.waitFor(m => m.t === 'abyss_state' && m.active === true);
    assert.equal(abStart.tier, 1);
    assert.equal(abStart.role, 'healer');
    assert.equal(abStart.wave, 1);

    wsAlt.sendJson({ t: 'abyss_role', role: 'dps' });
    const abRole = await wsAlt.waitFor(m => m.t === 'abyss_state' && m.role === 'dps');
    assert.equal(abRole.role, 'dps');

    wsAlt.sendJson({ t: 'abyss_leave' });
    const abLeave = await wsAlt.waitFor(m => m.t === 'abyss_state' && m.active === false);
    assert.equal(abLeave.active, false);
  } finally {
    wsNewbie?.close();
    wsVeteran?.close();
    wsAlt?.close();
    await app.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Punto 5 (Completado): Class-Group Set Tokens cover all 7 classes, spread 5 slots across bosses, use BLP, and redeem authoritatively', () => {
  // All 7 classes belong to exactly one of the 3 shared token groups
  const seen = new Set();
  for (const grp of Object.values(SET_TOKEN_GROUPS)) {
    for (const c of grp.classes) {
      assert.ok(!seen.has(c), `Duplicate class ${c} across token groups`);
      seen.add(c);
      assert.equal(getTokenGroupForClass(c).id, grp.id);
    }
  }
  assert.equal(seen.size, 7);

  // All 5 armor slots are spread across MU bosses
  const slotsPresent = new Set(Object.values(BOSS_TOKEN_SLOTS).map(v => v.slot));
  for (const sl of ['helm', 'armor', 'pants', 'gloves', 'boots']) {
    assert.ok(slotsPresent.has(sl), `Missing boss token slot: ${sl}`);
  }

  // Redemption enforces class group and forges BoP class-matched armor
  const arcaneArmorToken = createSetTokenItem({ groupId: 'arcane', slot: 'armor', level: 55, origin: 'raid', bossName: 'Lord of Kundun' });
  assert.equal(arcaneArmorToken.isSetToken, true);
  assert.equal(arcaneArmorToken.bind, 'BoE');
  assert.equal(redeemSetTokenItem(arcaneArmorToken, 'dk').ok, false, 'DK cannot redeem Arcane token');

  const okRedeem = redeemSetTokenItem(arcaneArmorToken, 'dw', () => 0.1);
  assert.equal(okRedeem.ok, true);
  assert.equal(okRedeem.item.slot, 'armor');
  assert.equal(okRedeem.item.origin, 'raid');
  assert.equal(okRedeem.item.bind, 'BoP');
  assert.ok(okRedeem.item.plus >= 7 && okRedeem.item.plus <= 9);

  // Authoritative server boss kill drops Set Token with BLP and open_box redeems it
  const ch = createAuthoritativeStarterCharacter({ playerName: 'TokenHero', classId: 'dw' });
  ch.level = 55;
  const session = { id: 'p_tok', authChar: ch, accountKey: null, classId: 'dw', level: 55, zoneId: 'kalima', pendingDrops: new Map() };
  const boss = { uid: 'm_k1', tplId: 'kundun_boss', name: 'Lord of Kundun', rank: 'boss', level: 56, xp: 3000, zen: 5000, x: 0, z: 0 };

  // Miss roll increments bossTokenPity
  const missRes = applyServerMobReward(session, boss, ZONES.kalima, 1.0, null, () => 0.99);
  assert.equal(missRes.tokenDropInfo.dropped, false);
  assert.equal(ch.bossTokenPity.kundun_boss, 1);

  // Hit roll on next daily lockout resets pity and spawns a Set Token drop
  ch.bossDailyLocks.killed = {};
  const hitRes = applyServerMobReward(session, boss, ZONES.kalima, 1.0, null, () => 0.05);
  assert.equal(hitRes.tokenDropInfo.dropped, true);
  assert.equal(ch.bossTokenPity.kundun_boss, 0);
  const tokDrop = hitRes.drops.find(d => d.item?.isSetToken);
  assert.ok(tokDrop, 'Boss must drop a Set Token on successful roll');

  // Place arcane token in bag and redeem via server executeEconomyAction('open_box')
  const bagTok = createSetTokenItem({ groupId: 'arcane', slot: 'armor', level: 56, origin: 'raid' });
  bagTok.uid = 'srv_tok_test';
  ch.inventory.push(bagTok);
  const openRes = executeEconomyAction(session, { action: 'open_box', itemUid: 'srv_tok_test' }, null, () => 0.2);
  assert.equal(openRes.ok, true);
  assert.equal(openRes.boxReveal.item.slot, 'armor');
  assert.ok(openRes.boxReveal.item.plus >= 7);
});

test('Punto 8 (Completado): Authoritative server GCD blocks simultaneous distinct active skills while exempting interrupts & basic attacks', () => {
  const sim = new WorldSim({
    broadcastZone() {}, broadcastAll() {}, sendToPlayer() {},
    getPlayersInZone: () => [], getPlayerById: () => null, getPartyMemberIds: () => []
  });
  const player = { id: 'p_gcd', classId: 'dk', skillLastCast: {} };
  const dkSkills = CLASS_DATA.dk.skills;
  const nonIntA = dkSkills.findIndex((s, i) => i > 0 && !s.interrupt);
  const nonIntB = dkSkills.findIndex((s, i) => i > 0 && i !== nonIntA && !s.interrupt);
  const intIdx = dkSkills.findIndex(s => s.interrupt);

  assert.ok(nonIntA > 0 && nonIntB > 0 && intIdx >= 0);
  assert.equal(sim.checkSkillCooldown(player, nonIntA, false, false, 101, 'm1'), true, 'First active skill allowed');
  assert.equal(sim.checkSkillCooldown(player, nonIntB, false, false, 102, 'm1'), false, 'Second distinct active skill inside GCD must be blocked');
  assert.equal(sim.checkSkillCooldown(player, intIdx, false, false, 103, 'm1'), true, 'Emergency interrupt must bypass GCD');
  assert.equal(sim.checkSkillCooldown(player, 0, false, false, 104, 'm1'), true, 'Basic attack (skill 0) must bypass GCD');

  // After MIN_SERVER_GCD_MS elapses, second active skill is allowed
  player.lastGcdAt = Date.now() - (MIN_SERVER_GCD_MS + 30);
  assert.equal(sim.checkSkillCooldown(player, nonIntB, false, false, 105, 'm1'), true, 'Skill allowed once GCD elapses');
});

test('Punto 9: Weekly Legacy Return rotates classic zones, scales +5/+10/+15/+30% XP, and grants cosmetic after 4 weeks', () => {
  assert.ok(LEGACY_RETURN_ROTATION.length >= 6);
  const wk0 = getActiveLegacyReturnEvent(1760000000000);
  const wk1 = getActiveLegacyReturnEvent(1760000000000 + 7 * 86400000);
  assert.notEqual(wk0.zoneId, wk1.zoneId, 'Legacy Return zone must rotate weekly');
  assert.equal(getLegacyReturnXpBonus(0), 0);
  assert.equal(getLegacyReturnXpBonus(1), 0.05);
  assert.equal(getLegacyReturnXpBonus(2), 0.10);
  assert.equal(getLegacyReturnXpBonus(3), 0.15);
  assert.equal(getLegacyReturnXpBonus(4), 0.30);

  const activeEv = getActiveLegacyReturnEvent();
  const ch = createAuthoritativeStarterCharacter({ playerName: 'RetroHero', classId: 'dk' });
  ch.level = 55;
  ch.legacyReturn.weeksCompleted = LEGACY_RETURN_COSMETIC.weeksRequired - 1; // 3 weeks already done -> 4th unlocks cosmetic!
  let savedWardrobe = null;
  const mockDb = {
    getAccount: () => ({ username: 'retacc', character: ch }),
    getWarbandMentorInfo: () => ({ count: 0, xpBonus: 0, freeMode: false }),
    getAccountWardrobe: () => ({ wings: [], weapons: [] }),
    saveAccountWardrobe: (_acc, w) => { savedWardrobe = w; },
    setCharacterTrusted: () => {}
  };
  const session = { id: 'p_ret', authChar: ch, accountKey: 'retacc', classId: 'dk', level: 55, zoneId: activeEv.zoneId, pendingDrops: new Map() };
  const boss = { uid: 'm_ret', tplId: 'lich_elite', name: 'Jefe Clásico', rank: 'boss', level: 10, xp: 200, zen: 100, x: 0, z: 0 };

  // 4 boss kills = 4 runs -> +30% XP + 4th constancy week -> cosmetic unlocked!
  let lastRes = null;
  for (let i = 0; i < 4; i++) {
    lastRes = applyServerMobReward(session, boss, ZONES[activeEv.zoneId], 1.0, mockDb, () => 0.5);
  }
  assert.equal(ch.legacyReturn.runs, 4);
  assert.equal(ch.legacyReturn.weeksCompleted, LEGACY_RETURN_COSMETIC.weeksRequired);
  assert.equal(ch.legacyReturn.cosmeticClaimed, true);
  assert.ok(ch.unlockedTitles.includes(LEGACY_RETURN_COSMETIC.title));
  assert.ok(savedWardrobe?.wings?.includes('wing_eternal'), 'Constancy reward must unlock wing_eternal in account wardrobe');
  assert.ok(savedWardrobe?.weapons?.includes('wpn_archangel_sword'), 'Constancy reward must unlock wpn_archangel_sword in account wardrobe');
  assert.ok(lastRes.xpGain > 400, 'Veteran fighting in Legacy Return zone receives level-scaled XP');

  // computeHeroStats includes the active +30% weekly XP bonus
  const stats = computeHeroStats(ch);
  assert.ok(stats.xpBonus >= 0.30, `Expected >= 0.30 xpBonus, got ${stats.xpBonus}`);
});

test('Punto 11: Solo Abyss Tiers 1..11 cap loot strictly at +9, run 3 waves + AI Companion, and unlock next tier', () => {
  assert.equal(ABYSS_TIERS.length, ABYSS_MAX_TIER);
  assert.equal(ABYSS_MAX_TIER, 11);
  assert.equal(ABYSS_LOOT_MAX_PLUS, 9);
  for (const t of ABYSS_TIERS) {
    assert.ok(t.maxPlus <= ABYSS_LOOT_MAX_PLUS, `Tier ${t.tier} maxPlus must stay <= +9`);
    assert.ok(t.vaultDiffLv <= 48, `Tier ${t.tier} Vault difficulty must stay below Mythic+/Raid Nv.60`);
  }

  let completedTier = 0;
  const players = new Map();
  const sim = new WorldSim({
    broadcastZone() {}, broadcastAll() {}, sendToPlayer() {},
    getPlayersInZone: zId => [...players.values()].filter(p => p.zoneId === zId),
    getPlayerById: id => players.get(id) || null,
    getPartyMemberIds: () => [],
    onAbyssComplete: (_p, tier) => { completedTier = tier; }
  });
  const ch = createAuthoritativeStarterCharacter({ playerName: 'SoloHero', classId: 'dk' });
  ch.level = 50;
  const p = { id: 'p_solo', name: 'SoloHero', classId: 'dk', level: 50, zoneId: 'kalima', x: 10, y: 0, z: 10, hp: 500, maxHp: 2000, sd: 100, maxSd: 1000, mp: 300, maxMp: 300, charSnapshot: ch };
  players.set(p.id, p);

  // Start Tier 1 with Healer companion -> verifies Wave 1 spawn + Healer tick restores HP/SD
  const st = sim.startAbyssRun(p, 1, 'healer');
  assert.equal(st.ok, true);
  assert.equal(st.state.wave, 1);
  assert.equal(st.state.remainingMobs, 3);
  sim.stepAbyssRuns(2.0);
  assert.ok(p.hp > 500 && p.sd > 100, 'Healer AI companion must restore HP and SD');

  // Switch to Tank companion -> verifies 35% mitigation
  sim.setAbyssRole(p.id, 'tank');
  const hpBeforeTank = p.hp;
  sim.applyMobDamageToPlayer(p, 200, 'Abyss Mob', { noDodge: true });
  const dmgTank = hpBeforeTank - p.hp;
  sim.setAbyssRole(p.id, 'dps');
  p.hp = hpBeforeTank;
  p.sd = 0;
  sim.applyMobDamageToPlayer(p, 200, 'Abyss Mob', { noDodge: true });
  const dmgDps = hpBeforeTank - p.hp;
  assert.ok(dmgTank < dmgDps, `Tank companion must reduce incoming damage (${dmgTank} < ${dmgDps})`);

  // Clear Waves 1, 2, 3 -> triggers onAbyssComplete(tier = 1)
  const z = sim.zones.kalima;
  for (let w = 1; w <= 3; w++) {
    const waveMobs = z.mobs.filter(m => !m.dead && m.abyssOwnerId === p.id);
    assert.ok(waveMobs.length >= 1, `Wave ${w} must have living Abyss mobs`);
    for (const m of waveMobs) sim.killMob(z, m, p);
  }
  assert.equal(completedTier, 1, 'Clearing Wave 3 boss must complete the Abyss run');

  // Verify authoritative reward strict +9 cap & next-tier unlock
  const session = { id: 'p_solo', authChar: ch, accountKey: null, classId: 'dk', level: 50, zoneId: 'kalima', pendingDrops: new Map() };
  const rw = grantAbyssClearReward(session, 11, null, () => 0.3);
  assert.equal(rw.item.origin, 'dungeon');
  assert.ok(rw.item.plus <= ABYSS_LOOT_MAX_PLUS, `Abyss Tier 11 loot must stay <= +9, got +${rw.item.plus}`);
  assert.equal(ch.abyss.bestTier, 11);
  assert.ok(ch.unlockedTitles.includes('Conquistador del Abismo'));
});
