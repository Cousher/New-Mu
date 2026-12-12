// Authoritative Server Economy & Progression Engine
// Owns ALL Zen, XP, Level, Master Level, Jewels, Inventory, Equipment, Chaos Machine, Shop, Quests, Lore Stones & Achievements.
import crypto from 'node:crypto';
import { CLASS_DATA, MASTER_TREE } from '../src/data/classes.js';
import {
  SLOTS,
  RARITIES,
  JEWEL_INFO,
  CHAOS_RECIPES,
  SHOP_CATALOG,
  REP_REWARDS,
  ACHIEVEMENTS,
  canClassEquipItem,
  formatAllowedClasses,
  rollOpenWorldDropClass,
  createKundunBox,
  createPetItem,
  createTrinketItem,
  createWingsItem,
  generateItem,
  getItemDisplayName,
  makeItemUid,
  rollHarmonyOption,
  rollKundunBoxReward
} from '../src/data/items.js';
import { ZONES, QUESTS, REPUTATIONS } from '../src/data/world.js';
import { LORE_ENTRIES, LORE_STONES } from '../src/data/lore.js';
import {
  MAX_HERO_LEVEL,
  MAX_MASTER_LEVEL,
  MAX_PLUS_LEVEL,
  MAX_INVENTORY_SLOTS,
  xpForLevel,
  masterXpForLevel,
  calcUpgradeSuccessRate,
  calcChaosUpgradeCost,
  calcBoxFusionCost,
  HELPER_RATES,
  VAULT_TRACKS,
  getVaultCycleKey,
  createDefaultVault,
  computeHeroStats,
  createDefaultReputations,
  createStarterLore
} from '../shared/rules.js';

const BOSS_LORE_MAP = {
  gorgon_boss: 'lore_boss_gorgon',
  ice_queen: 'lore_boss_icequeen',
  balrog_boss: 'lore_boss_balrog',
  hydra_boss: 'lore_boss_hydra',
  zaikan_boss: 'lore_boss_zaikan_phoenix',
  phoenix_boss: 'lore_boss_zaikan_phoenix',
  kundun_boss: 'lore_boss_kundun_selupan',
  maya_nightmare: 'lore_boss_kundun_selupan',
  selupan_boss: 'lore_boss_kundun_selupan'
};

const BOSS_TRINKET_DROPS = {
  balrog_boss: 'balrog_heart',
  hydra_boss: 'hydra_scale',
  kundun_boss: 'kundun_eye',
  phoenix_boss: 'phoenix_feather',
  selupan_boss: 'selupan_seal'
};

// Differentiated hunting spot reward profiles (gives each sector a distinct farming role)
const SPOT_REWARD_PROFILES = {
  budge_dragon: { zenMult: 1.25, potBonus: 0.20, jewelBonus: 0,    boxBonus: 0,    gearBonus: 0 },
  bull_fighter: { zenMult: 1.25, potBonus: 0.18, jewelBonus: 0,    boxBonus: 0,    gearBonus: 0 },
  skeleton_war: { zenMult: 1.0,  potBonus: 0,    jewelBonus: 0.16, boxBonus: 0.04, gearBonus: 0 },
  lich_elite:   { zenMult: 1.05, potBonus: 0,    jewelBonus: 0.08, boxBonus: 0.14, gearBonus: 0.18 }
};

const TUTORIAL_STEP_IDS = ['move', 'npc', 'kill', 'bag', 'lore'];

function ensureVaultCurrent(char, nowMs = Date.now()) {
  const cycle = getVaultCycleKey(nowMs);
  if (!char.vault || typeof char.vault !== 'object' || char.vault.cycleKey !== cycle) {
    char.vault = createDefaultVault(cycle);
  }
  if (!char.vault.progress || typeof char.vault.progress !== 'object') {
    char.vault.progress = { hunt: 0, boss: 0, events: 0 };
  }
  char.vault.progress.hunt = Math.max(0, Math.floor(Number(char.vault.progress.hunt) || 0));
  char.vault.progress.boss = Math.max(0, Math.floor(Number(char.vault.progress.boss) || 0));
  char.vault.progress.events = Math.max(0, Math.floor(Number(char.vault.progress.events) || 0));
  if (!Array.isArray(char.vault.options)) char.vault.options = [];
  char.vault.claimed = !!char.vault.claimed;
  return char.vault;
}

function getTrackUnlockedTier(trackId, progressVal) {
  const tr = VAULT_TRACKS[trackId];
  if (!tr) return 0;
  let tier = 0;
  for (const m of tr.milestones) {
    if (progressVal >= m) tier++;
  }
  return tier;
}

function buildVaultOptionForTrack(char, trackId, tier) {
  const lv = Math.max(4, Math.min(MAX_HERO_LEVEL, (char.level || 1) + 2));
  if (trackId === 'hunt') {
    const slots = ['weapon', 'armor', 'pants', 'helm', 'gloves', 'boots', 'ring', 'trinket'];
    const slot = slots[(char.level + tier) % slots.length];
    const rarity = tier >= 2 ? 'epic' : 'rare';
    const plus = tier >= 3 ? 8 : tier === 2 ? 6 : 4;
    const item = generateItem({ level: lv, classId: char.classId, slot, rarity, plus, bind: 'BoP' });
    item.uid = 'srv_vault_' + makeItemUid();
    const zen = tier * 650;
    return {
      slotIndex: 0,
      trackId: 'hunt',
      tier,
      kind: 'item',
      title: getItemDisplayName(item),
      subtitle: `Equipo de Caza (Rango ${tier}/3) + ${zen.toLocaleString()} Zen`,
      item,
      zen
    };
  }
  if (trackId === 'boss') {
    const jewels = tier >= 3
      ? { bless: 4, soul: 3, chaos: 3, harmony: 2 }
      : tier === 2
        ? { bless: 3, soul: 2, chaos: 2, harmony: 1 }
        : { bless: 2, soul: 1, chaos: 1 };
    const zen = tier >= 3 ? 1500 : tier === 2 ? 900 : 400;
    return {
      slotIndex: 1,
      trackId: 'boss',
      tier,
      kind: 'jewels',
      title: `Cofre de Joyas de Banda (Rango ${tier}/3)`,
      subtitle: Object.entries(jewels).map(([k, q]) => `${q}x ${JEWEL_INFO[k]?.short || k}`).join(' · ') + ` + ${zen.toLocaleString()} Zen`,
      jewels,
      zen
    };
  }
  // events track
  const boxTier = Math.min(5, tier + 1);
  const zen = tier >= 3 ? 4000 : tier === 2 ? 2400 : 1200;
  const jewels = tier >= 3 ? { harmony: 1, chaos: 1 } : tier === 2 ? { chaos: 1 } : {};
  return {
    slotIndex: 2,
    trackId: 'events',
    tier,
    kind: 'box',
    boxTier,
    title: `Box of Kundun +${boxTier} del Reino`,
    subtitle: `Recompensa de Eventos (Rango ${tier}/3) + ${zen.toLocaleString()} Zen${jewels.harmony ? ' + 1x Harmony' : ''}`,
    jewels,
    zen
  };
}

export function advanceVaultProgress(char, trackId, amount = 1, nowMs = Date.now()) {
  if (!VAULT_TRACKS[trackId]) return false;
  const v = ensureVaultCurrent(char, nowMs);
  if (v.claimed) return false;
  v.progress[trackId] = (v.progress[trackId] || 0) + Math.max(1, Math.floor(amount));
  const tier = getTrackUnlockedTier(trackId, v.progress[trackId]);
  if (tier <= 0) return false;
  const existingIdx = v.options.findIndex(o => o && o.trackId === trackId);
  if (existingIdx >= 0 && v.options[existingIdx].tier >= tier) return false;
  const opt = buildVaultOptionForTrack(char, trackId, tier);
  if (existingIdx >= 0) v.options[existingIdx] = opt;
  else v.options.push(opt);
  v.options.sort((a, b) => a.slotIndex - b.slotIndex);
  return true;
}

export function creditVaultProgress(session, trackId, amount = 1, db = null) {
  const char = loadLiveChar(session, db);
  if (!char) return null;
  advanceVaultProgress(char, trackId, amount);
  persistChar(session, char, db);
  return char;
}

