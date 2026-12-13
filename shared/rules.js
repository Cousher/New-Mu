// @ts-check
// Pure Shared Game Rules Module (Zero DOM / Zero Three.js — Used by Authoritative Server, Client & Automated Tests)
import { CLASS_DATA, FACTION_DATA, HEROIC_PATHS, APEX_TALENTS, MASTER_TREE } from '../src/data/classes.js';
import {
  SLOTS,
  ACHIEVEMENTS,
  canClassEquipItem,
  createDefaultWardrobe,
  createKundunBox,
  generateItem,
  getItemEffectiveStats,
  getArmorSetBonuses
} from '../src/data/items.js';
import { ZONES, REPUTATIONS, getLegacyReturnXpBonus } from '../src/data/world.js';
import { LORE_ENTRIES } from '../src/data/lore.js';
import { cleanPlayerText } from './escape.js';

export const MAX_HERO_LEVEL = 60;
export const MAX_MASTER_LEVEL = 40;
export const MAX_PLUS_LEVEL = 15;
export const MAX_MYTHIC_LEVEL = 20;
export const MAX_MYTHIC_LOOT_LEVEL = 10;
export const VAULT_MAX_PLUS = 11;
export const LEGACY_KILLS_PER_RUN = 8;
export const MAX_INVENTORY_SLOTS = 32;
export const MAX_GREMORY_SLOTS = 24;
export const MAX_ACCOUNT_SLOTS = 7;
export const MAX_STASH_SLOTS = 40;

// Talent point pacing: 1 starter point + 1 point on every even level (2..60) = 31 total points
// (27 ranks across the 3 class trees + 4 Apex ranks -> 0 wasted points!)
export function isTalentPointLevel(level) {
  const lv = Math.max(1, Math.min(MAX_HERO_LEVEL, Math.floor(Number(level) || 1)));
  return lv >= 2 && lv % 2 === 0;
}

// 12-Week Competitive Seasons (resets Mythic+ scores & Seals cleanly while preserving gear/titles/wardrobe)
export const SEASON_LENGTH_WEEKS = 12;
const SEASON_EPOCH_MS = Date.UTC(2026, 0, 5, 0, 0, 0); // Monday 2026-01-05 UTC
export const SEASON_THEMES = [
  { name: 'Temporada de las Cenizas de Lorencia', color: '#f97316', title: 'Vencedor de Cenizas', wardrobe: { wings: ['wing_eternal'] } },
  { name: 'Temporada del Trono de Kalima',        color: '#a855f7', title: 'Soberano de Kalima',  wardrobe: { wings: ['wing_storm'] } },
  { name: 'Temporada de la Corona de Raklion',    color: '#38bdf8', title: 'Centinela Glacial',   wardrobe: { wings: ['wing_illusion'] } },
  { name: 'Temporada del Eco del Abismo',         color: '#facc15', title: 'Heraldo del Abismo',  wardrobe: { wings: ['wing_spacetime'] } }
];

export function getActiveSeasonInfo(nowMs = Date.now()) {
  const seasonMs = SEASON_LENGTH_WEEKS * 7 * 86400000;
  const elapsed = Math.max(0, nowMs - SEASON_EPOCH_MS);
  const idx = Math.floor(elapsed / seasonMs);
  const seasonNumber = idx + 1;
  const startMs = SEASON_EPOCH_MS + idx * seasonMs;
  const endMs = startMs + seasonMs;
  const weekInSeason = Math.min(SEASON_LENGTH_WEEKS, Math.floor((nowMs - startMs) / (7 * 86400000)) + 1);
  const daysRemaining = Math.max(1, Math.ceil((endMs - nowMs) / 86400000));
  const theme = SEASON_THEMES[idx % SEASON_THEMES.length];
  return {
    seasonNumber,
    seasonKey: 'S' + seasonNumber,
    name: `T${seasonNumber} · ${theme.name}`,
    color: theme.color,
    title: theme.title,
    wardrobe: theme.wardrobe,
    weekInSeason,
    totalWeeks: SEASON_LENGTH_WEEKS,
    daysRemaining,
    startMs,
    endMs
  };
}

// Optional MU-Style Prestige Resets (Lv.60 -> Lv.1 keeping gear/master/collections, +35 permanent stats/reset)
export const MAX_PRESTIGE_RESETS = 10;
export const RESET_BONUS_STAT_POINTS = 35;

export function calcPrestigeResetZenCost(currentResets = 0) {
  const r = Math.max(0, Math.min(MAX_PRESTIGE_RESETS, Math.floor(Number(currentResets) || 0)));
  return 25000 + r * 20000;
}

export function getPrestigeResetTitle(resets = 0) {
  const r = Math.max(0, Math.floor(Number(resets) || 0));
  if (r >= 10) return 'Señor Eterno de MU';
  if (r >= 5) return 'Inmortal de Lorencia';
  if (r >= 1) return `Renacido ${r}`;
  return '';
}

export function createDefaultPrestige() {
  return { resets: 0, bonusStatPoints: 0, totalLifetimeLevels: 0 };
}

