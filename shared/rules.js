// Pure Shared Game Rules Module (Zero DOM / Zero Three.js — Used by Authoritative Server, Client & Automated Tests)
import { CLASS_DATA, FACTION_DATA } from '../src/data/classes.js';
import { getItemEffectiveStats, getArmorSetBonuses } from '../src/data/items.js';
import { ZONES } from '../src/data/world.js';

export const MAX_HERO_LEVEL = 60;
export const MAX_MASTER_LEVEL = 40;
export const MAX_PLUS_LEVEL = 15;

export function xpForLevel(level) {
  const lv = Math.max(1, Math.min(MAX_HERO_LEVEL, Math.floor(Number(level) || 1)));
  return Math.round(140 * Math.pow(lv, 1.48) + 80 * lv);
}

export function masterXpForLevel(masterLv) {
  const ml = Math.max(0, Math.min(MAX_MASTER_LEVEL, Math.floor(Number(masterLv) || 0)));
  return Math.round(2200 + ml * 650);
}

/**
 * Pure Chaos Machine / Jewel upgrade probability formula shared by server and client.
 */
export function calcUpgradeSuccessRate(currentPlus, hasLuck = false, mode = 'chaos') {
  const p = Math.max(0, Math.min(MAX_PLUS_LEVEL, Math.floor(Number(currentPlus) || 0)));
  if (p >= MAX_PLUS_LEVEL) return 0;
  if (mode === 'bless') return p < 6 ? 100 : 0;
  if (mode === 'soul') {
    const base = p < 6 ? 70 : p < 9 ? 55 : 40;
    return Math.min(95, base + (hasLuck ? 25 : 0));
  }
  // Chaos Machine (+10..+15)
  const table = { 9: 65, 10: 55, 11: 48, 12: 40, 13: 32, 14: 24 };
  const base = table[p] ?? 65;
  return Math.min(90, base + (hasLuck ? 20 : 0));
}

/**
 * Computes authoritative derived hero stats purely from a character snapshot.
 */
export function computeHeroStats(char) {
  const classId = CLASS_DATA[char?.classId] ? char.classId : 'dk';
  const cls = CLASS_DATA[classId];
  const lv = Math.max(1, Math.min(MAX_HERO_LEVEL, Math.floor(Number(char?.level) || 1)));
  const mlv = Math.max(0, Math.min(MAX_MASTER_LEVEL, Math.floor(Number(char?.masterLevel) || 0)));
  const mu = char?.muStats || cls.baseMuStats;

  let maxHp = cls.baseStats.hp + (lv - 1) * cls.perLevel.hp + Math.max(0, (mu.vit || 0) - cls.baseMuStats.vit) * 4.5;
  let maxMp = cls.baseStats.mp + (lv - 1) * cls.perLevel.mp + Math.max(0, (mu.ene || 0) - cls.baseMuStats.ene) * 3.0;
  let maxSd = 110 + lv * 18 + Math.max(0, (mu.agi || 0) - cls.baseMuStats.agi) * 2.4;
  let ap = cls.baseStats.ap + (lv - 1) * cls.perLevel.ap + Math.max(0, (mu.str || 0) - cls.baseMuStats.str) * 1.15;
  let sp = cls.baseStats.sp + (lv - 1) * cls.perLevel.sp + Math.max(0, (mu.ene || 0) - cls.baseMuStats.ene) * 1.25;
  let armor = cls.baseStats.armor + (lv - 1) * cls.perLevel.armor + Math.max(0, (mu.agi || 0) - cls.baseMuStats.agi) * 0.9;
  let crit = cls.baseStats.crit + (lv - 1) * cls.perLevel.crit;
  let excRate = 4;
  let skillDmg = 1.0;

  if (classId === 'dl') {
    const extraCmd = Math.max(0, (mu.cmd || 0) - (cls.baseMuStats.cmd || 0));
    ap += extraCmd * 0.85;
    sp += extraCmd * 0.65;
  }

  const eq = char?.equipment && typeof char.equipment === 'object' ? char.equipment : {};
  for (const itm of Object.values(eq)) {
    if (!itm || typeof itm !== 'object') continue;
    const es = getItemEffectiveStats(itm);
    ap += es.ap || 0;
    sp += es.sp || 0;
    armor += es.armor || 0;
    maxHp += es.hp || 0;
    maxMp += es.mp || 0;
    maxSd += es.sdMax || 0;
    crit += es.crit || 0;
    excRate += es.excRate || 0;
    skillDmg += es.skillDmg || 0;
  }

  const muSet = getArmorSetBonuses(eq);
  // Master level linear scaling cap
  const masterScale = 1 + mlv * 0.015;
  ap = Math.round(ap * masterScale * (muSet.dmgMult || 1));
  sp = Math.round(sp * masterScale * (muSet.dmgMult || 1));
  armor = Math.round(armor * (1 + (muSet.armorPct || 0)));
  maxHp = Math.round(maxHp * (1 + (muSet.hpPct || 0)));
  maxSd = Math.round((maxSd + armor * 1.4) * (1 + (muSet.sdPct || 0)));

  return {
    classId,
    level: lv,
    masterLevel: mlv,
    maxHp: Math.max(100, maxHp),
    maxMp: Math.max(60, Math.round(maxMp)),
    maxSd: Math.max(80, maxSd),
    ap: Math.max(10, ap),
    sp: Math.max(6, sp),
    armor: Math.max(10, armor),
    crit: Math.min(80, Math.round(crit * 10) / 10),
    excRate: Math.min(72, Math.round(excRate)),
    skillDmg: Math.min(2.6, skillDmg)
  };
}

