// @ts-check
// Fase 6 — Ritual Diario × Mundo Vivo (MU S6 × WoW)
// Isomorphic (client local mode + authoritative server) daily retention systems:
//   1. Calendario de Conexión de 7 días (login streak)
//   2. Contratos Diarios del Reino (WoW-style daily world quests, deterministic per character/day)
//   3. XP Descansada (WoW Rested XP) accrued while offline
// Pure functions: they mutate only the `daily` container they receive and RETURN reward specs.
// Callers (server economy / client local state) apply rewards to their own character model.

import { ZONES, MOB_TEMPLATES, RESOURCE_NODES } from '../src/data/world.js';
import { xpForLevel, MAX_HERO_LEVEL } from './rules.js';

const DAY_MS = 86400000;

export function getDailyKey(nowMs = Date.now()) {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function daysBetweenKeys(fromKey, toKey) {
  if (!fromKey || !toKey) return Infinity;
  const a = Date.parse(fromKey + 'T00:00:00Z');
  const b = Date.parse(toKey + 'T00:00:00Z');
  if (!Number.isFinite(a) || !Number.isFinite(b)) return Infinity;
  return Math.round((b - a) / DAY_MS);
}

export function msUntilDailyReset(nowMs = Date.now()) {
  const next = Date.parse(getDailyKey(nowMs) + 'T00:00:00Z') + DAY_MS;
  return Math.max(0, next - nowMs);
}

// ───────────────────────── 1. Calendario de Conexión ─────────────────────────
export const DAILY_LOGIN_REWARDS = [
  { day: 1, icon: '💰', label: '2.500 Zen + Pociones', zen: 2500, pots: 5 },
  { day: 2, icon: '💎', label: 'Joya de Bendición + 20 Cupones', jewels: { bless: 1 }, traderCoins: 20 },
  { day: 3, icon: '🔮', label: '2 Joyas del Alma + 5.000 Zen', jewels: { soul: 2 }, zen: 5000 },
  { day: 4, icon: '📦', label: 'Caja Kundun +1 + Joya del Caos', boxTier: 1, jewels: { chaos: 1 } },
  { day: 5, icon: '❤️', label: 'Joya de la Vida + 40 Cupones', jewels: { life: 1 }, traderCoins: 40 },
  { day: 6, icon: '✨', label: 'Armonía + 2 Bendición + 10.000 Zen', jewels: { harmony: 1, bless: 2 }, zen: 10000 },
  { day: 7, icon: '👑', label: 'COFRE SEMANAL: Caja Kundun +3, 100 Cupones, Caos y Vida', boxTier: 3, traderCoins: 100, jewels: { chaos: 1, life: 1 }, big: true }
];

// ───────────────────────── 2. Contratos Diarios ─────────────────────────
export const DAILY_CONTRACT_KINDS = {
  hunt:    { icon: '🎯', name: 'Contrato de Caza' },
  elite:   { icon: '♛', name: 'Cazador de Élites' },
  streak:  { icon: '🔥', name: 'Furia del Cazador' },
  harvest: { icon: '⛏', name: 'Suministros del Reino' },
  slayer:  { icon: '⚔', name: 'Matanza Masiva' }
};

// ───────────────────────── 3. XP Descansada ─────────────────────────
export const RESTED_RATE_PER_HOUR = 0.04;   // 4 % of the current level's XP per offline hour
export const RESTED_CAP_LEVELS = 1.5;       // max pool = 150 % of the current level's XP
export const RESTED_MIN_OFFLINE_MS = 15 * 60 * 1000;

export function createDefaultDaily() {
  return {
    login: { lastClaimDay: null, day: 0, total: 0, best: 0, streakLen: 0 },
    contracts: { dayKey: null, list: [], bonusClaimed: false, level: 1 },
    rested: { pool: 0, lastAccrueAt: 0 }
  };
}

function hashStr(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function seededRng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(Number(v) || 0)));