function ensureCharContainers(char) {
  if (!char.muStats || typeof char.muStats !== 'object') char.muStats = { str: 0, agi: 0, vit: 0, ene: 0, cmd: 0 };
  if (!char.jewels || typeof char.jewels !== 'object') char.jewels = { bless: 0, soul: 0, chaos: 0, life: 0, harmony: 0 };
  if (!char.equipment || typeof char.equipment !== 'object') char.equipment = {};
  if (!Array.isArray(char.inventory)) char.inventory = [];
  if (!char.talents || typeof char.talents !== 'object') char.talents = {};
  if (!char.masterTalents || typeof char.masterTalents !== 'object') char.masterTalents = {};
  if (!char.reputations || typeof char.reputations !== 'object') char.reputations = createDefaultReputations();
  if (!char.activeQuests || typeof char.activeQuests !== 'object') char.activeQuests = {};
  if (!char.completedQuests || typeof char.completedQuests !== 'object') char.completedQuests = {};
  if (!char.discoveredLore || typeof char.discoveredLore !== 'object') char.discoveredLore = createStarterLore();
  if (!char.discoveredStones || typeof char.discoveredStones !== 'object') char.discoveredStones = {};
  if (!char.visitedZones || typeof char.visitedZones !== 'object') char.visitedZones = { lorencia: true };
  if (!char.talkedNpcs || typeof char.talkedNpcs !== 'object') char.talkedNpcs = {};
  if (!char.achievements || typeof char.achievements !== 'object') char.achievements = {};
  if (!char.records || typeof char.records !== 'object') {
    char.records = { kills: 0, bossKills: 0, goldenKills: 0, combos: 0, interrupts: 0, boxesOpened: 0, maxPlus: 3, dpsPeak: 0, bossIds: {} };
  }
  if (!char.records.bossIds || typeof char.records.bossIds !== 'object') char.records.bossIds = {};
  if (!char.tutorial || typeof char.tutorial !== 'object') char.tutorial = { step: 0, done: false };
  ensureVaultCurrent(char);
  char.zen = Math.max(0, Math.floor(Number(char.zen) || 0));
  char.honor = Math.max(0, Math.floor(Number(char.honor) || 0));
  char.pvpKills = Math.max(0, Math.floor(Number(char.pvpKills) || 0));
  char.hpPots = Math.max(0, Math.floor(Number(char.hpPots) || 0));
  char.mpPots = Math.max(0, Math.floor(Number(char.mpPots) || 0));
  char.sdPots = Math.max(0, Math.floor(Number(char.sdPots) || 0));
  char.statPoints = Math.max(0, Math.floor(Number(char.statPoints) || 0));
  char.talentPoints = Math.max(0, Math.floor(Number(char.talentPoints) || 0));
  char.masterPoints = Math.max(0, Math.floor(Number(char.masterPoints) || 0));
  return char;
}

export function loadLiveChar(session, db) {
  let char = null;
  if (session.accountKey && db) {
    const acc = db.getAccount(session.accountKey);
    if (acc?.character) char = acc.character;
  }
  if (!char) char = session.authChar;
  if (!char) return null;
  return ensureCharContainers(char);
}

export function syncSessionFromChar(session, char) {
  if (!session || !char) return;
  session.authChar = char;
  session.level = Math.max(1, Math.min(MAX_HERO_LEVEL, Math.floor(Number(char.level) || 1)));
  session.masterLevel = Math.max(0, Math.min(MAX_MASTER_LEVEL, Math.floor(Number(char.masterLevel) || 0)));
  session.heroTitle = String(char.heroTitle || '').slice(0, 28);
  session.wingsTier = char.equipment?.wings?.wingsTier || 0;
  session.wingColor = char.equipment?.wings?.wingColor || null;
  const derived = computeHeroStats(char);
  session.maxHp = derived.maxHp;
  session.maxMp = derived.maxMp;
  session.maxSd = derived.maxSd;
  session.moveSpdMult = derived.moveSpd || 1.0;
  if (session.hp > session.maxHp * 1.4) session.hp = session.maxHp;
  if (session.mp > session.maxMp * 1.4) session.mp = session.maxMp;
  if (session.sd > session.maxSd * 1.4) session.sd = session.maxSd;
}

export function persistChar(session, char, db) {
  char.savedAt = Date.now();
  if (session.accountKey && db) {
    db.setCharacterTrusted(session.accountKey, char);
  }
  syncSessionFromChar(session, char);
}

function addItemToCharBag(char, itm) {
  if (!itm || char.inventory.length >= MAX_INVENTORY_SLOTS) return false;
  const used = new Set([
    ...Object.values(char.equipment || {}).filter(Boolean).map(i => i.uid),
    ...char.inventory.filter(Boolean).map(i => i.uid)
  ]);
  const copy = { ...itm };
  if (!copy.uid || used.has(copy.uid)) copy.uid = 'srv_' + makeItemUid();
  char.inventory.push(copy);
  return true;
}

function findOwnedItem(char, uid) {
  if (!uid) return null;
  for (let i = 0; i < char.inventory.length; i++) {
    if (char.inventory[i]?.uid === uid) return { item: char.inventory[i], loc: 'inv', index: i };
  }
  for (const [slot, itm] of Object.entries(char.equipment || {})) {
    if (itm?.uid === uid) return { item: itm, loc: 'eq', slot };
  }
  return null;
}

function applyXpToChar(char, amount) {
  const gain = Math.max(0, Math.round(Number(amount) || 0));
  const out = { leveledUp: false, newLevel: char.level, masterLeveledUp: false, newMasterLevel: char.masterLevel };
  if (gain <= 0) return out;
  if (char.level < MAX_HERO_LEVEL) {
    char.xp = (char.xp || 0) + gain;
    while (char.level < MAX_HERO_LEVEL && char.xp >= xpForLevel(char.level)) {
      char.xp -= xpForLevel(char.level);
      char.level++;
      char.talentPoints = (char.talentPoints || 0) + 1;
      char.statPoints = (char.statPoints || 0) + 5;
      out.leveledUp = true;
      out.newLevel = char.level;
    }
  } else if (char.masterLevel < MAX_MASTER_LEVEL) {
    char.masterXp = (char.masterXp || 0) + gain;
    while (char.masterLevel < MAX_MASTER_LEVEL && char.masterXp >= masterXpForLevel(char.masterLevel)) {
      char.masterXp -= masterXpForLevel(char.masterLevel);
      char.masterLevel++;
      char.masterPoints = (char.masterPoints || 0) + 1;
      out.masterLeveledUp = true;
      out.newMasterLevel = char.masterLevel;
    }
  }
  return out;
}

function checkAchievementsServer(char) {
  const unlocked = [];
  for (const ach of ACHIEVEMENTS) {
    if (char.achievements[ach.id]) continue;
    if (ach.check(char)) {
      char.achievements[ach.id] = Date.now();
      if (ach.rewardZen) char.zen += ach.rewardZen;
      if (ach.rewardJewels) {
        for (const [jk, qty] of Object.entries(ach.rewardJewels)) {
          char.jewels[jk] = (char.jewels[jk] || 0) + qty;
        }
      }
      if (!char.heroTitle && ach.title) char.heroTitle = ach.title;
      unlocked.push(ach);
    }
  }
  return unlocked;
}

function advanceQuestType(char, type, matcher) {
  const ready = [];
  for (const [qId, aq] of Object.entries(char.activeQuests)) {
    const q = QUESTS[qId];
    if (!q || q.objective.type !== type) continue;
    if (aq.progress >= q.objective.count) continue;
    const nextProg = matcher(q, aq);
    if (nextProg > aq.progress) {
      aq.progress = Math.min(q.objective.count, nextProg);
      if (aq.progress >= q.objective.count) ready.push(q);
    }
  }
  return ready;
}

export function onServerZoneVisited(session, zoneId, db) {
  if (!ZONES[zoneId]) return null;
  const char = loadLiveChar(session, db);
  if (!char) return null;
  char.zoneId = zoneId;
  char.visitedZones[zoneId] = true;
  advanceQuestType(char, 'visit_zone', (q) => (q.objective.targetZone === zoneId ? q.objective.count : 0));
  checkAchievementsServer(char);
  persistChar(session, char, db);
  return char;
}

