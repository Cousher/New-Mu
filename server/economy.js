// Authoritative Server Economy & Progression Engine
// Owns ALL Zen, XP, Level, Master Level, Jewels, Inventory, Equipment, Chaos Machine, Shop, Quests, Lore Stones & Achievements.
import crypto from 'node:crypto';
import {
  RARITIES,
  JEWEL_INFO,
  ACHIEVEMENTS,
  SEED_SPHERES,
  SEED_SPHERE_KEYS,
  MATERIALS_INFO,
  rollOpenWorldDropClass,
  createKundunBox,
  createPetItem,
  createTrinketItem,
  mergeWardrobe,
  generateItem,
  getItemDisplayName,
  getEquipmentVisualSummary,
  makeItemUid,
  SET_TOKEN_GROUPS,
  BOSS_TOKEN_SLOTS,
  getTokenGroupForClass,
  createSetTokenItem,
  normalizeSkinId
} from '../src/data/items.js';
import {
  ZONES,
  QUESTS,
  REPUTATIONS,
  MYTHIC_RATING_MILESTONES,
  PREY_CONTRACTS,
  getActiveSeasonalEvent,
  getActiveLegacyReturnEvent,
  getLegacyReturnXpBonus,
  LEGACY_RETURN_COSMETIC,
  ABYSS_MAX_TIER,
  ABYSS_LOOT_MAX_PLUS,
  ABYSS_TIERS,
  COMPANION_ROLES
} from '../src/data/world.js';
import {
  MAX_HERO_LEVEL,
  MAX_MASTER_LEVEL,
  MAX_MYTHIC_LEVEL,
  MAX_MYTHIC_LOOT_LEVEL,
  VAULT_MAX_PLUS,
  LEGACY_KILLS_PER_RUN,
  MAX_INVENTORY_SLOTS,
  MAX_GREMORY_SLOTS,
  isTalentPointLevel,
  getActiveSeasonInfo,
  MAX_PRESTIGE_RESETS,
  RESET_BONUS_STAT_POINTS,
  createDefaultPrestige,
  getDailyCycleKey,
  createDefaultBossDailyLocks,
  RAID_FINAL_BOSS_IDS,
  getWeeklyCycleKey,
  createDefaultLegacyReturn,
  createDefaultAbyss,
  ABYSS_DAILY_REWARD_CAP,
  createDefaultAbyssDailyLocks,
  xpForLevel,
  masterXpForLevel,
  HELPER_RATES,
  VAULT_TRACKS,
  getVaultCycleKey,
  createDefaultVault,
  calcVaultDifficultyForTier,
  SEAL_TIERS,
  SEAL_ORDER,
  createDefaultSeals,
  calcCumulativeSealCap,
  refreshCatalystCharges,
  calcMythicRunScore,
  computeHeroStats,
  createDefaultReputations,
  createStarterLore
} from '../shared/rules.js';
import {
  normalizeDaily,
  accrueRestedXp,
  consumeRestedXp,
  advanceDailyContracts
} from '../shared/daily.js';
import { INVENTORYACTIONS_SET, handleInventoryActions } from './economy/inventoryActions.js';
import { SHOPANDCRAFTACTIONS_SET, handleShopAndCraftActions } from './economy/shopAndCraftActions.js';
import { PROGRESSIONACTIONS_SET, handleProgressionActions } from './economy/progressionActions.js';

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
  hydra_scale: 'hydra_scale',
  hydra_boss: 'hydra_scale',
  hell_maine_boss: 'hell_maine_heart',
  balgass_boss: 'balgass_emblem',
  kundun_boss: 'kundun_eye',
  phoenix_boss: 'phoenix_feather',
  erohim_boss: 'erohim_crown',
  medusa_boss: 'medusa_gaze',
  selupan_boss: 'selupan_seal',
  maya_nightmare: 'nightmare_core',
  maya_hand_boss: 'nightmare_core',
  cursed_santa: 'santa_gift',
  ig_gaion: 'gaion_seal',
  anubisath_boss: 'anubisath_eye',
  king_golem_boss: 'king_golem_heart'
};

// Differentiated hunting spot reward profiles (gives each sector a distinct farming role)
const SPOT_REWARD_PROFILES = {
  budge_dragon: { zenMult: 1.25, potBonus: 0.20, jewelBonus: 0,    boxBonus: 0,    gearBonus: 0 },
  bull_fighter: { zenMult: 1.25, potBonus: 0.18, jewelBonus: 0,    boxBonus: 0,    gearBonus: 0 },
  skeleton_war: { zenMult: 1.0,  potBonus: 0,    jewelBonus: 0.16, boxBonus: 0.04, gearBonus: 0 },
  lich_elite:   { zenMult: 1.05, potBonus: 0,    jewelBonus: 0.08, boxBonus: 0.14, gearBonus: 0.18 }
};

const TUTORIAL_STEP_IDS = ['move', 'npc', 'kill', 'bag', 'lore'];

function grantTitleToChar(char, title) {
  const clean = String(title || '').trim().slice(0, 28);
  if (!clean) return;
  if (!Array.isArray(char.unlockedTitles)) char.unlockedTitles = [];
  if (!char.unlockedTitles.includes(clean)) char.unlockedTitles.push(clean);
  if (!char.heroTitle) char.heroTitle = clean;
}