function huntZonesForLevel(level) {
  return Object.values(ZONES)
    .filter(z => z.type === 'open' && (z.reqLv || 1) <= level && Array.isArray(z.spawns) && z.spawns.length)
    .sort((a, b) => (b.reqLv || 1) - (a.reqLv || 1));
}

function contractReward(kind, level) {
  const lv = clampInt(level, 1, MAX_HERO_LEVEL);
  const reward = {
    zen: 800 + lv * 120,
    xp: lv >= MAX_HERO_LEVEL ? 0 : Math.round(xpForLevel(lv) * 0.12),
    traderCoins: 15
  };
  if (kind === 'elite') reward.jewels = { bless: 1 };
  else if (kind === 'streak') reward.jewels = { soul: 1 };
  else if (kind === 'harvest') reward.jewels = { chaos: 1 };
  else if (kind === 'slayer') reward.zen += lv * 60;
  return reward;
}

export function getDailyBonusReward(level) {
  const lv = clampInt(level, 1, MAX_HERO_LEVEL);
  return {
    boxTier: lv < 20 ? 1 : lv < 40 ? 2 : 3,
    traderCoins: 30,
    jewels: { life: 1 },
    zen: 1500 + lv * 100
  };
}

/**
 * Deterministic 3-contract board for a character on a given UTC day.
 * Same seedKey + dayKey + level => identical board on client and server.
 */
export function generateDailyContracts(level, dayKey, seedKey = '') {
  const lv = clampInt(level, 1, MAX_HERO_LEVEL);
  const rng = seededRng(hashStr(`${dayKey}|${seedKey}|daily`));
  const list = [];

  const zones = huntZonesForLevel(lv);
  const zone = zones[Math.min(zones.length - 1, Math.floor(rng() * Math.min(2, zones.length)))] || ZONES.lorencia;
  const normals = [...new Set(zone.spawns.map(sp => sp.tpl))].filter(tpl => MOB_TEMPLATES[tpl]?.rank === 'normal');
  const tpl = normals[Math.floor(rng() * normals.length)] || zone.spawns[0].tpl;
  const goalHunt = [15, 20, 25][Math.floor(rng() * 3)];
  list.push({
    id: 'dc_hunt', kind: 'hunt', tplId: tpl, zoneId: zone.id, goal: goalHunt, progress: 0, claimed: false,
    label: `Caza ${goalHunt} × ${MOB_TEMPLATES[tpl]?.name || tpl} en ${zone.name}`,
    reward: contractReward('hunt', lv)
  });

  const pool = ['elite', 'streak', 'harvest', 'slayer'];
  for (let i = 0; i < 2; i++) {
    const kind = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    let goal = 1;
    let label = '';
    if (kind === 'elite') { goal = 3; label = 'Derrota 3 Élites, Jefes o Invasores Dorados'; }
    else if (kind === 'streak') { goal = 10; label = 'Alcanza una Racha de Caza ×10 (sin MU Helper)'; }
    else if (kind === 'harvest') { goal = 4; label = 'Recolecta 4 recursos (Minería o Herboristería)'; }
    else { goal = 60; label = 'Derrota 60 enemigos en cualquier reino'; }
    list.push({ id: `dc_${kind}`, kind, goal, progress: 0, claimed: false, label, reward: contractReward(kind, lv) });
  }
  return list;
}

/**
 * Normalizes an arbitrary/untrusted `daily` object and refreshes the board on UTC day change.
 */
