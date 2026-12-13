// @ts-check
// Data-Driven Combat Auras, Periodic DoT/HoT Engine, PvP Diminishing Returns & MU Kill Streak Tiers
// Reimplemented cleanly in pure JS (MIT) inspired by public-domain Warcraft-Arena data-driven spell/aura patterns.

export const DR_WINDOW_MS = 18000;
export const DR_MULTIPLIERS = [1.0, 0.5, 0.25, 0]; // 4th CC within 18s -> Immune!

/**
 * Declarative Aura Catalog (shared between Server WorldSim & Client 3D Nameplates / Buff Watcher).
 */
export const AURA_DEFS = {
  // Dark Knight
  dk_bleed: {
    id: 'dk_bleed',
    name: 'Desangramiento Carmesí',
    short: 'Sangrado',
    badge: '🩸',
    color: '#ef4444',
    kind: 'dot',
    school: 'physical',
    dur: 6.0,
    tickEvery: 1.5,
    maxStacks: 3,
    scaleAp: 0.24,
    scaleSp: 0
  },
  // Dark Wizard
  dw_burn: {
    id: 'dw_burn',
    name: 'Ignición Arcana',
    short: 'Ignición',
    badge: '🔥',
    color: '#fb923c',
    kind: 'dot',
    school: 'magic',
    dur: 6.0,
    tickEvery: 1.5,
    maxStacks: 3,
    scaleAp: 0,
    scaleSp: 0.26
  },
  dw_frost_root: {
    id: 'dw_frost_root',
    name: 'Prisión Glacial',
    short: 'Congelado',
    badge: '❄️',
    color: '#38bdf8',
    kind: 'cc',
    drCategory: 'root',
    dur: 3.2,
    maxStacks: 1,
    root: true,
    slowMult: 0.25,
    breakOnDmgPct: 0.18 // Breaks early if target loses >18% maxHp while rooted
  },
  // Fairy Elf
  fe_rejuv: {
    id: 'fe_rejuv',
    name: 'Renovación de Noria',
    short: 'Renovación',
    badge: '🌿',
    color: '#4ade80',
    kind: 'hot',
    dur: 8.0,
    tickEvery: 2.0,
    maxStacks: 1,
    healPct: 0.06
  },
  fe_vine_snare: {
    id: 'fe_vine_snare',
    name: 'Flecha Enredadera',
    short: 'Enredado',
    badge: '🍃',
    color: '#86efac',
    kind: 'cc',
    drCategory: 'root',
    dur: 3.5,
    maxStacks: 1,
    slowMult: 0.45
  },
  // Magic Gladiator
  mg_rune_shock: {
    id: 'mg_rune_shock',
    name: 'Choque Electro-Rúnico',
    short: 'Choque',
    badge: '⚡',
    color: '#c084fc',
    kind: 'dot',
    school: 'hybrid',
    dur: 6.0,
    tickEvery: 1.5,
    maxStacks: 2,
    scaleAp: 0.16,
    scaleSp: 0.16
  },
  // Dark Lord
  dl_royal_flame: {
    id: 'dl_royal_flame',
    name: 'Brasa Imperial',
    short: 'Brasa',
    badge: '👑',
    color: '#facc15',
    kind: 'dot',
    school: 'hybrid',
    dur: 6.0,
    tickEvery: 2.0,
    maxStacks: 2,
    scaleAp: 0.18,
    scaleSp: 0.15
  },
  // Summoner
  sum_abyss_agony: {
    id: 'sum_abyss_agony',
    name: 'Agonía Abisal',
    short: 'Agonía',
    badge: '☠️',
    color: '#e879f9',
    kind: 'dot',
    school: 'magic',
    dur: 8.0,
    tickEvery: 2.0,
    maxStacks: 3,
    scaleAp: 0,
    scaleSp: 0.25
  },
  sum_void_silence: {
    id: 'sum_void_silence',
    name: 'Silencio del Vacío',
    short: 'Silencio',
    badge: '🔇',
    color: '#a855f7',
    kind: 'cc',
    drCategory: 'silence',
    dur: 3.5,
    maxStacks: 1,
    silence: true
  },
  // Rage Fighter
  rf_uppercut_stun: {
    id: 'rf_uppercut_stun',
    name: 'Conmoción Ascendente',
    short: 'Aturdido',
    badge: '💫',
    color: '#fbbf24',
    kind: 'cc',
    drCategory: 'stun',
    dur: 1.8,
    maxStacks: 1,
    root: true,
    silence: true,
    stun: true
  },
  rf_internal_trauma: {
    id: 'rf_internal_trauma',
    name: 'Trauma Interno',
    short: 'Trauma',
    badge: '🥊',
    color: '#fb923c',
    kind: 'dot',
    school: 'physical',
    dur: 6.0,
    tickEvery: 1.5,
    maxStacks: 3,
    scaleAp: 0.23,
    scaleSp: 0
  }
};