export function grantSealWithCap(char, tierKey, amount = 1, nowMs = Date.now()) {
  if (!SEAL_TIERS[tierKey] || amount <= 0) return { granted: 0, cap: 0, earned: 0, tierKey };
  ensureCharContainers(char);
  const cap = calcCumulativeSealCap(char.sealCap.startWeek, nowMs);
  const prevEarned = Math.max(0, Math.floor(Number(char.sealCap.earned[tierKey]) || 0));
  const rem = Math.max(0, cap - prevEarned);
  const req = Math.max(1, Math.floor(amount));
  const granted = Math.min(req, rem);
  if (granted > 0) {
    char.seals[tierKey] = (char.seals[tierKey] || 0) + granted;
    char.sealCap.earned[tierKey] = prevEarned + granted;
  }
  return { granted, capped: granted < req, cap, earned: char.sealCap.earned[tierKey], tierKey };
}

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
  if (!char.vault.tiers || typeof char.vault.tiers !== 'object') {
    char.vault.tiers = { hunt: [], boss: [], events: [] };
  }
  for (const tk of ['hunt', 'boss', 'events']) {
    if (!Array.isArray(char.vault.tiers[tk])) char.vault.tiers[tk] = [];
  }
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
  const diffLv = calcVaultDifficultyForTier(char.vault?.tiers?.[trackId], tier, char.level || 1);
  const lv = Math.max(4, Math.min(MAX_HERO_LEVEL, diffLv + 2));
  if (trackId === 'hunt') {
    const slots = ['weapon', 'armor', 'pants', 'helm', 'gloves', 'boots', 'ring', 'trinket'];
    const slot = slots[(char.level + tier) % slots.length];
    const rarity = (tier >= 3 && diffLv >= 44) ? 'legendary' : (tier >= 2 || diffLv >= 32) ? 'epic' : 'rare';
    const plus = Math.min(VAULT_MAX_PLUS, 3 + tier * 2 + (diffLv >= 50 ? 2 : diffLv >= 30 ? 1 : 0));
    const origin = diffLv >= 46 ? 'mythic' : diffLv >= 26 ? 'dungeon' : 'world';
    const item = generateItem({ level: lv, classId: char.classId, slot, rarity, plus, bind: 'BoP', origin });
    item.uid = 'srv_vault_' + makeItemUid();
    const zen = Math.round(tier * (500 + diffLv * 18));
    return {
      slotIndex: 0,
      trackId: 'hunt',
      tier,
      difficultyLv: diffLv,
      kind: 'item',
      title: getItemDisplayName(item),
      subtitle: `Equipo Semanal (Rango ${tier}/3 · Dif. Nv.${diffLv} · tope +${VAULT_MAX_PLUS}) + ${zen.toLocaleString()} Zen`,
      item,
      zen
    };
  }
  if (trackId === 'boss') {
    const highDiff = diffLv >= 45;
    const jewels = tier >= 3
      ? { bless: highDiff ? 5 : 4, soul: highDiff ? 4 : 3, chaos: 3, harmony: highDiff ? 3 : 2 }
      : tier === 2
        ? { bless: 3, soul: 2, chaos: 2, harmony: highDiff ? 2 : 1 }
        : { bless: 2, soul: 1, chaos: 1 };
    const sealTier = diffLv >= 50 ? 'raid' : diffLv >= 38 ? 'mythic' : 'dungeon';
    const sealBonus = { [sealTier]: tier + (highDiff ? 1 : 0) };
    const zen = Math.round((tier >= 3 ? 1600 : tier === 2 ? 950 : 450) + diffLv * 25);
    return {
      slotIndex: 1,
      trackId: 'boss',
      tier,
      difficultyLv: diffLv,
      kind: 'jewels',
      title: `Tesoro de Banda & Mítica+ (Rango ${tier}/3 · Dif. Nv.${diffLv})`,
      subtitle: Object.entries(jewels).map(([k, q]) => `${q}x ${JEWEL_INFO[k]?.short || k}`).join(' · ')
        + ` · +${sealBonus[sealTier]} ${SEAL_TIERS[sealTier].short} + ${zen.toLocaleString()} Zen`,
      jewels,
      seals: sealBonus,
      zen
    };
  }
  // events track
  const boxTier = Math.min(5, Math.max(tier + 1, diffLv >= 48 ? 5 : diffLv >= 34 ? 4 : diffLv >= 20 ? 3 : 2));
  const zen = Math.round((tier >= 3 ? 4000 : tier === 2 ? 2400 : 1200) + diffLv * 20);
  const jewels = tier >= 3 ? { harmony: 2, chaos: 1 } : tier === 2 ? { chaos: 1 } : {};
  return {
    slotIndex: 2,
    trackId: 'events',
    tier,
    difficultyLv: diffLv,
    kind: 'box',
    boxTier,
    title: `Box of Kundun +${boxTier} del Reino`,
    subtitle: `Recompensa Semanal de Eventos (Rango ${tier}/3 · Dif. Nv.${diffLv}) + ${zen.toLocaleString()} Zen${jewels.harmony ? ` + ${jewels.harmony}x Harmony` : ''}`,
    jewels,
    zen
  };
}

export function advanceVaultProgress(char, trackId, amount = 1, difficultyOrNow = null, nowMsArg = null) {
  if (!VAULT_TRACKS[trackId]) return false;
  // Backward-compatible signature: 4th arg may be difficultyLv (1..60) or legacy timestamp (>1e9)
  let difficultyLv = null;
  let nowMs = nowMsArg ?? Date.now();
  if (typeof difficultyOrNow === 'number' && difficultyOrNow > 1e9) {
    nowMs = difficultyOrNow;
  } else if (typeof difficultyOrNow === 'number' && difficultyOrNow > 0) {
    difficultyLv = Math.max(1, Math.min(MAX_HERO_LEVEL, Math.round(difficultyOrNow)));
  }
  const v = ensureVaultCurrent(char, nowMs);
  if (v.claimed) return false;
  const inc = Math.max(1, Math.floor(amount));
  v.progress[trackId] = (v.progress[trackId] || 0) + inc;
  const effDiff = difficultyLv || Math.max(1, Math.min(MAX_HERO_LEVEL, Math.round(char.level || 1)));
  const arr = v.tiers[trackId] || [];
  for (let i = 0; i < Math.min(inc, 6); i++) arr.push(effDiff);
  arr.sort((a, b) => b - a);
  if (arr.length > 24) arr.length = 24;
  v.tiers[trackId] = arr;

  const tier = getTrackUnlockedTier(trackId, v.progress[trackId]);
  if (tier <= 0) return false;
  const targetDiff = calcVaultDifficultyForTier(v.tiers[trackId], tier, effDiff);
  const existingIdx = v.options.findIndex(o => o && o.trackId === trackId);
  if (existingIdx >= 0 && v.options[existingIdx].tier >= tier && (v.options[existingIdx].difficultyLv || 0) >= targetDiff) {
    return false;
  }
  const opt = buildVaultOptionForTrack(char, trackId, tier);
  if (existingIdx >= 0) v.options[existingIdx] = opt;
  else v.options.push(opt);
  v.options.sort((a, b) => a.slotIndex - b.slotIndex);
  return true;
}

export function creditVaultProgress(session, trackId, amount = 1, db = null, difficultyLv = null) {
  const char = loadLiveChar(session, db);
  if (!char) return null;
  advanceVaultProgress(char, trackId, amount, difficultyLv);
  persistChar(session, char, db);
  return char;
}