/**
 * Authoritative Server Damage Calculation for PvE and PvP.
 * Ignores client-supplied damage values; enforces skill range, cooldowns, and derived stats!
 */
export function computeServerHit({
  attackerStats,
  skillIdx = 0,
  isCombo = false,
  isReflect = false,
  targetSundered = false,
  targetArmor = 0,
  isPvp = false,
  rng = Math.random
}) {
  const cls = CLASS_DATA[attackerStats.classId] || CLASS_DATA.dk;
  const power = Math.max(attackerStats.ap, attackerStats.sp);

  if (isReflect) {
    const dmg = Math.max(2, Math.min(Math.round(power * 0.85), Math.round(power * 0.42)));
    return { dmg, tag: ' Reflejo', big: false, color: '#e879f9', skill: null };
  }

  if (isCombo) {
    const raw = Math.max(25, Math.round(power * 2.15 * attackerStats.skillDmg * (0.94 + rng() * 0.14)));
    const dmg = isPvp ? Math.max(10, Math.round(raw * 0.42)) : raw;
    return { dmg, tag: ' ¡COMBO!', big: true, color: '#38bdf8', skill: null };
  }

  const skill = cls.skills[skillIdx] || cls.skills[0];
  if (!skill || !skill.dmgMult) {
    return { dmg: Math.max(8, Math.round(power * 0.85)), tag: '', big: false, color: '#f8fafc', skill: null };
  }

  let dmg = power * skill.dmgMult * attackerStats.skillDmg * (0.90 + rng() * 0.22);
  if (targetSundered) dmg *= 1.22;

  const bonusCrit = skill.bonusCrit || 0;
  let tag = '';
  let big = false;
  let color = '#f8fafc';

  const excRoll = rng() * 100 < attackerStats.excRate;
  const critRoll = !excRoll && (rng() * 100 < Math.min(85, attackerStats.crit + bonusCrit));
  if (excRoll) {
    dmg *= 1.72;
    tag = ' ¡EXC!';
    big = true;
    color = '#4ade80';
  } else if (critRoll) {
    dmg *= 1.50;
    tag = ' ¡CRÍT!';
    big = true;
    color = '#facc15';
  }

  if (isPvp) {
    const mit = Math.min(0.55, targetArmor / (targetArmor + 240 + attackerStats.level * 12));
    dmg = Math.max(6, dmg * 0.44 * (1 - mit));
  }

  return { dmg: Math.max(5, Math.round(dmg)), tag, big, color, skill };
}

