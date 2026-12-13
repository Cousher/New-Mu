// Authoritative Server Economy & Progression Engine
// Owns ALL Zen, XP, Level, Master Level, Jewels, Inventory, Equipment, Chaos Machine, Shop, Quests, Lore Stones & Achievements.
import crypto from 'node:crypto';
import { CLASS_DATA, MASTER_TREE, HEROIC_PATHS, APEX_TALENTS } from '../src/data/classes.js';
import {
  SLOTS,
  RARITIES,
  JEWEL_INFO,
  CHAOS_RECIPES,
  SHOP_CATALOG,
  HONOR_SHOP_CATALOG,
  REP_REWARDS,
  ACHIEVEMENTS,
  SEED_SPHERES,
  SEED_SPHERE_KEYS,
  MATERIALS_INFO,
  PROFESSION_RECIPES,
  TRADING_POST_CATALOG,
  canClassEquipItem,
  canCatalyzeToAncient,
  catalyzeItemToAncient,
  formatAllowedClasses,
  rollOpenWorldDropClass,
  createKundunBox,
  createPetItem,
  createTrinketItem,
  createWingsItem,
  createDefaultWardrobe,
  extractWardrobeFromItems,
  mergeWardrobe,
  calcSocketBonus,
  generateItem,
  getItemDisplayName,
  getEquipmentVisualSummary,
  makeItemUid,
  rollHarmonyOption,
  rollPvp380Option,
  rollKundunBoxReward,
  SET_TOKEN_GROUPS,
  BOSS_TOKEN_SLOTS,
  getTokenGroupForClass,
  createSetTokenItem,
  redeemSetTokenItem
} from '../src/data/items.js';
import {
  ZONES,
  QUESTS,
  REPUTATIONS,
  RESOURCE_NODES,
  MOSS_CHESTS,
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
import { LORE_ENTRIES, LORE_STONES } from '../src/data/lore.js';
import {
  MAX_HERO_LEVEL,
  MAX_MASTER_LEVEL,
  MAX_PLUS_LEVEL,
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
  calcPrestigeResetZenCost,
  getPrestigeResetTitle,
  createDefaultPrestige,
  getDailyCycleKey,
  createDefaultBossDailyLocks,
  RAID_FINAL_BOSS_IDS,
  getWeeklyCycleKey,
  createDefaultLegacyReturn,
  createDefaultAbyss,
  xpForLevel,
  masterXpForLevel,
  calcUpgradeSuccessRate,
  calcChaosUpgradeCost,
  calcBoxFusionCost,
  HELPER_RATES,
  VAULT_TRACKS,
  getVaultCycleKey,
  createDefaultVault,
  calcVaultDifficultyForTier,
  SEAL_TIERS,
  SEAL_ORDER,
  SEAL_EXCHANGE_RATIO,
  createDefaultSeals,
  calcCumulativeSealCap,
  getSealUpgradeSpec,
  refreshCatalystCharges,
  calcMythicRunScore,
  computeHeroStats,
  createDefaultReputations,
  createStarterLore
} from '../shared/rules.js';
import { notifyDiscord } from './discord.js';
import {
  normalizeDaily,
  accrueRestedXp,
  consumeRestedXp,
  advanceDailyContracts,
  claimDailyLogin,
  claimDailyContract,
  claimDailyBonus
} from '../shared/daily.js';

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
      if (dr.kind === 'seed_sphere') {
        const el = SEED_SPHERES[dr.sphere] ? dr.sphere : 'fire';
        char.seedSpheres[el] = (char.seedSpheres[el] || 0) + (dr.qty || 1);
        session.pendingDrops.delete(msg.dropUid);
        return ok(`Recogiste [${dr.label}] (Engarzable en Forja [G] → 380 & Sockets).`, { topic: 'inventory', sound: 'jewel', dropUid: msg.dropUid, drop: dr });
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

      // Punto 5: Canje autoritativo de Ficha de Set compartida por grupo de clases
      if (box.isSetToken) {
        const res = redeemSetTokenItem(box, char.classId, rng);
        if (!res.ok) return fail(res.msg, 'inventory');
        res.item.uid = 'srv_set_' + makeItemUid();
        char.inventory.splice(idx, 1, res.item);
        if ((res.item.plus || 0) > (char.records.maxPlus || 0)) char.records.maxPlus = res.item.plus;
        const itemName = getItemDisplayName(res.item);
        return ok(`¡Canjeaste ${box.name}: forjaste [${itemName}] para tu clase!`, {
          topic: 'inventory',
          sound: 'levelup',
          banner: { title: '✦ ¡FICHA DE SET CANJEADA!', sub: itemName, color: RARITIES[res.item.rarity]?.color || '#ff8c1a' },
          boxReveal: { boxName: box.name, box: { name: box.name, boxTier: box.boxTier || 5, isSetToken: true }, item: res.item, zen: 0, jewel: null, jewelQty: 0 }
        });
      }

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
        const disp = getItemDisplayName(item);
        if (item.plus >= 13) {
          notifyDiscord('chaos_forge', {
            title: `🔥 ¡Forja Legendaria +${item.plus} en Chaos Machine!`,
            description: `**${char.playerName}** forjó **${disp}** con éxito (${rate}%).`,
            color: 'gold'
          });
        }
        return ok(`¡FORJA EXITOSA (${rate}%)! ${disp} ahora brilla con aura Season 6!`, {
          topic: 'chaos',
          sound: 'forge_ok',
          banner: { title: `¡CHAOS MACHINE +${item.plus}!`, sub: disp, color: '#facc15' }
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
        addItemToCharBag(char, created, 'Chaos Machine');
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
      // MU Season 6 Endgame 3-Way Exclusivity (SetItemAcceptHarmonySwitch = 0, SocketItemAcceptHarmonySwitch = 0)
      if (item.ancientSet) {
        return fail('Exclusividad MU S6: Los sets Ancient no aceptan Jewel of Harmony (elige rama Excellent+Harmony, Ancient o Socket).', 'chaos');
      }
      if (item.isSocket) {
        return fail('Exclusividad MU S6: El equipo Socket no acepta Jewel of Harmony. Engarza Seed Spheres en la pestaña "380 & Sockets".', 'chaos');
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

    case 'apply_pvp380': {
      const found = findOwnedItem(char, msg.itemUid);
      if (!found) return fail('Selecciona un arma o armadura Nivel 380.', 'chaos');
      const item = found.item;
      if (!item.item380) {
        return fail('Solo las piezas Nivel 380 (Dragon Knight, Venom Mist, Sylphid Ray, Volcano, Sunlight, Bone Blade, etc.) admiten Opción Morada PvP 380.', 'chaos');
      }
      if (item.pvp380Opt) {
        return fail('Esta pieza Nivel 380 ya tiene su Opción Morada PvP 380 activada.', 'chaos');
      }
      if ((char.jewels.harmony || 0) < 1 || (char.jewels.chaos || 0) < 1 || char.zen < 2000) {
        return fail('Necesitas 1x Jewel of Harmony, 1x Jewel of Chaos y 2,000 Zen.', 'chaos');
      }
      char.jewels.harmony--;
      char.jewels.chaos--;
      char.zen -= 2000;
      advanceQuestType(char, 'chaos_craft', (q) => q.objective.count);
      const rate = 68 + (ctx?.crywolfBlessing ? 10 : 0);
      if (rng() * 100 < rate) {
        item.pvp380Opt = rollPvp380Option(item);
        return ok(`¡OPCIÓN MORADA 380 ACTIVADA (${rate}%) en ${item.name}! ${item.pvp380Opt.label}`, {
          topic: 'chaos',
          sound: 'forge_ok',
          banner: { title: '❖ ¡OPCIÓN 380 PvP ACTIVADA!', sub: getItemDisplayName(item), color: '#c084fc' }
        });
      }
      persistChar(session, char, db);
      return {
        ok: false,
        action: msg.action,
        msg: `La refinación 380 falló (${rate}%), pero tu pieza ${item.name} permanece intacta.`,
        topic: 'chaos',
        sound: 'forge_fail',
        character: char
      };
    }

    case 'socket_insert': {
      const found = findOwnedItem(char, msg.itemUid);
      if (!found) return fail('Selecciona un objeto Socket válido.', 'chaos');
      const item = found.item;
      if (!item.isSocket) {
        return fail('Solo el equipo Socket (Brave, Titan, Hades, Seraphim, Royal, Eternal Wing, Flameberge, etc.) acepta Seed Spheres.', 'chaos');
      }
      if (!Array.isArray(item.sockets) || !item.sockets.length) item.sockets = [null, null, null];
      const idx = Math.max(0, Math.min(item.sockets.length - 1, Math.floor(Number(msg.socketIdx) || 0)));
      if (item.sockets[idx]) {
        return fail(`El ranurado Socket #${idx + 1} ya contiene una Seed Sphere (${SEED_SPHERES[item.sockets[idx]]?.short || item.sockets[idx]}).`, 'chaos');
      }
      const spKey = msg.sphereKey;
      const spDef = SEED_SPHERES[spKey];
      if (!spDef) return fail('Selecciona una Seed Sphere elemental válida.', 'chaos');
      if ((char.seedSpheres[spKey] || 0) < 1) return fail(`No tienes ${spDef.name}. Consíguela derrotando Jefes o con Joyería (Oficios).`, 'chaos');
      if ((char.jewels.chaos || 0) < 1) return fail('Necesitas 1x Jewel of Chaos para engarzar una Seed Sphere.', 'chaos');
      if (char.zen < 800) return fail('Necesitas 800 Zen para engarzar la Seed Sphere.', 'chaos');

      char.seedSpheres[spKey]--;
      char.jewels.chaos--;
      char.zen -= 800;
      item.sockets[idx] = spKey;
      const bonus = calcSocketBonus(item);
      if (bonus) item.socketBonus = bonus;
      advanceQuestType(char, 'chaos_craft', (q) => q.objective.count);
      const bonusMsg = bonus ? ` ¡ACTIVADO ${bonus.label}!` : '';
      return ok(`¡Engarzaste [${spDef.name}] en Socket #${idx + 1} de ${item.name}!${bonusMsg}`, {
        topic: 'chaos',
        sound: bonus ? 'levelup' : 'forge_ok',
        banner: bonus ? { title: '✦ ¡BONO SOCKET ACTIVADO!', sub: bonus.label, color: '#38bdf8' } : null
      });
    }

    case 'seal_upgrade': {
      const found = findOwnedItem(char, msg.itemUid);
      if (!found) return fail('Selecciona un objeto válido de tu equipo o mochila.', 'chaos');
      const item = found.item;
      const spec = getSealUpgradeSpec(item);
      if (!spec) return fail('Las cajas de botín no aceptan Sellos Seguros.', 'chaos');
      if (!spec.canUpgrade) {
        return fail(
          `Esta pieza (${spec.tier.short}) ya alcanzó su tope seguro con Sellos (+${spec.maxSafePlus}). Para subir más allá hasta +15 usa Joyas y Chaos Machine.`,
          'chaos'
        );
      }
      if ((char.seals[spec.origin] || 0) < spec.costSeals) {
        return fail(
          `Necesitas ${spec.costSeals}× ${spec.tier.name} (tienes ${char.seals[spec.origin] || 0}). Obtenlos en contenido de ${spec.tier.short} o intercambia 3→1.`,
          'chaos'
        );
      }
      if (char.zen < spec.costZen) {
        return fail(`Necesitas ${spec.costZen.toLocaleString()} Zen para reforzar con ${spec.tier.name}.`, 'chaos');
      }
      char.seals[spec.origin] -= spec.costSeals;
      char.zen -= spec.costZen;
      item.plus = spec.curPlus + 1;
      if (!item.origin) item.origin = spec.origin;
      if (item.plus > (char.records.maxPlus || 0)) char.records.maxPlus = item.plus;
      advanceQuestType(char, 'chaos_craft', (q) => q.objective.count);
      return ok(
        `🛡 ¡Refuerzo Seguro (100%)! ${getItemDisplayName(item)} subió a +${item.plus} usando ${spec.costSeals}× ${spec.tier.name} (-${spec.costZen.toLocaleString()} Zen).`,
        {
          topic: 'chaos',
          sound: 'forge_ok',
          banner: item.plus >= spec.maxSafePlus
            ? { title: `🛡 TOPE DE SELLO (+${item.plus})`, sub: `${item.name} • Continúa hasta +15 con Joyas/Caos`, color: spec.tier.color }
            : null
        }
      );
    }

    case 'seal_exchange': {
      const fromKey = msg.fromTier;
      const fromTier = SEAL_TIERS[fromKey];
      if (!fromTier || !fromTier.nextTier) {
        return fail('Selecciona un Sello intercambiable hacia un escalón superior (Mundo → Mazmorra → Mítica+ → Banda).', 'chaos');
      }
      const toKey = fromTier.nextTier;
      const toTier = SEAL_TIERS[toKey];
      if ((char.seals[fromKey] || 0) < SEAL_EXCHANGE_RATIO) {
        return fail(`Necesitas ${SEAL_EXCHANGE_RATIO}× ${fromTier.name} para convertirlos en 1× ${toTier.name} (tienes ${char.seals[fromKey] || 0}).`, 'chaos');
      }
      char.seals[fromKey] -= SEAL_EXCHANGE_RATIO;
      char.seals[toKey] = (char.seals[toKey] || 0) + 1;
      return ok(`🔄 Intercambio completado: ${SEAL_EXCHANGE_RATIO}× ${fromTier.name} → 1× ${toTier.name}.`, {
        topic: 'chaos',
        sound: 'jewel'
      });
    }

    case 'transmog_apply': {
      const patch = msg.transmog;
      if (!patch || typeof patch !== 'object') return fail('Configuración de Guardarropa inválida.', 'inventory');
      const wardrobe = session.accountKey && db
        ? db.getAccountWardrobe(session.accountKey)
        : mergeWardrobe(
            createDefaultWardrobe(),
            extractWardrobeFromItems([...Object.values(char.equipment || {}), ...(char.inventory || [])], char.classId)
          );
      const next = { ...char.transmog };
      let paidChanges = 0;

      if (typeof patch.hideHelm === 'boolean') {
        next.hideHelm = patch.hideHelm;
      }
      const BUILTIN_LOUIS_SKINS = new Set(['skin_sasuke', 'skin_freddy', 'skin_bann', 'skin_breeder']);
      const BUILTIN_LOUIS_WINGS = new Set(['wing_rf_cape', 'wing_rf_master_cloak', 'wing_condor']);
      const armorSlots = ['helm', 'armor', 'pants', 'gloves', 'boots'];
      for (const sl of armorSlots) {
        if (patch[sl] === undefined) continue;
        const val = patch[sl] || null;
        if (val !== null && !wardrobe.sets.includes(val) && !(sl === 'armor' && BUILTIN_LOUIS_SKINS.has(val))) {
          return fail(`Aún no has desbloqueado la apariencia "${val}" en tu Guardarropa de cuenta.`, 'inventory');
        }
        if (val !== (char.transmog[sl] || null)) {
          if (val !== null) paidChanges++;
          next[sl] = val;
        }
      }
      if (patch.weapon !== undefined) {
        const val = patch.weapon || null;
        if (val !== null && !wardrobe.weapons.includes(val)) {
          return fail('Aún no has desbloqueado esa apariencia de arma en tu Guardarropa.', 'inventory');
        }
        if (val !== (char.transmog.weapon || null)) {
          if (val !== null) paidChanges++;
          next.weapon = val;
        }
      }
      if (patch.offhand !== undefined) {
        const val = patch.offhand || null;
        if (val !== null && !wardrobe.offhands.includes(val)) {
          return fail('Aún no has desbloqueado esa apariencia de mano izquierda en tu Guardarropa.', 'inventory');
        }
        if (val !== (char.transmog.offhand || null)) {
          if (val !== null) paidChanges++;
          next.offhand = val;
        }
      }
      if (patch.wings !== undefined) {
        const val = patch.wings || null;
        if (val !== null && !wardrobe.wings.includes(val) && !BUILTIN_LOUIS_WINGS.has(val)) {
          return fail('Aún no has desbloqueado esa apariencia de Alas en tu Guardarropa.', 'inventory');
        }
        if (val !== (char.transmog.wings || null)) {
          if (val !== null) paidChanges++;
          next.wings = val;
        }
      }

      const cost = paidChanges * 150;
      if (char.zen < cost) return fail(`Necesitas ${cost.toLocaleString()} Zen para aplicar ${paidChanges} transfiguración(es) (150 Zen c/u).`, 'inventory');
      char.zen -= cost;
      char.transmog = next;
      return ok(
        cost > 0
          ? `✨ Transfiguración aplicada (-${cost.toLocaleString()} Zen). Tu apariencia 3D fue actualizada.`
          : '✨ Guardarropa actualizado (sin costo).',
        { topic: 'inventory', sound: 'forge_ok' }
      );
    }

    case 'gremory_claim': {
      const idx = char.gremory.findIndex(g => g && g.id === msg.gremoryId);
      if (idx < 0) return fail('Ese envío ya fue reclamado del Buzón Gremory.', 'inventory');
      if (char.inventory.length >= MAX_INVENTORY_SLOTS) {
        return fail('Tu mochila está llena (32/32). Libera un espacio antes de reclamar del Buzón Gremory.', 'inventory');
      }
      const [entry] = char.gremory.splice(idx, 1);
      addItemToCharBag(char, entry.item);
      return ok(`📬 Reclamaste [${getItemDisplayName(entry.item)}] desde tu Buzón Gremory Case.`, { topic: 'inventory', sound: 'jewel' });
    }

    case 'gremory_claim_all': {
      if (!char.gremory.length) return fail('Tu Buzón Gremory Case está vacío.', 'inventory');
      let claimed = 0;
      while (char.gremory.length > 0 && char.inventory.length < MAX_INVENTORY_SLOTS) {
        const entry = char.gremory.shift();
        if (entry?.item) {
          addItemToCharBag(char, entry.item);
          claimed++;
        }
      }
      if (claimed === 0) return fail('Tu mochila está llena (32/32). Libera espacio primero.', 'inventory');
      return ok(`📬 Reclamaste ${claimed} objeto${claimed === 1 ? '' : 's'} del Buzón Gremory Case.`, { topic: 'inventory', sound: 'jewel' });
    }

    case 'harvest_node': {
      const node = RESOURCE_NODES.find(n => n.id === msg.nodeId);
      if (!node) return fail('Nodo de recolección inválido.');
      if (session.zoneId && node.zoneId !== session.zoneId) {
        return fail('Ese recurso está en otra zona.');
      }
      if (Number.isFinite(session.x) && Number.isFinite(session.z) && Math.hypot(node.x - session.x, node.z - session.z) > 26) {
        return fail('Acércate más al nodo para recolectarlo.');
      }
      const now = Date.now();
      session.nodeCooldowns = session.nodeCooldowns || {};
      char.nodeCooldowns = char.nodeCooldowns || {};
      for (const [nid, ts] of Object.entries(char.nodeCooldowns)) {
        if (!Number.isFinite(ts) || ts <= now) delete char.nodeCooldowns[nid];
      }
      const readyAt = Math.max(session.nodeCooldowns[node.id] || 0, char.nodeCooldowns[node.id] || 0);
      if (now < readyAt) {
        const sec = Math.ceil((readyAt - now) / 1000);
        return fail(`Este recurso se regenerará en ${sec}s.`);
      }
      const cooldownMs = 45000;
      session.nodeCooldowns[node.id] = now + cooldownMs;
      char.nodeCooldowns[node.id] = now + cooldownMs;

      const isOre = node.kind === 'ore';
      const profKey = isOre ? 'mining' : 'herbalism';
      const baseMat = isOre ? 'ore' : 'herb';
      const rareMat = isOre ? 'crystal' : 'essence';
      const profLv = char.professions[profKey] || 1;
      const baseQty = 1 + (rng() < (0.35 + node.tier * 0.14 + profLv * 0.01) ? 1 : 0);
      const rareGot = rng() < Math.min(0.85, 0.34 + node.tier * 0.14 + profLv * 0.015) ? 1 : 0;

      char.materials[baseMat] = (char.materials[baseMat] || 0) + baseQty;
      if (rareGot) char.materials[rareMat] = (char.materials[rareMat] || 0) + rareGot;
      if (char.professions[profKey] < 100) char.professions[profKey]++;
      const xpGain = 50 + node.tier * 35;
      applyXpToChar(char, xpGain);

      const rareTxt = rareGot ? ` + 1x ${MATERIALS_INFO[rareMat].short}` : '';
      const dailyDone = advanceDailyContracts(char.daily, { type: 'harvest' });
      const dailyTxt = dailyDone.length ? ` 📜 ¡Contrato diario completado: ${dailyDone[0].label}!` : '';
      return ok(
        `⛏ Recolectaste ${baseQty}x ${MATERIALS_INFO[baseMat].short}${rareTxt} (+${xpGain} XP · ${isOre ? 'Minería' : 'Herboristería'} Nv.${char.professions[profKey]}).${dailyTxt}`,
        { topic: 'chaos', sound: 'jewel', nodeId: node.id, cooldownMs }
      );
    }

    case 'profession_craft': {
      const rec = PROFESSION_RECIPES.find(r => r.id === msg.recipeId);
      if (!rec) return fail('Receta de oficio inválida.', 'chaos');
      for (const [k, qty] of Object.entries(rec.cost || {})) {
        if (k === 'zen') {
          if (char.zen < qty) return fail(`Necesitas ${qty.toLocaleString()} Zen.`, 'chaos');
        } else if (JEWEL_INFO[k]) {
          if ((char.jewels[k] || 0) < qty) return fail(`Necesitas ${qty}x ${JEWEL_INFO[k].name}.`, 'chaos');
        } else if (MATERIALS_INFO[k]) {
          if ((char.materials[k] || 0) < qty) return fail(`Necesitas ${qty}x ${MATERIALS_INFO[k].name} (recolecta nodos 3D con [F]).`, 'chaos');
        }
      }
      for (const [k, qty] of Object.entries(rec.cost || {})) {
        if (k === 'zen') char.zen -= qty;
        else if (JEWEL_INFO[k]) char.jewels[k] -= qty;
        else if (MATERIALS_INFO[k]) char.materials[k] -= qty;
      }

      if (rec.prof && char.professions[rec.prof] < 100) {
        char.professions[rec.prof]++;
      }
      applyXpToChar(char, 120);

      if (rec.kind === 'buff' && rec.buff) {
        if (rec.buff.id === 'weapon_oil') session.weaponOilUntil = Date.now() + (rec.buff.dur || 900) * 1000;
        return ok(`⚗️ ¡Elaboraste y aplicaste ${rec.name}!`, {
          topic: 'chaos',
          sound: 'forge_ok',
          buff: rec.buff,
          buffColor: rec.buffColor || '#4ade80'
        });
      }
      if (rec.kind === 'pots') {
        char.hpPots += rec.hp || 0;
        char.mpPots += rec.mp || 0;
        char.sdPots += rec.sd || 0;
        return ok(`⚗️ ¡Destilaste +${rec.hp || 0} HP / +${rec.mp || 0} MP / +${rec.sd || 0} SD Pociones!`, {
          topic: 'chaos',
          sound: 'forge_ok'
        });
      }
      if (rec.kind === 'seed_sphere' && SEED_SPHERES[rec.element]) {
        char.seedSpheres[rec.element] = (char.seedSpheres[rec.element] || 0) + 1;
        return ok(`💎 ¡Ensamblaste 1x ${SEED_SPHERES[rec.element].name}! Engárzala en la pestaña "380 & Sockets".`, {
          topic: 'chaos',
          sound: 'forge_ok'
        });
      }
      if (rec.kind === 'jewel' && JEWEL_INFO[rec.jewel]) {
        const q = rec.qty || 1;
        char.jewels[rec.jewel] = (char.jewels[rec.jewel] || 0) + q;
        return ok(`💎 ¡Refinaste ${q}x ${JEWEL_INFO[rec.jewel].name}!`, {
          topic: 'chaos',
          sound: 'forge_ok'
        });
      }
      return ok(`¡Receta completada: ${rec.name}!`, { topic: 'chaos', sound: 'forge_ok' });
    }

    case 'moss_gamble': {
      const zDef = session.zoneId ? ZONES[session.zoneId] : null;
      if (zDef && !(zDef.npcs || []).some(n => n.role === 'moss')) {
        return fail('Visita al Mercader Moss en Lorencia o Elbeland para abrir sus cofres misteriosos.', 'npc_dialog');
      }
      const chest = MOSS_CHESTS.find(c => c.id === msg.chestId);
      if (!chest) return fail('Cofre de Moss inválido.', 'npc_dialog');
      if (char.zen < chest.cost) return fail(`Necesitas ${chest.cost.toLocaleString()} Zen para abrir ${chest.name}.`, 'npc_dialog');
      char.zen -= chest.cost;

      let rolled = null;
      if (chest.id === 'moss_weapon') {
        const r = rng();
        const rarity = r < 0.12 ? 'legendary' : r < 0.48 ? 'epic' : 'rare';
        const lv = char.level >= 32 ? Math.max(52, char.level + 6) : Math.max(char.level + 4, 16);
        const plus = rarity === 'legendary' ? 8 : rarity === 'epic' ? 6 : 4;
        rolled = generateItem({ level: Math.min(60, lv), classId: char.classId, slot: 'weapon', rarity, plus, bind: 'BoE', rng });
      } else if (chest.id === 'moss_trinket') {
        rolled = generateItem({ level: Math.max(char.level + 4, 22), classId: char.classId, slot: 'trinket', bind: 'BoE', rng });
      } else {
        const r = rng();
        const petId = r < 0.06 ? 'fenrir_red' : r < 0.16 ? 'dinorant' : r < 0.30 ? 'spirit_guardian' : r < 0.55 ? 'panda' : r < 0.78 ? 'uniria' : 'guardian_angel';
        rolled = createPetItem(petId, { bind: 'BoE' });
      }
      rolled.uid = 'srv_moss_' + makeItemUid();
      const dest = addItemToCharBag(char, rolled, 'Mercader Moss');
      if (!dest) return fail('Tanto tu mochila como tu Buzón Gremory están llenos.', 'npc_dialog');
      if ((rolled.plus || 0) > (char.records.maxPlus || 0)) char.records.maxPlus = rolled.plus;
      const disp = getItemDisplayName(rolled);
      const isGrand = rolled.rarity === 'legendary' || rolled.rarity === 'epic' || rolled.isSocket || rolled.item380;
      return ok(
        `🎲 ¡Mercader Moss reveló [${disp}]${dest === 'gremory' ? ' (enviado a tu Buzón Gremory Case)' : ''}!`,
        {
          topic: 'npc_dialog',
          sound: isGrand ? 'levelup' : 'forge_ok',
          banner: isGrand ? { title: '🎲 ¡TESORO DE MOSS!', sub: disp, color: RARITIES[rolled.rarity]?.color || '#f59e0b' } : null,
          boxReveal: { boxName: chest.name, box: { name: chest.name, boxTier: 3 }, item: rolled, zen: 0, jewel: null, jewelQty: 0 }
        }
      );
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
      addItemToCharBag(char, nextBox, 'Fusión Chaos Machine');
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

    case 'honor_buy': {
      const entry = HONOR_SHOP_CATALOG.find(x => x.id === msg.honorId);
      if (!entry) return fail('Artículo de Honor no disponible.', 'shop');
      if ((char.honor || 0) < entry.cost) return fail(`Necesitas ${entry.cost.toLocaleString()} Honor PvP (tienes ${(char.honor || 0).toLocaleString()}).`, 'shop');
      if (entry.kind === 'item' && char.inventory.length >= MAX_INVENTORY_SLOTS) return fail('Tu mochila está llena (32/32).', 'shop');

      char.honor -= entry.cost;
      let extraMsg = '';
      if (entry.kind === 'sdPots') {
        char.sdPots = (char.sdPots || 0) + (entry.qty || 10);
      } else if (entry.kind === 'jewel' && entry.jewel) {
        char.jewels[entry.jewel] = (char.jewels[entry.jewel] || 0) + (entry.qty || 1);
      } else if (entry.kind === 'seal' && entry.sealTier && SEAL_TIERS[entry.sealTier]) {
        const sg = grantSealWithCap(char, entry.sealTier, entry.qty || 1);
        extraMsg = sg.capped ? ` (+${sg.granted} por tope semanal acumulado)` : ` (+${sg.granted} Sellos)`;
      } else if (entry.kind === 'item') {
        const itm = generateItem({
          level: entry.level || 55,
          classId: char.classId,
          slot: entry.slot || 'ring',
          rarity: entry.rarity || 'epic',
          plus: entry.plus || 8,
          bind: 'BoP',
          origin: entry.origin || 'dungeon',
          rng
        });
        itm.uid = 'srv_hon_' + makeItemUid();
        addItemToCharBag(char, itm, 'Tienda de Honor PvP');
        if ((itm.plus || 0) > (char.records.maxPlus || 0)) char.records.maxPlus = itm.plus;
        extraMsg = ` -> [${getItemDisplayName(itm)}]`;
      } else if (entry.kind === 'cosmetic') {
        if (entry.title) grantTitleToChar(char, entry.title);
        if (entry.wardrobe && session.accountKey && db?.getAccountWardrobe && db?.saveAccountWardrobe) {
          const prevW = db.getAccountWardrobe(session.accountKey);
          db.saveAccountWardrobe(session.accountKey, mergeWardrobe(prevW, entry.wardrobe));
        }
      }
      return ok(`⚔ ¡Canjeaste ${entry.name} (-${entry.cost.toLocaleString()} Honor)!${extraMsg}`, {
        topic: 'shop',
        sound: entry.kind === 'item' || entry.kind === 'cosmetic' ? 'levelup' : 'click',
        buff: entry.kind === 'buff' ? entry.buff : null,
        buffColor: entry.color || '#f97316'
      });
    }

    case 'prestige_reset': {
      if ((char.level || 1) < MAX_HERO_LEVEL) {
        return fail(`Debes alcanzar el Nivel ${MAX_HERO_LEVEL} para realizar un Reset de Prestigio.`, 'character');
      }
      const curResets = Math.max(0, Math.floor(Number(char.prestige?.resets) || 0));
      if (curResets >= MAX_PRESTIGE_RESETS) {
        return fail(`Ya alcanzaste el máximo de ${MAX_PRESTIGE_RESETS} Resets de Prestigio.`, 'character');
      }
      const costZen = calcPrestigeResetZenCost(curResets);
      if ((char.zen || 0) < costZen) {
        return fail(`Necesitas ${costZen.toLocaleString()} Zen para ejecutar el Reset #${curResets + 1}.`, 'character');
      }

      char.zen -= costZen;
      const nextResets = curResets + 1;
      char.prestige.resets = nextResets;
      char.prestige.bonusStatPoints = nextResets * RESET_BONUS_STAT_POINTS;
      char.prestige.totalLifetimeLevels = (char.prestige.totalLifetimeLevels || 0) + char.level;
      char.level = 1;
      char.xp = 0;
      char.muStats = { str: 0, agi: 0, vit: 0, ene: 0, cmd: 0 };
      char.statPoints = 15 + char.prestige.bonusStatPoints;

      const title = getPrestigeResetTitle(nextResets);
      if (title) {
        grantTitleToChar(char, title);
        if (!char.heroTitle) char.heroTitle = title;
      }

      return ok(`🔥 ¡RESET DE PRESTIGIO #${nextResets} COMPLETADO! Volviste a Nv.1 conservando tu equipo, Maestría y colecciones, con +${char.prestige.bonusStatPoints} pts permanentes y el título «${title}».`, {
        topic: 'character',
        sound: 'levelup',
        banner: { title: `🔥 ¡RESET DE PRESTIGIO #${nextResets}!`, sub: `+${char.prestige.bonusStatPoints} Puntos Permanentes • Título «${title}»`, color: '#f97316' }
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
      const kind = msg.kind === 'hp' || msg.kind === 'sd' ? msg.kind : 'mp';
      const potNow = Date.now();
      session.potionCdAt = session.potionCdAt || {};
      if (session.potionCdAt[kind] && potNow - session.potionCdAt[kind] < POTION_COOLDOWN_MS) {
        return { ...fail(''), silent: true, reason: 'potion_cooldown' };
      }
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
      session.potionCdAt[kind] = potNow;
      return ok('', {
        silent: true,
        potionKind: kind,
        vitals: {
          hp: Math.round(session.hp || 0),
          maxHp: Math.round(session.maxHp || 100),
          mp: Math.round(session.mp || 0),
          maxMp: Math.round(session.maxMp || 100),
          sd: Math.round(session.sd || 0),
          maxSd: Math.round(session.maxSd || 100)
        }
      });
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
      const apexPts = Math.max(0, char.apexPoints || 0);
      if (spent <= 0 && apexPts <= 0) return fail('No tienes talentos invertidos.', 'talents');
      const cost = char.level < 10 ? 0 : char.level * 45;
      if (char.zen < cost) return fail(`Necesitas ${cost.toLocaleString()} Zen para reiniciar talentos.`, 'talents');
      char.zen -= cost;
      char.talentPoints += spent + (char.apexSpentTalent || 0);
      char.masterPoints += (char.apexSpentMaster || 0);
      char.talents = {};
      char.apexPoints = 0;
      char.apexSpentTalent = 0;
      char.apexSpentMaster = 0;
      return ok(`¡Talentos reiniciados (+${spent + apexPts} pts devueltos${cost ? `, -${cost} Zen` : ', gratis Nv.1-9'})!`, { topic: 'talents', sound: 'click' });
    }

    case 'select_heroic_path': {
      if ((char.level || 1) < 20) return fail('Las Sendas Heroicas se desbloquean en Nivel 20.', 'talents');
      const list = HEROIC_PATHS[char.classId] || [];
      const chosen = list.find(p => p.id === msg.pathId);
      if (!chosen) return fail('Senda Heroica inválida para tu clase.', 'talents');
      char.heroicPath = chosen.id;
      return ok(`⚔ ¡Senda Heroica activada: ${chosen.name} (${chosen.desc})!`, {
        topic: 'talents',
        sound: 'forge_ok',
        banner: { title: `⚔ SENDA HEROICA: ${chosen.name.toUpperCase()}`, sub: chosen.desc, color: chosen.color || '#facc15' }
      });
    }

    case 'invest_apex': {
      if ((char.level || 1) < 45 && (char.masterLevel || 0) < 1) {
        return fail('El Talento Ápice se desbloquea a partir de Nivel 45 o Nivel Master 1.', 'talents');
      }
      const apexDef = APEX_TALENTS[char.classId];
      if (!apexDef) return fail('Talento Ápice no disponible.', 'talents');
      const cur = Math.max(0, Math.min(4, char.apexPoints || 0));
      if (cur >= 4) return fail('Tu Talento Ápice ya está en Rango 4/4 (Cúspide).', 'talents');
      if ((char.masterPoints || 0) > 0) {
        char.masterPoints--;
        char.apexSpentMaster = (char.apexSpentMaster || 0) + 1;
      } else if ((char.talentPoints || 0) > 0) {
        char.talentPoints--;
        char.apexSpentTalent = (char.apexSpentTalent || 0) + 1;
      } else {
        return fail('Necesitas 1 Punto Master o 1 Punto de Talento para mejorar tu Talento Ápice.', 'talents');
      }
      char.apexPoints = cur + 1;
      return ok(`★ ¡${apexDef.name} ascendió a Rango ${char.apexPoints}/4!`, {
        topic: 'talents',
        sound: char.apexPoints === 4 ? 'levelup' : 'forge_ok',
        banner: char.apexPoints === 4 ? { title: `★ CÚSPIDE ÁPICE (4/4)`, sub: apexDef.name, color: apexDef.color || '#facc15' } : null
      });
    }

    case 'catalyst_convert': {
      char.catalyst = refreshCatalystCharges(char.catalyst);
      if ((char.catalyst.charges || 0) <= 0) {
        return fail('No te quedan Cargas del Catalizador esta semana (se recarga 1 cada semana o al llegar a 500 pts M+).', 'chaos');
      }
      const found = findOwnedItem(char, msg.itemUid);
      if (!found) return fail('Selecciona una pieza válida de tu equipo o mochila.', 'chaos');
      const item = found.item;
      if (!canCatalyzeToAncient(item)) {
        return fail('El Catalizador requiere un arma/armadura/anillo +7 o superior que no sea ya Ancient, Socket ni 380.', 'chaos');
      }
      const converted = catalyzeItemToAncient(item, char.classId);
      if (!converted) return fail('No se pudo catalizar este objeto.', 'chaos');
      converted.uid = item.uid;
      if (found.loc === 'inv') char.inventory[found.index] = converted;
      else if (found.loc === 'eq') char.equipment[found.slot] = converted;
      char.catalyst.charges = Math.max(0, char.catalyst.charges - 1);
      advanceQuestType(char, 'chaos_craft', (q) => q.objective.count);
      const disp = getItemDisplayName(converted);
      return ok(`⚗️ ¡CATALIZADOR DEL CAOS! Transformaste tu pieza en [${disp}] conservando +${converted.plus}${converted.luck ? ' y Luck' : ''}!`, {
        topic: 'chaos',
        sound: 'levelup',
        banner: { title: '⚗️ ¡PIEZA ANCIENT CATALIZADA!', sub: `${disp} (Cargas restantes: ${char.catalyst.charges})`, color: '#34d399' }
      });
    }

    case 'prey_start': {
      const contract = PREY_CONTRACTS.find(c => c.id === msg.contractId);
      if (!contract) return fail('Contrato de Presa inválido.', 'events');
      if ((char.level || 1) < contract.reqLv) {
        return fail(`Este Contrato de Presa requiere Nivel ${contract.reqLv}+.`, 'events');
      }
      const zId = contract.zones.includes(msg.zoneId)
        ? msg.zoneId
        : (contract.zones.includes(session.zoneId) ? session.zoneId : contract.defaultZone);
      char.prey = {
        active: true,
        contractId: contract.id,
        tier: contract.tier,
        name: contract.name,
        stalkerTpl: contract.stalkerTpl,
        zoneId: zId,
        progress: 0,
        goal: contract.goal,
        ambushed: false
      };
      return ok(`🎯 Contrato aceptado: [${contract.name}] en ${ZONES[zId]?.name || zId} (0/${contract.goal}).`, {
        topic: 'events',
        sound: 'quest',
        banner: { title: '🎯 CONTRATO DE PRESA ACTIVO', sub: `${contract.name} • Caza en ${ZONES[zId]?.name || zId}`, color: contract.color || '#4ade80' }
      });
    }

    case 'prey_abandon': {
      if (!char.prey?.active) return fail('No tienes ningún Contrato de Presa activo.', 'events');
      char.prey = null;
      return ok('Contrato de Presa abandonado.', { topic: 'events', sound: 'click' });
    }

    case 'buy_trading_post': {
      const entry = TRADING_POST_CATALOG.find(e => e.id === msg.shopId);
      if (!entry) return fail('Artículo del Puesto Comercial no válido.', 'shop');
      if ((char.traderCoins || 0) < entry.cost) {
        return fail(`Necesitas ${entry.cost} Cupones del Viajero (tienes ${char.traderCoins || 0}). Gánalos en Misiones, Eventos, Míticas+ y Contratos de Presa.`, 'shop');
      }
      if (entry.kind === 'title') {
        if ((char.unlockedTitles || []).includes(entry.title)) {
          return fail(`Ya desbloqueaste el título «${entry.title}».`, 'shop');
        }
        char.traderCoins -= entry.cost;
        grantTitleToChar(char, entry.title);
        return ok(`🎪 ¡Puesto Comercial: desbloqueaste el título cosmético «${entry.title}»!`, {
          topic: 'shop',
          sound: 'quest',
          banner: { title: '🎪 PUESTO COMERCIAL', sub: `Título desbloqueado: «${entry.title}»`, color: entry.color || '#38bdf8' }
        });
      }
      if (entry.kind === 'wardrobe') {
        const curWardrobe = session.accountKey && db ? db.getAccountWardrobe(session.accountKey) : (char.localWardrobe || createDefaultWardrobe());
        if (Array.isArray(curWardrobe[entry.bucket]) && curWardrobe[entry.bucket].includes(entry.appearanceKey)) {
          return fail('Esa apariencia ya está desbloqueada en tu Guardarropa de Cuenta.', 'shop');
        }
        char.traderCoins -= entry.cost;
        const patch = { [entry.bucket]: [entry.appearanceKey] };
        if (session.accountKey && db) {
          db.unlockAccountWardrobe(session.accountKey, patch);
        } else {
          char.localWardrobe = mergeWardrobe(char.localWardrobe, patch);
        }
        return ok(`🎪 ¡Puesto Comercial: [${entry.name}] añadido a tu Guardarropa [B → Guardarropa]!`, {
          topic: 'shop',
          sound: 'levelup',
          banner: { title: '🎪 APARIENCIA DESBLOQUEADA', sub: entry.name, color: entry.color || '#facc15' }
        });
      }
      return fail('Tipo de cosmético desconocido.', 'shop');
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
      const mentorBonus = session.accountKey && db ? db.getWarbandMentorInfo(session.accountKey).xpBonus : 0;
      const seasonalBonus = getActiveSeasonalEvent()?.xpBonus || 0;
      const finalXp = r.xp ? Math.round(r.xp * (1 + mentorBonus + seasonalBonus)) : 0;
      const lvlInfo = finalXp ? applyXpToChar(char, finalXp) : null;
      if (r.zen) char.zen += r.zen;
      if (r.honor) char.honor += r.honor;
      char.traderCoins = (char.traderCoins || 0) + 15;
      if (r.repId && r.rep && REPUTATIONS[r.repId]) {
        char.reputations[r.repId] = (char.reputations[r.repId] || 0) + r.rep;
      }
      if (r.jewels) {
        for (const [jk, qty] of Object.entries(r.jewels)) char.jewels[jk] = (char.jewels[jk] || 0) + qty;
      }
      let gremNote = '';
      if (r.item) {
        const rewardItem = r.item.slot === 'wings'
          ? createWingsItem(r.item.tier || 1, char.classId)
          : generateItem({ level: Math.max(char.level, (q.reqLv || 1) + 2), classId: char.classId, slot: r.item.slot, rarity: r.item.rarity, plus: r.item.plus || 0, bind: 'BoP' });
        rewardItem.uid = 'srv_' + makeItemUid();
        const dest = addItemToCharBag(char, rewardItem, `Misión: ${q.title}`);
        if (dest === 'gremory') gremNote = ' (equipo enviado al Buzón Gremory)';
      }
      advanceVaultProgress(char, 'events', 1);
      return ok(`¡Misión Completada: ${q.title}! (+${finalXp || 0} XP, +${r.zen || 0} Zen, +15 Cupones)${gremNote}`, {
        topic: 'quests',
        sound: lvlInfo?.leveledUp ? 'levelup' : 'quest',
        banner: { title: '¡Misión Completada!', sub: `${q.title} (+${finalXp || 0} XP, +${r.zen || 0} Zen)`, color: '#4ade80' }
      });
    }

    case 'npc_talk': {
      if (!msg.npcId) return fail('NPC inválido.');
      const curZone = session.zoneId ? ZONES[session.zoneId] : null;
      if (curZone) {
        const npc = (curZone.npcs || []).find(n => n.id === msg.npcId);
        if (!npc) return fail('Ese personaje no se encuentra en esta zona.');
        if (Number.isFinite(session.x) && Number.isFinite(session.z) && Math.hypot(npc.x - session.x, npc.z - session.z) > 32) {
          return fail('Acércate al personaje para conversar con él.');
        }
      }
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
      const matchAch = ACHIEVEMENTS.find(a => a.title === msg.title && char.achievements?.[a.id]);
      const matchExtra = Array.isArray(char.unlockedTitles) && char.unlockedTitles.includes(msg.title) ? msg.title : null;
      const resolved = matchAch?.title || matchExtra;
      if (!resolved) return fail('Aún no has desbloqueado ese título.', 'achievements');
      char.heroTitle = resolved;
      return ok(`Título equipado: «${resolved}».`, { topic: 'achievements', sound: 'click' });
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

    case 'claim_daily_login': {
      const r = claimDailyLogin(char.daily);
      if (!r.ok) return fail(r.msg, 'daily');
      const txt = applyDailyRewardSpec(char, r.reward, 'Calendario de Conexión');
      return ok(`🎁 Día ${r.day}/7 del Calendario de Conexión: ${txt}${r.streakBroken ? ' (tu racha anterior se reinició)' : ''}`, {
        topic: 'daily',
        sound: r.reward.big ? 'levelup' : 'jewel',
        banner: { title: r.reward.big ? '👑 ¡COFRE SEMANAL!' : `🎁 DÍA ${r.day} RECLAMADO`, sub: r.reward.label, color: r.reward.big ? '#facc15' : '#4ade80' }
      });
    }

    case 'claim_daily_contract': {
      const r = claimDailyContract(char.daily, msg.slotIndex, char.level);
      if (!r.ok) return fail(r.msg, 'daily');
      const txt = applyDailyRewardSpec(char, r.reward, 'Contrato Diario');
      advanceVaultProgress(char, 'events', 1);
      return ok(`📜 Contrato cumplido — ${r.contract.label}: ${txt}`, { topic: 'daily', sound: 'quest' });
    }

    case 'claim_daily_bonus': {
      const r = claimDailyBonus(char.daily, char.level);
      if (!r.ok) return fail(r.msg, 'daily');
      const txt = applyDailyRewardSpec(char, r.reward, 'Cofre Diario');
      return ok(`🏆 ¡Cofre Diario del Reino abierto! ${txt}`, {
        topic: 'daily',
        sound: 'levelup',
        banner: { title: '🏆 ¡COFRE DIARIO!', sub: '3/3 contratos cumplidos', color: '#facc15' }
      });
    }

    case 'claim_vault': {
      const v = ensureVaultCurrent(char);
      if (v.claimed) return fail('Ya reclamaste tu recompensa de la Bóveda del Reino en este ciclo semanal.', 'quests');
      const idx = Math.max(0, Math.min(2, Math.floor(Number(msg.slotIndex) || 0)));
      const opt = v.options.find(o => o && o.slotIndex === idx);
      if (!opt) return fail('Aún no has desbloqueado esa ranura de la Bóveda. Completa su objetivo primero.', 'quests');

      if (opt.zen) char.zen += opt.zen;
      char.traderCoins = (char.traderCoins || 0) + 40;
      if (opt.jewels) {
        for (const [jk, qty] of Object.entries(opt.jewels)) {
          char.jewels[jk] = (char.jewels[jk] || 0) + qty;
        }
      }
      if (opt.seals && typeof opt.seals === 'object') {
        for (const [sk, qty] of Object.entries(opt.seals)) {
          if (SEAL_TIERS[sk] && qty > 0) {
            char.seals[sk] = (char.seals[sk] || 0) + qty;
          }
        }
      }
      let gremNote = '';
      if (opt.kind === 'item' && opt.item) {
        const grant = { ...opt.item, uid: 'srv_vclaim_' + makeItemUid() };
        const dest = addItemToCharBag(char, grant, 'Bóveda del Reino');
        if (dest === 'gremory') gremNote = ' (enviado al Buzón Gremory)';
        if ((grant.plus || 0) > (char.records.maxPlus || 0)) char.records.maxPlus = grant.plus;
      } else if (opt.kind === 'box') {
        const box = createKundunBox(opt.boxTier || 2);
        box.uid = 'srv_vbox_' + makeItemUid();
        const dest = addItemToCharBag(char, box, 'Bóveda del Reino');
        if (dest === 'gremory') gremNote = ' (enviado al Buzón Gremory)';
      }

      v.claimed = true;
      v.claimedSlot = idx;
      return ok(`🏛 ¡Bóveda Semanal reclamada: ${opt.title} (+40 Cupones del Viajero)!${gremNote}`, {
        topic: 'quests',
        sound: 'levelup',
        banner: { title: '🏛 ¡BÓVEDA SEMANAL DEL REINO!', sub: `${opt.title} (+40 Cupones)`, color: '#facc15' }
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