function ensureCharContainers(char) {
  if (!char.muStats || typeof char.muStats !== 'object') char.muStats = { str: 0, agi: 0, vit: 0, ene: 0, cmd: 0 };
  if (!char.jewels || typeof char.jewels !== 'object') char.jewels = { bless: 0, soul: 0, chaos: 0, life: 0, harmony: 0 };
  const defSeals = createDefaultSeals();
  if (!char.seals || typeof char.seals !== 'object') char.seals = { ...defSeals.seals };
  for (const sk of SEAL_ORDER) {
    char.seals[sk] = Math.max(0, Math.floor(Number(char.seals[sk]) || 0));
  }
  if (!char.sealCap || typeof char.sealCap !== 'object') {
    char.sealCap = { startWeek: defSeals.sealCap.startWeek, earned: { ...defSeals.sealCap.earned } };
  }
  if (!Number.isFinite(Number(char.sealCap.startWeek))) char.sealCap.startWeek = defSeals.sealCap.startWeek;
  if (!char.sealCap.earned || typeof char.sealCap.earned !== 'object') char.sealCap.earned = { ...defSeals.sealCap.earned };
  for (const sk of SEAL_ORDER) {
    char.sealCap.earned[sk] = Math.max(0, Math.floor(Number(char.sealCap.earned[sk]) || 0));
  }
  if (!char.bossPity || typeof char.bossPity !== 'object') char.bossPity = {};
  if (!char.bossTokenPity || typeof char.bossTokenPity !== 'object') char.bossTokenPity = {};
  const curDayKey = getDailyCycleKey();
  if (!char.bossDailyLocks || typeof char.bossDailyLocks !== 'object' || char.bossDailyLocks.dayKey !== curDayKey) {
    char.bossDailyLocks = createDefaultBossDailyLocks();
  }
  if (!char.bossDailyLocks.killed || typeof char.bossDailyLocks.killed !== 'object') {
    char.bossDailyLocks.killed = {};
  }
  if (!char.prestige || typeof char.prestige !== 'object') {
    char.prestige = createDefaultPrestige();
  }
  char.prestige.resets = Math.max(0, Math.min(MAX_PRESTIGE_RESETS, Math.floor(Number(char.prestige.resets) || 0)));
  char.prestige.bonusStatPoints = Math.max(0, Math.min(MAX_PRESTIGE_RESETS * RESET_BONUS_STAT_POINTS, Math.floor(Number(char.prestige.bonusStatPoints) || (char.prestige.resets * RESET_BONUS_STAT_POINTS))));
  char.prestige.totalLifetimeLevels = Math.max(0, Math.floor(Number(char.prestige.totalLifetimeLevels) || 0));
  if (!char.seasonHistory || typeof char.seasonHistory !== 'object') char.seasonHistory = {};

  const curWk = getWeeklyCycleKey();
  if (!char.legacyReturn || typeof char.legacyReturn !== 'object') {
    char.legacyReturn = createDefaultLegacyReturn();
  }
  if (char.legacyReturn.weekKey !== curWk) {
    char.legacyReturn = {
      weekKey: curWk,
      kills: 0,
      runs: 0,
      weekCompleted: false,
      weeksCompleted: Math.max(0, Math.floor(Number(char.legacyReturn.weeksCompleted) || 0)),
      cosmeticClaimed: !!char.legacyReturn.cosmeticClaimed
    };
  }
  if (!char.abyss || typeof char.abyss !== 'object') {
    char.abyss = createDefaultAbyss();
  }
  char.abyss.unlockedTier = Math.max(1, Math.min(ABYSS_MAX_TIER, Math.floor(Number(char.abyss.unlockedTier) || 1)));
  char.abyss.bestTier = Math.max(0, Math.min(ABYSS_MAX_TIER, Math.floor(Number(char.abyss.bestTier) || 0)));
  char.abyss.clears = Math.max(0, Math.floor(Number(char.abyss.clears) || 0));
  if (!COMPANION_ROLES[char.abyss.companionRole]) char.abyss.companionRole = 'healer';
  if (!char.abyssDailyLocks || typeof char.abyssDailyLocks !== 'object' || char.abyssDailyLocks.dayKey !== curDayKey) {
    char.abyssDailyLocks = createDefaultAbyssDailyLocks();
  }
  if (!char.abyssDailyLocks.claimedTiers || typeof char.abyssDailyLocks.claimedTiers !== 'object') {
    char.abyssDailyLocks.claimedTiers = {};
  }
  char.abyssDailyLocks.totalClaims = Math.max(0, Math.floor(Number(char.abyssDailyLocks.totalClaims) || Object.keys(char.abyssDailyLocks.claimedTiers).length));

  if (!char.seedSpheres || typeof char.seedSpheres !== 'object') {
    char.seedSpheres = { fire: 0, lightning: 0, ice: 0, water: 0, wind: 0, earth: 0 };
  }
  for (const k of SEED_SPHERE_KEYS) {
    char.seedSpheres[k] = Math.max(0, Math.floor(Number(char.seedSpheres[k]) || 0));
  }
  if (!char.materials || typeof char.materials !== 'object') {
    char.materials = { ore: 0, crystal: 0, herb: 0, essence: 0 };
  }
  for (const k of Object.keys(MATERIALS_INFO)) {
    char.materials[k] = Math.max(0, Math.floor(Number(char.materials[k]) || 0));
  }
  if (!char.professions || typeof char.professions !== 'object') {
    char.professions = { mining: 1, herbalism: 1, alchemy: 1, jewelcraft: 1 };
  }
  for (const pk of ['mining', 'herbalism', 'alchemy', 'jewelcraft']) {
    char.professions[pk] = Math.max(1, Math.min(100, Math.floor(Number(char.professions[pk]) || 1)));
  }
  if (!char.transmog || typeof char.transmog !== 'object') {
    char.transmog = { hideHelm: false, helm: null, armor: null, pants: null, gloves: null, boots: null, weapon: null, offhand: null, wings: null };
  }
  if (typeof char.transmog.armor === 'string') char.transmog.armor = normalizeSkinId(char.transmog.armor);
  char.transmog.hideHelm = !!char.transmog.hideHelm;
  if (!Array.isArray(char.gremory)) char.gremory = [];
  if (char.gremory.length > MAX_GREMORY_SLOTS) char.gremory = char.gremory.slice(0, MAX_GREMORY_SLOTS);
  if (!char.keystone || typeof char.keystone !== 'object') {
    char.keystone = { level: 2, bestLevel: 0, scores: {}, rating: 0, portals: {}, claimedMilestones: {} };
  }
  char.keystone.level = Math.max(2, Math.min(MAX_MYTHIC_LEVEL, Math.floor(Number(char.keystone.level) || 2)));
  char.keystone.bestLevel = Math.max(0, Math.min(MAX_MYTHIC_LEVEL, Math.floor(Number(char.keystone.bestLevel) || 0)));
  if (!char.keystone.scores || typeof char.keystone.scores !== 'object') char.keystone.scores = {};
  if (!char.keystone.portals || typeof char.keystone.portals !== 'object') char.keystone.portals = {};
  if (!char.keystone.claimedMilestones || typeof char.keystone.claimedMilestones !== 'object') char.keystone.claimedMilestones = {};
  char.keystone.rating = Object.values(char.keystone.scores).reduce((a, b) => a + Math.max(0, Math.floor(Number(b) || 0)), 0);

  // Automatic 12-week Season Rollover (resets Mythic+ scores & Seals for new season, preserves gear/titles/wardrobe/resets)
  const activeSeason = getActiveSeasonInfo();
  if (!char.seasonKey) {
    char.seasonKey = activeSeason.seasonKey;
  } else if (char.seasonKey !== activeSeason.seasonKey) {
    if ((char.keystone.rating || 0) > 0 || (char.keystone.bestLevel || 0) > 0) {
      char.seasonHistory[char.seasonKey] = {
        rating: char.keystone.rating || 0,
        bestLevel: char.keystone.bestLevel || 0,
        archivedAt: Date.now()
      };
    }
    char.seasonKey = activeSeason.seasonKey;
    char.keystone.level = 2;
    char.keystone.bestLevel = 0;
    char.keystone.scores = {};
    char.keystone.rating = 0;
    char.keystone.claimedMilestones = {};
    const freshSeals = createDefaultSeals();
    char.seals = freshSeals.seals;
    char.sealCap = freshSeals.sealCap;
  }

  char.heroicPath = typeof char.heroicPath === 'string' && char.heroicPath ? char.heroicPath : null;
  char.apexPoints = Math.max(0, Math.min(4, Math.floor(Number(char.apexPoints) || 0)));
  char.apexSpentTalent = Math.max(0, Math.floor(Number(char.apexSpentTalent) || 0));
  char.apexSpentMaster = Math.max(0, Math.floor(Number(char.apexSpentMaster) || 0));
  char.catalyst = refreshCatalystCharges(char.catalyst);
  char.prey = char.prey && typeof char.prey === 'object' ? char.prey : null;
  if (!Array.isArray(char.unlockedTitles)) char.unlockedTitles = [];
  char.traderCoins = Math.max(0, Math.floor(Number(char.traderCoins ?? 50) || 0));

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
  if (!char.nodeCooldowns || typeof char.nodeCooldowns !== 'object') char.nodeCooldowns = {};
  if (!char.achievements || typeof char.achievements !== 'object') char.achievements = {};
  if (!char.records || typeof char.records !== 'object') {
    char.records = { kills: 0, bossKills: 0, goldenKills: 0, combos: 0, interrupts: 0, boxesOpened: 0, maxPlus: 3, dpsPeak: 0, bossIds: {} };
  }
  if (!char.records.bossIds || typeof char.records.bossIds !== 'object') char.records.bossIds = {};
  if (!char.tutorial || typeof char.tutorial !== 'object') char.tutorial = { step: 0, done: false };
  ensureVaultCurrent(char);
  char.daily = normalizeDaily(char.daily, { level: char.level, seedKey: char.charId || char.playerName || '' });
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
  session.vis = getEquipmentVisualSummary(char.equipment, char.classId || session.classId || 'dk', char.transmog);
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

export function addItemToCharBag(char, itm, overflowSource = null) {
  if (!itm) return false;
  const used = new Set([
    ...Object.values(char.equipment || {}).filter(Boolean).map(i => i.uid),
    ...(char.inventory || []).filter(Boolean).map(i => i.uid),
    ...(char.gremory || []).filter(Boolean).map(g => g.item?.uid)
  ]);
  const copy = { ...itm };
  if (!copy.uid || used.has(copy.uid)) copy.uid = 'srv_' + makeItemUid();
  if ((char.inventory || []).length < MAX_INVENTORY_SLOTS) {
    char.inventory.push(copy);
    return 'bag';
  }
  if (overflowSource) {
    if (!Array.isArray(char.gremory)) char.gremory = [];
    if (char.gremory.length < MAX_GREMORY_SLOTS) {
      char.gremory.push({
        id: 'grem_' + makeItemUid(),
        item: copy,
        source: String(overflowSource).slice(0, 48),
        at: Date.now()
      });
      return 'gremory';
    }
  }
  return false;
}

export function grantEventReward(session, spec = {}, db = null) {
  const char = loadLiveChar(session, db);
  if (!char) return null;
  const source = spec.source || 'Evento del Reino';
  if (spec.xp) {
    const mentorBonus = session.accountKey && db ? db.getWarbandMentorInfo(session.accountKey).xpBonus : 0;
    const seasonalBonus = getActiveSeasonalEvent()?.xpBonus || 0;
    applyXpToChar(char, Math.round(spec.xp * (1 + mentorBonus + seasonalBonus)));
  }
  if (spec.zen) char.zen += Math.max(0, Math.round(spec.zen));
  if (spec.honor) char.honor += Math.max(0, Math.round(spec.honor));
  if (spec.traderCoins) char.traderCoins = (char.traderCoins || 0) + Math.max(0, Math.round(spec.traderCoins));
  if (spec.title) grantTitleToChar(char, spec.title);
  if (spec.repId && spec.rep && REPUTATIONS[spec.repId]) {
    char.reputations[spec.repId] = (char.reputations[spec.repId] || 0) + spec.rep;
  }
  if (spec.jewels) {
    for (const [jk, qty] of Object.entries(spec.jewels)) {
      if (qty > 0) char.jewels[jk] = (char.jewels[jk] || 0) + qty;
    }
  }
  if (spec.seedSpheres) {
    for (const [el, qty] of Object.entries(spec.seedSpheres)) {
      if (SEED_SPHERES[el] && qty > 0) char.seedSpheres[el] = (char.seedSpheres[el] || 0) + qty;
    }
  }
  const destinations = [];
  if (Array.isArray(spec.items)) {
    for (const itm of spec.items) {
      if (!itm) continue;
      const dest = addItemToCharBag(char, itm, source);
      if (dest) destinations.push({ item: itm, dest });
      if ((itm.plus || 0) > (char.records.maxPlus || 0)) char.records.maxPlus = itm.plus;
    }
  }
  if (spec.vaultTrack) {
    const vDiff = spec.vaultDifficultyLv || (spec.mythicClearedLevel
      ? Math.min(MAX_HERO_LEVEL, 40 + Math.min(MAX_MYTHIC_LOOT_LEVEL, spec.mythicClearedLevel) * 2)
      : Math.max(10, char.level || 1));
    advanceVaultProgress(char, spec.vaultTrack, spec.vaultAmount || 1, vDiff);
  }
  if (spec.seals && typeof spec.seals === 'object') {
    for (const [st, qty] of Object.entries(spec.seals)) {
      if (qty > 0) grantSealWithCap(char, st, qty);
    }
  }
  const milestonesUnlocked = [];
  let portalUnlocked = false;
  if (spec.mythicClearedLevel) {
    const cleared = Math.max(2, Math.min(MAX_MYTHIC_LEVEL, Math.floor(spec.mythicClearedLevel)));
    if (cleared > (char.keystone.bestLevel || 0)) char.keystone.bestLevel = cleared;
    if (spec.timed && char.keystone.level <= cleared && char.keystone.level < MAX_MYTHIC_LEVEL) {
      char.keystone.level = Math.min(MAX_MYTHIC_LEVEL, cleared + 1);
    }
    const zKey = spec.mythicZoneId || session.zoneId || 'bloodcastle';
    const runScore = calcMythicRunScore(cleared, !!spec.timed, spec.remainSec || 0);
    if (runScore > (char.keystone.scores[zKey] || 0)) {
      char.keystone.scores[zKey] = runScore;
    }
    char.keystone.rating = Object.values(char.keystone.scores).reduce((a, b) => a + Math.max(0, Math.floor(Number(b) || 0)), 0);
    if (spec.timed && cleared >= 10 && !char.keystone.portals[zKey]) {
      char.keystone.portals[zKey] = true;
      portalUnlocked = true;
    }
    for (const ms of MYTHIC_RATING_MILESTONES) {
      if (char.keystone.rating >= ms.rating && !char.keystone.claimedMilestones[ms.id]) {
        char.keystone.claimedMilestones[ms.id] = Date.now();
        if (ms.title) grantTitleToChar(char, ms.title);
        if (ms.rewardZen) char.zen += Math.max(0, Math.round(ms.rewardZen));
        if (ms.rewardCoins) char.traderCoins = (char.traderCoins || 0) + Math.max(0, Math.round(ms.rewardCoins));
        if (ms.rewardJewels) {
          for (const [jk, qty] of Object.entries(ms.rewardJewels)) {
            if (qty > 0) char.jewels[jk] = (char.jewels[jk] || 0) + qty;
          }
        }
        if (ms.rewardSeals) {
          for (const [sk, qty] of Object.entries(ms.rewardSeals)) {
            if (SEAL_TIERS[sk] && qty > 0) grantSealWithCap(char, sk, qty);
          }
        }
        if (ms.bonusCatalyst) {
          char.catalyst = refreshCatalystCharges(char.catalyst);
          char.catalyst.charges = Math.min(5, (char.catalyst.charges || 0) + ms.bonusCatalyst);
        }
        if (ms.wardrobe && session.accountKey && db?.unlockAccountWardrobe) {
          db.unlockAccountWardrobe(session.accountKey, ms.wardrobe);
        }
        milestonesUnlocked.push(ms);
      }
    }
  }
  checkAchievementsServer(char);
  persistChar(session, char, db);
  const wardrobe = session.accountKey && db?.getAccountWardrobe ? db.getAccountWardrobe(session.accountKey) : null;
  return { character: char, destinations, milestonesUnlocked, portalUnlocked, ...(wardrobe ? { wardrobe } : {}) };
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
      if (isTalentPointLevel(char.level)) {
        const spentTal = Object.values(char.talents || {}).reduce((a, b) => a + Math.max(0, Number(b) || 0), 0);
        const totalTal = spentTal + (char.talentPoints || 0) + (char.apexSpentTalent || 0);
        if (totalTal < 31) char.talentPoints = (char.talentPoints || 0) + 1;
      }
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
 * Applies differentiated hunting spot profiles, MU Helper AFK balance, Crywolf Realm Blessing,
 * Difficulty-Scaled Weekly Vault, Safe Seals (catch-up cap), and Boss Bad Luck Protection!
 */
export function applyServerMobReward(session, mob, zoneDef, partyBonus, db, rng = Math.random, opts = {}) {
  const char = loadLiveChar(session, db);
  if (!char) return null;

  const helperActive = !!opts.helperActive;
  const crywolfBlessing = !!opts.crywolfBlessing;
  const spot = SPOT_REWARD_PROFILES[mob.tplId] || { zenMult: 1, potBonus: 0, jewelBonus: 0, boxBonus: 0, gearBonus: 0 };
  const derived = computeHeroStats(char);
  const mentorInfo = session.accountKey && db ? db.getWarbandMentorInfo(session.accountKey) : { count: 0, xpBonus: 0 };
  const seasonal = getActiveSeasonalEvent();
  const seasonalXpBonus = opts.seasonalActive ? (seasonal?.xpBonus || 0) : 0;
  const legacyEv = getActiveLegacyReturnEvent();
  const isLegacyZone = !!(zoneDef?.id && zoneDef.id === legacyEv.zoneId);
  const legacyScaledLv = isLegacyZone && char.level > (mob.level || 1) + 4 ? char.level : (mob.level || 1);
  const effMobXp = legacyScaledLv > (mob.level || 1)
    ? Math.max(mob.xp, Math.round((48 + legacyScaledLv * 19) * (mob.rank === 'boss' ? 8 : mob.rank === 'elite' ? 2.5 : 1)))
    : mob.xp;
  const effMobZen = legacyScaledLv > (mob.level || 1)
    ? Math.max(mob.zen, Math.round((40 + legacyScaledLv * 14) * (mob.rank === 'boss' ? 6 : mob.rank === 'elite' ? 2.2 : 1)))
    : mob.zen;
  const streakXpBonus = Math.max(0, Math.min(0.20, Number(opts.streakXpBonus) || 0));
  const streakZenBonus = Math.max(0, Math.min(0.25, Number(opts.streakZenBonus) || 0));

  const bonus = 1 + (partyBonus || 0) + (derived.xpBonus || 0) + (mentorInfo.xpBonus || 0) + seasonalXpBonus + streakXpBonus;
  const baseXpGain = Math.max(1, Math.round(effMobXp * bonus * (helperActive ? HELPER_RATES.xpMult : 1)));
  // Fase 6: XP Descansada doubles ACTIVE hunting XP until the pool is spent (never for MU Helper AFK)
  const restedBonus = mob.pvp ? 0 : consumeRestedXp(char.daily, baseXpGain, { helper: helperActive });
  const xpGain = baseXpGain + restedBonus;
  const zenGain = Math.max(1, Math.round(effMobZen * (1 + (char.masterTalents?.m_zen || 0) * 0.12 + (derived.zenBonus || 0) + streakZenBonus) * spot.zenMult * (helperActive ? HELPER_RATES.zenMult : 1)));

  const lvlInfo = applyXpToChar(char, xpGain);
  // Punto 9: Semana de Regreso ("Ecos del Pasado") — cada completado +5% XP (1..3), 4to = +30% XP fijo + constancia 4 semanas = cosmético
  let legacyUpdate = null;
  if (isLegacyZone && !helperActive) {
    const lr = char.legacyReturn;
    const prevRuns = lr.runs || 0;
    const credit = mob.rank === 'boss' ? LEGACY_KILLS_PER_RUN : 1;
    lr.kills = (lr.kills || 0) + credit;
    while (lr.kills >= LEGACY_KILLS_PER_RUN && lr.runs < 4) {
      lr.kills -= LEGACY_KILLS_PER_RUN;
      lr.runs += 1;
    }
    if (lr.runs > prevRuns) {
      let cosmeticUnlocked = false;
      if (lr.runs >= 4 && !lr.weekCompleted) {
        lr.weekCompleted = true;
        lr.weeksCompleted = (lr.weeksCompleted || 0) + 1;
        char.traderCoins = (char.traderCoins || 0) + 25;
        advanceVaultProgress(char, 'events', 1, Math.min(MAX_HERO_LEVEL, Math.max(15, char.level)));
        if (lr.weeksCompleted >= LEGACY_RETURN_COSMETIC.weeksRequired && !lr.cosmeticClaimed) {
          lr.cosmeticClaimed = true;
          cosmeticUnlocked = true;
          grantTitleToChar(char, LEGACY_RETURN_COSMETIC.title);
          if (session.accountKey && db?.getAccountWardrobe && db?.saveAccountWardrobe) {
            const prevW = db.getAccountWardrobe(session.accountKey);
            db.saveAccountWardrobe(session.accountKey, mergeWardrobe(prevW, LEGACY_RETURN_COSMETIC.wardrobe));
          }
        }
      }
      legacyUpdate = {
        eventName: legacyEv.name,
        runs: lr.runs,
        xpPct: Math.round(getLegacyReturnXpBonus(lr.runs) * 100),
        weeksCompleted: lr.weeksCompleted || 0,
        cosmeticUnlocked
      };
    }
  }
  // Fase 6: Contratos Diarios del Reino (authoritative progress)
  const dailyCompleted = advanceDailyContracts(char.daily, {
    type: 'kill',
    tplId: mob.tplId,
    rank: mob.rank,
    golden: !!mob.golden,
    zoneId: zoneDef?.id,
    streak: Math.floor(Number(opts.killStreak) || 0),
    helper: helperActive
  }).map(c => ({ id: c.id, label: c.label }));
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

  // Determine content origin tier for item drops & Safe Seals
  const dropOrigin = (mob.mythicLevel || 0) >= 2
    ? 'mythic'
    : (zoneDef?.type === 'raid' || (mob.rank === 'boss' && (mob.level || 1) >= 44))
      ? 'raid'
      : (zoneDef?.type === 'dungeon' || mob.rank === 'boss' || mob.golden)
        ? 'dungeon'
        : 'world';

  // Híbrido MU+WoW: Botín personal completo por jefe 1 vez/día (ciclo UTC). Kills extra el mismo día siguen dando XP, Zen, Misiones y Reputación.
  const isLockableBoss = mob.rank === 'boss' && !mob.golden && !mob.isPreyStalker && !mob.isSeasonalBoss && !mob.abyssOwnerId;
  let bossLockedToday = false;
  let bossLockoutInfo = null;
  if (isLockableBoss && mob.tplId) {
    if (char.bossDailyLocks.killed[mob.tplId]) {
      bossLockedToday = true;
      bossLockoutInfo = { locked: true, bossId: mob.tplId, bossName: mob.name, dayKey: char.bossDailyLocks.dayKey };
    } else {
      char.bossDailyLocks.killed[mob.tplId] = Date.now();
      bossLockoutInfo = { locked: false, bossId: mob.tplId, bossName: mob.name, dayKey: char.bossDailyLocks.dayKey };
    }
  }

  // Active play advances Weekly Difficulty-Scaled Bóveda del Reino & awards Seals (MU Helper AFK does not!)
  let vaultUnlocked = false;
  let sealGrant = null;
  const mobDiffLv = mob.mythicLevel >= 2
    ? Math.min(MAX_HERO_LEVEL, 40 + Math.min(MAX_MYTHIC_LOOT_LEVEL, mob.mythicLevel) * 2)
    : Math.max(1, Math.min(MAX_HERO_LEVEL, Math.round(mob.level || char.level || 1)));
  if (!helperActive) {
    if (advanceVaultProgress(char, 'hunt', 1, mobDiffLv)) vaultUnlocked = true;
    if ((mob.rank === 'boss' && !bossLockedToday) || mob.rank === 'elite' || mob.golden) {
      if (advanceVaultProgress(char, 'boss', 1, mobDiffLv)) vaultUnlocked = true;
    }
    if (mob.golden || mob.isSeasonalBoss) {
      if (advanceVaultProgress(char, 'events', 1, mobDiffLv)) vaultUnlocked = true;
    }
    if (!bossLockedToday) {
      const sealRollChance = mob.rank === 'boss' ? 1.0 : (mob.rank === 'elite' || mob.golden) ? 0.45 : 0.10;
      if (rng() < sealRollChance) {
        const sg = grantSealWithCap(char, dropOrigin, 1);
        if (sg.granted > 0) sealGrant = sg;
      }
    }
  }

  // Seasonal Boss festive rewards (Cupones del Viajero + Título Estacional)
  if (mob.tplId === 'winter_grinch' || mob.isSeasonalBoss) {
    char.traderCoins = (char.traderCoins || 0) + (seasonal?.traderCoins || 35);
    if (seasonal?.title) grantTitleToChar(char, seasonal.title);
  }

  // Contratos de Presa (Prey) — Rastro 1..4 -> Emboscada Élite -> Recompensa dirigida
  let triggerPreyAmbush = null;
  let preyCompleted = null;
  if (char.prey?.active) {
    const isStalkerKill = mob.isPreyStalker || mob.tplId?.startsWith('prey_stalker_');
    if (isStalkerKill && (!mob.preyOwnerId || mob.preyOwnerId === session.id || mob.preyTier === char.prey.tier)) {
      const pDef = PREY_CONTRACTS.find(c => c.id === char.prey.contractId) || PREY_CONTRACTS[0];
      const preyOrigin = pDef.tier === 'nightmare' ? 'mythic' : 'dungeon';
      const preyDiffLv = Math.min(MAX_HERO_LEVEL, Math.max(char.level + 3, (pDef.reqLv || 8) + 6));
      const pGear = generateItem({
        level: preyDiffLv,
        classId: char.classId,
        rarity: pDef.tier === 'nightmare' ? 'legendary' : 'epic',
        plus: pDef.tier === 'nightmare' ? 8 : 6,
        bind: 'BoP',
        origin: preyOrigin,
        rng
      });
      pGear.uid = 'srv_prey_' + makeItemUid();
      const dest = addItemToCharBag(char, pGear, pDef.name);
      const bonusZen = Math.round(1200 * (pDef.rewardMult || 1));
      const coins = pDef.traderCoins || 25;
      char.zen += bonusZen;
      char.traderCoins = (char.traderCoins || 0) + coins;
      if (pDef.tier === 'nightmare') char.jewels.chaos = (char.jewels.chaos || 0) + 1;
      else char.jewels.bless = (char.jewels.bless || 0) + 1;
      if (pDef.tier !== 'normal') char.jewels.harmony = (char.jewels.harmony || 0) + 1;
      grantSealWithCap(char, preyOrigin, 1);
      advanceVaultProgress(char, 'boss', 1, preyDiffLv);
      advanceVaultProgress(char, 'events', 1, preyDiffLv);
      grantTitleToChar(char, 'Cazador de Presas');
      preyCompleted = {
        contractName: pDef.name,
        itemName: getItemDisplayName(pGear),
        dest,
        bonusZen,
        traderCoins: coins
      };
      char.prey = null;
    } else if (!helperActive && !char.prey.ambushed && zoneDef?.id === char.prey.zoneId && !isStalkerKill) {
      char.prey.progress = Math.min(char.prey.goal || 4, (char.prey.progress || 0) + 1);
      if (char.prey.progress >= (char.prey.goal || 4)) {
        char.prey.ambushed = true;
        triggerPreyAmbush = { ...char.prey };
      }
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
  let bossPityInfo = null;
  let tokenDropInfo = null;
  const scatterPos = () => {
    const a = rng() * Math.PI * 2;
    const r = 1.2 + rng() * 2.0;
    return [+(mob.x + Math.cos(a) * r).toFixed(2), +(mob.z + Math.sin(a) * r).toFixed(2)];
  };
  const makeDropUid = () => 'sdrop_' + Date.now().toString(36) + '_' + crypto.randomBytes(3).toString('hex');

  if (!bossLockedToday) {
    // 1. Box of Kundun drop (Box +5 ONLY from Raid Final Bosses & Weekly Vault!)
    const baseBoxChance = (mob.rank === 'boss' || mob.golden) ? 1.0 : Math.min(0.85, (mob.rank === 'elite' ? 0.28 : mob.pvp ? 0.22 : 0.05) + spot.boxBonus);
    const boxChance = (mob.rank === 'boss' || mob.golden) ? baseBoxChance : baseBoxChance * (helperActive ? HELPER_RATES.boxChanceMult : 1);
    if (rng() < boxChance) {
      const isRaidFinalBoss = RAID_FINAL_BOSS_IDS.has(mob.tplId);
      const boxTier = mob.golden
        ? Math.min(4, mob.boxTier || 1)
        : mob.rank === 'boss'
          ? (isRaidFinalBoss ? 5 : mob.level >= 44 ? 4 : mob.level >= 28 ? 3 : 2)
          : (mob.level >= 38 ? 3 : mob.level >= 18 ? 2 : 1);
      const box = createKundunBox(boxTier);
      box.uid = 'srv_' + makeItemUid();
      const uid = makeDropUid();
      const [dx, dz] = scatterPos();
      const drop = { uid, id: uid, kind: 'box', item: box, label: box.name, color: '#facc15', x: dx, z: dz, age: 0, life: 60 };
      session.pendingDrops.set(uid, { ...drop, zoneId: zoneDef.id, createdAt: now });
      drops.push(drop);
    }

    // 2. Hybrid Smart Loot + Open-World BoE Drop + Boss Bad Luck Protection (char.bossPity)
    const isSmartLoot = mob.rank === 'boss' || mob.rank === 'elite' || !!mob.golden;
    const bossTrinketId = mob.rank === 'boss' ? BOSS_TRINKET_DROPS[mob.tplId] : null;
    let bossTrinketRolled = false;

    if (bossTrinketId) {
      const prevMisses = Math.max(0, Math.floor(Number(char.bossPity[mob.tplId]) || 0));
      const effChance = Math.min(1.0, 0.38 + prevMisses * 0.10);
      if (rng() < effChance) {
        bossTrinketRolled = true;
        char.bossPity[mob.tplId] = 0;
        bossPityInfo = { bossId: mob.tplId, dropped: true, hadMisses: prevMisses, pityTriggered: prevMisses >= 2 };
        const trinket = createTrinketItem(bossTrinketId, { bind: 'BoP', plus: 5, rng });
        trinket.origin = dropOrigin;
        trinket.uid = 'srv_' + makeItemUid();
        const uid = makeDropUid();
        const [dx, dz] = scatterPos();
        const drop = {
          uid, id: uid, kind: 'item', item: trinket,
          label: getItemDisplayName(trinket), color: RARITIES[trinket.rarity]?.color || '#ff8c1a',
          x: dx, z: dz, age: 0, life: 60
        };
        session.pendingDrops.set(uid, { ...drop, zoneId: zoneDef.id, createdAt: now });
        drops.push(drop);
      } else {
        char.bossPity[mob.tplId] = prevMisses + 1;
        bossPityInfo = {
          bossId: mob.tplId,
          dropped: false,
          misses: prevMisses + 1,
          nextChancePct: Math.min(100, Math.round((0.38 + (prevMisses + 1) * 0.10) * 100))
        };
      }
    }

    // Punto 5: Fichas de Set compartidas por Grupo de Clases (Vanguardia / Arcana / Pacto) + reparto de ranuras por jefe + BLP
    const bossTokenSpec = mob.rank === 'boss' ? BOSS_TOKEN_SLOTS[mob.tplId] : null;
    if (bossTokenSpec) {
      const prevTokMiss = Math.max(0, Math.floor(Number(char.bossTokenPity[mob.tplId]) || 0));
      const tokChance = Math.min(1.0, 0.42 + prevTokMiss * 0.12);
      if (rng() < tokChance) {
        char.bossTokenPity[mob.tplId] = 0;
        const ownGrp = getTokenGroupForClass(char.classId);
        const allGrpKeys = Object.keys(SET_TOKEN_GROUPS);
        const chosenGrp = rng() < 0.65 ? ownGrp.id : allGrpKeys[Math.floor(rng() * allGrpKeys.length)];
        const token = createSetTokenItem({
          groupId: chosenGrp,
          slot: bossTokenSpec.slot,
          level: Math.max(mob.level || 40, legacyScaledLv),
          origin: dropOrigin === 'mythic' ? 'raid' : bossTokenSpec.origin,
          bossName: mob.name
        });
        token.uid = 'srv_tok_' + makeItemUid();
        const uid = makeDropUid();
        const [dx, dz] = scatterPos();
        const drop = {
          uid, id: uid, kind: 'box', item: token,
          label: token.name, color: SET_TOKEN_GROUPS[chosenGrp]?.color || '#facc15',
          x: dx, z: dz, age: 0, life: 60
        };
        session.pendingDrops.set(uid, { ...drop, zoneId: zoneDef.id, createdAt: now });
        drops.push(drop);
        tokenDropInfo = { dropped: true, name: token.name, group: chosenGrp, slot: bossTokenSpec.slot, pityTriggered: prevTokMiss >= 2 };
      } else {
        char.bossTokenPity[mob.tplId] = prevTokMiss + 1;
        tokenDropInfo = { dropped: false, misses: prevTokMiss + 1, nextChancePct: Math.min(100, Math.round((0.42 + (prevTokMiss + 1) * 0.12) * 100)) };
      }
    }

    const gearChance = Math.min(0.95, ((mob.rank === 'boss' || mob.golden) ? 0.85 : mob.rank === 'elite' ? 0.56 : 0.26) + spot.gearBonus);
    if (!bossTrinketRolled && rng() < gearChance) {
      let itm = null;
      if (isSmartLoot && rng() < 0.14) {
        itm = generateItem({ level: legacyScaledLv, classId: char.classId, slot: rng() < 0.65 ? 'trinket' : 'pet', bind: 'BoE', origin: dropOrigin, rng });
      } else if (!isSmartLoot && rng() < 0.11) {
        const specialSlot = rng() < 0.62 ? 'trinket' : 'pet';
        if (specialSlot === 'pet') {
          const starterPets = ['guardian_angel', 'imp', 'uniria', 'panda'];
          itm = createPetItem(starterPets[Math.floor(rng() * starterPets.length)], { bind: 'BoE' });
          itm.origin = dropOrigin;
        } else {
          itm = generateItem({ level: legacyScaledLv, classId: char.classId, slot: 'trinket', bind: 'BoE', origin: dropOrigin, rng });
        }
      } else {
        const forcedRar = mob.rank === 'boss'
          ? (rng() < 0.26 ? 'legendary' : 'epic')
          : mob.golden
            ? (rng() < 0.30 ? 'epic' : 'rare')
            : mob.rank === 'elite'
              ? (rng() < 0.26 ? 'epic' : 'rare')
              : undefined;
        const dropClassId = isSmartLoot ? char.classId : rollOpenWorldDropClass(char.classId, rng);
        const dropBind = !isSmartLoot && dropClassId !== char.classId ? 'BoE' : null;
        itm = generateItem({
          level: legacyScaledLv,
          classId: dropClassId,
          rarity: forcedRar,
          bind: dropBind,
          plus: mob.rank === 'boss' ? 7 : mob.golden ? 6 : mob.rank === 'elite' ? 4 : 0,
          origin: dropOrigin,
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

    // 3. MU Jewel drop (weighted: Jewel of Chaos ~5x rarer so +14/+15 is a real endgame achievement!)
    const jewelChance = ((mob.rank === 'boss' || mob.golden) ? 0.90 : mob.rank === 'elite' ? 0.52 : 0.20)
      + (char.masterTalents?.m_zen || 0) * 0.03
      + spot.jewelBonus
      + (crywolfBlessing ? 0.10 : 0);
    if (rng() < jewelChance) {
      const rj = rng();
      const jKey = (mob.rank === 'boss' || mob.golden)
        ? (rj < 0.34 ? 'bless' : rj < 0.68 ? 'soul' : rj < 0.88 ? 'harmony' : 'chaos')
        : (rj < 0.36 ? 'bless' : rj < 0.72 ? 'soul' : rj < 0.95 ? 'life' : 'chaos');
      const j = JEWEL_INFO[jKey];
      const uid = makeDropUid();
      const [dx, dz] = scatterPos();
      const drop = { uid, id: uid, kind: 'jewel', jewel: jKey, qty: 1, label: j.name, color: j.color, x: dx, z: dz, age: 0, life: 60 };
      session.pendingDrops.set(uid, { ...drop, zoneId: zoneDef.id, createdAt: now });
      drops.push(drop);
    }

    // 4. MU Season 6 Seed Sphere Drop (Bosses, Elites & Golden Invaders)
    const sphereChance = mob.rank === 'boss' ? 0.50 : mob.golden ? 0.30 : mob.rank === 'elite' ? 0.14 : 0;
    if (sphereChance > 0 && rng() < sphereChance) {
      const el = SEED_SPHERE_KEYS[Math.floor(rng() * SEED_SPHERE_KEYS.length)];
      const sp = SEED_SPHERES[el];
      const uid = makeDropUid();
      const [dx, dz] = scatterPos();
      const drop = { uid, id: uid, kind: 'seed_sphere', sphere: el, qty: 1, label: sp.name, color: sp.color, x: dx, z: dz, age: 0, life: 60 };
      session.pendingDrops.set(uid, { ...drop, zoneId: zoneDef.id, createdAt: now });
      drops.push(drop);
    }
  }

  const unlockedAch = checkAchievementsServer(char);
  persistChar(session, char, db);

  return {
    xpGain,
    zenGain,
    mentorBonus: mentorInfo.xpBonus,
    seasonalXpBonus,
    triggerPreyAmbush,
    preyCompleted,
    helperActive,
    vaultUnlocked,
    sealGrant,
    bossPityInfo,
    tokenDropInfo,
    bossLockoutInfo,
    legacyUpdate,
    restedBonus,
    dailyCompleted,
    lvlInfo,
    drops,
    unlockedAch,
    character: char
  };
}

/**
 * Updates the player's AI Companion role for Solo Abyss runs (Punto 11).
 */
export function setAbyssCompanionRole(session, role, db) {
  const char = loadLiveChar(session, db);
  if (!char) return null;
  if (!COMPANION_ROLES[role]) return char;
  char.abyss.companionRole = role;
  persistChar(session, char, db);
  return char;
}

/**
 * Grants authoritative Solo Abyss Tier 1..11 completion rewards (strict cap <= +9, dungeon origin, below Mythic+/Raid!).
 */
export function grantAbyssClearReward(session, tier, db, rng = Math.random) {
  const char = loadLiveChar(session, db);
  if (!char) return null;
  const safeTier = Math.max(1, Math.min(ABYSS_MAX_TIER, Math.floor(Number(tier) || 1)));
  const tDef = ABYSS_TIERS[safeTier - 1] || ABYSS_TIERS[0];

  char.abyss.clears = (char.abyss.clears || 0) + 1;
  if (safeTier > (char.abyss.bestTier || 0)) char.abyss.bestTier = safeTier;
  if (safeTier >= (char.abyss.unlockedTier || 1) && safeTier < ABYSS_MAX_TIER) {
    char.abyss.unlockedTier = Math.min(ABYSS_MAX_TIER, safeTier + 1);
  }

  const tierKey = String(safeTier);
  const alreadyClaimedTier = !!char.abyssDailyLocks.claimedTiers[tierKey];
  const dailyCapReached = (char.abyssDailyLocks.totalClaims || 0) >= ABYSS_DAILY_REWARD_CAP;
  if (alreadyClaimedTier || dailyCapReached) {
    if (safeTier >= 11) grantTitleToChar(char, 'Conquistador del Abismo');
    const unlockedAch = checkAchievementsServer(char);
    persistChar(session, char, db);
    return {
      tier: safeTier,
      tierName: tDef.name,
      dailyLocked: true,
      dailyReason: alreadyClaimedTier ? 'tier_claimed' : 'daily_cap',
      item: null,
      itemName: null,
      dest: null,
      zen: 0,
      traderCoins: 0,
      sealsGranted: 0,
      unlockedNextTier: char.abyss.unlockedTier,
      vaultUnlocked: false,
      unlockedAch,
      character: char
    };
  }

  char.abyssDailyLocks.claimedTiers[tierKey] = true;
  char.abyssDailyLocks.totalClaims = (char.abyssDailyLocks.totalClaims || 0) + 1;

  const gearSlots = ['weapon', 'offhand', 'helm', 'armor', 'pants', 'gloves', 'boots', 'ring'];
  const pickedSlot = gearSlots[Math.floor(rng() * gearSlots.length)];
  const cappedPlus = Math.min(ABYSS_LOOT_MAX_PLUS, tDef.maxPlus);
  const rarity = safeTier >= 9 ? 'epic' : safeTier >= 4 ? (rng() < 0.55 ? 'epic' : 'rare') : 'rare';
  const item = generateItem({
    level: Math.min(MAX_HERO_LEVEL, Math.max(char.level, tDef.reqLv + 2)),
    classId: char.classId,
    slot: pickedSlot,
    rarity,
    plus: cappedPlus,
    bind: 'BoP',
    origin: 'dungeon',
    rng
  });
  item.uid = 'srv_abyss_' + makeItemUid();
  const dest = addItemToCharBag(char, item, tDef.name);

  char.zen += tDef.zenReward;
  char.traderCoins = (char.traderCoins || 0) + tDef.traderCoins;
  const sealRes = grantSealWithCap(char, 'dungeon', tDef.dungeonSeals);
  const vaultUnlocked = advanceVaultProgress(char, 'boss', 1, tDef.vaultDiffLv);
  if (safeTier >= 11) grantTitleToChar(char, 'Conquistador del Abismo');
  const unlockedAch = checkAchievementsServer(char);
  persistChar(session, char, db);

  return {
    tier: safeTier,
    tierName: tDef.name,
    dailyLocked: false,
    item,
    itemName: getItemDisplayName(item),
    dest,
    zen: tDef.zenReward,
    traderCoins: tDef.traderCoins,
    sealsGranted: sealRes.granted,
    unlockedNextTier: char.abyss.unlockedTier,
    vaultUnlocked,
    unlockedAch,
    character: char
  };
}

/**
 * Applies a shared/daily.js reward spec to the authoritative character.
 */
function applyDailyRewardSpec(char, spec = {}, source = 'Ritual Diario') {
  const parts = [];
  if (spec.zen) { char.zen += Math.round(spec.zen); parts.push(`${Math.round(spec.zen).toLocaleString('es')} Zen`); }
  if (spec.xp) { applyXpToChar(char, Math.round(spec.xp)); parts.push(`${Math.round(spec.xp).toLocaleString('es')} XP`); }
  if (spec.traderCoins) { char.traderCoins = (char.traderCoins || 0) + spec.traderCoins; parts.push(`${spec.traderCoins} Cupones`); }
  if (spec.pots) { char.hpPots += spec.pots; char.mpPots += spec.pots; parts.push(`${spec.pots} Pociones HP/MP`); }
  if (spec.jewels) {
    for (const [jk, qty] of Object.entries(spec.jewels)) {
      if (qty > 0) { char.jewels[jk] = (char.jewels[jk] || 0) + qty; parts.push(`${qty}× ${JEWEL_INFO[jk]?.name || jk}`); }
    }
  }
  let dest = null;
  if (spec.boxTier) {
    const box = createKundunBox(spec.boxTier);
    box.uid = 'srv_daily_' + makeItemUid();
    dest = addItemToCharBag(char, box, source);
    parts.push(`Caja Kundun +${spec.boxTier}${dest === 'gremory' ? ' (Buzón Gremory)' : ''}`);
  }
  return parts.join(' · ');
}

/**
 * Called once when a session enters the world: refreshes the daily board and accrues offline Rested XP.
 * Mutates `char` in place (caller persists).
 */
export function prepareDailyOnEnter(char, nowMs = Date.now()) {
  if (!char) return { restedGain: 0 };
  const lastSeen = Number(char.savedAt) || 0;
  char.daily = normalizeDaily(char.daily, { level: char.level, seedKey: char.charId || char.playerName || '', nowMs });
  const restedGain = accrueRestedXp(char.daily, char.level, lastSeen, nowMs);
  return { restedGain };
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
    addItemToCharBag(char, reward, 'Victoria Valle de Loren');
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
const POTION_COOLDOWN_MS = 1500;

export function executeEconomyAction(session, msg, db, rng = Math.random, ctx = {}) {
  const char = loadLiveChar(session, db);
  if (!char) return { ok: false, action: msg.action, msg: 'Personaje no inicializado.' };

  const fail = (reason, topic = '') => ({ ok: false, action: msg.action, msg: reason, topic, character: char });
  const ok = (text, extra = {}) => {
    const unlockedAch = checkAchievementsServer(char);
    persistChar(session, char, db);
    const wardrobe = session.accountKey && db ? db.getAccountWardrobe(session.accountKey) : null;
    return {
      ok: true,
      action: msg.action,
      msg: text,
      unlockedAch: unlockedAch.map(a => ({ id: a.id, name: a.name, title: a.title, rewardZen: a.rewardZen })),
      character: char,
      ...(wardrobe ? { wardrobe } : {}),
      ...extra
    };
  };

  const env = {
    session, msg, db, rng, ctx, char, fail, ok,
    helpers: {
      grantTitleToChar, grantSealWithCap, ensureVaultCurrent, advanceVaultProgress,
      addItemToCharBag, findOwnedItem, applyXpToChar, advanceQuestType,
      applyDailyRewardSpec, persistChar, executeEconomyAction, TUTORIAL_STEP_IDS,
      POTION_COOLDOWN_MS
    }
  };
  if (INVENTORYACTIONS_SET.has(msg.action)) return handleInventoryActions(env);
  if (SHOPANDCRAFTACTIONS_SET.has(msg.action)) return handleShopAndCraftActions(env);
  if (PROGRESSIONACTIONS_SET.has(msg.action)) return handleProgressionActions(env);
  return fail('Acción desconocida.');
}