export function onServerInterruptCredit(session, db) {
  const char = loadLiveChar(session, db);
  if (!char) return null;
  char.records.interrupts = (char.records.interrupts || 0) + 1;
  checkAchievementsServer(char);
  persistChar(session, char, db);
  return char;
}

/**
 * Authoritative Mob Kill Reward + Server-Rolled Personal Loot Drops.
 * Applies differentiated hunting spot profiles, MU Helper AFK balance, Crywolf Realm Blessing, and Kingdom Vault progression!
 */
export function applyServerMobReward(session, mob, zoneDef, partyBonus, db, rng = Math.random, opts = {}) {
  const char = loadLiveChar(session, db);
  if (!char) return null;

  const helperActive = !!opts.helperActive;
  const crywolfBlessing = !!opts.crywolfBlessing;
  const spot = SPOT_REWARD_PROFILES[mob.tplId] || { zenMult: 1, potBonus: 0, jewelBonus: 0, boxBonus: 0, gearBonus: 0 };
  const derived = computeHeroStats(char);

  const bonus = 1 + (partyBonus || 0) + (derived.xpBonus || 0);
  const xpGain = Math.max(1, Math.round(mob.xp * bonus * (helperActive ? HELPER_RATES.xpMult : 1)));
  const zenGain = Math.max(1, Math.round(mob.zen * (1 + (char.masterTalents?.m_zen || 0) * 0.12 + (derived.zenBonus || 0)) * spot.zenMult * (helperActive ? HELPER_RATES.zenMult : 1)));

  const lvlInfo = applyXpToChar(char, xpGain);
  char.zen += zenGain;

  if (zoneDef?.repId && REPUTATIONS[zoneDef.repId]) {
    const repAmt = mob.rank === 'boss' ? 180 : mob.golden ? 120 : mob.rank === 'elite' ? 55 : mob.pvp ? 65 : 18;
    char.reputations[zoneDef.repId] = (char.reputations[zoneDef.repId] || 0) + repAmt;
  }
  if (mob.pvp) {
    char.honor += 95;
    char.pvpKills = (char.pvpKills || 0) + 1;
  }

  char.records.kills = (char.records.kills || 0) + 1;
  if (mob.rank === 'boss') {
    char.records.bossKills = (char.records.bossKills || 0) + 1;
    if (mob.tplId) char.records.bossIds[mob.tplId] = (char.records.bossIds[mob.tplId] || 0) + 1;
  }
  if (mob.golden) char.records.goldenKills = (char.records.goldenKills || 0) + 1;
  if (BOSS_LORE_MAP[mob.tplId] && !char.discoveredLore[BOSS_LORE_MAP[mob.tplId]]) {
    char.discoveredLore[BOSS_LORE_MAP[mob.tplId]] = Date.now();
  }

  // Active play advances Bóveda del Reino; MU Helper AFK kills do NOT credit Vault tracks!
  let vaultUnlocked = false;
  if (!helperActive) {
    if (advanceVaultProgress(char, 'hunt', 1)) vaultUnlocked = true;
    if (mob.rank === 'boss' || mob.rank === 'elite' || mob.golden) {
      if (advanceVaultProgress(char, 'boss', 1)) vaultUnlocked = true;
    }
    if (mob.golden) {
      if (advanceVaultProgress(char, 'events', 1)) vaultUnlocked = true;
    }
  }

  if (rng() < (0.45 + spot.potBonus)) { char.hpPots++; char.mpPots++; }
  if (rng() < 0.25) { char.sdPots++; }

  advanceQuestType(char, 'kill_any', (q, aq) => (q.objective.targets?.includes(mob.tplId) ? aq.progress + 1 : aq.progress));

  // Roll personal server-owned drops with registered server dropUids
  if (!session.pendingDrops) session.pendingDrops = new Map();
  const now = Date.now();
  for (const [k, v] of session.pendingDrops) {
    if (now - v.createdAt > 75000) session.pendingDrops.delete(k);
  }
  while (session.pendingDrops.size > 40) {
    const oldest = session.pendingDrops.keys().next().value;
    session.pendingDrops.delete(oldest);
  }

  const drops = [];
  const scatterPos = () => {
    const a = rng() * Math.PI * 2;
    const r = 1.2 + rng() * 2.0;
    return [+(mob.x + Math.cos(a) * r).toFixed(2), +(mob.z + Math.sin(a) * r).toFixed(2)];
  };
  const makeDropUid = () => 'sdrop_' + Date.now().toString(36) + '_' + crypto.randomBytes(3).toString('hex');

  // 1. Box of Kundun drop (scaled down if MU Helper is active)
  const baseBoxChance = (mob.rank === 'boss' || mob.golden) ? 1.0 : Math.min(0.85, (mob.rank === 'elite' ? 0.34 : mob.pvp ? 0.25 : 0.07) + spot.boxBonus);
  const boxChance = (mob.rank === 'boss' || mob.golden) ? baseBoxChance : baseBoxChance * (helperActive ? HELPER_RATES.boxChanceMult : 1);
  if (rng() < boxChance) {
    const boxTier = mob.golden
      ? (mob.boxTier || 1)
      : mob.rank === 'boss'
        ? (mob.level >= 48 ? 5 : mob.level >= 34 ? 4 : mob.level >= 22 ? 3 : 2)
        : (mob.level >= 38 ? 3 : mob.level >= 18 ? 2 : 1);
    const box = createKundunBox(boxTier);
    box.uid = 'srv_' + makeItemUid();
    const uid = makeDropUid();
    const [dx, dz] = scatterPos();
    const drop = { uid, id: uid, kind: 'box', item: box, label: box.name, color: '#facc15', x: dx, z: dz, age: 0, life: 60 };
    session.pendingDrops.set(uid, { ...drop, zoneId: zoneDef.id, createdAt: now });
    drops.push(drop);
  }

  // 2. Hybrid MU × WoW Gear Drop:
  //    - Bosses, Elites & Golden Invaders: 100% Smart Loot for player's class (WoW style) + Signature Boss Trinkets!
  //    - Normal open-world mobs: 60% player's class / 40% other 6 classes (BoE tradeable for Shared Stash & Auction House!)
  const isSmartLoot = mob.rank === 'boss' || mob.rank === 'elite' || !!mob.golden;
  const gearChance = Math.min(0.95, ((mob.rank === 'boss' || mob.golden) ? 0.90 : mob.rank === 'elite' ? 0.62 : 0.30) + spot.gearBonus);
  if (rng() < gearChance) {
    let itm = null;
    const bossTrinketId = mob.rank === 'boss' ? BOSS_TRINKET_DROPS[mob.tplId] : null;
    if (bossTrinketId && rng() < 0.38) {
      itm = createTrinketItem(bossTrinketId, { bind: 'BoP', plus: 5, rng });
    } else if (isSmartLoot && rng() < 0.14) {
      itm = generateItem({ level: mob.level, classId: char.classId, slot: rng() < 0.65 ? 'trinket' : 'pet', bind: 'BoE', rng });
    } else if (!isSmartLoot && rng() < 0.11) {
      const specialSlot = rng() < 0.62 ? 'trinket' : 'pet';
      if (specialSlot === 'pet') {
        const starterPets = ['guardian_angel', 'imp', 'uniria', 'panda'];
        itm = createPetItem(starterPets[Math.floor(rng() * starterPets.length)], { bind: 'BoE' });
      } else {
        itm = generateItem({ level: mob.level, classId: char.classId, slot: 'trinket', bind: 'BoE', rng });
      }
    } else {
      const forcedRar = mob.rank === 'boss'
        ? (rng() < 0.38 ? 'legendary' : 'epic')
        : mob.golden
          ? (rng() < 0.35 ? 'epic' : 'rare')
          : mob.rank === 'elite'
            ? (rng() < 0.32 ? 'epic' : 'rare')
            : undefined;
      const dropClassId = isSmartLoot ? char.classId : rollOpenWorldDropClass(char.classId, rng);
      const dropBind = !isSmartLoot && dropClassId !== char.classId ? 'BoE' : null;
      itm = generateItem({
        level: mob.level,
        classId: dropClassId,
        rarity: forcedRar,
        bind: dropBind,
        plus: mob.rank === 'boss' ? 7 : mob.golden ? 6 : mob.rank === 'elite' ? 4 : 0,
        rng
      });
    }
    itm.uid = 'srv_' + makeItemUid();
    const uid = makeDropUid();
    const [dx, dz] = scatterPos();
    const drop = {
      uid, id: uid, kind: 'item', item: itm,
      label: getItemDisplayName(itm), color: RARITIES[itm.rarity]?.color || '#e2e8f0',
      x: dx, z: dz, age: 0, life: 60
    };
    session.pendingDrops.set(uid, { ...drop, zoneId: zoneDef.id, createdAt: now });
    drops.push(drop);
  }

  // 3. MU Jewel drop (+10% when Crywolf Blessing is active, +spot bonus in Graveyard)
  const jewelChance = ((mob.rank === 'boss' || mob.golden) ? 1.0 : mob.rank === 'elite' ? 0.65 : 0.28)
    + (char.masterTalents?.m_zen || 0) * 0.04
    + spot.jewelBonus
    + (crywolfBlessing ? 0.10 : 0);
  if (rng() < jewelChance) {
    const pool = (mob.rank === 'boss' || mob.golden) ? ['bless', 'soul', 'chaos', 'harmony'] : ['bless', 'soul', 'chaos', 'life'];
    const jKey = pool[Math.floor(rng() * pool.length)];
    const j = JEWEL_INFO[jKey];
    const uid = makeDropUid();
    const [dx, dz] = scatterPos();
    const drop = { uid, id: uid, kind: 'jewel', jewel: jKey, qty: 1, label: j.name, color: j.color, x: dx, z: dz, age: 0, life: 60 };
    session.pendingDrops.set(uid, { ...drop, zoneId: zoneDef.id, createdAt: now });
    drops.push(drop);
  }

  const unlockedAch = checkAchievementsServer(char);
  persistChar(session, char, db);

  return {
    xpGain,
    zenGain,
    helperActive,
    vaultUnlocked,
    lvlInfo,
    drops,
    unlockedAch,
    character: char
  };
}