export function normalizeDaily(raw, { level = 1, seedKey = '', nowMs = Date.now() } = {}) {
  const base = createDefaultDaily();
  const d = raw && typeof raw === 'object' ? raw : {};
  const login = d.login && typeof d.login === 'object' ? d.login : {};
  const contracts = d.contracts && typeof d.contracts === 'object' ? d.contracts : {};
  const rested = d.rested && typeof d.rested === 'object' ? d.rested : {};

  const out = {
    login: {
      lastClaimDay: typeof login.lastClaimDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(login.lastClaimDay) ? login.lastClaimDay : null,
      day: clampInt(login.day, 0, 7),
      total: clampInt(login.total, 0, 1e6),
      best: clampInt(login.best, 0, 1e6),
      streakLen: clampInt(login.streakLen, 0, 1e6)
    },
    contracts: {
      dayKey: typeof contracts.dayKey === 'string' ? contracts.dayKey : null,
      list: Array.isArray(contracts.list) ? contracts.list : [],
      bonusClaimed: !!contracts.bonusClaimed,
      level: clampInt(contracts.level, 1, MAX_HERO_LEVEL)
    },
    rested: {
      pool: Math.max(0, Math.floor(Number(rested.pool) || 0)),
      lastAccrueAt: Math.max(0, Number(rested.lastAccrueAt) || 0)
    }
  };

  const today = getDailyKey(nowMs);
  if (out.contracts.dayKey !== today || out.contracts.list.length !== 3) {
    const lv = clampInt(level, 1, MAX_HERO_LEVEL);
    out.contracts = { dayKey: today, list: generateDailyContracts(lv, today, seedKey), bonusClaimed: false, level: lv };
  } else {
    out.contracts.list = out.contracts.list.map(c => ({
      ...c,
      goal: clampInt(c.goal, 1, 999),
      progress: clampInt(c.progress, 0, 999),
      claimed: !!c.claimed
    }));
  }
  return Object.assign(base, out);
}

export function getLoginStatus(daily, nowMs = Date.now()) {
  const today = getDailyKey(nowMs);
  const login = daily?.login || {};
  if (login.lastClaimDay === today) {
    return { canClaim: false, claimedToday: true, nextDay: login.day || 1, streakBroken: false, continues: true, today };
  }
  const gap = daysBetweenKeys(login.lastClaimDay, today);
  const continues = gap === 1 && (login.day || 0) > 0;
  const nextDay = continues ? ((login.day % 7) + 1) : 1;
  return {
    canClaim: true,
    claimedToday: false,
    nextDay,
    streakBroken: !continues && (login.day || 0) > 0 && gap > 1,
    continues,
    today
  };
}

/** Marks today's login reward claimed and returns the reward spec. */
export function claimDailyLogin(daily, nowMs = Date.now()) {
  const st = getLoginStatus(daily, nowMs);
  if (!st.canClaim) return { ok: false, msg: 'Ya reclamaste la recompensa de conexión de hoy. ¡Vuelve mañana!' };
  const reward = DAILY_LOGIN_REWARDS[st.nextDay - 1];
  daily.login.lastClaimDay = st.today;
  daily.login.day = st.nextDay;
  daily.login.total = (daily.login.total || 0) + 1;
  const streakLen = st.continues ? (daily.login.streakLen || 0) + 1 : 1;
  daily.login.streakLen = streakLen;
  daily.login.best = Math.max(daily.login.best || 0, streakLen);
  return { ok: true, day: st.nextDay, reward, streakBroken: st.streakBroken };
}

/**
 * Advances contract progress for an authoritative gameplay event.
 * ev: { type: 'kill', tplId, rank, golden, zoneId, streak, helper } | { type: 'harvest' }
 * Returns contracts that just reached their goal.
 */
export function advanceDailyContracts(daily, ev = {}) {
  const list = daily?.contracts?.list;
  if (!Array.isArray(list) || !ev || ev.helper) return [];
  const completedNow = [];
  for (const c of list) {
    if (c.claimed || c.progress >= c.goal) continue;
    const before = c.progress;
    if (ev.type === 'kill') {
      if (c.kind === 'hunt' && ev.tplId === c.tplId && (!c.zoneId || ev.zoneId === c.zoneId)) c.progress++;
      else if (c.kind === 'elite' && (ev.rank === 'elite' || ev.rank === 'boss' || ev.golden)) c.progress++;
      else if (c.kind === 'slayer') c.progress++;
      else if (c.kind === 'streak') c.progress = Math.max(c.progress, Math.min(c.goal, Math.floor(Number(ev.streak) || 0)));
    } else if (ev.type === 'harvest' && c.kind === 'harvest') {
      c.progress++;
    }
    c.progress = Math.min(c.goal, c.progress);
    if (before < c.goal && c.progress >= c.goal) completedNow.push(c);
  }
  return completedNow;
}