/**
 * Maps existing class skill IDs to automatic Aura Procs (so all 7 classes gain deep WoW tactical combat!).
 */
export const SKILL_AURA_PROCS = {
  // DK
  deathstab: { targetAura: 'dk_bleed' },
  // DW
  meteor: { targetAura: 'dw_burn' },
  icestorm: { targetAura: 'dw_frost_root' },
  // FE
  icearrow: { targetAura: 'fe_vine_snare' },
  heal: { selfOrPartyAura: 'fe_rejuv' },
  // MG
  powerslash: { targetAura: 'mg_rune_shock' },
  fireslash: { targetAura: 'mg_rune_shock' },
  // DL
  fireburst: { targetAura: 'dl_royal_flame' },
  earthshake: { targetAura: 'dl_royal_flame' },
  // SUM
  drainlife: { targetAura: 'sum_abyss_agony' },
  chain: { targetAura: 'sum_abyss_agony' },
  sleep: { targetAura: 'sum_void_silence' },
  // RF
  killingblow: { targetAura: 'rf_internal_trauma' },
  uppercut: { targetAura: 'rf_uppercut_stun' },
  darkside: { targetAura: 'rf_internal_trauma' }
};

/**
 * Computes PvP Diminishing Returns duration for crowd-control categories (stun, root, silence).
 * 1st hit: 100%, 2nd within 18s: 50%, 3rd within 18s: 25%, 4th+: 0% (Immune!).
 */
export function applyPvpDiminishingReturns(victim, drCategory, baseDurSec, nowMs = Date.now()) {
  if (!drCategory || baseDurSec <= 0) return { duration: baseDurSec, stage: 0, immune: false, mult: 1 };
  if (!victim._drState) victim._drState = {};
  const rec = victim._drState[drCategory];
  let stage = 0;
  if (rec && (nowMs - rec.lastAt) < DR_WINDOW_MS) {
    stage = Math.min(3, rec.stage + 1);
  }
  victim._drState[drCategory] = { stage, lastAt: nowMs };
  const mult = DR_MULTIPLIERS[stage] ?? 0;
  return {
    duration: +(baseDurSec * mult).toFixed(2),
    stage,
    mult,
    immune: mult <= 0
  };
}

/**
 * Applies or stacks an aura on a mob or player entity.
 */
export function applyAuraToEntity(entity, auraId, {
  casterId = '',
  casterName = '',
  ap = 20,
  sp = 20,
  isPvp = false,
  isBoss = false,
  nowMs = Date.now()
} = {}) {
  const def = AURA_DEFS[auraId];
  if (!def || !entity) return { applied: false, reason: 'invalid' };
  if (entity.evading) return { applied: false, reason: 'evading' };

  let dur = def.dur;
  if (isBoss && def.kind === 'cc') {
    if (def.root) return { applied: false, reason: 'boss_immune_root' };
    dur = +(dur * 0.5).toFixed(2);
  }
  if (isPvp && def.drCategory) {
    const dr = applyPvpDiminishingReturns(entity, def.drCategory, dur, nowMs);
    if (dr.immune || dr.duration <= 0.15) {
      return { applied: false, reason: 'dr_immune', drStage: dr.stage };
    }
    dur = dr.duration;
  }

  if (!entity.auras) entity.auras = new Map();
  const existing = entity.auras.get(auraId);
  const stacks = existing ? Math.min(def.maxStacks || 1, existing.stacks + 1) : 1;
  const tickDmg = def.kind === 'dot'
    ? Math.max(4, Math.round((ap * (def.scaleAp || 0) + sp * (def.scaleSp || 0)) * (0.85 + stacks * 0.35)))
    : 0;

  const inst = {
    id: auraId,
    casterId,
    casterName,
    stacks,
    remain: dur,
    duration: dur,
    tickEvery: def.tickEvery || 0,
    tickAccum: existing ? existing.tickAccum : 0,
    tickDmg,
    dmgTakenSinceApply: 0
  };
  entity.auras.set(auraId, inst);
  return { applied: true, aura: inst, def };
}