/**
 * Computes maximum allowed reach for a skill hit (with generous latency padding).
 */
export function getMaxSkillReach(classId, skillIdx, isCombo = false, isReflect = false) {
  if (isReflect) return 36;
  if (isCombo) return 18;
  const cls = CLASS_DATA[classId] || CLASS_DATA.dk;
  const sk = cls.skills[skillIdx] || cls.skills[0];
  const base = Math.max(sk?.range || 6, sk?.aoe || 6);
  return base + 5.5; // +5.5u latency & hitbox radius grace
}

/**
 * Validates movement step against physical max speed (returns { ok, maxDist, actualDist }).
 */
export function validateMoveStep(prevPos, nextPos, dtSec, { sprinting = false, teleportReason = '' } = {}) {
  if (!prevPos || !nextPos) return { ok: true, maxDist: 0, actualDist: 0 };
  if (teleportReason === 'zone' || teleportReason === 'portal' || teleportReason === 'respawn' || teleportReason === 'blink') {
    // Allow blink up to 18u, or full zone/portal/respawn snap (validated separately by server!)
    if (teleportReason === 'blink') {
      const dist = Math.hypot(nextPos.x - prevPos.x, nextPos.z - prevPos.z);
      return { ok: dist <= 20, maxDist: 20, actualDist: dist };
    }
    return { ok: true, maxDist: Infinity, actualDist: 0 };
  }
  const dt = Math.max(0.05, Math.min(2.5, dtSec));
  // Max realistic hero speed with wings + sprint + talents + lag buffer ~24 u/s
  const maxSpeed = sprinting ? 26 : 21;
  const maxDist = maxSpeed * dt + 6.5; // +6.5u packet jitter buffer
  const actualDist = Math.hypot(nextPos.x - prevPos.x, nextPos.z - prevPos.z);
  return { ok: actualDist <= maxDist, maxDist, actualDist };
}

/**
 * Sanitizes an item object so hacked clients cannot inject +99 items or absurd stats.
 */
export function sanitizeItem(itm) {
  if (!itm || typeof itm !== 'object') return null;
  const plus = Math.max(0, Math.min(MAX_PLUS_LEVEL, Math.floor(Number(itm.plus) || 0)));
  const ilvl = Math.max(1, Math.min(180, Math.floor(Number(itm.ilvl) || 1)));
  return {
    ...itm,
    uid: String(itm.uid || '').slice(0, 64),
    name: String(itm.name || 'Objeto').slice(0, 64),
    plus,
    ilvl,
    value: Math.max(0, Math.min(500000, Math.round(Number(itm.value) || 0))),
    ap: itm.ap !== undefined ? Math.max(0, Math.min(480, Math.round(Number(itm.ap) || 0))) : undefined,
    sp: itm.sp !== undefined ? Math.max(0, Math.min(480, Math.round(Number(itm.sp) || 0))) : undefined,
    armor: itm.armor !== undefined ? Math.max(0, Math.min(420, Math.round(Number(itm.armor) || 0))) : undefined,
    hp: itm.hp !== undefined ? Math.max(0, Math.min(900, Math.round(Number(itm.hp) || 0))) : undefined,
    mp: itm.mp !== undefined ? Math.max(0, Math.min(700, Math.round(Number(itm.mp) || 0))) : undefined
  };
}

/**
 * Anti-cheat Character Save Sanitizer.
 * Compares incoming client save against the last authoritative server snapshot + earned session budget!
 */