// Boss Faucet Control: Daily personal boss loot cycle (UTC), World Bosses (30-45m respawn), Raid Final Bosses (only source of Box +5 outside Vault)
export function getDailyCycleKey(nowMs = Date.now()) {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function createDefaultBossDailyLocks(nowMs = Date.now()) {
  return { dayKey: getDailyCycleKey(nowMs), killed: {} };
}

export const RAID_FINAL_BOSS_IDS = new Set([
  'kundun_boss', 'selupan_boss', 'maya_nightmare', 'medusa_boss',
  'erohim_boss', 'king_golem_boss', 'ig_gaion', 'anubisath_boss', 'balog_custom'
]);

export const WORLD_BOSS_IDS = new Set([
  'winter_grinch', 'cursed_santa', 'phoenix_boss', 'zaikan_boss',
  'hell_maine_boss', 'hydra_boss', 'balrog_boss', 'erohim_boss', 'medusa_boss', 'king_golem_boss'
]);

/**
 * Shared combat danger scaler (used by both WorldSim and offline state.js):
 * Targets 4-6s TTK and 4-8% Hero EHP per hit on on-level normal mobs, and genuine boss lethality.
 */
export function scaleMobCombatStats(tpl) {
  const lv = Math.max(1, Math.min(MAX_HERO_LEVEL, Math.round(Number(tpl?.level) || 1)));
  const rank = tpl?.rank || 'normal';
  const t = Math.min(1, (lv - 1) / 59);
  const hpBaseMult = 2.4 + 3.0 * Math.pow(t, 0.35);
  const dmgBaseMult = 3.5 + 13.0 * Math.pow(t, 0.55);
  const rankHp = rank === 'boss' ? 1.45 : rank === 'elite' ? 1.15 : 1.0;
  const rankDmg = rank === 'boss' ? 1.25 : rank === 'elite' ? 1.12 : 1.0;
  return {
    hp: Math.max(80, Math.round((Number(tpl?.hp) || 120) * hpBaseMult * rankHp)),
    dmg: Math.max(12, Math.round((Number(tpl?.dmg) || 10) * dmgBaseMult * rankDmg))
  };
}

export function getWeekNumber(nowMs = Date.now()) {
  // 1970-01-01 was Thursday; +3 days aligns weekly rollover cleanly to Monday 00:00 UTC
  return Math.floor((nowMs + 3 * 86400000) / 604800000);
}

export function getWeeklyCycleKey(nowMs = Date.now()) {
  return 'W' + getWeekNumber(nowMs); // Deterministic ISO Monday UTC weekly cycle
}

export function createDefaultLegacyReturn(nowMs = Date.now()) {
  return {
    weekKey: getWeeklyCycleKey(nowMs),
    kills: 0,
    runs: 0,
    weekCompleted: false,
    weeksCompleted: 0,
    cosmeticClaimed: false
  };
}

export const ABYSS_DAILY_REWARD_CAP = 3;
export const ABYSS_START_COOLDOWN_MS = 15000;

export function createDefaultAbyssDailyLocks(nowMs = Date.now()) {
  return { dayKey: getDailyCycleKey(nowMs), claimedTiers: {}, totalClaims: 0 };
}

export function createDefaultAbyss() {
  return {
    unlockedTier: 1,
    bestTier: 0,
    clears: 0,
    companionRole: 'healer'
  };
}

/**
 * Smooth piecewise diminishing returns for secondary stats (Crit, Excellent, DmgRed, Haste):
 * - 100% linear up to softCap (low/mid-level progression stays crisp and intuitive)
 * - 50% slope from softCap to midCap
 * - 25% slope from midCap to hardCap (prevents hard-wall stat cliffs while keeping endgame balanced)
 */
export function applyDiminishingReturns(raw, softCap, midCap, hardCap) {
  const v = Math.max(0, Number(raw) || 0);
  if (v <= softCap) return v;
  const band1RawSpan = (midCap - softCap) / 0.5;
  const over1 = v - softCap;
  if (over1 <= band1RawSpan) {
    return softCap + over1 * 0.5;
  }
  const over2 = over1 - band1RawSpan;
  return Math.min(hardCap, midCap + over2 * 0.25);
}

/**
 * Sublinear HP multiplier for open-world / seasonal / golden bosses (1..40+ players).
 * 1p = 1.00x, 5p ≈ 2.62x, 10p ≈ 4.05x, 20p ≈ 6.47x, 40p ≈ 10.58x.
 */
export function calcWorldBossHpMultiplier(playerCount = 1) {
  const n = Math.max(1, Math.min(60, Math.floor(Number(playerCount) || 1)));
  if (n <= 1) return 1.0;
  return +(1 + 0.55 * Math.pow(n - 1, 0.78)).toFixed(3);
}

/**
 * Safe Difficulty-Based Seal Upgrades (coexists with classic MU Chaos Machine +15).
 * Each item origin unlocks guaranteed +1 upgrades with 0% break up to its tier cap;
 * pushing beyond that cap (and reaching +14/+15) remains the classic MU Jewel/Chaos climb.
 */
export const SEAL_ORDER = ['world', 'dungeon', 'mythic', 'raid'];
export const SEAL_WEEKLY_ALLOWANCE = 6;
export const SEAL_EXCHANGE_RATIO = 3;

export const SEAL_TIERS = {
  world: {
    id: 'world',
    name: 'Sello del Explorador',
    short: 'Mundo',
    maxPlus: 6,
    costSeals: 2,
    costZen: 350,
    color: '#94a3b8',
    nextTier: 'dungeon',
    desc: 'Obtenido en mundo abierto y élites. Sube equipo de Mundo de forma 100% segura hasta +6.'
  },
  dungeon: {
    id: 'dungeon',
    name: 'Sello de Mazmorra',
    short: 'Mazmorra',
    maxPlus: 9,
    costSeals: 2,
    costZen: 750,
    color: '#38bdf8',
    nextTier: 'mythic',
    desc: 'Obtenido en Mazmorras y Eventos clásicos. Sube equipo de Mazmorra con 0% rotura hasta +9.'
  },
  mythic: {
    id: 'mythic',
    name: 'Sello Mítico',
    short: 'Mítica+',
    maxPlus: 11,
    costSeals: 2,
    costZen: 1400,
    color: '#c084fc',
    nextTier: 'raid',
    desc: 'Obtenido en Piedras Angulares Míticas+. Sube equipo Mítico con 0% rotura hasta +11.'
  },
  raid: {
    id: 'raid',
    name: 'Sello de Banda',
    short: 'Banda',
    maxPlus: 13,
    costSeals: 2,
    costZen: 2400,
    color: '#facc15',
    nextTier: null,
    desc: 'Obtenido de Jefes de Banda (Kalima, Maya, Selupan, Acheron). Sube equipo de Banda seguro hasta +13.'
  }
};

export function createDefaultSeals(nowMs = Date.now()) {
  const wk = getWeekNumber(nowMs);
  return {
    seals: { world: 0, dungeon: 0, mythic: 0, raid: 0 },
    sealCap: {
      startWeek: wk,
      earned: { world: 0, dungeon: 0, mythic: 0, raid: 0 }
    }
  };
}

/**
 * Cumulative weekly Seal cap: +6 Seals/week per tier since character startWeek (automatic catch-up!).
 */
export function calcCumulativeSealCap(startWeek, nowMs = Date.now()) {
  const curWk = getWeekNumber(nowMs);
  const baseWk = Number.isFinite(Number(startWeek)) ? Math.floor(Number(startWeek)) : curWk;
  const elapsedWeeks = Math.max(1, curWk - baseWk + 1);
  return Math.min(120, elapsedWeeks * SEAL_WEEKLY_ALLOWANCE);
}

export function inferItemOrigin(item) {
  if (!item || typeof item !== 'object') return 'world';
  if (SEAL_TIERS[item.origin]) return item.origin;
  if (item.item380 || item.isSocket || item.rarity === 'legendary') return 'raid';
  if (item.rarity === 'epic') return 'mythic';
  if (item.rarity === 'rare') return 'dungeon';
  return 'world';
}

export function getSealUpgradeSpec(item) {
  if (!item || typeof item !== 'object' || item.isBox || item.slot === 'box') return null;
  const origin = inferItemOrigin(item);
  const tier = SEAL_TIERS[origin] || SEAL_TIERS.world;
  const curPlus = Math.max(0, Math.min(MAX_PLUS_LEVEL, Math.floor(Number(item.plus) || 0)));
  return {
    origin,
    tier,
    curPlus,
    maxSafePlus: tier.maxPlus,
    canUpgrade: curPlus < tier.maxPlus,
    costSeals: tier.costSeals,
    costZen: tier.costZen
  };
}

/**
 * Returns active Heroic Path & Apex Capstone mechanical rules for a character.
 */
export function getActiveHeroMechanics(char) {
  const classId = CLASS_DATA[char?.classId] ? char.classId : 'dk';
  const lv = Math.max(1, Math.min(MAX_HERO_LEVEL, Math.floor(Number(char?.level) || 1)));
  const hPath = (lv >= 20 && char?.heroicPath)
    ? (HEROIC_PATHS[classId] || []).find(p => p.id === char.heroicPath) || null
    : null;
  const apexRanks = Math.max(0, Math.min(4, Math.floor(Number(char?.apexPoints) || 0)));
  const apexDef = APEX_TALENTS[classId] || null;
  return {
    heroic: hPath?.mechanic || null,
    heroicName: hPath?.name || '',
    apex: apexRanks >= 4 ? (apexDef?.capstoneMechanic || null) : null,
    apexName: apexDef?.name || '',
    apexRanks
  };
}

export function refreshCatalystCharges(catalyst, nowMs = Date.now()) {
  const wk = getWeeklyCycleKey(nowMs);
  if (!catalyst || typeof catalyst !== 'object' || !catalyst.weekKey) {
    return { weekKey: wk, charges: 1 };
  }
  const cur = Math.max(0, Math.min(5, Math.floor(Number(catalyst.charges) || 0)));
  if (catalyst.weekKey !== wk) {
    return { weekKey: wk, charges: Math.min(3, cur + 1) };
  }
  return { weekKey: wk, charges: cur };
}

export function calcMythicRunScore(level = 2, timed = true, remainSec = 0) {
  const lv = Math.max(2, Math.min(MAX_MYTHIC_LEVEL, Math.round(Number(level) || 2)));
  const bonus = timed ? (30 + Math.min(30, Math.max(0, Math.round(Number(remainSec || 0) / 10)))) : 0;
  const prestigeBonus = lv > MAX_MYTHIC_LOOT_LEVEL ? (lv - MAX_MYTHIC_LOOT_LEVEL) * 14 : 0;
  return lv * 47 + prestigeBonus + bonus;
}

export function createDefaultStash() {
  return {
    zen: 0,
    jewels: { bless: 0, soul: 0, chaos: 0, life: 0, harmony: 0 },
    items: [],
    wardrobe: createDefaultWardrobe()
  };
}

export function xpForLevel(level) {
  const lv = Math.max(1, Math.min(MAX_HERO_LEVEL, Math.floor(Number(level) || 1)));
  // Smooth MMO web curve: snappy early levels -> ~15-20h to Lv.60
  const base = 260 + lv * 155 + lv * lv * 19;
  const paceMult = Math.pow(1.044, Math.max(0, lv - 1));
  return Math.round(base * paceMult);
}

export function masterXpForLevel(masterLv) {
  const ml = Math.max(0, Math.min(MAX_MASTER_LEVEL, Math.floor(Number(masterLv) || 0)));
  // ~18-24h for Master 0->40 (~30-35 min per Master level at endgame)
  return Math.round((65000 + ml * 8500) * Math.pow(1.015, ml));
}

/**
 * Pure Chaos Machine / Jewel upgrade probability formula shared by server and client.
 */
export function calcUpgradeSuccessRate(currentPlus, hasLuck = false, mode = 'chaos', bonusPct = 0) {
  const p = Math.max(0, Math.min(MAX_PLUS_LEVEL, Math.floor(Number(currentPlus) || 0)));
  if (p >= MAX_PLUS_LEVEL) return 0;
  const extra = Math.max(0, Math.min(20, Number(bonusPct) || 0));
  if (mode === 'bless') return p < 6 ? 100 : 0;
  if (mode === 'soul') {
    const base = p < 6 ? 70 : p < 9 ? 75 : 40;
    return Math.min(98, base + (hasLuck ? 15 : 0) + extra);
  }
  // Chaos Machine (+9..+14 -> +10..+15)
  const base = Math.max(52, 85 - Math.max(0, p - 9) * 6);
  return Math.min(98, base + (hasLuck ? 12 : 0) + extra);
}

/**
 * Single source of truth for Chaos Machine +9 -> +15 upgrade costs (steep Zen sink & scarce Chaos for +13..+15).
 */
export function calcChaosUpgradeCost(currentPlus) {
  const p = Math.max(9, Math.min(MAX_PLUS_LEVEL - 1, Math.floor(Number(currentPlus) || 9)));
  const step = p - 8; // 1 (+10) .. 6 (+15)
  const zenTable = [2500, 6000, 14000, 30000, 60000, 110000];
  const chaosTable = [1, 1, 1, 2, 2, 3];
  return {
    chaos: chaosTable[step - 1] || 1,
    bless: step,
    soul: step,
    zen: zenTable[step - 1] || (2500 * step)
  };
}

/**
 * Single source of truth for 3x Box of Kundun fusion costs (UI + Server).
 */
export function calcBoxFusionCost(tier) {
  const t = Math.max(1, Math.min(4, Math.floor(Number(tier) || 1)));
  return {
    boxes: 3,
    chaos: 1,
    zen: t * 2000
  };
}

/**
 * Computes stat deltas between a candidate item and the currently equipped item in the same slot.
 */
export function compareItemStats(candidate, equipped) {
  if (!candidate || candidate.isBox || candidate.slot === 'box') return null;
  const c = getItemEffectiveStats(candidate);
  const e = equipped ? getItemEffectiveStats(equipped) : {};
  const delta = k => Math.round(((c[k] || 0) - (e[k] || 0)) * 100) / 100;
  return {
    hasEquipped: !!equipped,
    iLvl: (candidate.iLvl || 0) - (equipped?.iLvl || 0),
    ap: delta('ap'),
    sp: delta('sp'),
    armor: delta('armor'),
    hp: delta('hp'),
    sd: Math.round(((c.sd || c.sdMax || 0) - (e.sd || e.sdMax || 0))),
    crit: delta('crit'),
    haste: delta('haste'),
    dmgRed: delta('dmgRed'),
    moveSpd: delta('moveSpd'),
    luckDelta: (candidate.luck ? 1 : 0) - (equipped?.luck ? 1 : 0),
    excDelta: (candidate.excOptions?.length || 0) - (equipped?.excOptions?.length || 0),
    harmonyDelta: (candidate.harmonyOpt ? 1 : 0) - (equipped?.harmonyOpt ? 1 : 0)
  };
}

/**
 * MU Helper AFK vs Active Play balance constants.
 * Keeps MU Helper useful for relaxed farming without outclassing active play, dungeons, or events.
 */
export const HELPER_RATES = {
  xpMult: 0.75,
  zenMult: 0.80,
  boxChanceMult: 0.45,
  zenCostPerMin(level = 1) {
    const lv = Math.max(1, Math.min(MAX_HERO_LEVEL, Math.floor(Number(level) || 1)));
    return 15 + lv * 4;
  }
};

/**
 * Bóveda del Reino Semanal — ciclo semanal escalado a la dificultad real completada (tope +11).
 */
export const VAULT_TRACKS = {
  hunt: {
    id: 'hunt',
    name: 'Caza Activa & Mundo',
    desc: 'Derrota monstruos jugando activamente (sin MU Helper). Calidad según el nivel de tus presas.',
    milestones: [12, 30, 60]
  },
  boss: {
    id: 'boss',
    name: 'Mazmorras, Mítica+ & Jefes',
    desc: 'Derrota Élites, Jefes de Banda o completa Míticas+. Calidad escalada a la dificultad más alta.',
    milestones: [1, 3, 6]
  },
  events: {
    id: 'events',
    name: 'Misiones & Eventos Públicos',
    desc: 'Completa misiones, Invasión Dorada, Crywolf, Devil Square, Chaos Castle o Valle de Loren.',
    milestones: [1, 2, 4]
  }
};

export function getVaultCycleKey(nowMs = Date.now()) {
  return getWeeklyCycleKey(nowMs); // Weekly UTC cycle (W...)
}

export function createDefaultVault(cycleKey = getVaultCycleKey()) {
  return {
    cycleKey,
    progress: { hunt: 0, boss: 0, events: 0 },
    tiers: { hunt: [], boss: [], events: [] },
    claimed: false,
    options: []
  };
}

/**
 * Computes effective activity difficulty (1..60) for a Vault slot rank (1..3):
 * - Rank 1 uses the single hardest activity completed in the track
 * - Rank 2 uses the 3rd-hardest activity (prevents farming 1 boss + low-level trash to max all ranks)
 * - Rank 3 uses the 6th-hardest activity (or lowest recorded if fewer than 6)
 */
export function calcVaultDifficultyForTier(tierLevels = [], tierRank = 1, fallbackLv = 10) {
  const clean = (Array.isArray(tierLevels) ? tierLevels : [])
    .map(n => Math.max(1, Math.min(MAX_HERO_LEVEL, Math.round(Number(n) || 1))))
    .sort((a, b) => b - a);
  if (!clean.length) return Math.max(4, Math.min(MAX_HERO_LEVEL, Math.round(fallbackLv)));
  const pickIdx = tierRank <= 1 ? 0 : tierRank === 2 ? Math.min(clean.length - 1, 2) : Math.min(clean.length - 1, 5);
  return clean[pickIdx];
}

/**
 * Authoritative 7-Class Party Support Allowlist (server validates classId & caps every buff/heal).
 */
export const PARTY_SUPPORT_BY_CLASS = {
  dk:  { maxHealPct: 0.22, buffs: { swell:       { name: 'Swell Life (Grupo)',     dur: 25, hpMult: 1.25 } } },
  dw:  { maxHealPct: 0,    buffs: { soulbarrier: { name: 'Soul Barrier (Grupo)',   dur: 16, dmgTakenMult: 0.78 } } },
  fe:  { maxHealPct: 0.35, buffs: { elvenbuff:   { name: 'Aura de Noria',          dur: 30, dmgMult: 1.22, armorMult: 1.22 } } },
  mg:  { maxHealPct: 0,    buffs: { runicsurge:  { name: 'Pulso Rúnico (Grupo)',   dur: 12, spdMult: 1.12, hasteFlat: 10 } } },
  dl:  { maxHealPct: 0,    buffs: { critaura:    { name: 'Aura Imperial',          dur: 24, critFlat: 25, dmgMult: 1.16 } } },
  sum: { maxHealPct: 0,    buffs: { reflect:     { name: 'Reflejo Místico (Grupo)',dur: 14, dmgTakenMult: 0.85, reflect: 0.22 } } },
  rf:  { maxHealPct: 0.20, buffs: { vitality:    { name: 'Vitalidad Real (Grupo)', dur: 22, hpMult: 1.25 } } }
};

export function createDefaultReputations() {
  const r = {};
  for (const k of Object.keys(REPUTATIONS)) r[k] = 0;
  return r;
}

export function createStarterLore() {
  const out = {};
  for (const [k, v] of Object.entries(LORE_ENTRIES)) {
    if (v.starter) out[k] = 1;
  }
  return out;
}

/**
 * Builds a clean, authoritative Lv. 1 starter character purely on the server (or new offline game).
 * Ignores any client-supplied Zen, XP, level, jewels, stats, inventory, or equipment!
 */
export function createAuthoritativeStarterCharacter({ playerName = 'Héroe', classId = 'dk', factionId = 'alliance' } = {}) {
  const safeClass = CLASS_DATA[classId] ? classId : 'dk';
  const safeFaction = FACTION_DATA[factionId] ? factionId : 'alliance';
  const safeName = cleanPlayerText(String(playerName || 'Héroe'), 18) || 'Héroe';
  const spawn = ZONES.lorencia.spawn;
  const defSeals = createDefaultSeals();

  return {
    playerName: safeName,
    heroTitle: '',
    classId: safeClass,
    factionId: safeFaction,
    zoneId: 'lorencia',
    level: 1,
    xp: 0,
    masterLevel: 0,
    masterXp: 0,
    zen: 950,
    honor: 0,
    traderCoins: 50,
    pvpKills: 0,
    hpPots: 12,
    mpPots: 10,
    sdPots: 6,
    statPoints: 15,
    muStats: { str: 0, agi: 0, vit: 0, ene: 0, cmd: 0 },
    talentPoints: 1,
    masterPoints: 0,
    talents: {},
    masterTalents: {},
    heroicPath: null,
    apexPoints: 0,
    apexSpentTalent: 0,
    apexSpentMaster: 0,
    jewels: { bless: 3, soul: 2, chaos: 1, life: 1, harmony: 1 },
    seals: defSeals.seals,
    sealCap: defSeals.sealCap,
    bossPity: {},
    bossTokenPity: {},
    bossDailyLocks: createDefaultBossDailyLocks(),
    prestige: createDefaultPrestige(),
    seasonKey: getActiveSeasonInfo().seasonKey,
    seasonHistory: {},
    legacyReturn: createDefaultLegacyReturn(),
    abyss: createDefaultAbyss(),
    seedSpheres: { fire: 0, lightning: 0, ice: 0, water: 0, wind: 0, earth: 0 },
    materials: { ore: 0, crystal: 0, herb: 0, essence: 0 },
    professions: { mining: 1, herbalism: 1, alchemy: 1, jewelcraft: 1 },
    transmog: { hideHelm: false, helm: null, armor: null, pants: null, gloves: null, boots: null, weapon: null, offhand: null, wings: null },
    gremory: [],
    keystone: { level: 2, bestLevel: 0, scores: {}, rating: 0, portals: {}, claimedMilestones: {} },
    catalyst: { weekKey: getWeeklyCycleKey(), charges: 1 },
    prey: null,
    unlockedTitles: [],
    equipment: {
      weapon: generateItem({ level: 2, classId: safeClass, slot: 'weapon', rarity: 'uncommon', plus: 3, bind: 'BoP', origin: 'world' }),
      offhand: generateItem({ level: 2, classId: safeClass, slot: 'offhand', rarity: 'common', plus: 1, bind: 'BoP', origin: 'world' }),
      helm: generateItem({ level: 1, classId: safeClass, slot: 'helm', rarity: 'common', bind: 'BoP', origin: 'world' }),
      armor: generateItem({ level: 2, classId: safeClass, slot: 'armor', rarity: 'uncommon', plus: 2, bind: 'BoP', origin: 'world' }),
      pants: generateItem({ level: 1, classId: safeClass, slot: 'pants', rarity: 'common', bind: 'BoP', origin: 'world' }),
      gloves: null,
      boots: null,
      ring: null,
      trinket: null,
      wings: null,
      pet: null
    },
    inventory: [
      createKundunBox(1),
      generateItem({ level: 12, classId: safeClass, slot: 'weapon', rarity: 'uncommon', plus: 2, bind: 'BoE', origin: 'world' }),
      generateItem({ level: 14, classId: safeClass, slot: 'armor', rarity: 'uncommon', plus: 2, bind: 'BoE', origin: 'world' }),
      generateItem({ level: 3, classId: safeClass, slot: 'boots', rarity: 'uncommon', plus: 2, bind: 'BoE', origin: 'world' }),
      generateItem({ level: 4, classId: safeClass, slot: 'ring', rarity: 'rare', bind: 'BoE', origin: 'dungeon' })
    ],
    reputations: createDefaultReputations(),
    activeQuests: { q_lor_1: { progress: 0 }, q_lore_1: { progress: 0 } },
    completedQuests: {},
    discoveredLore: createStarterLore(),
    discoveredStones: {},
    visitedZones: { lorencia: true },
    talkedNpcs: {},
    achievements: {},
    records: {
      kills: 0, bossKills: 0, goldenKills: 0, combos: 0,
      interrupts: 0, boxesOpened: 0, maxPlus: 3, dpsPeak: 0, bossIds: {}
    },
    vault: createDefaultVault(),
    tutorial: { step: 0, done: false },
    px: spawn.x,
    pz: spawn.z,
    pyaw: spawn.yaw,
    savedAt: Date.now()
  };
}

/**
 * Computes authoritative derived hero stats purely from a server-owned character snapshot.
 */
export function computeHeroStats(char) {
  const classId = CLASS_DATA[char?.classId] ? char.classId : 'dk';
  const cls = CLASS_DATA[classId];
  const lv = Math.max(1, Math.min(MAX_HERO_LEVEL, Math.floor(Number(char?.level) || 1)));
  const mlv = Math.max(0, Math.min(MAX_MASTER_LEVEL, Math.floor(Number(char?.masterLevel) || 0)));
  const alloc = char?.muStats && typeof char.muStats === 'object'
    ? char.muStats
    : { str: 0, agi: 0, vit: 0, ene: 0, cmd: 0 };

  const aStr = Math.max(0, Number(alloc.str) || 0);
  const aAgi = Math.max(0, Number(alloc.agi) || 0);
  const aVit = Math.max(0, Number(alloc.vit) || 0);
  const aEne = Math.max(0, Number(alloc.ene) || 0);
  const aCmd = classId === 'dl' ? Math.max(0, Number(alloc.cmd) || 0) : 0;

  const totalMu = {
    str: (cls.baseMuStats?.str || 0) + aStr,
    agi: (cls.baseMuStats?.agi || 0) + aAgi,
    vit: (cls.baseMuStats?.vit || 0) + aVit,
    ene: (cls.baseMuStats?.ene || 0) + aEne,
    cmd: (cls.baseMuStats?.cmd || 0) + aCmd
  };

  let maxHp = cls.baseStats.hp + (lv - 1) * cls.perLevel.hp + aVit * 7.0;
  let maxMp = cls.baseStats.mp + (lv - 1) * cls.perLevel.mp + aEne * 5.0;
  let maxSd = 115 + lv * 22 + totalMu.vit * 2.5 + totalMu.agi * 1.2;
  let ap = cls.baseStats.ap + (lv - 1) * cls.perLevel.ap + aStr * 1.15 + (classId === 'fe' ? aAgi * 0.95 : aAgi * 0.25);
  let sp = cls.baseStats.sp + (lv - 1) * cls.perLevel.sp + aEne * 1.25;
  let armor = cls.baseStats.armor + (lv - 1) * cls.perLevel.armor + aAgi * 1.05 + aVit * 0.35;
  let crit = cls.baseStats.crit + (lv - 1) * cls.perLevel.crit + aAgi * 0.14 + aCmd * 0.16;
  let critDmg = 1.55 + aCmd * 0.004;
  let dodge = 2 + aAgi * 0.14;
  let excRate = 6;
  let skillDmg = 1.0 + aEne * 0.004;
  let equipDmgBonus = 0;
  let dmgRed = 0;
  let hpPct = 0;
  let moveSpd = 1.0;
  let xpBonus = 0;
  let zenBonus = 0;
  let haste = (cls.baseStats.haste || 0) + aAgi * 0.18;
  let leech = 0;
  let sdRegen = 0;
  let sdBypass = 0;
  let iLvlSum = 0;
  let eqCount = 0;

  if (classId === 'dl') {
    ap += aCmd * 0.85;
    sp += aCmd * 0.65;
  }

  const eq = char?.equipment && typeof char.equipment === 'object' ? char.equipment : {};
  const validEq = {};
  for (const [slotKey, itm] of Object.entries(eq)) {
    if (!itm || typeof itm !== 'object') continue;
    if (!canClassEquipItem(itm, classId)) continue;
    validEq[slotKey] = itm;
    eqCount++;
    iLvlSum += itm.iLvl || 1;
    const es = getItemEffectiveStats(itm);
    ap += es.ap || 0;
    sp += es.sp || 0;
    armor += es.armor || 0;
    maxHp += es.hp || 0;
    maxMp += es.mp || 0;
    maxSd += es.sdMax || 0;
    crit += es.crit || 0;
    haste += es.haste || 0;
    excRate += es.excRate || 0;
    skillDmg += es.skillDmg || 0;
    equipDmgBonus += es.dmgMult || 0;
    dmgRed += es.dmgRed || 0;
    hpPct += es.hpPct || 0;
    leech += es.leech || 0;
    moveSpd += es.moveSpd || 0;
    xpBonus += es.xpBonus || 0;
    zenBonus += es.zenBonus || 0;
    sdRegen += es.sdRegen || 0;
    sdBypass += es.sdBypass || 0;
    critDmg += es.critDmg || 0;
    dodge += es.dodge || 0;
  }

  const muSet = getArmorSetBonuses(validEq);

  // Sendas Heroicas (Nv. 20+), Árboles de Talentos de Clase, Árbol Master y Talento Ápice 1+2+1
  let apPct = 0;
  let spPct = 0;
  let armorPct = 0;
  let mpPct = 0;
  let sdPct = 0;
  let cdr = 0;
  let healBonus = 0;
  let executeBonus = 0;
  let ccBonus = 0;
  let bossDmg = 0;
  let lowHpDmg = 0;
  let doubleRate = 0;
  let apexDmgPct = 0;
  let swellBonus = false;

  const applyTalStat = (stat, v, pts) => {
    switch (stat) {
      case 'armorPct': armorPct += v; break;
      case 'hpPct': hpPct += v; break;
      case 'mpPct': mpPct += v; break;
      case 'apPct': apPct += v; break;
      case 'spPct': spPct += v; break;
      case 'dmgRed': dmgRed += v; break;
      case 'skillDmg': skillDmg += v; break;
      case 'critFlat': crit += v; break;
      case 'hasteFlat': haste += v; break;
      case 'excRate': excRate += v; break;
      case 'leech': leech += v; break;
      case 'cdr': cdr += v; break;
      case 'moveSpd': moveSpd += v; break;
      case 'healPct': healBonus += v; spPct += pts * 0.08; break;
      case 'execute': executeBonus += v; break;
      case 'ccBonus': ccBonus += v; break;
      case 'bossDmg': bossDmg += v; break;
      case 'lowHpDmg': lowHpDmg += v; break;
      case 'capstone_tank': swellBonus = true; armorPct += 0.10; break;
    }
  };

  // Authoritative Class Talent Trees (char.talents)
  const rawTalents = char?.talents && typeof char.talents === 'object' ? char.talents : {};
  for (const tree of cls.trees || []) {
    for (const node of tree.nodes || []) {
      const pts = Math.max(0, Math.min(node.max || 3, Math.floor(Number(rawTalents[node.id]) || 0)));
      if (!pts) continue;
      applyTalStat(node.stat, (node.val || 0) * pts, pts);
      if (node.stat2) applyTalStat(node.stat2, (node.val2 || 0) * pts, pts);
    }
  }

  // Authoritative Master Tree (char.masterTalents)
  const rawMaster = char?.masterTalents && typeof char.masterTalents === 'object' ? char.masterTalents : {};
  for (const m of MASTER_TREE) {
    const pts = Math.max(0, Math.min(m.max || 10, Math.floor(Number(rawMaster[m.id]) || 0)));
    if (!pts) continue;
    if (m.stat === 'masterDmg') { apPct += m.val * pts; spPct += m.val * pts; }
    else if (m.stat === 'masterDef') { armorPct += m.val * pts; hpPct += 0.04 * pts; sdPct += 0.05 * pts; }
    else if (m.stat === 'excRate') excRate += m.val * pts;
    else if (m.stat === 'doubleRate') doubleRate += m.val * pts;
    else if (m.stat === 'masterSustain') { leech += m.val * pts; haste += 3 * pts; sdRegen += 0.015 * pts; }
    else if (m.stat === 'masterLoot') { zenBonus += m.val * pts; }
  }

  if (lv >= 20 && char?.heroicPath) {
    const hPath = (HEROIC_PATHS[classId] || []).find(p => p.id === char.heroicPath);
    if (hPath?.bonuses) {
      apPct += hPath.bonuses.apPct || 0;
      spPct += hPath.bonuses.spPct || 0;
      armorPct += hPath.bonuses.armorPct || 0;
      hpPct += hPath.bonuses.hpPct || 0;
      crit += hPath.bonuses.critFlat || 0;
      haste += hPath.bonuses.hasteFlat || 0;
      excRate += hPath.bonuses.excRate || 0;
      skillDmg += hPath.bonuses.skillDmg || 0;
      healBonus += hPath.bonuses.healPct || 0;
      leech += hPath.bonuses.leech || 0;
      dmgRed += hPath.bonuses.dmgRed || 0;
      moveSpd += hPath.bonuses.moveSpd || 0;
    }
  }
  const apexRanks = Math.max(0, Math.min(4, Math.floor(Number(char?.apexPoints) || 0)));
  if (apexRanks > 0 && APEX_TALENTS[classId]?.perRank) {
    const pr = APEX_TALENTS[classId].perRank;
    apPct += (pr.apPct || 0) * apexRanks;
    spPct += (pr.spPct || 0) * apexRanks;
    apexDmgPct += (pr.dmgPct || 0) * apexRanks + (apexRanks === 4 ? 0.06 : 0);
    hpPct += (pr.hpPct || 0) * apexRanks;
    crit += (pr.critFlat || 0) * apexRanks;
    excRate += (pr.excRate || 0) * apexRanks;
    skillDmg += (pr.skillDmg || 0) * apexRanks;
    leech += (pr.leech || 0) * apexRanks;
    dmgRed += (pr.dmgRed || 0) * apexRanks;
    moveSpd += (pr.moveSpd || 0) * apexRanks;
  }

  const masterScale = 1 + mlv * 0.015;
  const baseDmgMult = (muSet.dmgMult || 1) * (1 + Math.min(0.45, equipDmgBonus)) * (1 + apexDmgPct);
  const totalDmgScale = masterScale * baseDmgMult;
  ap = Math.round(ap * (1 + apPct) * totalDmgScale);
  sp = Math.round(sp * (1 + spPct) * totalDmgScale);
  armor = Math.round(armor * (1 + armorPct + (muSet.armorPct || 0)));
  maxHp = Math.round(maxHp * (1 + hpPct + (muSet.hpPct || 0)));
  maxMp = Math.round(maxMp * (1 + mpPct));
  maxSd = Math.round((maxSd + armor * 1.4) * (1 + sdPct + (muSet.sdPct || 0)));
  crit += muSet.critFlat || 0;
  excRate += muSet.excRate || 0;

  const trinketProc = validEq.trinket?.proc ? { ...validEq.trinket.proc } : null;
  const effCrit = applyDiminishingReturns(crit, 45, 70, 85);
  const effExcRate = applyDiminishingReturns(excRate, 40, 65, 78);
  const effDmgRed = applyDiminishingReturns(dmgRed, 0.35, 0.55, 0.68);
  const effHaste = applyDiminishingReturns(haste, 35, 55, 65);
  const effDouble = applyDiminishingReturns(doubleRate, 18, 30, 42);
  const mechanics = getActiveHeroMechanics(char);
  const curWeek = getWeeklyCycleKey();
  const lr = char?.legacyReturn;
  if (lr && lr.weekKey === curWeek && lr.runs > 0) {
    xpBonus += getLegacyReturnXpBonus(lr.runs);
  }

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
    crit: Math.round(effCrit * 10) / 10,
    critDmg: Math.min(2.4, Math.round(critDmg * 100) / 100),
    dodge: Math.min(24, Math.round(dodge * 10) / 10),
    excRate: Math.round(effExcRate),
    doubleRate: Math.round(effDouble * 10) / 10,
    haste: Math.round(effHaste * 10) / 10,
    rawCrit: crit,
    rawHaste: haste,
    leech: Math.min(0.35, Math.round(leech * 1000) / 1000),
    cdr: Math.min(0.45, Math.round(cdr * 1000) / 1000),
    healBonus: Math.min(0.80, Math.round(healBonus * 100) / 100),
    healMult: +(1 + aEne * 0.006 + Math.min(0.80, healBonus)).toFixed(3),
    executeBonus: Math.min(0.60, Math.round(executeBonus * 100) / 100),
    ccBonus: Math.min(0.50, Math.round(ccBonus * 100) / 100),
    bossDmg: Math.min(0.45, Math.round(bossDmg * 100) / 100),
    lowHpDmg: Math.min(0.50, Math.round(lowHpDmg * 100) / 100),
    swellBonus,
    sdRegen: Math.round(sdRegen * 1000) / 1000,
    sdBypass: Math.min(0.50, Math.round(sdBypass * 1000) / 1000),
    skillDmg: Math.min(2.8, skillDmg),
    baseDmgMult,
    dmgRed: Math.round(effDmgRed * 1000) / 1000,
    moveSpd: Math.min(1.9, Math.round(moveSpd * 100) / 100),
    xpBonus: Math.min(1.0, Math.round(xpBonus * 100) / 100),
    zenBonus: Math.min(1.0, Math.round(zenBonus * 100) / 100),
    iLvl: eqCount ? Math.round(iLvlSum / Math.max(4, eqCount)) : 1,
    activeSetBonus: [...(muSet.labels || [])],
    totalMu,
    trinketProc,
    mechanics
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
  targetIsBoss = false,
  targetHpRatio = 1,
  attackerHpRatio = 1,
  rng = Math.random
}) {
  const cls = CLASS_DATA[attackerStats.classId] || CLASS_DATA.dk;
  const power = Math.max(attackerStats.ap, attackerStats.sp);

  if (isReflect) {
    const dmg = Math.max(2, Math.min(Math.round(power * 0.85), Math.round(power * 0.42)));
    return { dmg, tag: ' Reflejo', big: false, color: '#e879f9', skill: null };
  }

  if (isCombo) {
    let raw = Math.max(25, Math.round(power * 2.15 * attackerStats.skillDmg * (0.94 + rng() * 0.14)));
    if (targetIsBoss && attackerStats.bossDmg > 0) raw = Math.round(raw * (1 + attackerStats.bossDmg));
    const dmg = isPvp ? Math.max(10, Math.round(raw * 0.42)) : raw;
    return { dmg, tag: ' ¡COMBO!', big: true, color: '#38bdf8', skill: null };
  }

  const safeIdx = Number.isInteger(skillIdx) ? skillIdx : 0;
  const skill = safeIdx >= 0 && safeIdx < cls.skills.length ? cls.skills[safeIdx] : null;
  if (!skill || !(Number(skill.dmgMult) > 0)) {
    return { dmg: 0, tag: '', big: false, color: '#f8fafc', skill: null };
  }

  let dmg = power * skill.dmgMult * attackerStats.skillDmg * (0.90 + rng() * 0.22);
  if (targetSundered) dmg *= 1.22;
  if (targetIsBoss && attackerStats.bossDmg > 0) dmg *= (1 + attackerStats.bossDmg);
  if (targetHpRatio <= 0.30 && attackerStats.executeBonus > 0) dmg *= (1 + attackerStats.executeBonus);
  if (attackerHpRatio <= 0.40 && attackerStats.lowHpDmg > 0) dmg *= (1 + attackerStats.lowHpDmg);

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

  // Master Tree Double Damage proc (MU Season 6)
  if (attackerStats.doubleRate > 0 && rng() * 100 < attackerStats.doubleRate) {
    dmg *= 1.85;
    tag = tag ? `${tag} ×2` : ' ¡DOBLE!';
    big = true;
    color = '#38bdf8';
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

export const SERVER_TELEPORT_RADIUS = 10;

/**
 * Validates movement step against physical max speed (returns { ok, maxDist, actualDist }).
 * Server teleport grants ONLY authorize positions within SERVER_TELEPORT_RADIUS (10u) of the server-chosen target point!
 */
export function validateMoveStep(prevPos, nextPos, dtSec, {
  sprinting = false,
  teleportReason = '',
  moveSpdMult = 1.0,
  serverTeleportGrant = false,
  serverTeleportTarget = null
} = {}) {
  if (!prevPos || !nextPos) return { ok: true, maxDist: 0, actualDist: 0 };
  if (teleportReason === 'blink') {
    const dist = Math.hypot(nextPos.x - prevPos.x, nextPos.z - prevPos.z);
    return { ok: dist <= 20, maxDist: 20, actualDist: dist };
  }
  if (serverTeleportGrant && (teleportReason === 'zone' || teleportReason === 'portal' || teleportReason === 'respawn' || !teleportReason)) {
    if (serverTeleportTarget && Number.isFinite(serverTeleportTarget.x) && Number.isFinite(serverTeleportTarget.z)) {
      const targetDist = Math.hypot(nextPos.x - serverTeleportTarget.x, nextPos.z - serverTeleportTarget.z);
      if (targetDist <= SERVER_TELEPORT_RADIUS) {
        return { ok: true, maxDist: SERVER_TELEPORT_RADIUS, actualDist: targetDist, usedTeleportGrant: true };
      }
      // Outside the server-fixed destination radius: fall through to normal speed check (prevents free 250u jumps!)
    }
  }
  const dt = Math.max(0.05, Math.min(2.5, dtSec));
  const spdScale = Math.max(1.0, Math.min(1.9, Number(moveSpdMult) || 1.0));
  const maxSpeed = (sprinting ? 26 : 21) * spdScale;
  const maxDist = maxSpeed * dt + 6.5;
  const actualDist = Math.hypot(nextPos.x - prevPos.x, nextPos.z - prevPos.z);
  return { ok: actualDist <= maxDist, maxDist, actualDist };
}

/**
 * Sanitizes an item object for internal structural consistency (never used to accept fabricated client items!).
 */
export function sanitizeItem(itm) {
  if (!itm || typeof itm !== 'object') return null;
  const plus = Math.max(0, Math.min(MAX_PLUS_LEVEL, Math.floor(Number(itm.plus) || 0)));
  const iLvl = Math.max(1, Math.min(180, Math.floor(Number(itm.iLvl ?? itm.ilvl) || 1)));
  const allowedClasses = Array.isArray(itm.allowedClasses)
    ? itm.allowedClasses.filter(c => typeof c === 'string' && CLASS_DATA[c])
    : null;
  const origin = SEAL_TIERS[itm.origin] ? itm.origin : undefined;
  const isSetToken = !!itm.isSetToken;
  const tokenSlot = isSetToken && ['helm', 'armor', 'pants', 'gloves', 'boots'].includes(itm.tokenSlot) ? itm.tokenSlot : undefined;
  const tokenGroup = isSetToken && ['vanguard', 'arcane', 'pact'].includes(itm.tokenGroup) ? itm.tokenGroup : undefined;
  const tokenOrigin = isSetToken && (itm.tokenOrigin === 'dungeon' || itm.tokenOrigin === 'raid') ? itm.tokenOrigin : undefined;
  const tokenLevel = isSetToken ? Math.max(10, Math.min(MAX_HERO_LEVEL, Math.round(Number(itm.tokenLevel) || 50))) : undefined;
  return {
    ...itm,
    uid: String(itm.uid || '').slice(0, 64),
    name: String(itm.name || 'Objeto').slice(0, 64),
    slot: itm.isBox || itm.slot === 'box' ? 'box' : (SLOTS[itm.slot] ? itm.slot : 'ring'),
    allowedClasses: allowedClasses && allowedClasses.length ? allowedClasses : null,
    ...(origin ? { origin } : {}),
    ...(isSetToken ? { isSetToken: true, isBox: true, tokenGroup: tokenGroup || 'vanguard', tokenSlot: tokenSlot || 'armor', tokenOrigin: tokenOrigin || 'raid', tokenLevel } : {}),
    plus,
    iLvl,
    value: Math.max(0, Math.min(500000, Math.round(Number(itm.value) || 0)))
  };
}

/**
 * Strict Zero-Trust Character Save Merger.
 * - For a brand-new account (prevChar === null): builds an authoritative Lv.1 starter character
 *   using ONLY playerName, classId, and factionId — completely ignoring client Zen/XP/level/jewels/items!
 * - For an existing account: preserves ALL server-authoritative economic & progression fields untouched
 *   (level, xp, masterLevel, masterXp, zen, honor, pvpKills, jewels, potions, statPoints, muStats,
 *   talents, inventory, equipment, reputations, quests, discoveredStones, achievements, records, tutorial, visitedZones)
 *   and merges ONLY non-economic client state (bounded position in current zone, unlocked cosmetic title, codex flags).
 */
export function sanitizeCharacterSave(prevChar, nextChar, _unusedBudget = null) {
  if (!prevChar) {
    return createAuthoritativeStarterCharacter({
      playerName: nextChar?.playerName,
      classId: nextChar?.classId,
      factionId: nextChar?.factionId
    });
  }

  if (!nextChar || typeof nextChar !== 'object') return prevChar;

  // Validate heroTitle against server-unlocked achievements or Trading Post / M+ titles
  let heroTitle = String(prevChar.heroTitle || '').slice(0, 28);
  if (typeof nextChar.heroTitle === 'string') {
    const candidate = nextChar.heroTitle.trim().slice(0, 28);
    if (candidate === '') {
      heroTitle = '';
    } else {
      const unlockedByAch = ACHIEVEMENTS.some(a => a.title === candidate && prevChar.achievements?.[a.id]);
      const unlockedExtra = Array.isArray(prevChar.unlockedTitles) && prevChar.unlockedTitles.includes(candidate);
      if (unlockedByAch || unlockedExtra) heroTitle = candidate;
    }
  }

  // Merge non-economic cosmetic codex entries (only valid LORE_ENTRIES keys, no XP/Zen side effects)
  const discoveredLore = { ...(prevChar.discoveredLore || createStarterLore()) };
  if (nextChar.discoveredLore && typeof nextChar.discoveredLore === 'object') {
    for (const k of Object.keys(nextChar.discoveredLore)) {
      if (LORE_ENTRIES[k] && !discoveredLore[k]) discoveredLore[k] = Date.now();
    }
  }

  // visitedZones is strictly server-owned (marked only by authoritative server zone transitions)
  const visitedZones = { lorencia: true, ...(prevChar.visitedZones || {}) };

  // Position & orientation (zoneId preserved from authoritative server state; coordinates clamped)
  const zoneId = ZONES[prevChar.zoneId] ? prevChar.zoneId : 'lorencia';
  const clampCoord = (v, fb) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(-560, Math.min(560, +n.toFixed(2))) : fb;
  };
  const px = clampCoord(nextChar.px, prevChar.px ?? ZONES[zoneId].spawn.x);
  const pz = clampCoord(nextChar.pz, prevChar.pz ?? ZONES[zoneId].spawn.z);
  const pyaw = Number.isFinite(Number(nextChar.pyaw)) ? +Number(nextChar.pyaw).toFixed(3) : (prevChar.pyaw ?? 0);

  // Optional non-economic UI preferences (hotbar, camera, HUD settings)
  const uiPrefs = nextChar.uiPrefs && typeof nextChar.uiPrefs === 'object'
    ? {
        thirdPerson: !!nextChar.uiPrefs.thirdPerson,
        quality: typeof nextChar.uiPrefs.quality === 'string' ? nextChar.uiPrefs.quality.slice(0, 12) : undefined
      }
    : prevChar.uiPrefs;

  return {
    ...prevChar,
    heroTitle,
    zoneId,
    px,
    pz,
    pyaw,
    discoveredLore,
    visitedZones,
    ...(uiPrefs ? { uiPrefs } : {}),
    savedAt: Date.now()
  };
}