/**
 * Notifies active auras on an entity that it took direct damage (handles break-on-damage roots/sleeps).
 */
export function notifyEntityDamagedAuras(entity, dmgAmount) {
  if (!entity?.auras || entity.auras.size === 0 || dmgAmount <= 0) return [];
  const broken = [];
  const maxHp = Math.max(100, entity.maxHp || 200);
  for (const [id, inst] of entity.auras.entries()) {
    const def = AURA_DEFS[id];
    if (!def?.breakOnDmgPct) continue;
    inst.dmgTakenSinceApply = (inst.dmgTakenSinceApply || 0) + dmgAmount;
    if (inst.dmgTakenSinceApply >= maxHp * def.breakOnDmgPct) {
      entity.auras.delete(id);
      broken.push(id);
    }
  }
  return broken;
}

/**
 * Advances all active auras on an entity by `dt` seconds, invoking `onTick({ aura, def, tickDmg, healAmt })` for DoTs/HoTs.
 */
export function tickEntityAuras(entity, dt, onTick = null) {
  if (!entity?.auras || entity.auras.size === 0) return;
  for (const [id, inst] of [...entity.auras.entries()]) {
    const def = AURA_DEFS[id];
    if (!def) {
      entity.auras.delete(id);
      continue;
    }
    inst.remain -= dt;
    if (inst.tickEvery > 0 && onTick) {
      inst.tickAccum += dt;
      while (inst.tickAccum >= inst.tickEvery) {
        inst.tickAccum -= inst.tickEvery;
        if (def.kind === 'dot' && inst.tickDmg > 0) {
          onTick({ kind: 'dot', aura: inst, def, amount: inst.tickDmg });
        } else if (def.kind === 'hot' && def.healPct > 0) {
          const healAmt = Math.max(5, Math.round((entity.maxHp || 200) * def.healPct));
          onTick({ kind: 'hot', aura: inst, def, amount: healAmt });
        }
      }
    }
    if (inst.remain <= 0) {
      entity.auras.delete(id);
    }
  }
}

/**
 * Computes movement/casting modifiers imposed by active auras on a mob or player.
 */
export function getEntityAuraModifiers(entity) {
  let rooted = false;
  let silenced = false;
  let stunned = false;
  let slowMult = 1.0;
  if (entity?.auras && entity.auras.size > 0) {
    for (const [id] of entity.auras.entries()) {
      const def = AURA_DEFS[id];
      if (!def) continue;
      if (def.root) rooted = true;
      if (def.silence) silenced = true;
      if (def.stun) stunned = true;
      if (def.slowMult && def.slowMult < slowMult) slowMult = def.slowMult;
    }
  }
  return { rooted, silenced, stunned, slowMult: rooted ? 0 : slowMult };
}

/**
 * Serializes active auras into a compact wire array for WebSocket snapshots/deltas (`[{ id, s, r }]`).
 */
export function serializeEntityAuras(entity) {
  if (!entity?.auras || entity.auras.size === 0) return [];
  const out = [];
  for (const [id, inst] of entity.auras.entries()) {
    if (inst.remain > 0.05) {
      out.push({ id, s: inst.stacks, r: +inst.remain.toFixed(1) });
    }
  }
  return out;
}

/**
 * MU Arcade × WoW Kill Combo Streak Tiers (15s window per kill).
 * Rewards active spot-grinding rhythm with escalating XP, Zen & Fever dopamine!
 */
export const KILL_STREAK_WINDOW_MS = 15000;

export function calcKillStreakTier(count) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (n >= 35) return { tier: 4, label: 'FRENESÍ DE KUNDUN', color: '#f43f5e', xpBonus: 0.15, zenBonus: 0.20, fever: true };
  if (n >= 20) return { tier: 3, label: 'FURIA DORADA',      color: '#facc15', xpBonus: 0.11, zenBonus: 0.15, fever: true };
  if (n >= 10) return { tier: 2, label: 'CACERÍA IMPLACABLE', color: '#38bdf8', xpBonus: 0.07, zenBonus: 0.10, fever: false };
  if (n >= 5)  return { tier: 1, label: 'RACHA DE CAZA',     color: '#4ade80', xpBonus: 0.04, zenBonus: 0.05, fever: false };
  return { tier: 0, label: '', color: '#94a3b8', xpBonus: 0, zenBonus: 0, fever: false };
}