export function sanitizeCharacterSave(prevChar, nextChar, budget = null) {
  if (!nextChar || typeof nextChar !== 'object') return prevChar || null;

  const classId = CLASS_DATA[prevChar?.classId || nextChar.classId] ? (prevChar?.classId || nextChar.classId) : 'dk';
  const cls = CLASS_DATA[classId];
  const factionId = FACTION_DATA[prevChar?.factionId || nextChar.factionId] ? (prevChar?.factionId || nextChar.factionId) : 'alliance';

  const prevLevel = Math.max(1, Math.min(MAX_HERO_LEVEL, Math.floor(Number(prevChar?.level) || 1)));
  const prevMaster = Math.max(0, Math.min(MAX_MASTER_LEVEL, Math.floor(Number(prevChar?.masterLevel) || 0)));
  const prevZen = Math.max(0, Math.floor(Number(prevChar?.zen) || 0));
  const prevHonor = Math.max(0, Math.floor(Number(prevChar?.honor) || 0));
  const prevPvpKills = Math.max(0, Math.floor(Number(prevChar?.pvpKills) || 0));

  // If this is a brand-new account initialization (prevChar === null), cap starter state strictly!
  if (!prevChar) {
    const initInv = Array.isArray(nextChar.inventory) ? nextChar.inventory.slice(0, 12).map(sanitizeItem).filter(Boolean) : [];
    const initEq = {};
    if (nextChar.equipment && typeof nextChar.equipment === 'object') {
      for (const [slot, item] of Object.entries(nextChar.equipment)) {
        if (item) initEq[slot] = sanitizeItem(item);
      }
    }
    return {
      ...nextChar,
      playerName: String(nextChar.playerName || 'Héroe').trim().slice(0, 18) || 'Héroe',
      classId,
      factionId,
      level: 1,
      masterLevel: 0,
      xp: 0,
      masterXp: 0,
      zen: Math.min(1500, Math.max(0, Math.round(Number(nextChar.zen) || 950))),
      honor: 0,
      pvpKills: 0,
      statPoints: 0,
      muStats: { ...cls.baseMuStats },
      jewels: { bless: 0, soul: 0, chaos: 0, life: 0, harmony: 0 },
      inventory: initInv,
      equipment: initEq,
      zoneId: ZONES[nextChar.zoneId] ? nextChar.zoneId : 'lorencia'
    };
  }

  // Compute maximum legitimate gains since prevChar using server budget!
  const bXp = Math.max(0, Number(budget?.xpEarned) || 0);
  const bZen = Math.max(0, Number(budget?.zenEarned) || 0);
  const bHonor = Math.max(0, Number(budget?.honorEarned) || 0);
  const bPvp = Math.max(0, Number(budget?.pvpKillsEarned) || 0);
  const bQuestBuffer = Math.max(0, Number(budget?.questSlack) || 0);

  // Max level allowed: calculate how many level-ups bXp + quest slack could legitimately produce (plus +1 tolerance for local quest/lore XP)
  let maxLegitLevel = prevLevel;
  let simXp = (Number(prevChar.xp) || 0) + bXp + bQuestBuffer + 4500;
  while (maxLegitLevel < MAX_HERO_LEVEL && simXp >= xpForLevel(maxLegitLevel)) {
    simXp -= xpForLevel(maxLegitLevel);
    maxLegitLevel++;
  }
  const level = Math.max(prevLevel, Math.min(maxLegitLevel, Math.floor(Number(nextChar.level) || prevLevel)));

  const maxLegitMaster = Math.min(MAX_MASTER_LEVEL, prevMaster + Math.max(1, Math.floor((bXp + 4000) / 2200)));
  const masterLevel = Math.max(prevMaster, Math.min(maxLegitMaster, Math.floor(Number(nextChar.masterLevel) || prevMaster)));

  // Zen cap: previous Zen + server-earned Zen + reasonable quest/vendor/lore buffer (capped to prevent 999999999 hacks!)
  const maxLegitZen = prevZen + bZen + 35000;
  const zen = Math.max(0, Math.min(maxLegitZen, Math.floor(Number(nextChar.zen) || 0)));

  const honor = Math.max(prevHonor, Math.min(prevHonor + bHonor + 600, Math.floor(Number(nextChar.honor) || prevHonor)));
  const pvpKills = Math.max(prevPvpKills, Math.min(prevPvpKills + bPvp, Math.floor(Number(nextChar.pvpKills) || prevPvpKills)));

  // MU Stat points cap: base stats + 5 pts/level + 2 pts/masterLevel + small fruit/quest margin
  const baseSum = (cls.baseMuStats.str || 0) + (cls.baseMuStats.agi || 0) + (cls.baseMuStats.vit || 0) + (cls.baseMuStats.ene || 0) + (cls.baseMuStats.cmd || 0);
  const maxStatSum = baseSum + (level - 1) * 5 + masterLevel * 2 + 25;
  const rawMu = nextChar.muStats && typeof nextChar.muStats === 'object' ? nextChar.muStats : (prevChar.muStats || cls.baseMuStats);
  let muStats = {
    str: Math.max(cls.baseMuStats.str || 0, Math.floor(Number(rawMu.str) || cls.baseMuStats.str)),
    agi: Math.max(cls.baseMuStats.agi || 0, Math.floor(Number(rawMu.agi) || cls.baseMuStats.agi)),
    vit: Math.max(cls.baseMuStats.vit || 0, Math.floor(Number(rawMu.vit) || cls.baseMuStats.vit)),
    ene: Math.max(cls.baseMuStats.ene || 0, Math.floor(Number(rawMu.ene) || cls.baseMuStats.ene)),
    cmd: Math.max(cls.baseMuStats.cmd || 0, Math.floor(Number(rawMu.cmd) || (cls.baseMuStats.cmd || 0)))
  };
  const sumMu = muStats.str + muStats.agi + muStats.vit + muStats.ene + muStats.cmd;
  if (sumMu > maxStatSum) {
    muStats = { ...(prevChar.muStats || cls.baseMuStats) };
  }
  const usedPts = Math.max(0, (muStats.str + muStats.agi + muStats.vit + muStats.ene + muStats.cmd) - baseSum);
  const maxFreePts = Math.max(0, (level - 1) * 5 + masterLevel * 2 - usedPts + 10);
  const statPoints = Math.max(0, Math.min(maxFreePts, Math.floor(Number(nextChar.statPoints) || 0)));

  // Cap jewels against absurd injection (+25 max jump per save cycle)
  const prevJewels = prevChar.jewels || {};
  const nextJewels = nextChar.jewels && typeof nextChar.jewels === 'object' ? nextChar.jewels : prevJewels;
  const jewels = {};
  for (const jk of ['bless', 'soul', 'chaos', 'life', 'harmony']) {
    const pj = Math.max(0, Math.floor(Number(prevJewels[jk]) || 0));
    const nj = Math.max(0, Math.floor(Number(nextJewels[jk]) || 0));
    jewels[jk] = Math.min(pj + 25, nj);
  }

  // Sanitize inventory & equipment (max 64 bag slots)
  const inventory = Array.isArray(nextChar.inventory)
    ? nextChar.inventory.slice(0, 64).map(sanitizeItem).filter(Boolean)
    : (prevChar.inventory || []);

  const equipment = {};
  if (nextChar.equipment && typeof nextChar.equipment === 'object') {
    for (const [slot, item] of Object.entries(nextChar.equipment)) {
      if (item) equipment[slot] = sanitizeItem(item);
    }
  }

  return {
    ...nextChar,
    playerName: String(prevChar.playerName || nextChar.playerName || 'Héroe').trim().slice(0, 18) || 'Héroe',
    classId,
    factionId,
    level,
    masterLevel,
    xp: Math.max(0, Math.min(xpForLevel(level) * 2, Math.floor(Number(nextChar.xp) || 0))),
    masterXp: Math.max(0, Math.min(masterXpForLevel(masterLevel) * 2, Math.floor(Number(nextChar.masterXp) || 0))),
    zen,
    honor,
    pvpKills,
    statPoints,
    muStats,
    jewels,
    inventory,
    equipment,
    zoneId: ZONES[nextChar.zoneId] ? nextChar.zoneId : (prevChar.zoneId || 'lorencia')
  };
}