export function applyServerPvpReward(session, kind, db) {
  const char = loadLiveChar(session, db);
  if (!char) return null;

  if (kind === 'kill') {
    char.honor += 120;
    char.pvpKills = (char.pvpKills || 0) + 1;
    char.reputations.pvp = (char.reputations.pvp || 0) + 95;
  } else if (kind === 'victory') {
    char.honor += 300;
    char.zen += 2000;
    char.reputations.pvp = (char.reputations.pvp || 0) + 320;
    const reward = generateItem({ level: Math.max(10, char.level), classId: char.classId, rarity: 'epic', plus: 7, bind: 'BoP' });
    reward.uid = 'srv_' + makeItemUid();
    addItemToCharBag(char, reward);
    advanceVaultProgress(char, 'events', 1);
  }
  checkAchievementsServer(char);
  persistChar(session, char, db);
  return char;
}

/**
 * Executes a single authoritative client economy/progression action on the server.
 * Every mutation validates ownership, balances, caps, and prerequisites against server state.
 */
export function executeEconomyAction(session, msg, db, rng = Math.random, ctx = {}) {
  const char = loadLiveChar(session, db);
  if (!char) return { ok: false, action: msg.action, msg: 'Personaje no inicializado.' };

  const fail = (reason, topic = '') => ({ ok: false, action: msg.action, msg: reason, topic, character: char });
  const ok = (text, extra = {}) => {
    const unlockedAch = checkAchievementsServer(char);
    persistChar(session, char, db);
    return {
      ok: true,
      action: msg.action,
      msg: text,
      unlockedAch: unlockedAch.map(a => ({ id: a.id, name: a.name, title: a.title, rewardZen: a.rewardZen })),
      character: char,
      ...extra
    };
  };

  switch (msg.action) {
    case 'pickup_drop': {
      const dr = session.pendingDrops?.get(msg.dropUid);
      if (!dr) return fail('El botín ya fue recogido o expiró.', 'inventory');
      if (dr.zoneId && dr.zoneId !== session.zoneId) return fail('Botín fuera de zona.', 'inventory');
      if (Math.hypot((dr.x || 0) - session.x, (dr.z || 0) - session.z) > 22) {
        return fail('Acércate más para recoger ese botín.', 'inventory');
      }
      if (dr.kind === 'jewel') {
        const jk = dr.jewel || 'bless';
        char.jewels[jk] = (char.jewels[jk] || 0) + (dr.qty || 1);
        session.pendingDrops.delete(msg.dropUid);
        return ok(`Recogiste [${dr.label}].`, { topic: 'inventory', sound: 'jewel', dropUid: msg.dropUid, drop: dr });
      }
      if (dr.kind === 'zen') {
        const amt = Math.max(1, Math.round(dr.amount || 100));
        char.zen += amt;
        session.pendingDrops.delete(msg.dropUid);
        return ok(`Recogiste ${amt.toLocaleString()} Zen.`, { topic: 'inventory', sound: 'click', dropUid: msg.dropUid, drop: dr });
      }
      if (dr.kind === 'box' || dr.kind === 'item') {
        if (!addItemToCharBag(char, dr.item)) {
          return fail('Tu mochila está llena (32/32). Vende o equipa un objeto primero.', 'inventory');
        }
        session.pendingDrops.delete(msg.dropUid);
        return ok(
          dr.kind === 'box'
            ? `Recogiste [${dr.label}] — ábrela en tu Mochila [B].`
            : `Recogiste [${dr.label}] (iLvl ${dr.item.iLvl}).`,
          { topic: 'inventory', sound: dr.kind === 'box' ? 'jewel' : 'click', dropUid: msg.dropUid, drop: dr }
        );
      }
      return fail('Tipo de botín inválido.');
    }

    case 'open_box': {
      const idx = char.inventory.findIndex(i => i?.uid === msg.itemUid);
      if (idx < 0) return fail('Caja no encontrada en tu mochila.', 'inventory');
      const box = char.inventory[idx];
      if (!box.isBox && box.slot !== 'box') return fail('Este objeto no es una caja de botín.', 'inventory');

      const reward = rollKundunBoxReward(box, char.classId, char.level);
      reward.item.uid = 'srv_' + makeItemUid();
      char.inventory.splice(idx, 1, reward.item);
      char.zen += reward.zen;
      char.records.boxesOpened = (char.records.boxesOpened || 0) + 1;
      if ((reward.item.plus || 0) > (char.records.maxPlus || 0)) char.records.maxPlus = reward.item.plus;

      let jewelLabel = '';
      if (reward.jewel && reward.jewelQty > 0) {
        char.jewels[reward.jewel] = (char.jewels[reward.jewel] || 0) + reward.jewelQty;
        const jName = JEWEL_INFO[reward.jewel]?.name || reward.jewel;
        jewelLabel = reward.jewelQty > 1 ? ` y ${reward.jewelQty}x ${jName}` : ` y ${jName}`;
      }
      advanceQuestType(char, 'open_box', (_q, aq) => aq.progress + 1);
      const itemName = getItemDisplayName(reward.item);
      const isGrand = reward.item.slot === 'wings' || reward.item.rarity === 'epic' || reward.item.rarity === 'legendary';
      return ok(`¡Abriste ${box.name}: obtuviste [${itemName}] + ${reward.zen.toLocaleString()} Zen${jewelLabel}!`, {
        topic: 'inventory',
        sound: isGrand ? 'levelup' : 'forge_ok',
        banner: isGrand ? { title: `¡${box.name.toUpperCase()}!`, sub: itemName, color: RARITIES[reward.item.rarity]?.color || '#facc15' } : null,
        boxReveal: { boxName: box.name, box: { name: box.name, boxTier: box.boxTier || 1 }, item: reward.item, zen: reward.zen, jewel: reward.jewel, jewelQty: reward.jewelQty }
      });
    }

    case 'equip_item': {
      const idx = char.inventory.findIndex(i => i?.uid === msg.itemUid);
      if (idx < 0) return fail('Objeto no encontrado en tu mochila.', 'inventory');
      const itm = char.inventory[idx];
      if (itm.isBox || itm.slot === 'box') {
        return executeEconomyAction(session, { ...msg, action: 'open_box' }, db, rng);
      }
      const slot = SLOTS[itm.slot] ? itm.slot : null;
      if (!slot) return fail('Este objeto no se puede equipar.', 'inventory');
      if (!canClassEquipItem(itm, char.classId)) {
        return fail(`Tu clase no puede equipar [${itm.name}] (Requiere: ${formatAllowedClasses(itm.allowedClasses)}). Guárdalo en el Baúl Compartido [B] o véndelo en la Subasta [H].`, 'inventory');
      }
      const prev = char.equipment[slot] || null;
      char.inventory.splice(idx, 1);
      if (prev) char.inventory.splice(idx, 0, prev);
      char.equipment[slot] = itm;
      if ((itm.plus || 0) > (char.records.maxPlus || 0)) char.records.maxPlus = itm.plus;
      return ok(`¡Equipaste ${getItemDisplayName(itm)}!`, { topic: 'inventory', sound: 'click', slot });
    }

    case 'unequip_item': {
      const slot = msg.slot;
      if (!SLOTS[slot] || !char.equipment[slot]) return fail('No hay objeto equipado en esa ranura.', 'inventory');
      if (char.inventory.length >= MAX_INVENTORY_SLOTS) return fail('Tu mochila está llena (32/32). Vende un objeto primero.', 'inventory');
      const itm = char.equipment[slot];
      char.equipment[slot] = null;
      char.inventory.push(itm);
      return ok(`Desequipaste ${getItemDisplayName(itm)} a tu mochila.`, { topic: 'inventory', sound: 'click' });
    }

    case 'sell_item': {
      const idx = char.inventory.findIndex(i => i?.uid === msg.itemUid);
      if (idx < 0) return fail('Objeto no encontrado en tu mochila.', 'inventory');
      const itm = char.inventory.splice(idx, 1)[0];
      const val = Math.max(10, Math.min(500000, Math.round(Number(itm.value) || 50)));
      char.zen += val;
      return ok(`Vendiste [${getItemDisplayName(itm)}] por ${val.toLocaleString()} Zen.`, { topic: 'inventory', sound: 'click' });
    }

    case 'sell_common': {
      let count = 0;
      let totalZen = 0;
      const kept = [];
      for (const itm of char.inventory) {
        if (itm && itm.rarity === 'common' && !itm.isBox && itm.slot !== 'box') {
          count++;
          totalZen += Math.max(10, Math.min(500000, Math.round(Number(itm.value) || 50)));
        } else if (itm) {
          kept.push(itm);
        }
      }
      if (count === 0) return fail('No tienes objetos Comunes en tu mochila.', 'inventory');
      char.inventory = kept;
      char.zen += totalZen;
      return ok(`Vendiste ${count} objeto${count === 1 ? '' : 's'} Común${count === 1 ? '' : 'es'} por +${totalZen.toLocaleString()} Zen.`, { topic: 'inventory', sound: 'click' });
    }

    case 'sort_inv': {
      const rarRank = { legendary: 5, epic: 4, rare: 3, uncommon: 2, common: 1 };
      char.inventory.sort((a, b) =>
        ((b.isBox || b.slot === 'box' ? 1 : 0) - (a.isBox || a.slot === 'box' ? 1 : 0)) ||
        (rarRank[b.rarity] || 0) - (rarRank[a.rarity] || 0) ||
        (b.iLvl || 0) - (a.iLvl || 0) ||
        (b.plus || 0) - (a.plus || 0) ||
        String(a.name || '').localeCompare(String(b.name || ''))
      );
      return ok('Mochila ordenada por Cajas, rareza e iLvl.', { topic: 'inventory', sound: 'click' });
    }

    case 'apply_jewel': {
      const found = findOwnedItem(char, msg.itemUid);
      if (!found) return fail('Objeto no encontrado.', 'inventory');
      const item = found.item;
      const jk = msg.jewelKey;
      if (!['bless', 'soul', 'life'].includes(jk)) return fail('Usa la Chaos Machine para Chaos y Harmony.', 'inventory');
      if ((char.jewels[jk] || 0) <= 0) return fail('No tienes esa Joya.', 'inventory');
      if (item.isBox || item.slot === 'box') return fail('Las Box of Kundun no usan Joyas.', 'inventory');

      if (jk === 'bless') {
        if ((item.plus || 0) >= 6) return fail('Bless funciona hasta +6. Usa Jewel of Soul para +7 a +9.', 'inventory');
        char.jewels.bless--;
        item.plus = (item.plus || 0) + 1;
        if (item.plus > (char.records.maxPlus || 0)) char.records.maxPlus = item.plus;
        advanceQuestType(char, 'chaos_craft', (q) => q.objective.count);
        return ok(`¡Éxito 100%! ${item.name} ahora es +${item.plus}.`, { topic: 'inventory', sound: 'forge_ok' });
      }
      if (jk === 'soul') {
        if ((item.plus || 0) < 6 || (item.plus || 0) >= 9) return fail('Soul se usa en objetos +6 a +8 (hasta +9).', 'inventory');
        char.jewels.soul--;
        const chance = calcUpgradeSuccessRate(item.plus, !!item.luck, 'soul');
        if (rng() * 100 < chance) {
          item.plus++;
          if (item.plus > (char.records.maxPlus || 0)) char.records.maxPlus = item.plus;
          advanceQuestType(char, 'chaos_craft', (q) => q.objective.count);
          return ok(`¡Éxito! ${item.name} brilla en +${item.plus}.`, { topic: 'inventory', sound: 'forge_ok' });
        }
        item.plus = Math.max(0, item.plus - 1);
        persistChar(session, char, db);
        return { ok: false, action: msg.action, msg: `Falló Soul... ${item.name} bajó a +${item.plus}.`, topic: 'inventory', sound: 'forge_fail', character: char };
      }
      // Jewel of Life
      if ((item.addOpt || 0) >= 16) return fail('Opción Adicional ya está al máximo (+16).', 'inventory');
      char.jewels.life--;
      item.addOpt = (item.addOpt || 0) + 4;
      advanceQuestType(char, 'chaos_craft', (q) => q.objective.count);
      return ok(`¡Éxito! Opción Adicional aumentada a +${item.addOpt}.`, { topic: 'inventory', sound: 'forge_ok' });
    }

    case 'chaos_upgrade': {
      const found = findOwnedItem(char, msg.itemUid);
      if (!found) return fail('Selecciona un objeto válido.', 'chaos');
      const item = found.item;
      if (item.isBox || item.slot === 'box') return fail('Las cajas no se mejoran en Chaos Machine.', 'chaos');
      if ((item.plus || 0) < 9 || (item.plus || 0) >= MAX_PLUS_LEVEL) return fail('Requiere equipo entre +9 y +14.', 'chaos');

      const cost = calcChaosUpgradeCost(item.plus);
      if ((char.jewels.chaos || 0) < cost.chaos || (char.jewels.bless || 0) < cost.bless || (char.jewels.soul || 0) < cost.soul || char.zen < cost.zen) {
        return fail(`Faltan materiales: ${cost.chaos} Chaos, ${cost.bless} Bless, ${cost.soul} Soul y ${cost.zen.toLocaleString()} Zen.`, 'chaos');
      }
      if (msg.useHarmony && (char.jewels.harmony || 0) < 1) return fail('No tienes Jewel of Harmony.', 'chaos');

      char.jewels.chaos -= cost.chaos;
      char.jewels.bless -= cost.bless;
      char.jewels.soul -= cost.soul;
      char.zen -= cost.zen;
      if (msg.useHarmony) char.jewels.harmony--;
      advanceQuestType(char, 'chaos_craft', (q) => q.objective.count);

      const bonusPct = ctx?.crywolfBlessing ? 10 : 0;
      const rate = calcUpgradeSuccessRate(item.plus, !!item.luck, 'chaos', bonusPct);
      if (rng() * 100 < rate) {
        item.plus++;
        if (item.plus > (char.records.maxPlus || 0)) char.records.maxPlus = item.plus;
        return ok(`¡FORJA EXITOSA (${rate}%)! ${getItemDisplayName(item)} ahora brilla con aura Season 6!`, {
          topic: 'chaos',
          sound: 'forge_ok',
          banner: { title: `¡CHAOS MACHINE +${item.plus}!`, sub: getItemDisplayName(item), color: '#facc15' }
        });
      }
      if (!msg.useHarmony) item.plus = Math.max(9, item.plus - 1);
      persistChar(session, char, db);
      return {
        ok: false,
        action: msg.action,
        msg: msg.useHarmony ? 'La mezcla falló, ¡pero Harmony protegió tu objeto sin perder nivel!' : `La mezcla falló (${rate}%). Bajó a +${item.plus}.`,
        topic: 'chaos',
        sound: 'forge_fail',
        character: char
      };
    }

    case 'chaos_craft': {
      const rec = CHAOS_RECIPES.find(r => r.id === msg.recipeId);
      if (!rec) return fail('Receta inválida.', 'chaos');
      if (!rec.special && char.inventory.length >= MAX_INVENTORY_SLOTS) {
        return fail('Tu mochila está llena (32/32). Libera un espacio antes de forjar.', 'chaos');
      }
      for (const [k, qty] of Object.entries(rec.cost)) {
        if (k === 'zen') { if (char.zen < qty) return fail(`Necesitas ${qty} Zen.`, 'chaos'); }
        else if ((char.jewels[k] || 0) < qty) return fail(`Necesitas ${qty}x ${JEWEL_INFO[k]?.name || k}.`, 'chaos');
      }
      for (const [k, qty] of Object.entries(rec.cost)) {
        if (k === 'zen') char.zen -= qty; else char.jewels[k] -= qty;
      }
      advanceQuestType(char, 'chaos_craft', (q) => q.objective.count);

      if (rng() * 100 < rec.chance) {
        if (rec.special === 'stat_points') {
          char.statPoints = (char.statPoints || 0) + (rec.amount || 5);
          return ok(`¡Forjaste la Fruta del Caos! Ganaste +${rec.amount || 5} Puntos de Atributo MU [C].`, {
            topic: 'chaos',
            sound: 'forge_ok',
            banner: { title: '¡FRUTA DEL CAOS FORJADA!', sub: `+${rec.amount || 5} Puntos de Atributo MU [C]`, color: '#34d399' }
          });
        }
        const created = rec.make(char.classId, char.level);
        created.uid = 'srv_' + makeItemUid();
        addItemToCharBag(char, created);
        return ok(`¡Forjaste [${getItemDisplayName(created)}]! Revisa tu mochila [B].`, {
          topic: 'chaos',
          sound: 'forge_ok',
          banner: { title: '¡COMBINACIÓN ÉPICA EXITOSA!', sub: getItemDisplayName(created), color: RARITIES[created.rarity]?.color || '#facc15' }
        });
      }
      persistChar(session, char, db);
      return { ok: false, action: msg.action, msg: 'La Chaos Machine falló la combinación. ¡Inténtalo de nuevo!', topic: 'chaos', sound: 'forge_fail', character: char };
    }

    case 'apply_harmony': {
      const found = findOwnedItem(char, msg.itemUid);
      if (!found) return fail('Selecciona un arma o pieza de armadura.', 'chaos');
      const item = found.item;
      if (item.isBox || item.slot === 'box' || item.slot === 'ring' || item.slot === 'wings' || item.slot === 'pet' || item.slot === 'trinket') {
        return fail('Las opciones Harmony se imbuyen en armas, escudos y armaduras.', 'chaos');
      }
      if ((char.jewels.harmony || 0) < 1) return fail('Necesitas 1x Jewel of Harmony.', 'chaos');
      if (char.zen < 400) return fail('Necesitas 400 Zen para refinar Harmony.', 'chaos');
      char.jewels.harmony--;
      char.zen -= 400;
      const opt = rollHarmonyOption(item);
      item.harmonyOpt = opt;
      advanceQuestType(char, 'chaos_craft', (q) => q.objective.count);
      return ok(`¡Opción Amarilla imbuida en ${item.name}: ${opt.label}!`, { topic: 'chaos', sound: 'forge_ok' });
    }

    case 'fuse_boxes': {
      const t = Math.max(1, Math.min(4, msg.tier || 1));
      const cost = calcBoxFusionCost(t);
      const matches = char.inventory.filter(i => i && (i.isBox || i.slot === 'box') && (i.boxTier || 1) === t);
      if (matches.length < cost.boxes) return fail(`Necesitas ${cost.boxes}x Box of Kundun +${t} para fusionar en +${t + 1}.`, 'chaos');
      if ((char.jewels.chaos || 0) < cost.chaos) return fail(`Necesitas ${cost.chaos}x Jewel of Chaos para fusionar cajas.`, 'chaos');
      if (char.zen < cost.zen) return fail(`Necesitas ${cost.zen.toLocaleString()} Zen.`, 'chaos');
      char.jewels.chaos -= cost.chaos;
      char.zen -= cost.zen;
      let removed = 0;
      char.inventory = char.inventory.filter(i => {
        if (removed < cost.boxes && i && (i.isBox || i.slot === 'box') && (i.boxTier || 1) === t) { removed++; return false; }
        return true;
      });
      const nextBox = createKundunBox(t + 1);
      nextBox.uid = 'srv_' + makeItemUid();
      addItemToCharBag(char, nextBox);
      advanceQuestType(char, 'chaos_craft', (q) => q.objective.count);
      return ok(`¡Fusionaste ${cost.boxes}x Box +${t} en [${nextBox.name}]!`, {
        topic: 'chaos',
        sound: 'forge_ok',
        banner: { title: '¡FUSIÓN EXITOSA!', sub: nextBox.name, color: '#facc15' }
      });
    }

    case 'buy_shop': {
      const entry = SHOP_CATALOG.find(x => x.id === msg.shopId);
      if (!entry) return fail('Artículo no disponible.', 'shop');
      if (char.zen < entry.cost) return fail(`Necesitas ${entry.cost.toLocaleString()} Zen.`, 'shop');
      if (entry.kind === 'box' && char.inventory.length >= MAX_INVENTORY_SLOTS) return fail('Tu mochila está llena (32/32).', 'shop');
      char.zen -= entry.cost;
      if (entry.kind === 'hpPots') char.hpPots += entry.qty;
      else if (entry.kind === 'mpPots') char.mpPots += entry.qty;
      else if (entry.kind === 'sdPots') char.sdPots += entry.qty;
      else if (entry.kind === 'box') {
        const box = createKundunBox(entry.tier || 1);
        box.uid = 'srv_' + makeItemUid();
        addItemToCharBag(char, box);
      }
      return ok(`¡Compraste ${entry.name} (-${entry.cost.toLocaleString()} Zen)!`, {
        topic: 'shop',
        sound: 'click',
        buff: entry.kind === 'buff' ? entry.buff : null,
        buffColor: entry.color || '#fb923c'
      });
    }

    case 'buy_rep': {
      const rew = REP_REWARDS.find(r => r.id === msg.rewardId);
      if (!rew) return fail('Recompensa inválida.', 'quests');
      const curPts = char.reputations[rew.repId] || 0;
      if (curPts < rew.reqPts) return fail(`Requiere rango ${rew.reqTier} (${rew.reqPts} pts) con ${REPUTATIONS[rew.repId]?.name}.`, 'quests');
      if (char.zen < rew.cost) return fail(`Necesitas ${rew.cost.toLocaleString()} Zen.`, 'quests');
      if (rew.kind !== 'jewels' && char.inventory.length >= MAX_INVENTORY_SLOTS) return fail('Tu mochila está llena (32/32).', 'quests');

      char.zen -= rew.cost;
      if (rew.kind === 'jewels' && rew.jewels) {
        for (const [jk, qty] of Object.entries(rew.jewels)) char.jewels[jk] = (char.jewels[jk] || 0) + qty;
      } else if (rew.kind === 'box') {
        const b = createKundunBox(rew.tier || 2);
        b.uid = 'srv_' + makeItemUid();
        addItemToCharBag(char, b);
      } else if (rew.kind === 'wings') {
        const w = createWingsItem(rew.tier || 2, char.classId);
        w.uid = 'srv_' + makeItemUid();
        addItemToCharBag(char, w);
      } else if (rew.kind === 'item') {
        const itm = generateItem({ level: Math.max(char.level, rew.level || 20), classId: char.classId, slot: rew.slot, rarity: rew.rarity, plus: rew.plus || 7, bind: 'BoP' });
        itm.uid = 'srv_' + makeItemUid();
        addItemToCharBag(char, itm);
      }
      return ok(`¡Recompensa adquirida: ${rew.name}!`, { topic: 'quests', sound: 'quest' });
    }

    case 'use_potion': {
      const kind = msg.kind;
      if (kind === 'hp') {
        if (char.hpPots <= 0) return fail('No tienes pociones de HP.');
        char.hpPots--;
        session.hp = Math.min(session.maxHp, (session.hp || 0) + Math.round(session.maxHp * 0.42));
      } else if (kind === 'sd') {
        if (char.sdPots <= 0) return fail('No tienes pociones de SD.');
        char.sdPots--;
        session.sd = Math.min(session.maxSd, (session.sd || 0) + Math.round(session.maxSd * 0.60));
      } else {
        if (char.mpPots <= 0) return fail('No tienes pociones de MP.');
        char.mpPots--;
        session.mp = Math.min(session.maxMp, (session.mp || 0) + Math.round(session.maxMp * 0.55));
      }
      return ok('', { silent: true, potionKind: kind });
    }

    case 'invest_stat': {
      const valid = ['str', 'agi', 'vit', 'ene', 'cmd'];
      if (!valid.includes(msg.statKey)) return fail('Atributo inválido.', 'character');
      if (msg.statKey === 'cmd' && char.classId !== 'dl') return fail('Solo Dark Lord utiliza Comando (CMD).', 'character');
      const spend = Math.min(Math.max(1, msg.amount || 1), char.statPoints || 0);
      if (spend <= 0) return fail('No tienes Puntos de Atributo disponibles.', 'character');
      char.muStats[msg.statKey] = (char.muStats[msg.statKey] || 0) + spend;
      char.statPoints -= spend;
      return ok(`+${spend} ${msg.statKey.toUpperCase()} asignado.`, { topic: 'character', sound: 'click' });
    }

    case 'auto_stats': {
      const avail = char.statPoints || 0;
      if (avail <= 0) return fail('No tienes puntos libres.', 'character');
      const cls = CLASS_DATA[char.classId] || CLASS_DATA.dk;
      const plan = cls.autoStatPlan || { str: 0.35, agi: 0.25, vit: 0.25, ene: 0.15 };
      let rem = avail;
      const keys = Object.keys(plan);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const add = i === keys.length - 1 ? rem : Math.floor(avail * plan[k]);
        if (add > 0) {
          char.muStats[k] = (char.muStats[k] || 0) + add;
          rem -= add;
        }
      }
      char.statPoints = 0;
      return ok(`¡${avail} puntos MU distribuidos óptimamente para ${cls.name}!`, { topic: 'character', sound: 'forge_ok' });
    }

    case 'respec_stats': {
      const totalSpent = Object.values(char.muStats || {}).reduce((a, b) => a + (b || 0), 0);
      if (totalSpent <= 0) return fail('Aún no has invertido puntos de atributo.', 'character');
      const cost = char.level < 10 ? 0 : char.level * 35;
      if (char.zen < cost) return fail(`Necesitas ${cost.toLocaleString()} Zen para reiniciar atributos.`, 'character');
      char.zen -= cost;
      char.statPoints += totalSpent;
      char.muStats = { str: 0, agi: 0, vit: 0, ene: 0, cmd: 0 };
      return ok(`¡Atributos MU reiniciados (+${totalSpent} pts devueltos${cost ? `, -${cost} Zen` : ', gratis Nv.1-9'})!`, { topic: 'character', sound: 'click' });
    }

    case 'invest_talent': {
      if ((char.talentPoints || 0) <= 0) return fail('No tienes puntos de talento.', 'talents');
      const cls = CLASS_DATA[char.classId] || CLASS_DATA.dk;
      for (const tree of cls.trees) {
        const treeTotal = tree.nodes.reduce((s, n) => s + (char.talents[n.id] || 0), 0);
        const node = tree.nodes.find(n => n.id === msg.nodeId);
        if (node) {
          const cur = char.talents[node.id] || 0;
          if (cur >= node.max) return fail('Talento al máximo.', 'talents');
          if (node.req && treeTotal < node.req) return fail(`Requiere ${node.req} pts en esta rama.`, 'talents');
          char.talents[node.id] = cur + 1;
          char.talentPoints--;
          return ok(`Talento mejorado: ${node.name} (${cur + 1}/${node.max}).`, { topic: 'talents', sound: 'click' });
        }
      }
      return fail('Talento no encontrado.', 'talents');
    }

    case 'invest_master': {
      if ((char.masterPoints || 0) <= 0) return fail('No tienes puntos Master.', 'talents');
      const node = MASTER_TREE.find(m => m.id === msg.nodeId);
      if (!node) return fail('Nodo Master inválido.', 'talents');
      const cur = char.masterTalents[node.id] || 0;
      if (cur >= node.max) return fail('Nodo Master al máximo.', 'talents');
      char.masterTalents[node.id] = cur + 1;
      char.masterPoints--;
      return ok(`Master mejorado: ${node.name} (${cur + 1}/${node.max}).`, { topic: 'talents', sound: 'click' });
    }

    case 'respec_talents': {
      const spent = Object.values(char.talents || {}).reduce((a, b) => a + (b || 0), 0);
      if (spent <= 0) return fail('No tienes talentos invertidos.', 'talents');
      const cost = char.level < 10 ? 0 : char.level * 45;
      if (char.zen < cost) return fail(`Necesitas ${cost.toLocaleString()} Zen para reiniciar talentos.`, 'talents');
      char.zen -= cost;
      char.talentPoints += spent;
      char.talents = {};
      return ok(`¡Talentos WoW reiniciados (+${spent} pts devueltos${cost ? `, -${cost} Zen` : ', gratis Nv.1-9'})!`, { topic: 'talents', sound: 'click' });
    }

    case 'quest_accept': {
      const q = QUESTS[msg.questId];
      if (!q || char.activeQuests[msg.questId] || char.completedQuests[msg.questId]) return fail('Misión no disponible.', 'quests');
      if (q.pre && !char.completedQuests[q.pre]) return fail('Completa la misión previa primero.', 'quests');
      let initProg = 0;
      if (q.objective.type === 'discover_lore') initProg = Math.min(q.objective.count, Object.keys(char.discoveredStones || {}).length);
      else if (q.objective.type === 'visit_zone' && char.visitedZones?.[q.objective.targetZone]) initProg = 1;
      else if (q.objective.type === 'talk_npc' && char.talkedNpcs?.[q.objective.targetNpc]) initProg = 1;
      else if (q.objective.type === 'open_box' && (char.records?.boxesOpened || 0) > 0) initProg = Math.min(q.objective.count, char.records.boxesOpened);
      char.activeQuests[msg.questId] = { progress: initProg };
      return ok(`Misión aceptada: [${q.title}]`, { topic: 'quests', sound: initProg >= q.objective.count ? 'quest' : 'click' });
    }

    case 'quest_complete': {
      const q = QUESTS[msg.questId];
      const aq = char.activeQuests[msg.questId];
      if (!q || !aq || aq.progress < q.objective.count) return fail('Aún no cumples los objetivos de esta misión.', 'quests');
      delete char.activeQuests[msg.questId];
      char.completedQuests[msg.questId] = true;

      const r = q.rewards || {};
      const lvlInfo = r.xp ? applyXpToChar(char, r.xp) : null;
      if (r.zen) char.zen += r.zen;
      if (r.honor) char.honor += r.honor;
      if (r.repId && r.rep && REPUTATIONS[r.repId]) {
        char.reputations[r.repId] = (char.reputations[r.repId] || 0) + r.rep;
      }
      if (r.jewels) {
        for (const [jk, qty] of Object.entries(r.jewels)) char.jewels[jk] = (char.jewels[jk] || 0) + qty;
      }
      if (r.item) {
        const rewardItem = r.item.slot === 'wings'
          ? createWingsItem(r.item.tier || 1, char.classId)
          : generateItem({ level: Math.max(char.level, (q.reqLv || 1) + 2), classId: char.classId, slot: r.item.slot, rarity: r.item.rarity, plus: r.item.plus || 0, bind: 'BoP' });
        rewardItem.uid = 'srv_' + makeItemUid();
        addItemToCharBag(char, rewardItem);
      }
      advanceVaultProgress(char, 'events', 1);
      return ok(`¡Misión Completada: ${q.title}! (+${r.xp || 0} XP, +${r.zen || 0} Zen)`, {
        topic: 'quests',
        sound: lvlInfo?.leveledUp ? 'levelup' : 'quest',
        banner: { title: '¡Misión Completada!', sub: `${q.title} (+${r.xp || 0} XP, +${r.zen || 0} Zen)`, color: '#4ade80' }
      });
    }

    case 'npc_talk': {
      if (!msg.npcId) return fail('NPC inválido.');
      char.talkedNpcs[msg.npcId] = true;
      const ready = advanceQuestType(char, 'talk_npc', (q) => (q.objective.targetNpc === msg.npcId ? q.objective.count : 0));
      return ok(ready.length ? `¡Misión lista para entregar: ${ready[0].title}!` : '', {
        silent: !ready.length,
        sound: ready.length ? 'quest' : null,
        banner: ready.length ? { title: '¡Misión Lista para Entregar!', sub: ready[0].title, color: '#fde047' } : null
      });
    }

    case 'discover_stone': {
      const st = LORE_STONES.find(x => x.id === msg.stoneId);
      if (!st) return fail('Piedra de Lore inválida.');
      if (st.zoneId !== session.zoneId || Math.hypot(st.x - session.x, st.z - session.z) > 28) {
        return fail('Acércate a la Piedra de Lore para leerla.');
      }
      const firstTime = !char.discoveredStones[st.id];
      if (!firstTime) return ok('', { silent: true });

      char.discoveredStones[st.id] = Date.now();
      if (LORE_ENTRIES[st.loreId]) char.discoveredLore[st.loreId] = Date.now();
      if (st.xp) applyXpToChar(char, st.xp);
      if (st.zen) char.zen += st.zen;
      if (st.repId && st.rep && REPUTATIONS[st.repId]) {
        char.reputations[st.repId] = (char.reputations[st.repId] || 0) + st.rep;
      }
      const stoneCount = Object.keys(char.discoveredStones).length;
      advanceQuestType(char, 'discover_lore', () => stoneCount);
      return ok(`📜 Descubriste [${st.label}]: +${st.xp || 0} XP, +${st.zen || 0} Zen y capítulo desbloqueado en el Códice [J].`, {
        topic: 'lore',
        sound: 'quest',
        banner: { title: '¡Piedra de Lore Descubierta!', sub: `${st.label} (+${st.xp || 0} XP, +${st.zen || 0} Zen)`, color: '#f6d784' }
      });
    }

    case 'tutorial_step': {
      if (char.tutorial.done) return ok('', { silent: true });
      const expected = TUTORIAL_STEP_IDS[char.tutorial.step];
      if (!expected || expected !== msg.eventId) return ok('', { silent: true });
      char.tutorial.step++;
      if (char.tutorial.step >= TUTORIAL_STEP_IDS.length) {
        char.tutorial.done = true;
        char.zen += 600;
        char.hpPots += 5;
        char.mpPots += 5;
        char.jewels.bless = (char.jewels.bless || 0) + 1;
        return ok('✦ [Tutorial] ¡Completaste la guía de bienvenida! Recibiste +600 Zen, +1 Jewel of Bless y Pociones.', {
          sound: 'quest',
          banner: { title: '¡ENTRENAMIENTO COMPLETADO!', sub: '+600 Zen, +1 Jewel of Bless y +5 Pociones', color: '#4ade80' }
        });
      }
      return ok('', { silent: true, sound: 'quest' });
    }

    case 'tutorial_dismiss': {
      char.tutorial = { step: TUTORIAL_STEP_IDS.length, done: true };
      return ok('', { silent: true });
    }

    case 'equip_title': {
      if (!msg.title) {
        char.heroTitle = '';
        return ok('Título ocultado.', { topic: 'achievements', sound: 'click' });
      }
      const match = ACHIEVEMENTS.find(a => a.title === msg.title && char.achievements?.[a.id]);
      if (!match) return fail('Aún no has desbloqueado ese título.', 'achievements');
      char.heroTitle = match.title;
      return ok(`Título equipado: «${match.title}».`, { topic: 'achievements', sound: 'click' });
    }

    case 'helper_tick': {
      const now = Date.now();
      if (session.lastHelperTickAt && (now - session.lastHelperTickAt) < 40000) {
        return ok('', { silent: true });
      }
      session.lastHelperTickAt = now;
      const cost = HELPER_RATES.zenCostPerMin(char.level);
      if (char.zen < cost) {
        return {
          ok: false,
          action: 'helper_tick',
          stopHelper: true,
          msg: `Sin Zen suficiente (${cost.toLocaleString()} Zen/min) para mantener MU Helper. Desactivado automáticamente.`,
          character: char
        };
      }
      char.zen -= cost;
      return ok('', { silent: true, helperCost: cost });
    }

    case 'claim_vault': {
      const v = ensureVaultCurrent(char);
      if (v.claimed) return fail('Ya reclamaste tu recompensa de la Bóveda del Reino en este ciclo diario.', 'quests');
      const idx = Math.max(0, Math.min(2, Math.floor(Number(msg.slotIndex) || 0)));
      const opt = v.options.find(o => o && o.slotIndex === idx);
      if (!opt) return fail('Aún no has desbloqueado esa ranura de la Bóveda. Completa su objetivo primero.', 'quests');

      if ((opt.kind === 'item' || opt.kind === 'box') && char.inventory.length >= MAX_INVENTORY_SLOTS) {
        return fail('Tu mochila está llena (32/32). Libera un espacio antes de reclamar la Bóveda.', 'quests');
      }

      if (opt.zen) char.zen += opt.zen;
      if (opt.jewels) {
        for (const [jk, qty] of Object.entries(opt.jewels)) {
          char.jewels[jk] = (char.jewels[jk] || 0) + qty;
        }
      }
      if (opt.kind === 'item' && opt.item) {
        const grant = { ...opt.item, uid: 'srv_vclaim_' + makeItemUid() };
        addItemToCharBag(char, grant);
        if ((grant.plus || 0) > (char.records.maxPlus || 0)) char.records.maxPlus = grant.plus;
      } else if (opt.kind === 'box') {
        const box = createKundunBox(opt.boxTier || 2);
        box.uid = 'srv_vbox_' + makeItemUid();
        addItemToCharBag(char, box);
      }

      v.claimed = true;
      v.claimedSlot = idx;
      return ok(`🏛 ¡Bóveda del Reino reclamada: ${opt.title}!`, {
        topic: 'quests',
        sound: 'levelup',
        banner: { title: '🏛 ¡BÓVEDA DEL REINO!', sub: opt.title, color: '#facc15' }
      });
    }

    case 'phantom_buff': {
      const zDef = session.zoneId ? ZONES[session.zoneId] : null;
      if (zDef && !(zDef.npcs || []).some(n => n.role === 'phantom_buff')) {
        return fail('Habla con el Soldado Fantasma en Lorencia, Elbeland o Noria para recibir su bendición.', 'npc_dialog');
      }
      if ((char.level || 1) > 25) {
        return fail('La Bendición del Soldado Fantasma es solo para aventureros de Nivel 1 a 25. ¡Ya eres un héroe veterano!', 'npc_dialog');
      }
      const dur = 900; // 15 min
      session.phantomBuffUntil = Date.now() + dur * 1000;
      const buff = {
        id: 'phantom_bless',
        name: 'Bendición del Soldado Fantasma',
        dur,
        dmgMult: 1.14,
        armorMult: 1.18,
        dmgTakenMult: 0.92
      };
      return ok('✨ ¡Recibiste la Bendición del Soldado Fantasma (+14% Daño, +18% DEF, -8% Daño Recibido durante 15m)!', {
        topic: 'npc_dialog',
        sound: 'quest',
        buff,
        buffColor: '#67e8f9',
        banner: { title: '✨ BENDICIÓN DEL FANTASMA', sub: '+14% Daño • +18% DEF • 15 minutos', color: '#67e8f9' }
      });
    }

    default:
      return fail('Acción desconocida.');
  }
}