/** Reward for a contract, scaled to the character's CURRENT level (players often level up mid-day). */
export function getContractReward(contract, level) {
  if (!contract) return {};
  if (!DAILY_CONTRACT_KINDS[contract.kind]) return contract.reward || {};
  return contractReward(contract.kind, level || 1);
}

export function claimDailyContract(daily, index, level = null) {
  const list = daily?.contracts?.list || [];
  const c = list[clampInt(index, 0, 2)];
  if (!c) return { ok: false, msg: 'Contrato diario inválido.' };
  if (c.claimed) return { ok: false, msg: 'Ya reclamaste este contrato hoy.' };
  if (c.progress < c.goal) return { ok: false, msg: `Contrato incompleto (${c.progress}/${c.goal}).` };
  c.claimed = true;
  return { ok: true, contract: c, reward: getContractReward(c, level || daily.contracts.level) };
}

export function claimDailyBonus(daily, level) {
  const list = daily?.contracts?.list || [];
  if (daily.contracts.bonusClaimed) return { ok: false, msg: 'Ya abriste el Cofre Diario de hoy.' };
  if (list.length !== 3 || !list.every(c => c.claimed)) {
    return { ok: false, msg: 'Reclama los 3 contratos diarios para abrir el Cofre Diario.' };
  }
  daily.contracts.bonusClaimed = true;
  return { ok: true, reward: getDailyBonusReward(level || daily.contracts.level) };
}

export function getRestedCap(level) {
  const lv = clampInt(level, 1, MAX_HERO_LEVEL);
  if (lv >= MAX_HERO_LEVEL) return 0;
  return Math.round(xpForLevel(lv) * RESTED_CAP_LEVELS);
}

/** Accrues rested XP for offline time between lastSeenMs and nowMs. Returns XP gained. */
export function accrueRestedXp(daily, level, lastSeenMs, nowMs = Date.now()) {
  if (!daily?.rested) return 0;
  const lv = clampInt(level, 1, MAX_HERO_LEVEL);
  const from = Math.max(Number(lastSeenMs) || 0, daily.rested.lastAccrueAt || 0);
  daily.rested.lastAccrueAt = nowMs;
  if (lv >= MAX_HERO_LEVEL || !from) return 0;
  const offline = nowMs - from;
  if (offline < RESTED_MIN_OFFLINE_MS) return 0;
  const hours = Math.min(24 * 14, offline / 3600000);
  const cap = getRestedCap(lv);
  const before = daily.rested.pool;
  daily.rested.pool = Math.min(cap, before + Math.round(xpForLevel(lv) * RESTED_RATE_PER_HOUR * hours));
  return daily.rested.pool - before;
}

/** Consumes rested pool to double an active-hunt XP gain. Returns the bonus XP. */
export function consumeRestedXp(daily, baseXp, { helper = false } = {}) {
  if (!daily?.rested || helper) return 0;
  const bonus = Math.max(0, Math.min(daily.rested.pool, Math.floor(Number(baseXp) || 0)));
  daily.rested.pool -= bonus;
  return bonus;
}

/** Count of claimable items (for HUD badges). */
export function countDailyClaimables(daily, nowMs = Date.now()) {
  if (!daily) return 0;
  let n = getLoginStatus(daily, nowMs).canClaim ? 1 : 0;
  const list = daily.contracts?.list || [];
  n += list.filter(c => !c.claimed && c.progress >= c.goal).length;
  if (list.length === 3 && list.every(c => c.claimed) && !daily.contracts.bonusClaimed) n++;
  return n;
}

export const HARVEST_NODE_COUNT = RESOURCE_NODES.length;
