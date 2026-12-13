// Core RPG Game State, No-Reset Progression, Combat, Boss Mechanics, Quests, Chaos Machine, AH & PvP
import { CLASS_DATA, FACTION_DATA, MASTER_TREE, HEROIC_PATHS, APEX_TALENTS } from '../data/classes.js';
import {
  ZONES, MOB_TEMPLATES, QUESTS, REPUTATIONS, GOLDEN_INVASION_SPOTS, RESOURCE_NODES, MOSS_CHESTS,
  MYTHIC_ZONES, getActiveMythicAffixes, getMythicAffixesForLevel, MYTHIC_RATING_MILESTONES,
  PREY_CONTRACTS, getActiveSeasonalEvent, getRepTier,
  getActiveLegacyReturnEvent, getLegacyReturnXpBonus, LEGACY_RETURN_COSMETIC,
  ABYSS_MAX_TIER, ABYSS_LOOT_MAX_PLUS, ABYSS_TIERS, COMPANION_ROLES
} from '../data/world.js';
import { LORE_ENTRIES, LORE_STONES } from '../data/lore.js';
import {
  generateItem, createWingsItem, createPetItem, createKundunBox, rollKundunBoxReward,
  redeemSetTokenItem,
  canClassEquipItem, formatAllowedClasses, rollOpenWorldDropClass,
  makeItemUid, getItemEffectiveStats, getArmorSetBonuses, rollHarmonyOption,
  rollPvp380Option, SEED_SPHERES, calcSocketBonus, MATERIALS_INFO, PROFESSION_RECIPES,
  createDefaultWardrobe, extractWardrobeFromItems, mergeWardrobe,
  canCatalyzeToAncient, catalyzeItemToAncient, TRADING_POST_CATALOG,
  getItemDisplayName, getEquipmentVisuals, getEquipmentVisualSummary, RARITIES, SLOTS, JEWEL_INFO,
  CHAOS_RECIPES, SHOP_CATALOG, HONOR_SHOP_CATALOG, REP_REWARDS, ACHIEVEMENTS, generateAuctionListings,
  LOUIS_CUSTOM_SKINS, LOUIS_CLIENT_WINGS
} from '../data/items.js';
import { hexToRgb, terrainHeight, lerpAngle } from '../engine/math.js';
import { findNextWaypoint, resolveObstacleCollision } from './pathfinding.js';
import { findNearestMuWalkable, isMuSafeZone, onMuTerrainReady } from '../engine/muMapData.js';
import { sound } from '../engine/audio.js';
import {
  MAX_HERO_LEVEL,
  MAX_MYTHIC_LEVEL,
  LEGACY_KILLS_PER_RUN,
  isTalentPointLevel,
  getActiveSeasonInfo,
  MAX_PRESTIGE_RESETS,
  RESET_BONUS_STAT_POINTS,
  calcPrestigeResetZenCost,
  getPrestigeResetTitle,
  createDefaultPrestige,
  createDefaultBossDailyLocks,
  scaleMobCombatStats,
  xpForLevel,
  masterXpForLevel,
  getWeeklyCycleKey,
  createDefaultLegacyReturn,
  createDefaultAbyss,
  applyDiminishingReturns,
  calcUpgradeSuccessRate,
  calcChaosUpgradeCost,
  calcBoxFusionCost,
  HELPER_RATES,
  VAULT_TRACKS,
  getVaultCycleKey,
  createDefaultVault,
  createDefaultStash,
  MAX_STASH_SLOTS,
  MAX_GREMORY_SLOTS,
  PARTY_SUPPORT_BY_CLASS,
  SEAL_TIERS,
  SEAL_ORDER,
  SEAL_EXCHANGE_RATIO,
  createDefaultSeals,
  getSealUpgradeSpec,
  refreshCatalystCharges,
  calcMythicRunScore
} from '../../shared/rules.js';
import {
  createDefaultDaily,
  normalizeDaily,
  accrueRestedXp,
  consumeRestedXp,
  advanceDailyContracts,
  claimDailyLogin as claimDailyLoginShared,
  claimDailyContract as claimDailyContractShared,
  claimDailyBonus as claimDailyBonusShared,
  getLoginStatus,
  countDailyClaimables
} from '../../shared/daily.js';

function normalizeKeystone(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    level: Math.max(2, Math.min(MAX_MYTHIC_LEVEL, Number(r.level) || 2)),
    bestLevel: Math.max(0, Math.min(MAX_MYTHIC_LEVEL, Number(r.bestLevel ?? r.bestCleared) || 0)),
    scores: r.scores && typeof r.scores === 'object' ? { ...r.scores } : {},
    rating: Math.max(0, Math.round(Number(r.rating) || 0)),
    portals: r.portals && typeof r.portals === 'object' ? { ...r.portals } : {},
    claimedMilestones: r.claimedMilestones && typeof r.claimedMilestones === 'object' ? { ...r.claimedMilestones } : {}
  };
}

export const PVP_RANKS = [
  { name: 'Recluta', min: 0 },
  { name: 'Escudero', min: 200 },
  { name: 'Caballero', min: 550 },
  { name: 'Centurión', min: 1100 },
  { name: 'Señor de la Guerra', min: 2000 },
  { name: 'Gran Mariscal', min: 3500 }
];

export function getPvpRank(honor) {
  let r = PVP_RANKS[0];
  for (const x of PVP_RANKS) if (honor >= x.min) r = x;
  return r;
}

const SAVE_KEY = 'mu_s6_wow_fp_save_v1';
const DEFAULT_REPS = () => ({ lorencia: 0, elbeland: 0, noria: 0, devias: 0, atlans: 0, tarkan: 0, archangel: 0, pvp: 0 });
const STARTER_LORE = () => {
  const out = {};
  for (const entry of Object.values(LORE_ENTRIES)) {
    if (entry.starter) out[entry.id] = 1;
  }
  return out;
};

export class GameState {
  constructor() {
    this.started = false;
    this.zoneId = 'lorencia';
    this.classId = 'dk';
    this.factionId = 'alliance';
    this.playerName = 'Aldric';
    this.heroTitle = '';

    this.level = 1;
    this.xp = 0;
    this.masterLevel = 0;
    this.masterXp = 0;
    this.zen = 850;
    this.honor = 0;
    this.traderCoins = 50;
    this.hpPots = 10;
    this.mpPots = 10;
    this.sdPots = 6;

    this.statPoints = 15;
    this.muStats = { str: 0, agi: 0, vit: 0, ene: 0, cmd: 0 };

    this.talentPoints = 1;
    this.masterPoints = 0;
    this.talents = {};
    this.masterTalents = {};
    this.heroicPath = null;
    this.apexPoints = 0;
    this.apexSpentTalent = 0;
    this.apexSpentMaster = 0;

    this.jewels = { bless: 3, soul: 1, chaos: 2, life: 1, harmony: 1 };
    const defSeals = createDefaultSeals();
    this.seals = defSeals.seals;
    this.sealCap = defSeals.sealCap;
    this.bossPity = {};
    this.bossTokenPity = {};
    this.bossDailyLocks = createDefaultBossDailyLocks();
    this.prestige = createDefaultPrestige();
    this.seasonKey = getActiveSeasonInfo().seasonKey;
    this.seasonHistory = {};
    this.legacyReturn = createDefaultLegacyReturn();
    this.abyss = createDefaultAbyss();
    this.abyssRun = null;
    this.interruptMissFlash = null;
    this.seedSpheres = { fire: 0, water: 0, ice: 0, wind: 0, lightning: 0, earth: 0 };
    this.materials = { ore: 0, crystal: 0, herb: 0, essence: 0 };
    this.professions = { mining: 1, herbalism: 1, alchemy: 1, jewelcraft: 1 };
    this.transmog = { hideHelm: false, helm: null, armor: null, pants: null, gloves: null, boots: null, weapon: null, offhand: null, wings: null };
    this.localWardrobe = createDefaultWardrobe();
    this.gremory = [];
    this.keystone = normalizeKeystone();
    this.catalyst = refreshCatalystCharges(null);
    this.prey = null;
    this.unlockedTitles = [];
    this.warbandMentors = { count: 0, xpBonus: 0, freeMode: false };
    this.seasonalEvent = getActiveSeasonalEvent();
    this.nodeCooldowns = {};
    this.equipment = { weapon: null, offhand: null, helm: null, armor: null, pants: null, gloves: null, boots: null, ring: null, trinket: null, wings: null, pet: null };
    this.inventory = [];

    this.reputations = DEFAULT_REPS();
    this.activeQuests = {}; // id -> { progress }
    this.completedQuests = {};
    this.discoveredLore = STARTER_LORE();
    this.discoveredStones = {};
    this.visitedZones = { lorencia: true };
    this.talkedNpcs = {};
    this.talkingNpcId = null;
    this.achievements = {}; // achId -> timestamp
    this.records = { kills: 0, bossKills: 0, goldenKills: 0, combos: 0, interrupts: 0, boxesOpened: 0, maxPlus: 3, dpsPeak: 0, bossIds: {} };
    this.vault = createDefaultVault();
    this.daily = createDefaultDaily();
    this.pingMs = 0;
    this.guild = null;
    this.pendingGuildInvite = null;
    this.pendingTradeInvite = null;
    this.activeTrade = null;
    this.isAdmin = false;
    this.castSeq = 1;
    this.tutorial = { step: 0, done: false };

    this.auctionListings = [];
    this.auctionHistory = [];
    this.myListings = [];
    this.chatLog = [];
    this.floatingTexts = [];
    this.banners = [];

    // Live 3D entities (cameraMode: 0 = 1ª Persona, 1 = 3ª Persona, 2 = Clásica MU Isométrica)
    this.player = {
      x: 0, y: 2.15, z: 0, vy: 0,
      yaw: Math.PI * 0.5, facingYaw: Math.PI * 0.5, pitch: -0.04,
      hp: 220, maxHp: 220, mp: 90, maxMp: 90, sd: 140, maxSd: 140,
      grounded: true, isMoving: false, sprinting: false, inSafeZone: true, hitFlash: 0,
      stunTimer: 0, townPortalCd: 0, trinketProcAt: 0, trinketDefProcAt: 0,
      raidUtilCd: 0, satedRemain: 0, battleRezRemain: 0,
      walkPhase: 0, attackAnim: 0, attackStyle: 'slash', attackColor: '#ff944d', attackSeq: 0, camShake: 0,
      cameraMode: 0,
      thirdPerson: false,
      buffs: {},
      cooldowns: {},
      casting: null, // { skill, elapsed, duration, targetId }
      combo: { step: 0, timer: 0 },
      activeProc: null, // { slot, name, desc, dmgBonus, remain, dur }
      inCombat: 0
    };

    // MU Season 6 Helper (Auto-Hunt / Auto-Pot / Auto-Loot Assistant — balanced 75% XP / 80% Zen + maintenance Zen)
    this.helper = { enabled: false, range: 28, autoPotHp: 0.55, autoPotMp: 0.28, autoPotSd: 0.35, tickCd: 0, costAccum: 0 };
    this.combatLogDps = [];
    this.liveDps = 0;
    this.goldenEvent = { active: false, zoneId: null, mobName: '', label: '', remain: 0, nextIn: 140 };
    this.crywolfEvent = { active: false, zoneId: 'crywolf', wave: 0, maxWaves: 3, scale: 1, remain: 0, nextIn: 300, altars: [], blessingActive: false, blessingUntil: 0, blessingRemainSec: 0 };
    this.devilSquareEvent = { active: false, zoneId: 'devilsquare', wave: 0, maxWaves: 4, score: 0, remain: 0, mobsAlive: 0, lastResult: null };
    this.chaosCastleEvent = { active: false, zoneId: 'chaoscastle', cx: 0, cz: 0, phase: 0, maxPhases: 3, safeRadius: 28, remain: 0, mobsAlive: 0, lastResult: null };
    this.illusionTempleEvent = { active: false, zoneId: 'illusiontemple', phase: 0, maxPhases: 3, relicsSecured: 0, score: 0, remain: 0, aliveMobs: 0, lastResult: null };
    this.doppelgangerEvent = { active: false, zoneId: 'doppelganger', wave: 0, maxWaves: 3, score: 0, remain: 0, aliveMobs: 0, lastResult: null };
    this.imperialGuardianEvent = { active: false, zoneId: 'imperialguardian', stage: 0, maxStages: 3, score: 0, remain: 0, aliveMobs: 0, lastResult: null };
    this.mythicState = { affixes: getActiveMythicAffixes(), activeRuns: {} };
    this.lfgListings = [];
    this.siegeState = null;

    this.targetId = null;
    this.mobs = [];
    this.drops = [];
    this.vfx = [];
    this.telegraphs = [];
    this.capturePoints = [];
    this.pvpScore = { ally: 0, enemy: 0 };

    this.uidCounter = 1;
    this.pvpKills = 0;
    this.regenTimer = 0;
    this.ambientChatTimer = 18;
    this.ahTickTimer = 15;
    this.saveTimer = 12;
    this.lastSaveAt = 0;
    this.lastCloudSendAt = 0;
    this.lastCloudSaveAt = 0;
    this.onUiNotify = null;
    this.onSaveNotify = null;

    // Multiplayer Real-Time State
    this.net = null;
    this.onlineMode = false;
    this.myNetId = null;
    this.accountKey = null;
    this.activeCharId = null;
    this.accountCharacters = [];
    this.accountStash = createDefaultStash();
    this.remotePlayers = new Map(); // id -> remote player entity
    this.roster = [];               // global online player summary
    this.party = null;              // { id, leaderId, members: [...] }
    this.pendingPartyInvite = null; // { fromId, fromName, partyId }
    this.activeReadyCheck = null;   // NDui party ready check state
    this.lastPvpAttackerId = null;
    this.killStreak = 0;
    this.killStreakRemain = 0;
    this.zenSessionEarned = 0;
    this.sessionStartedAt = Date.now();

    // Snap player & offline mobs onto exact MU terrain height/walkability the instant terrain.bin loads!
    onMuTerrainReady(zId => {
      if (zId !== this.zoneId) return;
      const safeP = findNearestMuWalkable(zId, this.player.x, this.player.z, { avoidSafe: false, maxRadiusTiles: 16 });
      this.player.x = safeP.x;
      this.player.z = safeP.z;
      this.player.y = terrainHeight(zId, safeP.x, safeP.z);
      if (!this.onlineMode) {
        const def = ZONES[zId];
        for (const m of this.mobs) {
          if (m.dead) continue;
          const sp = findNearestMuWalkable(zId, m.x, m.z, { avoidSafe: def?.type === 'open' || zId === 'kanturu', maxRadiusTiles: 16 });
          m.x = sp.x; m.z = sp.z; m.y = terrainHeight(zId, sp.x, sp.z);
        }
      }
    });
  }

  cycleCameraMode() {
    this.player.cameraMode = ((this.player.cameraMode || 0) + 1) % 3;
    this.player.thirdPerson = this.player.cameraMode > 0;
    return this.player.cameraMode;
  }

  getVisualSummary() {
    return getEquipmentVisualSummary(this.equipment, this.classId, this.transmog);
  }

  get classData() { return CLASS_DATA[this.classId]; }
  get factionData() { return FACTION_DATA[this.factionId]; }

  xpForNextLevel(lv = this.level) {
    return xpForLevel(lv);
  }

  masterXpForNext(mlv = this.masterLevel) {
    return masterXpForLevel(mlv);
  }

  serializeCharacter() {
    return {
      playerName: this.playerName, heroTitle: this.heroTitle || '',
      classId: this.classId, factionId: this.factionId,
      zoneId: this.zoneId, level: this.level, xp: this.xp,
      masterLevel: this.masterLevel, masterXp: this.masterXp,
      zen: this.zen, honor: this.honor, traderCoins: this.traderCoins ?? 50, pvpKills: this.pvpKills || 0,
      hpPots: this.hpPots, mpPots: this.mpPots, sdPots: this.sdPots ?? 6,
      statPoints: this.statPoints ?? 0,
      muStats: this.muStats || { str: 0, agi: 0, vit: 0, ene: 0, cmd: 0 },
      talentPoints: this.talentPoints, masterPoints: this.masterPoints,
      talents: this.talents, masterTalents: this.masterTalents,
      heroicPath: this.heroicPath || null,
      apexPoints: this.apexPoints || 0,
      apexSpentTalent: this.apexSpentTalent || 0,
      apexSpentMaster: this.apexSpentMaster || 0,
      jewels: this.jewels,
      seals: this.seals || createDefaultSeals().seals,
      sealCap: this.sealCap || createDefaultSeals().sealCap,
      bossPity: this.bossPity || {},
      bossTokenPity: this.bossTokenPity || {},
      bossDailyLocks: this.bossDailyLocks || createDefaultBossDailyLocks(),
      prestige: this.prestige || createDefaultPrestige(),
      seasonKey: this.seasonKey || getActiveSeasonInfo().seasonKey,
      seasonHistory: this.seasonHistory || {},
      legacyReturn: this.legacyReturn || createDefaultLegacyReturn(),
      abyss: this.abyss || createDefaultAbyss(),
      seedSpheres: this.seedSpheres || { fire: 0, water: 0, ice: 0, wind: 0, lightning: 0, earth: 0 },
      materials: this.materials || { ore: 0, crystal: 0, herb: 0, essence: 0 },
      professions: this.professions || { mining: 1, herbalism: 1, alchemy: 1, jewelcraft: 1 },
      transmog: this.transmog || { hideHelm: false, helm: null, armor: null, pants: null, gloves: null, boots: null, weapon: null, offhand: null, wings: null },
      localWardrobe: this.localWardrobe || createDefaultWardrobe(),
      gremory: Array.isArray(this.gremory) ? this.gremory : [],
      keystone: normalizeKeystone(this.keystone),
      catalyst: refreshCatalystCharges(this.catalyst),
      prey: this.prey || null,
      unlockedTitles: Array.isArray(this.unlockedTitles) ? this.unlockedTitles : [],
      equipment: this.equipment, inventory: this.inventory,
      reputations: this.reputations, activeQuests: this.activeQuests, completedQuests: this.completedQuests,
      discoveredLore: this.discoveredLore || STARTER_LORE(),
      discoveredStones: this.discoveredStones || {},
      visitedZones: this.visitedZones || { lorencia: true },
      talkedNpcs: this.talkedNpcs || {},
      achievements: this.achievements || {},
      records: this.records || { kills: 0, bossKills: 0, goldenKills: 0, combos: 0, interrupts: 0, boxesOpened: 0, maxPlus: 3, dpsPeak: 0, bossIds: {} },
      vault: this.ensureLocalVault(),
      daily: this.ensureDaily(),
      tutorial: this.tutorial || { step: 0, done: false },
      px: +this.player.x.toFixed(2), pz: +this.player.z.toFixed(2), pyaw: +this.player.yaw.toFixed(3),
      savedAt: Date.now()
    };
  }

  isCrywolfBlessingActive() {
    const ev = this.crywolfEvent;
    if (!ev) return false;
    return !!(ev.blessingActive || (ev.blessingUntil && ev.blessingUntil > Date.now()));
  }

  ensureLocalVault() {
    const cycle = getVaultCycleKey();
    if (!this.vault || typeof this.vault !== 'object' || this.vault.cycleKey !== cycle) {
      this.vault = createDefaultVault(cycle);
    }
    if (!this.vault.progress) this.vault.progress = { hunt: 0, boss: 0, events: 0 };
    if (!Array.isArray(this.vault.options)) this.vault.options = [];
    return this.vault;
  }

  applyStashSync(raw) {
    const base = createDefaultStash();
    if (!raw || typeof raw !== 'object') {
      this.accountStash = base;
      return this.accountStash;
    }
    const j = raw.jewels && typeof raw.jewels === 'object' ? raw.jewels : {};
    this.accountStash = {
      zen: Math.max(0, Math.floor(Number(raw.zen) || 0)),
      jewels: {
        bless: Math.max(0, Math.floor(Number(j.bless) || 0)),
        soul: Math.max(0, Math.floor(Number(j.soul) || 0)),
        chaos: Math.max(0, Math.floor(Number(j.chaos) || 0)),
        life: Math.max(0, Math.floor(Number(j.life) || 0)),
        harmony: Math.max(0, Math.floor(Number(j.harmony) || 0))
      },
      items: Array.isArray(raw.items) ? raw.items.filter(Boolean).slice(0, MAX_STASH_SLOTS) : [],
      wardrobe: raw.wardrobe && typeof raw.wardrobe === 'object'
        ? mergeWardrobe(createDefaultWardrobe(), raw.wardrobe)
        : (this.accountStash?.wardrobe || createDefaultWardrobe())
    };
    return this.accountStash;
  }

  getUnlockedWardrobe() {
    const fromAccount = this.accountStash?.wardrobe && typeof this.accountStash.wardrobe === 'object'
      ? this.accountStash.wardrobe
      : createDefaultWardrobe();
    const mergedBase = this.localWardrobe && typeof this.localWardrobe === 'object'
      ? mergeWardrobe(fromAccount, this.localWardrobe)
      : fromAccount;
    const localItems = [
      ...Object.values(this.equipment || {}).filter(Boolean),
      ...(this.inventory || []).filter(Boolean),
      ...(this.accountStash?.items || []).filter(Boolean)
    ];
    return mergeWardrobe(mergedBase, extractWardrobeFromItems(localItems, this.classId));
  }

  stashDepositItem(itemUid) {
    if (!this.onlineMode || !this.accountKey || !this.net?.connected) {
      return { ok: false, msg: 'Inicia sesión con una cuenta registrada en línea para usar el Baúl Compartido.' };
    }
    const itm = this.inventory.find(i => i && i.uid === itemUid);
    if (!itm) return { ok: false, msg: 'El objeto no está en tu mochila.' };
    if (!itm.isBox && itm.slot !== 'box' && (itm.bind === 'BoP' || itm.bound)) {
      return { ok: false, msg: 'Los objetos Ligados al Recoger (BoP) no pueden guardarse en el Baúl Compartido.' };
    }
    this.net.sendStashAction({ action: 'deposit_item', itemUid });
    return { ok: true, msg: 'Guardando objeto en el Baúl Compartido...' };
  }

  stashWithdrawItem(itemUid) {
    if (!this.onlineMode || !this.accountKey || !this.net?.connected) {
      return { ok: false, msg: 'Inicia sesión con una cuenta registrada en línea para usar el Baúl Compartido.' };
    }
    this.net.sendStashAction({ action: 'withdraw_item', itemUid });
    return { ok: true, msg: 'Retirando objeto del Baúl Compartido...' };
  }

  stashTransferZen(mode, amount) {
    if (!this.onlineMode || !this.accountKey || !this.net?.connected) {
      return { ok: false, msg: 'Inicia sesión con una cuenta registrada en línea para transferir Zen.' };
    }
    const amt = Math.max(0, Math.floor(Number(amount) || 0));
    if (amt < 1) return { ok: false, msg: 'Ingresa una cantidad de Zen mayor a 0.' };
    const action = mode === 'withdraw' ? 'withdraw_zen' : 'deposit_zen';
    this.net.sendStashAction({ action, amount: amt });
    return { ok: true, msg: mode === 'withdraw' ? 'Retirando Zen del Baúl...' : 'Depositando Zen en el Baúl...' };
  }

  stashTransferJewel(mode, jewelKey, qty = 1) {
    if (!this.onlineMode || !this.accountKey || !this.net?.connected) {
      return { ok: false, msg: 'Inicia sesión con una cuenta registrada en línea para transferir Joyas.' };
    }
    const action = mode === 'withdraw' ? 'withdraw_jewel' : 'deposit_jewel';
    this.net.sendStashAction({ action, jewelKey, qty: Math.max(1, Math.floor(Number(qty) || 1)) });
    return { ok: true, msg: mode === 'withdraw' ? 'Retirando joya del Baúl...' : 'Depositando joya en el Baúl...' };
  }

  // Non-economic preferences & position snapshot sent to server save_char / /api/save
  serializeClientPrefs() {
    return {
      heroTitle: this.heroTitle || '',
      zoneId: this.zoneId,
      px: +this.player.x.toFixed(2),
      pz: +this.player.z.toFixed(2),
      pyaw: +this.player.yaw.toFixed(3),
      discoveredLore: this.discoveredLore || STARTER_LORE(),
      visitedZones: this.visitedZones || { lorencia: true },
      uiPrefs: { thirdPerson: !!this.player.thirdPerson },
      savedAt: Date.now()
    };
  }

  // Applies authoritative server character state in-place without teleporting or re-mounting the current zone
  applyAuthoritativeSync(d) {
    if (!d || typeof d !== 'object') return;
    const prevLv = this.level;
    const prevMl = this.masterLevel;
    this.level = Math.max(1, Math.min(60, Number(d.level) || this.level));
    this.xp = Math.max(0, Number(d.xp) || 0);
    this.masterLevel = Math.max(0, Math.min(40, Number(d.masterLevel) || 0));
    this.masterXp = Math.max(0, Number(d.masterXp) || 0);
    this.zen = Math.max(0, Math.floor(Number(d.zen) || 0));
    this.honor = Math.max(0, Math.floor(Number(d.honor) || 0));
    if (Number.isFinite(Number(d.traderCoins))) this.traderCoins = Math.max(0, Math.floor(Number(d.traderCoins)));
    this.pvpKills = Math.max(0, Math.floor(Number(d.pvpKills) || 0));
    if (Number.isFinite(Number(d.hpPots))) this.hpPots = Math.max(0, Math.floor(Number(d.hpPots)));
    if (Number.isFinite(Number(d.mpPots))) this.mpPots = Math.max(0, Math.floor(Number(d.mpPots)));
    if (Number.isFinite(Number(d.sdPots))) this.sdPots = Math.max(0, Math.floor(Number(d.sdPots)));
    if (Number.isFinite(Number(d.statPoints))) this.statPoints = Math.max(0, Math.floor(Number(d.statPoints)));
    if (d.muStats && typeof d.muStats === 'object') this.muStats = { str: 0, agi: 0, vit: 0, ene: 0, cmd: 0, ...d.muStats };
    if (Number.isFinite(Number(d.talentPoints))) this.talentPoints = Math.max(0, Math.floor(Number(d.talentPoints)));
    if (Number.isFinite(Number(d.masterPoints))) this.masterPoints = Math.max(0, Math.floor(Number(d.masterPoints)));
    if (d.talents && typeof d.talents === 'object') this.talents = { ...d.talents };
    if (d.masterTalents && typeof d.masterTalents === 'object') this.masterTalents = { ...d.masterTalents };
    if (d.heroicPath !== undefined) this.heroicPath = d.heroicPath || null;
    if (Number.isFinite(Number(d.apexPoints))) this.apexPoints = Math.max(0, Math.min(4, Math.floor(Number(d.apexPoints))));
    if (Number.isFinite(Number(d.apexSpentTalent))) this.apexSpentTalent = Math.max(0, Math.floor(Number(d.apexSpentTalent)));
    if (Number.isFinite(Number(d.apexSpentMaster))) this.apexSpentMaster = Math.max(0, Math.floor(Number(d.apexSpentMaster)));
    if (d.jewels && typeof d.jewels === 'object') this.jewels = { bless: 0, soul: 0, chaos: 0, life: 0, harmony: 0, ...d.jewels };
    if (d.seals && typeof d.seals === 'object') this.seals = { world: 0, dungeon: 0, mythic: 0, raid: 0, ...d.seals };
    if (d.sealCap && typeof d.sealCap === 'object') {
      const defCap = createDefaultSeals().sealCap;
      this.sealCap = {
        startWeek: Number.isFinite(Number(d.sealCap.startWeek)) ? Math.floor(Number(d.sealCap.startWeek)) : defCap.startWeek,
        earned: { world: 0, dungeon: 0, mythic: 0, raid: 0, ...(d.sealCap.earned || {}) }
      };
    }
    if (d.bossPity && typeof d.bossPity === 'object') this.bossPity = { ...d.bossPity };
    if (d.bossTokenPity && typeof d.bossTokenPity === 'object') this.bossTokenPity = { ...d.bossTokenPity };
    if (d.bossDailyLocks && typeof d.bossDailyLocks === 'object') {
      this.bossDailyLocks = { ...createDefaultBossDailyLocks(), ...d.bossDailyLocks, killed: { ...(d.bossDailyLocks.killed || {}) } };
    }
    if (d.prestige && typeof d.prestige === 'object') {
      this.prestige = { ...createDefaultPrestige(), ...d.prestige };
    }
    if (typeof d.seasonKey === 'string' && d.seasonKey) this.seasonKey = d.seasonKey;
    if (d.seasonHistory && typeof d.seasonHistory === 'object') this.seasonHistory = { ...d.seasonHistory };
    if (d.legacyReturn && typeof d.legacyReturn === 'object') {
      this.legacyReturn = { ...createDefaultLegacyReturn(), ...d.legacyReturn };
    }
    if (d.abyss && typeof d.abyss === 'object') {
      this.abyss = { ...createDefaultAbyss(), ...d.abyss };
    }
    if (d.seedSpheres && typeof d.seedSpheres === 'object') this.seedSpheres = { fire: 0, water: 0, ice: 0, wind: 0, lightning: 0, earth: 0, ...d.seedSpheres };
    if (d.materials && typeof d.materials === 'object') this.materials = { ore: 0, crystal: 0, herb: 0, essence: 0, ...d.materials };
    if (d.professions && typeof d.professions === 'object') this.professions = { mining: 1, herbalism: 1, alchemy: 1, jewelcraft: 1, ...d.professions };
    if (d.transmog && typeof d.transmog === 'object') this.transmog = { hideHelm: false, helm: null, armor: null, pants: null, gloves: null, boots: null, weapon: null, offhand: null, wings: null, ...d.transmog };
    if (d.localWardrobe && typeof d.localWardrobe === 'object') this.localWardrobe = mergeWardrobe(createDefaultWardrobe(), d.localWardrobe);
    if (Array.isArray(d.gremory)) this.gremory = d.gremory.filter(Boolean).slice(0, MAX_GREMORY_SLOTS);
    if (d.keystone && typeof d.keystone === 'object') this.keystone = normalizeKeystone(d.keystone);
    if (d.catalyst && typeof d.catalyst === 'object') this.catalyst = refreshCatalystCharges(d.catalyst);
    if (d.prey !== undefined) this.prey = d.prey && d.prey.active ? { ...d.prey } : null;
    if (Array.isArray(d.unlockedTitles)) this.unlockedTitles = [...new Set(d.unlockedTitles.filter(Boolean))];
    if (d.equipment && typeof d.equipment === 'object') this.equipment = { ...d.equipment };
    if (Array.isArray(d.inventory)) this.inventory = d.inventory.map(it => (it ? { ...it } : null)).filter(Boolean);
    if (d.reputations && typeof d.reputations === 'object') this.reputations = { ...DEFAULT_REPS(), ...d.reputations };
    if (d.activeQuests && typeof d.activeQuests === 'object') this.activeQuests = { ...d.activeQuests };
    if (d.completedQuests && typeof d.completedQuests === 'object') this.completedQuests = { ...d.completedQuests };
    if (d.discoveredLore && typeof d.discoveredLore === 'object') this.discoveredLore = { ...STARTER_LORE(), ...d.discoveredLore };
    if (d.discoveredStones && typeof d.discoveredStones === 'object') this.discoveredStones = { ...d.discoveredStones };
    if (d.visitedZones && typeof d.visitedZones === 'object') this.visitedZones = { lorencia: true, ...d.visitedZones };
    if (d.talkedNpcs && typeof d.talkedNpcs === 'object') this.talkedNpcs = { ...d.talkedNpcs };
    if (d.achievements && typeof d.achievements === 'object') this.achievements = { ...d.achievements };
    if (d.records && typeof d.records === 'object') this.records = { ...this.records, ...d.records };
    if (d.vault && typeof d.vault === 'object') this.vault = { ...createDefaultVault(), ...d.vault };
    if (d.daily && typeof d.daily === 'object') {
      this.dailySeedKey = d.charId || d.playerName || this.playerName;
      this.daily = normalizeDaily(d.daily, { level: this.level, seedKey: this.dailySeedKey });
    }
    if (d.tutorial && typeof d.tutorial === 'object') this.tutorial = { step: Number(d.tutorial.step) || 0, done: !!d.tutorial.done };
    if (typeof d.heroTitle === 'string') this.heroTitle = d.heroTitle;

    this.sanitizeItems();
    const leveledUp = this.level > prevLv || this.masterLevel > prevMl;
    this.recalcStats(leveledUp);
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.serializeCharacter())); } catch {}
  }

  sanitizeItems() {
    const seen = new Set();
    const fixItem = (itm, fallbackSlot = null) => {
      if (!itm || typeof itm !== 'object') return null;
      const rarity = RARITIES[itm.rarity] ? itm.rarity : 'common';
      let uid = typeof itm.uid === 'string' && itm.uid.trim() ? itm.uid : makeItemUid();
      if (seen.has(uid)) uid = makeItemUid();
      seen.add(uid);
      if (itm.isBox || itm.slot === 'box') {
        const boxTier = Math.max(1, Math.min(5, Number(itm.boxTier) || 1));
        return {
          ...itm,
          uid,
          slot: 'box',
          isBox: true,
          boxTier,
          rarity,
          name: itm.name || `Box of Kundun +${boxTier}`,
          iLvl: Number.isFinite(Number(itm.iLvl)) ? Number(itm.iLvl) : boxTier * 15,
          plus: 0,
          addOpt: 0,
          value: Math.max(50, Math.round(Number(itm.value) || boxTier * 350)),
          stats: {},
          excOptions: []
        };
      }
      const slot = SLOTS[itm.slot] ? itm.slot : (SLOTS[fallbackSlot] ? fallbackSlot : 'ring');
      return {
        ...itm,
        uid,
        slot,
        rarity,
        name: itm.name || SLOTS[slot].name,
        iLvl: Number.isFinite(Number(itm.iLvl)) ? Number(itm.iLvl) : 1,
        plus: Math.max(0, Math.min(15, Number(itm.plus) || 0)),
        addOpt: Math.max(0, Math.min(16, Number(itm.addOpt) || 0)),
        value: Math.max(10, Math.round(Number(itm.value) || 50)),
        stats: itm.stats && typeof itm.stats === 'object' ? itm.stats : {},
        excOptions: Array.isArray(itm.excOptions) ? itm.excOptions : []
      };
    };

    const nextEq = {};
    const rawEq = this.equipment && typeof this.equipment === 'object' ? this.equipment : {};
    for (const sl of Object.keys(SLOTS)) {
      const fixed = fixItem(rawEq[sl], sl);
      nextEq[sl] = fixed && !fixed.isBox ? fixed : null;
    }
    this.equipment = nextEq;

    const rawInv = Array.isArray(this.inventory) ? this.inventory : [];
    const nextInv = [];
    for (const raw of rawInv) {
      const fixed = fixItem(raw);
      if (fixed) nextInv.push(fixed);
    }
    this.inventory = nextInv.slice(0, 32);
  }

  addItemToInventory(itm, overflowSource = null) {
    if (!itm) return false;
    const used = new Set([
      ...Object.values(this.equipment).filter(Boolean).map(i => i.uid),
      ...this.inventory.map(i => i.uid)
    ]);
    const copy = { ...itm };
    if (!copy.uid || used.has(copy.uid)) copy.uid = makeItemUid();
    if (this.inventory.length >= 32) {
      if (overflowSource && Array.isArray(this.gremory) && this.gremory.length < MAX_GREMORY_SLOTS) {
        this.gremory.push({ id: 'grm_' + makeItemUid(), item: copy, source: overflowSource, createdAt: Date.now() });
        this.addChat('loot', `📬 [Gremory Case] Mochila llena: [${getItemDisplayName(copy)}] enviado al Buzón [B].`);
        return true;
      }
      return false;
    }
    this.inventory.push(copy);
    return true;
  }

  applyCharacterData(d) {
    const lv = Math.max(1, Math.min(60, Number(d.level) || 1));
    const hasMuStats = d.muStats && typeof d.muStats === 'object';
    const rawMu = hasMuStats ? d.muStats : { str: 0, agi: 0, vit: 0, ene: 0, cmd: 0 };
    const cleanMu = {
      str: Math.max(0, Math.round(Number(rawMu.str) || 0)),
      agi: Math.max(0, Math.round(Number(rawMu.agi) || 0)),
      vit: Math.max(0, Math.round(Number(rawMu.vit) || 0)),
      ene: Math.max(0, Math.round(Number(rawMu.ene) || 0)),
      cmd: Math.max(0, Math.round(Number(rawMu.cmd) || 0))
    };
    const retroStatPts = Number.isFinite(Number(d.statPoints))
      ? Math.max(0, Math.round(Number(d.statPoints)))
      : Math.max(0, 15 + (lv - 1) * 5 - (cleanMu.str + cleanMu.agi + cleanMu.vit + cleanMu.ene + cleanMu.cmd));

    Object.assign(this, {
      activeCharId: d.charId || this.activeCharId || null,
      playerName: d.playerName || 'Héroe',
      heroTitle: d.heroTitle || '',
      classId: CLASS_DATA[d.classId] ? d.classId : 'dk',
      factionId: FACTION_DATA[d.factionId] ? d.factionId : 'alliance',
      level: lv, xp: d.xp || 0,
      masterLevel: d.masterLevel || 0, masterXp: d.masterXp || 0,
      zen: d.zen ?? 900, honor: d.honor || 0, traderCoins: d.traderCoins ?? 50, pvpKills: d.pvpKills || 0,
      hpPots: d.hpPots ?? 10, mpPots: d.mpPots ?? 10, sdPots: d.sdPots ?? 6,
      statPoints: retroStatPts,
      muStats: cleanMu,
      talentPoints: d.talentPoints ?? 0, masterPoints: d.masterPoints ?? 0,
      talents: d.talents || {}, masterTalents: d.masterTalents || {},
      heroicPath: d.heroicPath || null,
      apexPoints: Math.max(0, Math.min(4, Number(d.apexPoints) || 0)),
      apexSpentTalent: Math.max(0, Number(d.apexSpentTalent) || 0),
      apexSpentMaster: Math.max(0, Number(d.apexSpentMaster) || 0),
      jewels: d.jewels || { bless: 2, soul: 1, chaos: 1, life: 1, harmony: 0 },
      seals: { world: 0, dungeon: 0, mythic: 0, raid: 0, ...(d.seals && typeof d.seals === 'object' ? d.seals : {}) },
      sealCap: d.sealCap && typeof d.sealCap === 'object'
        ? {
            startWeek: Number.isFinite(Number(d.sealCap.startWeek)) ? Math.floor(Number(d.sealCap.startWeek)) : createDefaultSeals().sealCap.startWeek,
            earned: { world: 0, dungeon: 0, mythic: 0, raid: 0, ...(d.sealCap.earned || {}) }
          }
        : createDefaultSeals().sealCap,
      bossPity: d.bossPity && typeof d.bossPity === 'object' ? { ...d.bossPity } : {},
      bossTokenPity: d.bossTokenPity && typeof d.bossTokenPity === 'object' ? { ...d.bossTokenPity } : {},
      bossDailyLocks: d.bossDailyLocks && typeof d.bossDailyLocks === 'object' ? { ...createDefaultBossDailyLocks(), ...d.bossDailyLocks, killed: { ...(d.bossDailyLocks.killed || {}) } } : createDefaultBossDailyLocks(),
      prestige: d.prestige && typeof d.prestige === 'object' ? { ...createDefaultPrestige(), ...d.prestige } : createDefaultPrestige(),
      seasonKey: typeof d.seasonKey === 'string' && d.seasonKey ? d.seasonKey : getActiveSeasonInfo().seasonKey,
      seasonHistory: d.seasonHistory && typeof d.seasonHistory === 'object' ? { ...d.seasonHistory } : {},
      legacyReturn: d.legacyReturn && typeof d.legacyReturn === 'object' ? { ...createDefaultLegacyReturn(), ...d.legacyReturn } : createDefaultLegacyReturn(),
      abyss: d.abyss && typeof d.abyss === 'object' ? { ...createDefaultAbyss(), ...d.abyss } : createDefaultAbyss(),
      seedSpheres: { fire: 0, water: 0, ice: 0, wind: 0, lightning: 0, earth: 0, ...(d.seedSpheres && typeof d.seedSpheres === 'object' ? d.seedSpheres : {}) },
      materials: { ore: 0, crystal: 0, herb: 0, essence: 0, ...(d.materials && typeof d.materials === 'object' ? d.materials : {}) },
      professions: { mining: 1, herbalism: 1, alchemy: 1, jewelcraft: 1, ...(d.professions && typeof d.professions === 'object' ? d.professions : {}) },
      transmog: { hideHelm: false, helm: null, armor: null, pants: null, gloves: null, boots: null, weapon: null, offhand: null, wings: null, ...(d.transmog && typeof d.transmog === 'object' ? d.transmog : {}) },
      localWardrobe: d.localWardrobe && typeof d.localWardrobe === 'object' ? mergeWardrobe(createDefaultWardrobe(), d.localWardrobe) : createDefaultWardrobe(),
      gremory: Array.isArray(d.gremory) ? d.gremory.filter(Boolean).slice(0, MAX_GREMORY_SLOTS) : [],
      keystone: normalizeKeystone(d.keystone),
      catalyst: refreshCatalystCharges(d.catalyst),
      prey: d.prey && d.prey.active ? { ...d.prey } : null,
      unlockedTitles: Array.isArray(d.unlockedTitles) ? [...new Set(d.unlockedTitles.filter(Boolean))] : [],
      seasonalEvent: getActiveSeasonalEvent(),
      equipment: d.equipment || this.equipment,
      inventory: d.inventory || [],
      reputations: { ...DEFAULT_REPS(), ...(d.reputations && typeof d.reputations === 'object' ? d.reputations : {}) },
      activeQuests: d.activeQuests || {},
      completedQuests: d.completedQuests || {},
      discoveredLore: { ...STARTER_LORE(), ...(d.discoveredLore && typeof d.discoveredLore === 'object' ? d.discoveredLore : {}) },
      discoveredStones: d.discoveredStones && typeof d.discoveredStones === 'object' ? d.discoveredStones : {},
      visitedZones: { lorencia: true, ...(d.visitedZones && typeof d.visitedZones === 'object' ? d.visitedZones : {}) },
      talkedNpcs: d.talkedNpcs && typeof d.talkedNpcs === 'object' ? d.talkedNpcs : {},
      achievements: d.achievements && typeof d.achievements === 'object' ? d.achievements : {},
      records: {
        kills: 0, bossKills: 0, goldenKills: 0, combos: 0, interrupts: 0, boxesOpened: 0, maxPlus: 3, dpsPeak: 0, bossIds: {},
        ...(d.records && typeof d.records === 'object' ? d.records : {})
      },
      vault: d.vault && typeof d.vault === 'object' ? { ...createDefaultVault(), ...d.vault } : createDefaultVault(),
      tutorial: d.tutorial && typeof d.tutorial === 'object' ? { step: Number(d.tutorial.step) || 0, done: !!d.tutorial.done } : { step: 5, done: (d.level || 1) >= 4 }
    });
    this.sanitizeItems();
    if (!this.onlineMode) this.auctionListings = generateAuctionListings(this.level, this.classId);
    this.recalcStats(true);
    const targetZone = ZONES[d.zoneId] ? d.zoneId : 'lorencia';
    this.enterZone(targetZone);
    if (Number.isFinite(d.px) && Number.isFinite(d.pz) && Math.abs(d.px) < 350 && Math.abs(d.pz) < 350) {
      const safeP = findNearestMuWalkable(targetZone, d.px, d.pz, { avoidSafe: false, maxRadiusTiles: 16 });
      this.player.x = safeP.x;
      this.player.z = safeP.z;
      this.player.y = terrainHeight(targetZone, safeP.x, safeP.z);
      if (Number.isFinite(d.pyaw)) {
        this.player.yaw = d.pyaw;
        this.player.facingYaw = d.pyaw;
      }
    }
    this.dailySeedKey = d.charId || d.playerName || this.playerName;
    this.daily = normalizeDaily(d.daily, { level: this.level, seedKey: this.dailySeedKey });
    if (!this.onlineMode) {
      const restedGain = accrueRestedXp(this.daily, this.level, Number(d.savedAt) || 0);
      if (restedGain > 0) this.addChat('system', `💤 Descansaste fuera del reino: +${restedGain.toLocaleString()} XP Descansada (tu XP de caza se duplica hasta agotarla).`);
    }
    this.started = true;
    this.checkAchievements(true);
    this.save(false); // Mirror loaded character into localStorage backup
    this.addChat('system', `Personaje cargado: ${this.playerName} (${this.classData.name} Niv.${this.level}${this.masterLevel ? ' ML ' + this.masterLevel : ''})${this.accountKey ? ` [@${this.accountKey} • Nube]` : this.onlineMode ? ' [ONLINE • Local]' : ' [LOCAL]'}.`);
  }

  getTutorialSteps() {
    return [
      { id: 'move',  title: 'Paso 1/5: Explora la Plaza',         hint: 'Muévete con [W A S D] y gira la cámara arrastrando el ratón (o [V] para 3ª persona).' },
      { id: 'npc',   title: 'Paso 2/5: Habla con un NPC',         hint: 'Acércate al Comandante Liam o Lumen en la plaza y pulsa [F] para abrir su diálogo RPG.' },
      { id: 'kill',  title: 'Paso 3/5: Tu Primer Combate',        hint: 'Sal por la puerta este de Lorencia y derrota un Budge Dragon usando [1], [2] y [3] (Combo MU).' },
      { id: 'bag',   title: 'Paso 4/5: Mochila y Box of Kundun',  hint: 'Abre tu Mochila con [B], equipa un objeto nuevo o abre tu Box of Kundun +1.' },
      { id: 'lore',  title: 'Paso 5/5: Lore y Atlas de 13 Reinos',hint: 'Lee una Piedra de Lore brillante [F] o abre el Atlas del Continente con [M].' }
    ];
  }

  advanceTutorial(eventId) {
    if (!this.started || !this.tutorial || this.tutorial.done) return;
    const steps = this.getTutorialSteps();
    const cur = steps[this.tutorial.step];
    if (!cur || cur.id !== eventId) return;
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('tutorial_step', { eventId });
      return;
    }
    this.tutorial.step++;
    sound.playQuestComplete();
    if (this.tutorial.step >= steps.length) {
      this.tutorial.done = true;
      this.zen += 600;
      this.hpPots += 5;
      this.mpPots += 5;
      this.jewels.bless = (this.jewels.bless || 0) + 1;
      this.pushBanner('¡ENTRENAMIENTO COMPLETADO!', '+600 Zen, +1 Jewel of Bless y +5 Pociones', '#4ade80');
      this.addChat('system', '✦ [Tutorial] ¡Completaste la guía de bienvenida! Recibiste +600 Zen, +1 Jewel of Bless y Pociones.');
    } else {
      this.addChat('system', `✦ [Guía] ¡${cur.title} completado! Siguiente: ${steps[this.tutorial.step].title}`);
    }
    this.save(false);
  }

  dismissTutorial() {
    this.tutorial = { step: 5, done: true };
    if (this.onlineMode && this.net) this.net.sendEcoAction('tutorial_dismiss');
    else this.save(false);
  }

  newGame({ name, classId, factionId }) {
    this.playerName = (name || 'Héroe').trim().slice(0, 18) || 'Héroe';
    this.heroTitle = '';
    this.classId = CLASS_DATA[classId] ? classId : 'dk';
    this.factionId = FACTION_DATA[factionId] ? factionId : 'alliance';
    this.level = 1;
    this.xp = 0;
    this.masterLevel = 0;
    this.masterXp = 0;
    this.zen = 950;
    this.honor = 0;
    this.traderCoins = 50;
    this.pvpKills = 0;
    this.hpPots = 12;
    this.mpPots = 10;
    this.sdPots = 6;
    this.statPoints = 15;
    this.muStats = { str: 0, agi: 0, vit: 0, ene: 0, cmd: 0 };
    this.talentPoints = 1; // 1 starter + 1 every even level (2..60) = 31 exact points (27 tree + 4 Apex)
    this.masterPoints = 0;
    this.talents = {};
    this.masterTalents = {};
    this.heroicPath = null;
    this.apexPoints = 0;
    this.apexSpentTalent = 0;
    this.apexSpentMaster = 0;
    this.jewels = { bless: 3, soul: 2, chaos: 1, life: 1, harmony: 1 };
    const initSeals = createDefaultSeals();
    this.seals = initSeals.seals;
    this.sealCap = initSeals.sealCap;
    this.bossPity = {};
    this.bossTokenPity = {};
    this.bossDailyLocks = createDefaultBossDailyLocks();
    this.prestige = createDefaultPrestige();
    this.seasonKey = getActiveSeasonInfo().seasonKey;
    this.seasonHistory = {};
    this.legacyReturn = createDefaultLegacyReturn();
    this.abyss = createDefaultAbyss();
    this.abyssRun = null;
    this.seedSpheres = { fire: 0, water: 0, ice: 0, wind: 0, lightning: 0, earth: 0 };
    this.materials = { ore: 0, crystal: 0, herb: 0, essence: 0 };
    this.professions = { mining: 1, herbalism: 1, alchemy: 1, jewelcraft: 1 };
    this.transmog = { hideHelm: false, helm: null, armor: null, pants: null, gloves: null, boots: null, weapon: null, offhand: null, wings: null };
    this.localWardrobe = createDefaultWardrobe();
    this.gremory = [];
    this.keystone = normalizeKeystone();
    this.catalyst = refreshCatalystCharges(null);
    this.prey = null;
    this.unlockedTitles = [];
    this.seasonalEvent = getActiveSeasonalEvent();
    this.nodeCooldowns = {};
    this.reputations = DEFAULT_REPS();
    this.activeQuests = {};
    this.completedQuests = {};
    this.discoveredLore = STARTER_LORE();
    this.discoveredStones = {};
    this.visitedZones = { lorencia: true };
    this.talkedNpcs = {};
    this.achievements = {};
    this.records = { kills: 0, bossKills: 0, goldenKills: 0, combos: 0, interrupts: 0, boxesOpened: 0, maxPlus: 3, dpsPeak: 0, bossIds: {} };
    this.tutorial = { step: 0, done: false };
    this.player.combo = { step: 0, timer: 0 };
    this.player.activeProc = null;
    this.player.raidUtilCd = 0;
    this.player.satedRemain = 0;
    this.player.battleRezRemain = 0;
    this.helper.enabled = false;

    // Starter MU Season 6 Gear (Tier 1 equipped + visible upgrade pieces & Box of Kundun +1 in bag!)
    this.equipment = {
      weapon: generateItem({ level: 2, classId: this.classId, slot: 'weapon', rarity: 'uncommon', plus: 3, bind: 'BoP' }),
      offhand: generateItem({ level: 2, classId: this.classId, slot: 'offhand', rarity: 'common', plus: 1, bind: 'BoP' }),
      helm: generateItem({ level: 1, classId: this.classId, slot: 'helm', rarity: 'common', bind: 'BoP' }),
      armor: generateItem({ level: 2, classId: this.classId, slot: 'armor', rarity: 'uncommon', plus: 2, bind: 'BoP' }),
      pants: generateItem({ level: 1, classId: this.classId, slot: 'pants', rarity: 'common', bind: 'BoP' }),
      gloves: null, boots: null, ring: null, trinket: null, wings: null, pet: null
    };
    this.inventory = [
      createKundunBox(1),
      generateItem({ level: 12, classId: this.classId, slot: 'weapon', rarity: 'uncommon', plus: 2, bind: 'BoE' }),
      generateItem({ level: 14, classId: this.classId, slot: 'armor', rarity: 'uncommon', plus: 2, bind: 'BoE' }),
      generateItem({ level: 3, classId: this.classId, slot: 'boots', rarity: 'uncommon', plus: 2, bind: 'BoE' }),
      generateItem({ level: 4, classId: this.classId, slot: 'ring', rarity: 'rare', bind: 'BoE' })
    ];

    if (!this.onlineMode) this.auctionListings = generateAuctionListings(this.level, this.classId);
    this.myListings = [];
    this.chatLog = [];

    this.recalcStats(true);
    this.acceptQuest('q_lor_1', true);
    this.acceptQuest('q_lore_1', true);
    this.enterZone('lorencia');
    this.started = true;

    this.addChat('system', `¡Bienvenido a MU: Crónicas de Lorencia — 37 Reinos Season 6 Update 43!`);
    this.addChat('system', `Tips: Pulsa [F] frente a cualquier NPC o Piedra de Lore, [J] Códice de Lore, [M] Atlas de 37 Reinos, [I] Eventos Oficiales, [L] Campaña.`);
    this.addChat('world', `[${this.factionData.short}] Comandante Liam: ¡${this.playerName}, los Budge Dragons atacan el este de Lorencia! Habla conmigo [F] o consulta tu rastreador.`);
    this.save(true);
  }

  peekSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.playerName ? parsed : null;
    } catch { return null; }
  }

  hasSave() {
    return !!this.peekSave();
  }

  save(force = false) {
    if (!this.started) return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.serializeCharacter())); } catch {}
    const now = Date.now();
    this.lastSaveAt = now;
    if (this.onlineMode && this.net && this.accountKey) {
      if (force || now - this.lastCloudSendAt >= 1200) {
        this.lastCloudSendAt = now;
        this.net.send({ t: 'save_char', character: this.serializeClientPrefs(), force: !!force });
      }
    }
    this.onSaveNotify?.(false);
  }

  loadSave() {
    const parsed = this.peekSave();
    if (!parsed) return false;
    try {
      this.applyCharacterData(parsed);
      return true;
    } catch { return false; }
  }

  getTotalMuStats() {
    const base = this.classData?.baseMuStats || { str: 20, agi: 20, vit: 20, ene: 20, cmd: 0 };
    const alloc = this.muStats || { str: 0, agi: 0, vit: 0, ene: 0, cmd: 0 };
    return {
      str: (base.str || 0) + (alloc.str || 0),
      agi: (base.agi || 0) + (alloc.agi || 0),
      vit: (base.vit || 0) + (alloc.vit || 0),
      ene: (base.ene || 0) + (alloc.ene || 0),
      cmd: (base.cmd || 0) + (alloc.cmd || 0)
    };
  }

  investStat(statKey, amount = 1) {
    const valid = ['str', 'agi', 'vit', 'ene', 'cmd'];
    if (!valid.includes(statKey)) return { ok: false, msg: 'Atributo inválido.' };
    if (statKey === 'cmd' && this.classId !== 'dl') return { ok: false, msg: 'Solo Dark Lord utiliza Comando (CMD).' };
    const spend = Math.min(Math.max(1, Math.round(amount)), this.statPoints || 0);
    if (spend <= 0) return { ok: false, msg: 'No tienes Puntos de Atributo disponibles.' };
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('invest_stat', { statKey, amount: spend });
      return { ok: true, msg: `+${spend} ${statKey.toUpperCase()}...` };
    }
    this.muStats[statKey] = (this.muStats[statKey] || 0) + spend;
    this.statPoints -= spend;
    this.recalcStats(false);
    sound.playClick();
    this.save(true);
    return { ok: true, msg: `+${spend} ${statKey.toUpperCase()} asignado.` };
  }

  autoAssignStats() {
    const avail = this.statPoints || 0;
    if (avail <= 0) return { ok: false, msg: 'No tienes puntos libres.' };
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('auto_stats');
      return { ok: true, msg: 'Distribuyendo atributos en el servidor...' };
    }
    const plan = this.classData?.autoStatPlan || { str: 0.35, agi: 0.25, vit: 0.25, ene: 0.15 };
    let rem = avail;
    const keys = Object.keys(plan);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const add = i === keys.length - 1 ? rem : Math.floor(avail * plan[k]);
      if (add > 0) {
        this.muStats[k] = (this.muStats[k] || 0) + add;
        rem -= add;
      }
    }
    this.statPoints = 0;
    this.recalcStats(false);
    sound.playForge(true);
    this.save(true);
    return { ok: true, msg: `¡${avail} puntos MU distribuidos óptimamente para ${this.classData.name}!` };
  }

  respecStats() {
    const totalSpent = Object.values(this.muStats || {}).reduce((a, b) => a + (b || 0), 0);
    if (totalSpent <= 0) return { ok: false, msg: 'Aún no has invertido puntos de atributo.' };
    const cost = this.level < 10 ? 0 : this.level * 35;
    if (this.zen < cost) return { ok: false, msg: `Necesitas ${cost.toLocaleString()} Zen para reiniciar atributos.` };
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('respec_stats');
      return { ok: true, msg: 'Reiniciando atributos en el servidor...' };
    }
    this.zen -= cost;
    this.statPoints = (this.statPoints || 0) + totalSpent;
    this.muStats = { str: 0, agi: 0, vit: 0, ene: 0, cmd: 0 };
    this.recalcStats(false);
    sound.playClick();
    this.save(true);
    return { ok: true, msg: `¡Atributos MU reiniciados (+${totalSpent} pts devueltos${cost ? `, -${cost} Zen` : ', gratis Nv.1-9'})!` };
  }

  respecTalents() {
    const spent = Object.values(this.talents || {}).reduce((a, b) => a + (b || 0), 0);
    const apexPts = Math.max(0, this.apexPoints || 0);
    if (spent <= 0 && apexPts <= 0) return { ok: false, msg: 'No tienes talentos invertidos.' };
    const cost = this.level < 10 ? 0 : this.level * 45;
    if (this.zen < cost) return { ok: false, msg: `Necesitas ${cost.toLocaleString()} Zen para reiniciar talentos.` };
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('respec_talents');
      return { ok: true, msg: 'Reiniciando talentos en el servidor...' };
    }
    this.zen -= cost;
    this.talentPoints = (this.talentPoints || 0) + spent + (this.apexSpentTalent || 0);
    this.masterPoints = (this.masterPoints || 0) + (this.apexSpentMaster || 0);
    this.talents = {};
    this.apexPoints = 0;
    this.apexSpentTalent = 0;
    this.apexSpentMaster = 0;
    this.recalcStats(false);
    sound.playClick();
    this.save(true);
    return { ok: true, msg: `¡Talentos reiniciados (+${spent + apexPts} pts devueltos${cost ? `, -${cost} Zen` : ', gratis Nv.1-9'})!` };
  }

  recalcStats(refill = false) {
    const cls = this.classData;
    const lv = this.level;
    const b = cls.baseStats, pl = cls.perLevel;
    const alloc = this.muStats || { str: 0, agi: 0, vit: 0, ene: 0, cmd: 0 };
    const totalMu = this.getTotalMuStats();

    let maxHp = b.hp + (lv - 1) * pl.hp + alloc.vit * 7;
    let maxMp = b.mp + (lv - 1) * pl.mp + alloc.ene * 5;
    let maxSd = Math.round(115 + lv * 22 + totalMu.vit * 2.5 + totalMu.agi * 1.2);
    let ap = b.ap + (lv - 1) * pl.ap + alloc.str * 1.15 + (this.classId === 'fe' ? alloc.agi * 0.95 : alloc.agi * 0.25);
    let sp = b.sp + (lv - 1) * pl.sp + alloc.ene * 1.25;
    let armor = b.armor + (lv - 1) * pl.armor + alloc.agi * 1.05 + alloc.vit * 0.35;
    let crit = b.crit + (lv - 1) * pl.crit + alloc.agi * 0.14 + alloc.cmd * 0.16;
    let critDmg = 1.55 + alloc.cmd * 0.004;
    let haste = b.haste + alloc.agi * 0.18;
    let dodge = 2 + alloc.agi * 0.14;
    let excRate = 6;
    let doubleRate = 0;
    let dmgRed = 0;
    let leech = 0;
    let cdr = 0;
    let moveSpd = 1.0;
    let skillDmg = 1.0 + alloc.ene * 0.004;
    let healBonus = 1.0 + alloc.ene * 0.006;
    let executeBonus = 0;
    let ccBonus = 0;
    let bossDmg = 0;
    let lowHpDmg = 0;
    let swellBonus = false;
    let sdRegen = 0;
    let sdBypass = 0;
    let hpPct = 0, mpPct = 0, sdPct = 0, apPct = 0, spPct = 0, armorPct = 0;
    let equipDmgBonus = 0, xpBonus = 0, zenBonus = 0;
    let iLvlSum = 0, eqCount = 0;
    const validEq = {};

    // Equipment + Harmony Yellow Options + Pets & Trinkets bonuses (strict allowedClasses check)
    for (const slot of Object.keys(this.equipment)) {
      const itm = this.equipment[slot];
      if (!itm || !canClassEquipItem(itm, this.classId)) continue;
      validEq[slot] = itm;
      eqCount++;
      iLvlSum += itm.iLvl || 1;
      const es = getItemEffectiveStats(itm);
      ap += es.ap; sp += es.sp; armor += es.armor; maxHp += es.hp;
      crit += es.crit; haste += es.haste; excRate += es.excRate;
      dmgRed += es.dmgRed; hpPct += es.hpPct; leech += es.leech;
      moveSpd += es.moveSpd;
      equipDmgBonus += es.dmgMult || 0;
      xpBonus += es.xpBonus || 0;
      zenBonus += es.zenBonus || 0;
      maxSd += es.sdMax || 0;
      sdRegen += es.sdRegen || 0;
      sdBypass += es.sdBypass || 0;
      critDmg += es.critDmg || 0;
      skillDmg += es.skillDmg || 0;
      dodge += es.dodge || 0;
    }

    // MU Online 5-Piece Armor Set + Ancient Set Bonuses (2/5, 4/5, 5/5 +9/+13 & Ancient 2p/4p)
    const muSet = getArmorSetBonuses(validEq);
    armorPct += muSet.armorPct;
    hpPct += muSet.hpPct;
    sdPct += muSet.sdPct;
    crit += muSet.critFlat || 0;
    excRate += muSet.excRate || 0;
    const activeSetBonus = [...muSet.labels];

    // Helper to apply any talent stat cleanly (fixes all multi-stat & conditional talents!)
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

    for (const tree of cls.trees) {
      for (const node of tree.nodes) {
        const pts = this.talents[node.id] || 0;
        if (!pts) continue;
        applyTalStat(node.stat, node.val * pts, pts);
        if (node.stat2) applyTalStat(node.stat2, (node.val2 || 0) * pts, pts);
      }
    }

    // Master Tree bonuses
    for (const m of MASTER_TREE) {
      const pts = this.masterTalents[m.id] || 0;
      if (!pts) continue;
      if (m.stat === 'masterDmg') { apPct += m.val * pts; spPct += m.val * pts; }
      if (m.stat === 'masterDef') { armorPct += m.val * pts; hpPct += 0.04 * pts; sdPct += 0.05 * pts; }
      if (m.stat === 'excRate') excRate += m.val * pts;
      if (m.stat === 'doubleRate') doubleRate += m.val * pts;
      if (m.stat === 'masterSustain') { leech += m.val * pts; haste += 3 * pts; sdRegen += 0.015 * pts; }
    }

    // Fase 4: Sendas Heroicas (Nv. 20+) y Talento Ápice 1+2+1 (0..4 rangos)
    let apexDmgPct = 0;
    if (lv >= 20 && this.heroicPath) {
      const hPath = (HEROIC_PATHS[this.classId] || []).find(hp => hp.id === this.heroicPath);
      if (hPath?.bonuses) {
        const hb = hPath.bonuses;
        apPct += hb.apPct || 0;
        spPct += hb.spPct || 0;
        armorPct += hb.armorPct || 0;
        hpPct += hb.hpPct || 0;
        crit += hb.critFlat || 0;
        haste += hb.hasteFlat || 0;
        excRate += hb.excRate || 0;
        skillDmg += hb.skillDmg || 0;
        healBonus += hb.healPct || 0;
        leech += hb.leech || 0;
        dmgRed += hb.dmgRed || 0;
        moveSpd += hb.moveSpd || 0;
      }
    }
    const apexRanks = Math.max(0, Math.min(4, Math.floor(Number(this.apexPoints) || 0)));
    if (apexRanks > 0 && APEX_TALENTS[this.classId]?.perRank) {
      const pr = APEX_TALENTS[this.classId].perRank;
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

    // Guía de Lindormi (+2..+3 Mítica+): +12% velocidad de movimiento dentro de la instancia
    const activeMRun = this.mythicState?.activeRuns?.[this.zoneId];
    if (activeMRun?.active && Array.isArray(activeMRun.affixes) && activeMRun.affixes.includes('lindormi')) {
      moveSpd += 0.12;
    }

    // Active Buffs (including WoW Flasks, Shadow Phantom Blessing, Trinket Procs, Bloodlust & MU Auras)
    let dmgMult = muSet.dmgMult * (1 + Math.min(0.45, equipDmgBonus)) * (1 + apexDmgPct), dmgTakenMult = 1.0, reflect = 0, ignoreDef = false;
    for (const bf of Object.values(this.player.buffs)) {
      if (bf.hpMult) maxHp *= bf.hpMult;
      if (bf.armorMult) armor *= bf.armorMult;
      if (bf.dmgMult) dmgMult *= bf.dmgMult;
      if (bf.dmgTakenMult) dmgTakenMult *= bf.dmgTakenMult;
      if (bf.critFlat) crit += bf.critFlat;
      if (bf.hasteFlat) haste += bf.hasteFlat;
      if (bf.spdMult) moveSpd *= bf.spdMult;
      if (bf.reflect) reflect = Math.max(reflect, bf.reflect);
      if (bf.ignoreDef) ignoreDef = true;
    }

    maxHp = Math.round(maxHp * (1 + hpPct));
    maxMp = Math.round(maxMp * (1 + mpPct));
    maxSd = Math.round((maxSd + armor * 1.4) * (1 + sdPct));
    ap = Math.round(ap * (1 + apPct));
    sp = Math.round(sp * (1 + spPct));
    armor = Math.round(armor * (1 + armorPct));

    const effCrit = applyDiminishingReturns(crit, 45, 70, 85);
    const effHaste = applyDiminishingReturns(haste, 35, 55, 65);
    const effExcRate = applyDiminishingReturns(excRate, 40, 65, 78);
    const effDmgRed = applyDiminishingReturns(dmgRed, 0.35, 0.55, 0.68);

    this.computed = {
      maxHp, maxMp, maxSd, ap, sp, armor,
      crit: Math.round(effCrit * 10) / 10,
      critDmg: Math.min(2.4, Math.round(critDmg * 100) / 100),
      haste: Math.round(effHaste),
      dodge: Math.min(24, Math.round(dodge * 10) / 10),
      excRate: Math.round(effExcRate),
      doubleRate: Math.min(48, Math.round(doubleRate)),
      dmgRed: Math.round(effDmgRed * 1000) / 1000,
      dmgTakenMult, dmgMult, reflect, ignoreDef,
      sdRegen, sdBypass: Math.min(0.50, sdBypass),
      leech: Math.min(0.35, leech),
      cdr: Math.min(0.45, cdr),
      moveSpd: Math.min(1.85, moveSpd),
      xpBonus: Math.min(1.0, Math.round(xpBonus * 100) / 100),
      zenBonus: Math.min(1.0, Math.round(zenBonus * 100) / 100),
      trinketProc: validEq.trinket?.proc ? { ...validEq.trinket.proc } : null,
      skillDmg, healBonus, executeBonus, ccBonus, bossDmg, lowHpDmg, swellBonus,
      iLvl: eqCount ? Math.round(iLvlSum / Math.max(4, eqCount)) : 1,
      activeSetBonus,
      totalMu
    };

    this.player.maxHp = maxHp;
    this.player.maxMp = maxMp;
    this.player.maxSd = maxSd;
    if (refill) {
      this.player.hp = maxHp;
      this.player.mp = maxMp;
      this.player.sd = maxSd;
    } else {
      this.player.hp = Math.min(this.player.hp, maxHp);
      this.player.mp = Math.min(this.player.mp, maxMp);
      this.player.sd = Math.min(this.player.sd ?? maxSd, maxSd);
    }
  }

  enterZone(zoneId, via = 'map') {
    const z = ZONES[zoneId];
    if (!z) return false;
    const minAllowedLv = Math.max(1, (z.reqLv ?? z.minLv ?? 1) - 5);
    const altFreeBypass = !!(z.type === 'open' && (this.warbandMentors?.freeMode || (this.warbandMentors?.count || 0) > 0));
    if (this.onlineMode && !this.isAdmin && !altFreeBypass && zoneId !== 'lorencia' && (this.level || 1) < minAllowedLv) {
      const nearPortal = (ZONES[this.zoneId]?.portals || []).some(pt => pt.to === zoneId && Math.hypot(pt.x - this.player.x, pt.z - this.player.z) <= 18);
      if (!nearPortal) {
        this.addChat('system', `⛔ [${z.name}] Requiere al menos Nivel ${minAllowedLv} para viajar directamente.`);
        this.pushBanner('Nivel Insuficiente', `${z.name} requiere Nivel ${minAllowedLv}+`, '#f87171');
        return false;
      }
    }
    this.zoneId = zoneId;
    this.player.x = z.spawn.x;
    this.player.z = z.spawn.z;
    this.player.y = terrainHeight(zoneId, z.spawn.x, z.spawn.z);
    this.player.vy = 0;
    this.player.yaw = z.spawn.yaw;
    this.player.facingYaw = z.spawn.yaw;
    this.player.pitch = -0.04;
    this.player.casting = null;
    this.talkingNpcId = null;
    this.targetId = null;
    this.mobs = [];
    this.drops = [];
    this.vfx = [];
    this.telegraphs = [];
    this.remotePlayers.clear();
    this.capturePoints = (z.capturePoints || []).map(cp => ({ ...cp }));
    this.pvpScore = { ally: 0, enemy: 0 };

    if (this.onlineMode && this.net?.connected) {
      this.net.sendZoneTravel(zoneId, via);
    } else {
      // Offline mode: spawn local mobs
      for (const sp of z.spawns) {
        for (let i = 0; i < sp.count; i++) {
          this.spawnMob(sp.tpl, sp.cx, sp.cz, sp.r, i, sp.count);
        }
      }
    }

    this.pushBanner(z.name, z.subtitle, z.type === 'raid' ? '#c084fc' : z.type === 'pvp' ? '#f87171' : '#f5b041');
    this.addChat('system', `Entraste a ${z.name} — ${z.subtitle}.`);

    // Track Continental Exploration, Regional Lore & visit_zone quests!
    const firstVisit = !this.visitedZones?.[zoneId];
    if (!this.visitedZones) this.visitedZones = {};
    this.visitedZones[zoneId] = true;
    if (z.loreEntryId && this.started) {
      this.unlockLore(z.loreEntryId, !firstVisit);
    }
    this.notifyQuestZone(zoneId);
    if (firstVisit && this.started) {
      this.checkAchievements();
    }

    if (zoneId === 'elbeland') {
      this.addChat('world', `[Elbeland] Sacerdotisa Rhea: Las brumas del crepúsculo te reciben. Busca el Grimorio de Piedra y ayúdanos contra el Golem Tótem.`);
    } else if (zoneId === 'dungeon') {
      this.addChat('world', `[Catacumbas] Explorador Derik: ¡Mantén tu antorcha en alto! En el fondo de estos pasillos acecha Gorgon, Señor de las Catacumbas.`);
    } else if (zoneId === 'losttower') {
      this.addChat('world', `[Torre Perdida] Caballero Vael: Siete pisos de ceniza y fuego te separan de Balrog. ¡No bajes la guardia!`);
    } else if (zoneId === 'atlans') {
      this.addChat('world', `[Atlans] Navegante Thalassa: El hechizo ancestral te permite respirar bajo el océano. Vigila las corrientes donde acecha la Hidra.`);
    } else if (zoneId === 'tarkan') {
      this.addChat('world', `[Tarkan] Vigía Kaelen: Las arenas rojas no perdonan. Solo derrotando a Zaikan podrás ascender hacia los Cielos de Ícaro.`);
    } else if (zoneId === 'icarus') {
      this.addChat('world', `[Ícaro] Serafín Aethel: Bienvenido a los puentes entre las estrellas. ¡El Fénix de la Oscuridad sobrevuela la pasarela más alta!`);
    } else if (zoneId === 'bloodcastle') {
      this.addChat('world', `[Mazmorra] Arcángel: ¡Cruza el Puente de Sangre, derriba la Puerta de Cristal y vence al Guardián!`);
    } else if (zoneId === 'kalima') {
      this.addChat('world', `[Banda] Lord of Kundun: ¡Insensatos! ¡Nadie sale con vida del Santuario de Kalima!`);
      sound.playBossWarn();
    } else if (zoneId === 'kanturu') {
      this.addChat('world', `[Banda Master] Nightmare y Selupan custodian los secretos ancestrales de Kanturu y LaCleon.`);
      sound.playBossWarn();
    } else if (zoneId === 'loren_pvp') {
      this.addChat('world', `[PvP Valle de Loren] ¡Captura los 3 altares y derrota campeones rivales hasta alcanzar 1000 pts de Facción!`);
    }
    if (this.started) this.save(true);
    if (this.onUiNotify) this.onUiNotify();
  }

  spawnMob(tplId, cx, cz, radius, idx = 0, total = 1) {
    const tpl = MOB_TEMPLATES[tplId];
    if (!tpl) return null;
    const def = ZONES[this.zoneId];
    const angle = total > 1 ? (idx / total) * Math.PI * 2 + (Math.random() - 0.5) * 0.5 : Math.random() * Math.PI * 2;
    const dist = total > 1 ? radius * (0.35 + Math.random() * 0.65) : Math.random() * radius;
    let rx = cx + Math.cos(angle) * dist;
    let rz = cz + Math.sin(angle) * dist;
    const safe = findNearestMuWalkable(this.zoneId, rx, rz, { avoidSafe: def?.type === 'open' || this.zoneId === 'kanturu', maxRadiusTiles: 16 });
    const x = safe.x;
    const z = safe.z;

    // Scale PvP rivals dynamically to player level + apply shared combat danger scaling!
    const effLv = tpl.pvp ? Math.max(2, this.level) : tpl.level;
    const pvpScale = tpl.pvp ? (0.45 + effLv * 0.085) : 1.0;
    const scaled = scaleMobCombatStats(tpl);

    const maxHp = Math.round(scaled.hp * pvpScale);
    const dmg = Math.round(scaled.dmg * pvpScale);

    const mob = {
      uid: 'mob_' + (++this.uidCounter),
      tplId,
      modelTpl: tpl.modelTpl || tplId,
      name: tpl.name,
      level: effLv,
      rank: tpl.rank,
      golden: !!tpl.golden,
      boxTier: tpl.boxTier || 1,
      pvp: !!tpl.pvp,
      shape: tpl.shape,
      flying: !!tpl.flying,
      flyHeight: Number(tpl.flyHeight) || 0,
      wingKey: tpl.wingKey || null,
      scale: tpl.scale,
      bodyRgb: hexToRgb(tpl.bodyColor),
      accentRgb: hexToRgb(tpl.accentColor),
      homeX: cx, homeZ: cz, homeR: radius,
      x, z, y: terrainHeight(this.zoneId, x, z),
      yaw: Math.random() * Math.PI * 2,
      hp: maxHp, maxHp, dmg, baseDmg: dmg,
      xp: Math.round(tpl.xp * (tpl.pvp ? pvpScale : 1)),
      zen: Math.round(tpl.zen * (tpl.pvp ? pvpScale : 1)),
      speed: tpl.speed,
      range: tpl.range,
      mechanics: tpl.mechanics || [],
      phases: tpl.phases || [],
      phaseIdx: 0,
      mechCds: {},
      casting: null,
      atkCd: 0,
      stunTimer: 0,
      slowTimer: 0,
      sunderTimer: 0,
      weakTimer: 0,
      aggro: false,
      dead: false,
      respawnTimer: 0,
      walkPhase: Math.random() * 6,
      swingAnim: 0,
      hitFlash: 0
    };
    this.mobs.push(mob);
    return mob;
  }

  triggerGoldenInvasion(forceHere = false) {
    if (this.onlineMode && this.net) {
      this.net.send({ t: 'trigger_invasion', zoneId: this.zoneId });
      return true;
    }
    const existing = this.mobs.find(m => m.golden && !m.dead);
    if (existing) {
      this.pushBanner('¡INVASIÓN DORADA ACTIVA!', `${existing.name} acecha en ${ZONES[this.zoneId]?.name}`, '#facc15');
      return false;
    }
    const candidates = GOLDEN_INVASION_SPOTS.filter(s => s.zoneId === this.zoneId);
    const spot = candidates.length
      ? candidates[Math.floor(Math.random() * candidates.length)]
      : GOLDEN_INVASION_SPOTS[0];
    const tplId = forceHere && !candidates.length ? 'golden_budge' : spot.tplId;
    const cx = forceHere && !candidates.length ? this.player.x + Math.sin(this.player.yaw) * 14 : spot.x;
    const cz = forceHere && !candidates.length ? this.player.z + Math.cos(this.player.yaw) * 14 : spot.z;
    const mob = this.spawnMob(tplId, cx, cz, 4, 0, 1);
    if (!mob) return false;
    mob.noRespawn = true;
    this.goldenEvent = {
      active: true,
      zoneId: this.zoneId,
      mobName: mob.name,
      label: forceHere && !candidates.length ? ZONES[this.zoneId]?.name : spot.label,
      remain: 180,
      nextIn: 240
    };
    sound.playGoldenHorn();
    this.pushBanner('★ ¡INVASIÓN DE DRAGONES DORADOS!', `${mob.name} apareció en ${this.goldenEvent.label} — ¡Drop garantizado de Box of Kundun!`, '#facc15');
    this.addChat('world', `★ [INVASIÓN DORADA] ¡${mob.name} ha invadido ${this.goldenEvent.label}! Derrótalo para conseguir Box of Kundun y Joyas.`);
    return true;
  }

  addChat(channel, text) {
    const t = new Date();
    const ts = String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0');
    this.chatLog.push({ channel, text, ts });
    if (this.chatLog.length > 80) this.chatLog.shift();
  }

  pushBanner(title, sub = '', color = '#f5b041') {
    this.banners.push({ title, sub, color, life: 3.4, maxLife: 3.4 });
  }

  spawnFloatingText(x, y, z, text, color = '#ffffff', big = false) {
    this._ftSeq = ((this._ftSeq || 0) + 1) % 7;
    const lane = this._ftSeq - 3; // -3..+3 alternating fan-out slots
    const spread = big ? 32 : 24;
    this.floatingTexts.push({
      x: x + (Math.random() - 0.5) * 0.45,
      y: y + 2.25 + (big ? 0.35 : 0),
      z: z + (Math.random() - 0.5) * 0.45,
      ox: lane * spread * 0.65 + (Math.random() - 0.5) * 12,
      oy: -(Math.abs(lane) * 9),
      ovx: lane * 18 + (Math.random() - 0.5) * 14,
      ovy: big ? -52 : -38,
      text, color, big,
      life: big ? 1.55 : 1.25,
      maxLife: big ? 1.55 : 1.25
    });
  }

  spawnVfx(kind, x, y, z, hexColor, opts = {}) {
    this.vfx.push({
      kind, x, y, z,
      vx: opts.vx || 0, vy: opts.vy || 0, vz: opts.vz || 0,
      rgb: hexToRgb(hexColor || '#ffaa33'),
      radius: opts.radius || 5,
      scale: opts.scale || 0.75,
      life: opts.life || 0.55,
      maxLife: opts.life || 0.55,
      skillId: opts.skillId || '',
      vfxTag: opts.vfxTag || '',
      yaw: opts.yaw || 0
    });
  }

  // Target selection (Tab or aim — includes opposing-faction players in Valle de Loren PvP!)
  getTargetableEntities() {
    const list = this.mobs.filter(m => !m.dead && Math.hypot(m.x - this.player.x, m.z - this.player.z) < 42);
    if (this.onlineMode && this.zoneId === 'loren_pvp') {
      for (const rp of this.remotePlayers.values()) {
        if (rp.factionId !== this.factionId && Math.hypot(rp.x - this.player.x, rp.z - this.player.z) < 42) {
          list.push({
            uid: 'player:' + rp.id,
            isRemotePlayer: true,
            playerId: rp.id,
            name: `${rp.name} [Jugador PvP]`,
            level: rp.level,
            rank: 'pvp',
            hp: rp.hp, maxHp: rp.maxHp,
            x: rp.x, y: rp.y, z: rp.z,
            scale: 1.15,
            casting: null
          });
        }
      }
    }
    return list;
  }

  tabTarget() {
    const alive = this.getTargetableEntities()
      .sort((a, b) => Math.hypot(a.x - this.player.x, a.z - this.player.z) - Math.hypot(b.x - this.player.x, b.z - this.player.z));
    if (!alive.length) { this.targetId = null; return; }
    const idx = alive.findIndex(m => m.uid === this.targetId);
    this.targetId = alive[(idx + 1) % alive.length].uid;
    sound.playClick();
  }

  getTarget() {
    if (!this.targetId) return null;
    if (this.targetId.startsWith('player:')) {
      const pid = this.targetId.slice(7);
      const rp = this.remotePlayers.get(pid);
      if (!rp || this.zoneId !== 'loren_pvp') { this.targetId = null; return null; }
      return {
        uid: this.targetId, isRemotePlayer: true, playerId: rp.id,
        name: `${rp.name} [Jugador PvP]`, level: rp.level, rank: 'pvp',
        hp: rp.hp, maxHp: rp.maxHp, x: rp.x, y: rp.y, z: rp.z, scale: 1.15, casting: null
      };
    }
    const m = this.mobs.find(x => x.uid === this.targetId && !x.dead);
    if (!m) { this.targetId = null; return null; }
    return m;
  }

  ensureAutoTarget(maxRange = 30) {
    let t = this.getTarget();
    if (t) return t;
    const fx = Math.sin(this.player.yaw), fz = Math.cos(this.player.yaw);
    let best = null, bestScore = Infinity;
    for (const m of this.getTargetableEntities()) {
      const dx = m.x - this.player.x, dz = m.z - this.player.z;
      const d = Math.hypot(dx, dz);
      if (d > maxRange) continue;
      const dot = (dx * fx + dz * fz) / (d || 1);
      if (dot < 0.25 && d > 5) continue;
      const score = d * (1.5 - dot);
      if (score < bestScore) { bestScore = score; best = m; }
    }
    if (best) this.targetId = best.uid;
    return best;
  }

  resolveAttackStyle(skill) {
    const wt = this.classData?.weaponType || 'sword_shield';
    if (skill.id === 'twisting' || skill.id === 'flamestrike' || skill.vfx === 'twisting') return 'spin';
    if (skill.id === 'deathstab' || skill.id === 'fireslash' || skill.vfx === 'stab') return 'stab';
    if (skill.id === 'rageful' || skill.id === 'earthshake' || skill.id === 'uppercut' || skill.vfx === 'quake' || skill.icon === 'slam') return 'slam';
    if (skill.id === 'fortress' || skill.vfx === 'shield') return 'shield';
    if (skill.id === 'multishot') return 'multishot';
    if (skill.id === 'evilspirit' || skill.id === 'chain' || skill.id === 'gigantic') return 'flash';
    if (skill.id === 'icestorm' || skill.id === 'meteor' || skill.id === 'redstorm' || skill.id === 'dragonroar') return 'inferno';
    if (skill.type === 'buff' || skill.type === 'heal') return 'buff';
    if (wt === 'bow') return 'bow';
    if (wt === 'staff' || wt === 'scepter' || wt === 'stick_book') return 'spell';
    if (wt === 'claws') return 'punch';
    return 'slash';
  }

  recordDamage(dmg) {
    if (!dmg || dmg <= 0) return;
    const now = performance.now();
    this.combatLogDps.push({ ts: now, dmg });
    const cutoff = now - 10000;
    while (this.combatLogDps.length && this.combatLogDps[0].ts < cutoff) this.combatLogDps.shift();
    const total = this.combatLogDps.reduce((a, b) => a + b.dmg, 0);
    const spanSec = Math.max(1.5, (now - this.combatLogDps[0].ts) / 1000);
    this.liveDps = Math.round(total / spanSec);
    if (this.liveDps > (this.records.dpsPeak || 0)) this.records.dpsPeak = this.liveDps;
  }

  useSkill(index) {
    const skill = this.classData.skills[index];
    if (!skill) return false;
    const p = this.player;
    if (p.stunTimer > 0) {
      this.spawnFloatingText(p.x, p.y, p.z, '¡Aturdido!', '#f87171');
      return false;
    }
    if (p.casting) return false;
    const procReady = !!(p.activeProc && p.activeProc.slot === index && p.activeProc.remain > 0);
    if (!procReady && (p.cooldowns[skill.id] || 0) > 0) return false;
    if (!procReady && p.mp < skill.mp) {
      this.spawnFloatingText(p.x, p.y, p.z, '¡Sin Maná!', '#60a5fa');
      return false;
    }

    let target = null;
    if (skill.type === 'melee' || skill.type === 'ranged' || skill.type === 'ranged_aoe') {
      target = this.ensureAutoTarget(skill.range + 4);
      if (!target) {
        if (index === 0 && p.attackAnim <= 0.14) {
          p.attackStyle = this.resolveAttackStyle(skill);
          p.attackColor = skill.color || '#ff944d';
          p.attackSeq = (p.attackSeq || 0) + 1;
          p.attackAnim = 1.0;
          sound.playSkill(skill.vfx);
        }
        this.spawnFloatingText(p.x, p.y, p.z, 'Sin objetivo (TAB)', '#fbbf24');
        return false;
      }
      const dist = Math.hypot(target.x - p.x, target.z - p.z);
      if (dist > skill.range + target.scale) {
        if (index === 0 && p.attackAnim <= 0.14) {
          p.attackStyle = this.resolveAttackStyle(skill);
          p.attackColor = skill.color || '#ff944d';
          p.attackSeq = (p.attackSeq || 0) + 1;
          p.attackAnim = 1.0;
          sound.playSkill(skill.vfx);
        }
        this.spawnFloatingText(p.x, p.y, p.z, '¡Fuera de alcance!', '#f87171');
        return false;
      }
    }

    const castTime = (skill.cast && !procReady) ? skill.cast / (1 + this.computed.haste / 100) : 0;
    if (castTime > 0.08) {
      p.casting = { skill, index, elapsed: 0, duration: castTime, targetId: target ? target.uid : null };
      sound.playClick();
    } else {
      this.executeSkill(skill, target, index, procReady);
    }
    return true;
  }

  broadcastVfx(kind, x, y, z, color, opts = {}) {
    this.spawnVfx(kind, x, y, z, color, opts);
    if (this.onlineMode && this.net) {
      this.net.send({
        t: 'cast_vfx', kind, x, y, z, color,
        radius: opts.radius || 5, scale: opts.scale || 0.8, life: opts.life || 0.5,
        skillId: opts.skillId || '', vfxTag: opts.vfxTag || '', yaw: opts.yaw || 0
      });
    }
  }

  executeSkill(skill, target, skillIdx = -1, consumedProc = false) {
    const p = this.player;
    const c = this.computed;
    const cls = this.classData;
    const idx = skillIdx >= 0 ? skillIdx : cls.skills.findIndex(sk => sk.id === skill.id);

    let procBonus = 1.0;
    if (consumedProc && p.activeProc && p.activeProc.slot === idx) {
      procBonus = 1 + (p.activeProc.dmgBonus || 0.35);
      this.spawnFloatingText(p.x, p.y + 0.5, p.z, `★ ¡${p.activeProc.name.toUpperCase()}!`, '#fde047', true);
      p.activeProc = null;
    } else {
      p.mp = Math.max(0, p.mp - skill.mp);
      p.cooldowns[skill.id] = skill.cd * (1 - c.cdr);
    }

    const style = this.resolveAttackStyle(skill);
    p.attackStyle = style;
    p.attackColor = skill.color || '#ff944d';
    p.attackSeq = (p.attackSeq || 0) + 1;
    p.attackAnim = 1.0;
    if (target && Number.isFinite(target.x) && Number.isFinite(target.z)) {
      p.facingYaw = Math.atan2(target.x - p.x, target.z - p.z);
    } else if (skill.type === 'blink' || !p.thirdPerson) {
      p.facingYaw = p.yaw;
    }
    if (style === 'slam') p.camShake = Math.max(p.camShake, 0.55);
    else if (style === 'spin' || style === 'stab') p.camShake = Math.max(p.camShake, 0.28);
    else if (style === 'slash' || style === 'punch') p.camShake = Math.max(p.camShake, 0.12);
    sound.playSkill(skill.vfx);

    const vfxMeta = { skillId: skill.id, vfxTag: skill.vfx || '', yaw: Number.isFinite(p.facingYaw) ? p.facingYaw : p.yaw };

    if (skill.type === 'blink') {
      this.broadcastVfx('pillar', p.x, p.y, p.z, skill.color, { ...vfxMeta, radius: 2.2, life: 0.45 });
      const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
      const b = ZONES[this.zoneId].bounds - 3;
      const nx = Math.max(-b, Math.min(b, p.x + fx * skill.dist));
      const nz = Math.max(-b, Math.min(b, p.z + fz * skill.dist));
      const safe = findNearestMuWalkable(this.zoneId, nx, nz, { avoidSafe: false, maxRadiusTiles: 8 });
      p.x = safe.x;
      p.z = safe.z;
      p.y = terrainHeight(this.zoneId, p.x, p.z);
      this.net?.markTeleport('blink');
      this.broadcastVfx('pillar', p.x, p.y, p.z, skill.color, { ...vfxMeta, radius: 2.6, life: 0.55 });
      return;
    }

    const supportSpec = PARTY_SUPPORT_BY_CLASS[this.classId] || null;
    if (skill.healPct) {
      const extraHeal = (skill.id === 'swell' && c.swellBonus) ? 0.10 : 0;
      const amt = Math.round(p.maxHp * (skill.healPct + extraHeal) * c.healBonus);
      p.hp = Math.min(p.maxHp, p.hp + amt);
      this.spawnFloatingText(p.x, p.y, p.z, `+${amt} HP`, '#4ade80', true);
      this.broadcastVfx('pillar', p.x, p.y, p.z, '#4ade80', { ...vfxMeta, radius: 3.0, life: 0.85 });
      if (this.onlineMode && this.net && skill.partyShare && !skill.buff && supportSpec?.maxHealPct > 0) {
        this.net.send({ t: 'ally_support', healPct: Math.min(supportSpec.maxHealPct, skill.healPct * 0.8) });
      }
    }

    if (skill.buff) {
      const appliedBuff = { ...skill.buff, remain: skill.buff.dur };
      if (skill.id === 'swell' && c.swellBonus) {
        appliedBuff.armorMult = (appliedBuff.armorMult || 1.0) * 1.20;
      }
      p.buffs[appliedBuff.id] = appliedBuff;
      this.recalcStats(false);
      this.broadcastVfx('pillar', p.x, p.y, p.z, skill.color, { ...vfxMeta, radius: 4.2, life: 0.9 });
      this.addChat('combat', `Activas [${appliedBuff.name}] (${appliedBuff.dur}s).`);
      if (this.onlineMode && this.net && skill.partyShare && supportSpec?.buffs?.[appliedBuff.id]) {
        const sharedHeal = (skill.healPct && supportSpec.maxHealPct > 0) ? Math.min(supportSpec.maxHealPct, skill.healPct * 0.8) : 0;
        this.net.send({ t: 'ally_support', healPct: sharedHeal, buff: { id: appliedBuff.id, ...supportSpec.buffs[appliedBuff.id] } });
      }
      if (skill.type === 'buff') return;
    }
    if (skill.type === 'heal') return;

    const power = (this.classId === 'dw' || this.classId === 'sum') ? c.sp
                : (this.classId === 'mg' || this.classId === 'fe') ? Math.max(c.ap, c.sp)
                : c.ap;

    const candidates = this.getTargetableEntities();
    const hitList = [];
    const castYaw = target ? Math.atan2(target.x - p.x, target.z - p.z) : p.yaw;
    const skillMeta = { skillId: skill.id, vfxTag: skill.vfx || '', yaw: castYaw };
    const isLongSpell = skill.id === 'evilspirit' || skill.id === 'redstorm' || skill.id === 'icestorm' || skill.id === 'meteor' || skill.id === 'twisting' || skill.id === 'rageful' || skill.id === 'gigantic' || skill.id === 'earthshake';
    const fxLife = isLongSpell ? 0.95 : 0.62;

    if (skill.type === 'aoe') {
      this.broadcastVfx('ring', p.x, p.y, p.z, skill.color, { ...skillMeta, radius: skill.aoe, life: fxLife });
      for (const m of candidates) {
        if (Math.hypot(m.x - p.x, m.z - p.z) <= skill.aoe + m.scale) hitList.push(m);
      }
    } else if (skill.type === 'ranged_aoe' && target) {
      const originX = (skill.id === 'multishot') ? p.x : target.x;
      const originY = (skill.id === 'multishot') ? p.y : target.y;
      const originZ = (skill.id === 'multishot') ? p.z : target.z;
      this.broadcastVfx('ring', originX, originY, originZ, skill.color, { ...skillMeta, radius: skill.aoe, life: fxLife });
      for (const m of candidates) {
        if (Math.hypot(m.x - target.x, m.z - target.z) <= skill.aoe + m.scale) hitList.push(m);
      }
    } else if (target) {
      hitList.push(target);
      const isArrowVolley = skill.id === 'tripleshot' || skill.id === 'penetration';
      const fxX = isArrowVolley ? p.x : target.x;
      const fxY = isArrowVolley ? p.y : (skill.id === 'meteor' || skill.id === 'fireburst' || skill.id === 'deathstab' || skill.id === 'icearrow' ? target.y : target.y + 1.35);
      const fxZ = isArrowVolley ? p.z : target.z;
      this.broadcastVfx('orb', fxX, fxY, fxZ, skill.color, { ...skillMeta, radius: skill.aoe || 5.2, scale: 1.15, life: isLongSpell ? 0.92 : 0.52 });
    }

    if (!hitList.length) return;
    p.inCombat = 6;

    const hasGateShield = this.zoneId === 'bloodcastle' && this.mobs.some(m => m.tplId === 'crystal_gate' && !m.dead);
    const threatMult = (skill.threatMult || 1.0) * (this.classId === 'dk' || this.classId === 'rf' ? 1.85 : 1.0);
    let anyCritOrExc = false;

    for (const mob of hitList) {
      let dmg = power * (skill.dmgMult || 1.2) * c.skillDmg * c.dmgMult * procBonus * (0.92 + Math.random() * 0.16);
      if (mob.sunderTimer > 0 || c.ignoreDef) dmg *= 1.22;
      if (c.executeBonus > 0 && mob.hp / mob.maxHp < 0.45) dmg *= (1 + c.executeBonus);
      if (c.ccBonus > 0 && ((mob.stunTimer || 0) > 0 || (mob.slowTimer || 0) > 0)) dmg *= (1 + c.ccBonus);
      if (c.bossDmg > 0 && (mob.rank === 'boss' || mob.rank === 'elite' || mob.rank === 'golden')) dmg *= (1 + c.bossDmg);
      if (c.lowHpDmg > 0 && p.hp / p.maxHp < 0.50) dmg *= (1 + c.lowHpDmg);
      if (hasGateShield && mob.tplId === 'bc_boss') {
        dmg *= 0.50;
        this.spawnFloatingText(mob.x, mob.y + 2.0, mob.z, 'Escudo Puerta Cristal (-50%)', '#67e8f9');
      }

      const rollCrit = Math.random() * 100 < (c.crit + (skill.bonusCrit || 0));
      const rollExc = Math.random() * 100 < c.excRate;
      const rollDbl = Math.random() * 100 < c.doubleRate;

      let label = '', color = '#f8fafc', big = false;
      if (rollDbl) { dmg *= 2.15; label = ' ¡DOBLE!'; color = '#38bdf8'; big = true; anyCritOrExc = true; }
      else if (rollExc) { dmg *= 1.85; label = ' EXC!'; color = '#4ade80'; big = true; anyCritOrExc = true; }
      else if (rollCrit) { dmg *= (c.critDmg || 1.55); label = '!'; color = '#facc15'; big = true; anyCritOrExc = true; }
      dmg = Math.max(5, Math.round(dmg));
      this.recordDamage(dmg);

      if (big) p.camShake = Math.max(p.camShake, 0.45);
      const totalLeech = c.leech + (skill.leechBonus || 0);
      if (totalLeech > 0) p.hp = Math.min(p.maxHp, p.hp + Math.max(2, Math.round(dmg * totalLeech)));

      // Real Player-vs-Player Hit online (server calculates authoritative PvP damage & kill!)
      if (mob.isRemotePlayer && this.onlineMode && this.net) {
        this.net.send({
          t: 'pvp_hit',
          targetPlayerId: mob.playerId,
          skillIdx: idx,
          isCombo: false,
          castSeq: p.attackSeq || 0,
          skillName: skill.name,
          stun: skill.stun || 0,
          bypassSd: !!(c.ignoreDef || Math.random() < (c.sdBypass || 0))
        });
        continue;
      }

      // Online Authoritative Shared Mob/Boss Hit (server computes real damage & broadcasts floating number!)
      if (this.onlineMode && this.net) {
        mob.hitFlash = 0.22;
        this.net.send({
          t: 'mob_hit',
          mobUid: mob.uid,
          skillIdx: idx,
          castSeq: p.attackSeq || (++this.castSeq),
          isCombo: false,
          helperActive: !!this.helper.enabled,
          interrupt: !!skill.interrupt,
          taunt: !!skill.taunt,
          threatMult,
          stun: skill.stun || 0,
          slow: skill.slow || 0,
          debuff: skill.debuff || null
        });
        continue;
      }

      // Offline Single-Player Fallback
      mob.hp -= dmg;
      mob.aggro = true;
      mob.hitFlash = 0.22;
      this.spawnFloatingText(mob.x, mob.y + mob.scale * 0.5, mob.z, `${dmg}${label}`, color, big);
      if (skill.interrupt && mob.casting) {
        mob.casting = null;
        this.telegraphs = this.telegraphs.filter(t => t.mobUid !== mob.uid);
        this.spawnFloatingText(mob.x, mob.y + 1.5, mob.z, '¡INTERRUMPIDO!', '#fde047', true);
        this.addChat('combat', `¡Interrumpiste el hechizo de ${mob.name}!`);
        this.records.interrupts = (this.records.interrupts || 0) + 1;
        this.checkAchievements();
        sound.playInterrupt();
      } else if (skill.interrupt && !mob.casting) {
        this.spawnFloatingText(mob.x, mob.y + 1.4, mob.z, '¡INTERRUPCIÓN FALLIDA!', '#94a3b8', false);
        this.addChat('combat', `⚠ [${mob.name}] no estaba lanzando ningún hechizo interrumpible.`);
        sound.playForge(false);
      }
      if (skill.stun) mob.stunTimer = Math.max(mob.stunTimer, mob.rank === 'boss' ? skill.stun * 0.6 : skill.stun);
      if (skill.slow) mob.slowTimer = Math.max(mob.slowTimer, skill.slow);
      if (skill.debuff === 'sunder') mob.sunderTimer = 8;
      if (skill.debuff === 'weakness') mob.weakTimer = 8;

      // Offline WoW-Style Trinket On-Hit Proc
      const tProc = c.trinketProc;
      if (tProc && tProc.trigger === 'hit') {
        const nowMs = Date.now();
        if ((!p.trinketProcAt || (nowMs - p.trinketProcAt) >= (tProc.cd || 6) * 1000) && Math.random() < (tProc.chance || 0.16)) {
          p.trinketProcAt = nowMs;
          if (tProc.dmgScale) {
            const procDmg = Math.max(8, Math.round(power * tProc.dmgScale));
            mob.hp -= procDmg;
            this.recordDamage(procDmg);
            this.spawnFloatingText(mob.x, mob.y + mob.scale * 1.0, mob.z, `✦ ${procDmg} ${tProc.label}`, tProc.color || '#38bdf8', true);
            this.spawnVfx('pillar', mob.x, mob.y, mob.z, tProc.color || '#38bdf8', { radius: 2.0, life: 0.45 });
          }
          if (tProc.slow) mob.slowTimer = Math.max(mob.slowTimer, tProc.slow);
          if (tProc.healPct) {
            const hAmt = Math.round(p.maxHp * tProc.healPct);
            p.hp = Math.min(p.maxHp, p.hp + hAmt);
            this.spawnFloatingText(p.x, p.y + 0.3, p.z, `+${hAmt} HP`, '#4ade80', true);
          }
          if (tProc.buffDur) {
            p.buffs[tProc.id] = { id: tProc.id, name: tProc.label, dur: tProc.buffDur, remain: tProc.buffDur, dmgMult: tProc.dmgMult || 1.18, hasteFlat: tProc.hasteFlat || 15 };
            this.recalcStats(false);
            this.addChat('combat', `✦ [Abalorio] ¡Se activó [${tProc.label}] durante ${tProc.buffDur}s!`);
          }
        }
      }

      if (mob.hp <= 0) this.onMobKilled(mob);
    }

    // MU Online Signature 3-Skill COMBO SYSTEM!
    const comboDef = cls.combo;
    if (comboDef && Array.isArray(comboDef.seq) && comboDef.seq.length === 3) {
      const seq = comboDef.seq;
      if (idx === seq[p.combo.step]) {
        p.combo.step++;
        p.combo.timer = 6.0;
        if (p.combo.step >= 3) {
          p.combo.step = 0;
          p.combo.timer = 0;
          const anchor = hitList[0] || target || p;
          const comboDmg = Math.max(25, Math.round(power * 2.15 * c.skillDmg * c.dmgMult));
          const mpRestore = Math.round(p.maxMp * 0.16);
          p.mp = Math.min(p.maxMp, p.mp + mpRestore);
          p.camShake = Math.max(p.camShake, 0.72);
          sound.playCombo();
          this.broadcastVfx('ring', anchor.x, anchor.y, anchor.z, '#38bdf8', { radius: 7.4, life: 0.6 });
          this.broadcastVfx('pillar', anchor.x, anchor.y, anchor.z, '#f59e0b', { radius: 1.55, life: 0.42 });
          if (!this.onlineMode) this.spawnFloatingText(anchor.x, anchor.y + 1.6, anchor.z, `★ ¡COMBO MU! ${comboDmg}`, '#38bdf8', true);
          this.addChat('combat', `★ ¡${comboDef.name} detonado! (+${mpRestore} MP)`);
          this.records.combos = (this.records.combos || 0) + 1;
          const comboSeq = ++this.castSeq;
          for (const cm of this.getTargetableEntities()) {
            if (Math.hypot(cm.x - anchor.x, cm.z - anchor.z) > 8.2 + (cm.scale || 1)) continue;
            this.recordDamage(comboDmg);
            if (cm.isRemotePlayer && this.onlineMode && this.net) {
              this.net.send({ t: 'pvp_hit', targetPlayerId: cm.playerId, skillIdx: idx, isCombo: true, castSeq: comboSeq, skillName: comboDef.name, bypassSd: true });
            } else if (this.onlineMode && this.net) {
              this.net.send({ t: 'mob_hit', mobUid: cm.uid, skillIdx: idx, castSeq: comboSeq, isCombo: true, helperActive: !!this.helper.enabled, threatMult: threatMult * 1.4 });
            } else if (!cm.dead) {
              cm.hp -= comboDmg;
              cm.hitFlash = 0.25;
              if (cm.hp <= 0) this.onMobKilled(cm);
            }
          }
          this.checkAchievements();
        }
      } else if (idx === seq[0]) {
        p.combo.step = 1;
        p.combo.timer = 6.0;
      }
    }

    // World of Warcraft Reactive Class Proc!
    if (anyCritOrExc && !consumedProc && cls.proc && !p.activeProc && Math.random() < 0.30) {
      p.activeProc = { ...cls.proc, remain: cls.proc.dur };
      sound.playProc();
      this.spawnFloatingText(p.x, p.y + 0.8, p.z, `✦ ¡PROC: ${cls.proc.name}!`, '#fde047', true);
      this.addChat('combat', `✦ [Efecto] ¡${cls.proc.name}! ${cls.proc.desc} (${cls.proc.dur}s).`);
    }
  }

  usePotion(kind) {
    // Same 1.5s per-type cooldown the server enforces
    const potNow = performance.now();
    this.potionCdAt = this.potionCdAt || {};
    if (this.potionCdAt[kind] && potNow - this.potionCdAt[kind] < 1500) return false;
    if (kind === 'hp') {
      if (this.hpPots <= 0 || this.player.hp >= this.player.maxHp) return false;
      this.hpPots--;
      const amt = Math.round(this.player.maxHp * 0.42);
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + amt);
      this.spawnFloatingText(this.player.x, this.player.y, this.player.z, `+${amt} HP`, '#4ade80');
      sound.playSkill('heal');
    } else if (kind === 'sd') {
      if ((this.sdPots || 0) <= 0 || this.player.sd >= this.player.maxSd) return false;
      this.sdPots--;
      const amt = Math.round(this.player.maxSd * 0.60);
      this.player.sd = Math.min(this.player.maxSd, this.player.sd + amt);
      this.spawnFloatingText(this.player.x, this.player.y, this.player.z, `+${amt} SD`, '#facc15', true);
      this.broadcastVfx('ring', this.player.x, this.player.y, this.player.z, '#facc15', { radius: 2.8, life: 0.45 });
      sound.playSkill('shield');
    } else {
      if (this.mpPots <= 0 || this.player.mp >= this.player.maxMp) return false;
      this.mpPots--;
      const amt = Math.round(this.player.maxMp * 0.55);
      this.player.mp = Math.min(this.player.maxMp, this.player.mp + amt);
      this.spawnFloatingText(this.player.x, this.player.y, this.player.z, `+${amt} MP`, '#60a5fa');
      sound.playSkill('aura_blue');
    }
    this.potionCdAt[kind] = potNow;
    if (this.onlineMode && this.net) this.net.sendEcoAction('use_potion', { kind });
    else this.save(false);
    return true;
  }

  useTownPortal() {
    // MU S6 GameServerInfo rule: DisableTeleportImmobilized = 1
    if ((this.player.stunTimer || 0) > 0) {
      this.spawnFloatingText(this.player.x, this.player.y, this.player.z, '¡Inmovilizado!', '#f87171', true);
      this.addChat('combat', '⛔ No puedes teletransportarte mientras estás aturdido o inmovilizado.');
      return false;
    }
    if (this.player.townPortalCd > 0) {
      this.spawnFloatingText(this.player.x, this.player.y, this.player.z, `Portal en ${Math.ceil(this.player.townPortalCd)}s`, '#93c5fd');
      return false;
    }
    this.player.townPortalCd = 15;
    this.helper.enabled = false;
    if (this.zoneId === 'lorencia') {
      const z = ZONES.lorencia;
      this.player.x = z.spawn.x;
      this.player.z = z.spawn.z;
      this.player.y = terrainHeight('lorencia', z.spawn.x, z.spawn.z);
      this.player.vy = 0;
      this.player.yaw = z.spawn.yaw;
      this.player.facingYaw = z.spawn.yaw;
      this.player.pitch = -0.04;
      this.player.casting = null;
      this.targetId = null;
      this.net?.markTeleport('portal');
      for (const m of this.mobs) m.aggro = false;
      this.pushBanner(z.name, 'Has regresado a la Plaza Segura de Lorencia', '#60a5fa');
    } else {
      this.enterZone('lorencia');
    }
    this.broadcastVfx('pillar', this.player.x, this.player.y, this.player.z, '#60a5fa', { radius: 2.2, life: 0.7 });
    sound.playSkill('blink');
    this.addChat('system', '✦ [Piedra de Hogar / Town Portal] Has regresado a la Plaza Segura de Lorencia.');
    return true;
  }

  onMobKilled(mob) {
    mob.dead = true;
    mob.casting = null;
    mob.respawnTimer = mob.noRespawn ? 999999 : mob.rank === 'boss' ? 32 : (mob.rank === 'elite' || mob.pvp) ? 14 : 8;
    if (this.targetId === mob.uid) this.targetId = null;
    this.advanceTutorial('kill');

    // Combat records & Achievements tracking
    this.records.kills = (this.records.kills || 0) + 1;
    if (mob.rank === 'boss') {
      this.records.bossKills = (this.records.bossKills || 0) + 1;
      this.records.bossIds = this.records.bossIds || {};
      this.records.bossIds[mob.tplId] = (this.records.bossIds[mob.tplId] || 0) + 1;
    }
    if (mob.golden || mob.rank === 'golden') {
      this.records.goldenKills = (this.records.goldenKills || 0) + 1;
      this.goldenEvent.active = false;
      this.goldenEvent.nextIn = 180;
    }

    // Blood Castle Crystal Gate Shatter Event!
    if (mob.tplId === 'crystal_gate') {
      this.pushBanner('¡PUERTA DE CRISTAL DESTRUIDA!', 'El escudo del Guardián del Puente se ha roto — ¡ataca ahora!', '#67e8f9');
      this.addChat('world', '★ [Blood Castle] ¡La Puerta de Cristal cayó! El Guardián del Puente ya no tiene inmunidad de cristal.');
      sound.playQuestComplete();
    }

    // Offline MU Kill Combo Streak (15s window)
    if (this.killStreakRemain > 0) this.killStreak = (this.killStreak || 0) + 1;
    else this.killStreak = 1;
    this.killStreakRemain = 15.0;
    const streakXp = this.killStreak >= 35 ? 0.15 : this.killStreak >= 20 ? 0.11 : this.killStreak >= 10 ? 0.07 : this.killStreak >= 5 ? 0.04 : 0;
    const streakZen = this.killStreak >= 35 ? 0.20 : this.killStreak >= 20 ? 0.15 : this.killStreak >= 10 ? 0.10 : this.killStreak >= 5 ? 0.05 : 0;

    // XP & Master XP (No-Reset WoW progression — balanced if MU Helper AFK is active + Pet Panda + Seasonal + Mentors + Kill Streak!)
    const helperOn = !!this.helper?.enabled;
    const seasonalXp = this.seasonalEvent?.xpBonus || 0;
    const mentorXp = this.warbandMentors?.xpBonus || 0;
    const petXpMult = 1 + (this.computed?.xpBonus || 0) + seasonalXp + mentorXp + streakXp;
    const petZenBonus = (this.computed?.zenBonus || 0) + streakZen;
    const baseXpGain = Math.max(1, Math.round(mob.xp * petXpMult * (helperOn ? HELPER_RATES.xpMult : 1)));
    const restedBonus = mob.pvp ? 0 : consumeRestedXp(this.ensureDaily(), baseXpGain, { helper: helperOn });
    const xpGain = baseXpGain + restedBonus;
    const zenGain = Math.max(1, Math.round(mob.zen * (1 + (this.masterTalents.m_zen || 0) * 0.12 + petZenBonus) * (helperOn ? HELPER_RATES.zenMult : 1)));
    this.gainXp(xpGain);
    if (restedBonus > 0) this.spawnFloatingText(mob.x, (mob.y || 0) + 2.4, mob.z, `💤 +${restedBonus} XP`, '#60a5fa');
    this.notifyDailyCompleted(advanceDailyContracts(this.daily, {
      type: 'kill', tplId: mob.tplId, rank: mob.rank, golden: !!mob.golden, zoneId: this.zoneId, streak: this.killStreak, helper: helperOn
    }));
    this.zen += zenGain;
    this.zenSessionEarned = (this.zenSessionEarned || 0) + zenGain;

    // Offline Seasonal Boss & Prey Contract tracking
    if (mob.isSeasonalBoss || mob.tplId === 'winter_grinch') {
      const ev = this.seasonalEvent || getActiveSeasonalEvent();
      const coins = ev?.traderCoins || 35;
      this.traderCoins = (this.traderCoins || 0) + coins;
      if (ev?.title && !(this.unlockedTitles || []).includes(ev.title)) {
        this.unlockedTitles = [...(this.unlockedTitles || []), ev.title];
      }
      this.pushBanner(`${ev?.icon || '❄️'} ¡JEFE ESTACIONAL ABATIDO!`, `+${coins} Cupones del Viajero y Título «${ev?.title || 'Caminante del Invierno'}»`, ev?.color || '#38bdf8');
      this.addChat('loot', `${ev?.icon || '❄️'} ¡Derrotaste a ${mob.name}! Ganaste +${coins} Cupones del Viajero [K].`);
    }

    if (this.prey?.active && this.prey.zoneId === this.zoneId) {
      const contract = PREY_CONTRACTS.find(c => c.id === this.prey.contractId);
      if (mob.isPreyStalker || mob.tplId === this.prey.stalkerTpl) {
        const coins = contract?.traderCoins || 20;
        const bonusZen = Math.round(1100 * (contract?.rewardMult || 1));
        const bonusXp = Math.round(650 * (contract?.rewardMult || 1));
        this.traderCoins = (this.traderCoins || 0) + coins;
        this.zen += bonusZen;
        this.gainXp(bonusXp);
        this.addItemToInventory(createKundunBox(contract?.tier === 'nightmare' ? 4 : contract?.tier === 'hard' ? 3 : 2), 'Contrato de Presa');
        this.prey = null;
        this.pushBanner('🎯 ¡CONTRATO DE PRESA COMPLETADO!', `+${bonusXp} XP • +${bonusZen} Zen • +${coins} Cupones`, contract?.color || '#34d399');
        this.addChat('loot', `🎯 ¡Abatiste a ${mob.name}! Contrato completado (+${coins} Cupones del Viajero).`);
        sound.playLevelUp();
      } else if (!this.prey.ambushed) {
        this.prey.progress = Math.min(this.prey.goal || 4, (this.prey.progress || 0) + 1);
        if (this.prey.progress >= (this.prey.goal || 4)) {
          this.prey.ambushed = true;
          const stMob = this.spawnMob(this.prey.stalkerTpl || 'prey_stalker_normal', this.player.x + Math.sin(this.player.yaw) * 9, this.player.z + Math.cos(this.player.yaw) * 9, 3, 0, 1);
          if (stMob) {
            stMob.noRespawn = true;
            stMob.isPreyStalker = true;
            stMob.aggro = true;
            this.pushBanner('🎯 ¡EMBOSCADA DE PRESA!', `¡${stMob.name} te ha rastreado y ataca!`, contract?.color || '#f43f5e');
            this.addChat('combat', `🎯 ¡Rastro completado! ${stMob.name} emergió de las sombras.`);
            sound.playBossWarn();
          }
        }
      }
    }

    if (!helperOn) {
      this.advanceLocalVault('hunt', 1);
      if (mob.rank === 'boss' || mob.rank === 'elite' || mob.golden) this.advanceLocalVault('boss', 1);
      if (mob.golden) this.advanceLocalVault('events', 1);
    }

    // Zone Reputation
    const repId = ZONES[this.zoneId].repId;
    if (repId) {
      const repAmt = mob.rank === 'boss' ? 180 : mob.rank === 'golden' ? 140 : mob.rank === 'elite' ? 55 : mob.pvp ? 65 : 18;
      this.gainReputation(repId, repAmt);
    }

    // PvP Honor & Battleground Score
    if (mob.pvp) {
      const honorGain = 95;
      this.honor += honorGain;
      this.pvpKills = (this.pvpKills || 0) + 1;
      this.pvpScore.ally += 180;
      this.addChat('combat', `¡Derrotaste a ${mob.name}! +${honorGain} Honor, +180 pts para ${this.factionData.name}.`);
      this.checkPvpVictory();
    } else {
      const hTag = helperOn ? ' [Helper 75%]' : '';
      this.addChat('combat', `Derrotaste a ${mob.name} (+${xpGain} XP${hTag}, +${zenGain} Zen).`);
    }

    // Spawn 3D Drops (Box of Kundun + Equipment + Jewels/Orbs!)
    this.spawnLootDrops({
      x: mob.x,
      z: mob.z,
      level: mob.level,
      rank: mob.rank,
      pvp: !!mob.pvp,
      golden: !!mob.golden,
      boxTier: mob.boxTier || null,
      mobName: mob.name
    });

    // Occasional potions (HP / MP / SD)
    if (Math.random() < 0.45) { this.hpPots++; this.mpPots++; }
    if (Math.random() < 0.25) { this.sdPots = (this.sdPots || 0) + 1; }

    // Update Quest Objectives & Achievements
    this.notifyQuestKill(mob.tplId);
    this.checkAchievements();

    if (mob.rank === 'boss' || mob.golden) {
      this.pushBanner(
        mob.golden ? `★ ¡${mob.name.toUpperCase()} DERROTADO!` : `¡JEFE DERROTADO: ${mob.name}!`,
        'Box of Kundun garantizada, Joyas y Botín Épico en el suelo',
        mob.golden ? '#facc15' : '#ff9f1a'
      );
      sound.playLevelUp();
    }
    this.save(mob.rank === 'boss' || !!mob.golden);
  }

  spawnLootDrops({ x, z, level = 1, rank = 'normal', pvp = false, golden = false, boxTier = null, mobName = 'Monstruo' } = {}) {
    const zDef = ZONES[this.zoneId] || { bounds: 90 };
    const lim = (zDef.bounds || 90) - 2;
    const clampCoord = (cx, cz) => {
      let rx = Math.max(-lim, Math.min(lim, cx));
      let rz = Math.max(-lim, Math.min(lim, cz));
      if (this.zoneId === 'bloodcastle') rx = Math.max(-7.5, Math.min(7.5, rx));
      return [rx, rz];
    };
    const nextDropUid = () => 'drp_' + (++this.uidCounter);
    let slotOffsetIdx = 0;
    const scatterPos = () => {
      const ang = (slotOffsetIdx * 2.1) + Math.random() * 0.6;
      const rad = 0.8 + slotOffsetIdx * 0.75 + Math.random() * 0.4;
      slotOffsetIdx++;
      return clampCoord(x + Math.cos(ang) * rad, z + Math.sin(ang) * rad);
    };

    const isGolden = golden || rank === 'golden';

    // 1. Box of Kundun Drop (+1..+5 sealed loot chest — 100% on Golden Invasion & Raid Bosses!)
    const boxChance = (rank === 'boss' || isGolden) ? 1.0 : (rank === 'elite' || pvp) ? 0.65 : 0.34;
    if (Math.random() < boxChance) {
      const tier = boxTier
        ? Math.max(1, Math.min(5, boxTier))
        : rank === 'boss'
          ? (level >= 48 ? 5 : 4)
          : level >= 50 ? 5
          : level >= 40 ? 4
          : level >= 28 ? 3
          : level >= 15 ? 2
          : 1;
      const box = createKundunBox(tier);
      const id = nextDropUid();
      const [dx, dz] = scatterPos();
      this.drops.push({
        uid: id, id,
        kind: 'box',
        item: box,
        label: box.name,
        color: '#facc15',
        x: dx, z: dz,
        age: 0, life: 60
      });
      sound.playJewelDrop();
      this.addChat('loot', `✦ ¡Cayó [${box.name}] de ${mobName}! Recógela y ábrela en tu Mochila [B].`);
    }

    // 2. Hybrid MU × WoW Direct Equipment Drop (60/40 open-world BoE vs 100% Smart Loot on Boss/Elite/Golden)
    const isSmartLoot = rank === 'boss' || rank === 'elite' || isGolden;
    const itemChance = (rank === 'boss' || isGolden) ? 0.88 : (rank === 'elite' || pvp) ? 0.55 : 0.32;
    if (Math.random() < itemChance) {
      let itm;
      if (Math.random() < (isSmartLoot ? 0.14 : 0.11)) {
        if (Math.random() < 0.62) {
          itm = generateItem({ level, classId: this.classId, slot: 'trinket', bind: 'BoE' });
        } else {
          const starterPets = ['guardian_angel', 'imp', 'uniria', 'panda'];
          itm = createPetItem(starterPets[Math.floor(Math.random() * starterPets.length)], { bind: 'BoE' });
        }
      } else {
        const forcedRar = rank === 'boss'
          ? (Math.random() < 0.45 ? 'legendary' : 'epic')
          : (isGolden || rank === 'elite' || pvp)
            ? (Math.random() < 0.40 ? 'epic' : 'rare')
            : null;
        const dropClassId = isSmartLoot ? this.classId : rollOpenWorldDropClass(this.classId);
        const dropBind = !isSmartLoot && dropClassId !== this.classId ? 'BoE' : null;
        itm = generateItem({
          level,
          classId: dropClassId,
          rarity: forcedRar,
          bind: dropBind,
          plus: rank === 'boss' ? 7 : isGolden ? 6 : rank === 'elite' ? 4 : 0
        });
      }
      const id = nextDropUid();
      const [dx, dz] = scatterPos();
      this.drops.push({
        uid: id, id,
        kind: 'item',
        item: itm,
        label: getItemDisplayName(itm),
        color: RARITIES[itm.rarity].color,
        x: dx, z: dz,
        age: 0, life: 60
      });
    }

    // 3. MU Online Jewel / Orb Drop with iconic DING!
    const jewelChance = ((rank === 'boss' || isGolden) ? 1.0 : rank === 'elite' ? 0.65 : 0.28) + (this.masterTalents.m_zen || 0) * 0.04;
    if (Math.random() < jewelChance) {
      const pool = (rank === 'boss' || isGolden) ? ['bless', 'soul', 'chaos', 'harmony'] : ['bless', 'soul', 'chaos', 'life'];
      const jKey = pool[Math.floor(Math.random() * pool.length)];
      const j = JEWEL_INFO[jKey];
      const id = nextDropUid();
      const [dx, dz] = scatterPos();
      sound.playJewelDrop();
      this.drops.push({
        uid: id, id,
        kind: 'jewel',
        jewel: jKey,
        label: j.name,
        color: j.color,
        x: dx, z: dz,
        age: 0, life: 60
      });
      this.addChat('loot', `✦ ¡Sonido cristalino! Cayó [${j.name}] de ${mobName}.`);
    }
  }

  pickupDrop(drop) {
    if (!drop) return false;
    if (this.onlineMode && this.net && String(drop.uid || drop.id || '').startsWith('sdrop_')) {
      const now = performance.now();
      if (drop._claimSentAt && now - drop._claimSentAt < 650) return false;
      drop._claimSentAt = now;
      this.net.sendEcoAction('pickup_drop', { dropUid: drop.uid || drop.id });
      return false; // Wait for authoritative eco_res to remove drop & update inventory!
    }
    const dy = terrainHeight(this.zoneId, drop.x, drop.z);
    if (drop.kind === 'jewel') {
      const jKey = drop.jewel || 'bless';
      this.jewels[jKey] = (this.jewels[jKey] || 0) + (drop.qty || 1);
      this.addChat('loot', `Recogiste [${drop.label}].`);
      this.spawnFloatingText(drop.x, dy, drop.z, `+${drop.qty || 1} ${drop.label}`, drop.color, true);
      sound.playJewelDrop();
    } else if (drop.kind === 'zen') {
      const amt = Math.max(1, Math.round(drop.amount || 100));
      this.zen += amt;
      this.addChat('loot', `Recogiste ${amt.toLocaleString()} Zen.`);
      this.spawnFloatingText(drop.x, dy, drop.z, `+${amt} Zen`, '#facc15', false);
      sound.playClick();
    } else if (drop.kind === 'box') {
      if (!this.addItemToInventory(drop.item)) {
        const now = performance.now();
        if (!drop.lastWarn || now - drop.lastWarn > 4000) {
          drop.lastWarn = now;
          this.addChat('system', 'Tu mochila está llena (32/32). Abre una caja o vende objetos en [B].');
          this.spawnFloatingText(drop.x, dy, drop.z, '¡Mochila llena!', '#f87171', false);
        }
        return false;
      }
      this.addChat('loot', `Recogiste [${drop.label}] — ábrela en tu Mochila [B].`);
      this.spawnFloatingText(drop.x, dy, drop.z, `+1 ${drop.label}`, '#fde047', true);
      sound.playJewelDrop();
    } else if (drop.kind === 'item') {
      if (!this.addItemToInventory(drop.item)) {
        const now = performance.now();
        if (!drop.lastWarn || now - drop.lastWarn > 4000) {
          drop.lastWarn = now;
          this.addChat('system', 'Tu mochila está llena (32/32). Vende o equipa objetos [B].');
          this.spawnFloatingText(drop.x, dy, drop.z, '¡Mochila llena!', '#f87171', false);
        }
        return false;
      }
      this.addChat('loot', `Recogiste [${drop.label}] (iLvl ${drop.item.iLvl}).`);
      this.spawnFloatingText(drop.x, dy, drop.z, drop.label, drop.color, drop.item.rarity === 'epic' || drop.item.rarity === 'legendary');
      sound.playClick();
    }
    this.save(true);
    if (this.onUiNotify) this.onUiNotify('inventory');
    return true;
  }

  pickupDropByUid(uid) {
    const idx = this.drops.findIndex(d => d && (d.uid === uid || d.id === uid));
    if (idx < 0) return false;
    const dr = this.drops[idx];
    if (this.pickupDrop(dr)) {
      this.drops.splice(idx, 1);
      return true;
    }
    return false;
  }

  pickupNearestDrop(maxDist = 12.0) {
    const p = this.player;
    let best = null, bestD = maxDist;
    for (const dr of this.drops) {
      const d = Math.hypot(dr.x - p.x, dr.z - p.z);
      if (d < bestD) { bestD = d; best = dr; }
    }
    if (!best) return false;
    return this.pickupDropByUid(best.uid || best.id);
  }

  openBox(uid) {
    const idx = this.inventory.findIndex(i => i && i.uid === uid);
    if (idx < 0) return { ok: false, msg: 'Caja no encontrada en tu mochila.' };
    const box = this.inventory[idx];
    if (!box.isBox && box.slot !== 'box') return { ok: false, msg: 'Este objeto no es una caja de botín.' };
    if (this.onlineMode && this.net) {
      if (!this.net.sendEcoAction('open_box', { itemUid: uid })) {
        return { ok: false, msg: 'Sin conexión con el servidor. Intenta abrir la caja nuevamente en un instante.' };
      }
      return { ok: true, pending: true, box, msg: `Abriendo ${box.name} en el servidor...` };
    }

    if (box.isSetToken) {
      const res = redeemSetTokenItem(box, this.classId);
      if (!res.ok) return { ok: false, msg: res.msg };
      this.inventory.splice(idx, 1, res.item);
      if ((res.item.plus || 0) > (this.records.maxPlus || 0)) this.records.maxPlus = res.item.plus;
      this.localWardrobe = mergeWardrobe(this.localWardrobe || createDefaultWardrobe(), extractWardrobeFromItems([res.item], this.classId));
      const itemName = getItemDisplayName(res.item);
      sound.playLevelUp();
      this.pushBanner('✦ ¡FICHA DE SET CANJEADA!', itemName, RARITIES[res.item.rarity]?.color || '#ff8c1a');
      const summary = `¡Canjeaste ${box.name}: forjaste [${itemName}] para tu clase!`;
      this.addChat('loot', `🎖 ${summary}`);
      this.save(true);
      return { ok: true, box, item: res.item, zen: 0, jewel: null, jewelQty: 0, msg: summary };
    }

    const reward = rollKundunBoxReward(box, this.classId, this.level);
    this.inventory.splice(idx, 1, reward.item);
    this.zen += reward.zen;
    this.records.boxesOpened = (this.records.boxesOpened || 0) + 1;
    if ((reward.item.plus || 0) > (this.records.maxPlus || 0)) this.records.maxPlus = reward.item.plus;

    let jewelLabel = '';
    if (reward.jewel && reward.jewelQty > 0) {
      this.jewels[reward.jewel] = (this.jewels[reward.jewel] || 0) + reward.jewelQty;
      const jName = JEWEL_INFO[reward.jewel]?.name || reward.jewel;
      jewelLabel = reward.jewelQty > 1 ? ` y ${reward.jewelQty}x ${jName}` : ` y ${jName}`;
    }

    const itemName = getItemDisplayName(reward.item);
    const isGrand = reward.item.slot === 'wings' || reward.item.rarity === 'epic' || reward.item.rarity === 'legendary';
    const py = terrainHeight(this.zoneId, this.player.x, this.player.z);
    this.broadcastVfx('pillar', this.player.x, py, this.player.z, '#facc15', { radius: 2.2, life: 0.7 });
    this.broadcastVfx('ring', this.player.x, py, this.player.z, RARITIES[reward.item.rarity]?.color || '#facc15', { radius: 4.0, life: 0.6 });
    if (isGrand) {
      sound.playLevelUp();
      this.pushBanner(`¡${box.name.toUpperCase()}!`, itemName, RARITIES[reward.item.rarity]?.color || '#facc15');
    } else {
      sound.playForge(true);
      sound.playJewelDrop();
    }

    const summary = `¡Abriste ${box.name}: obtuviste [${itemName}] + ${reward.zen.toLocaleString()} Zen${jewelLabel}!`;
    this.addChat('loot', `★ ${summary}`);
    this.notifyQuestBoxOpen();
    this.checkAchievements();
    this.save(true);
    return { ok: true, box, item: reward.item, zen: reward.zen, jewel: reward.jewel, jewelQty: reward.jewelQty, msg: summary };
  }

  gainXp(amount) {
    let leveledUp = false;
    if (this.level < 60) {
      this.xp += amount;
      while (this.level < 60 && this.xp >= this.xpForNextLevel(this.level)) {
        this.xp -= this.xpForNextLevel(this.level);
        this.level++;
        let gotTal = false;
        if (isTalentPointLevel(this.level)) {
          const spentTal = Object.values(this.talents || {}).reduce((a, b) => a + Math.max(0, Number(b) || 0), 0);
          const totalTal = spentTal + (this.talentPoints || 0) + (this.apexSpentTalent || 0);
          if (totalTal < 31) {
            this.talentPoints++;
            gotTal = true;
          }
        }
        this.statPoints = (this.statPoints || 0) + 5;
        leveledUp = true;
        this.recalcStats(true);
        sound.playLevelUp();
        this.spawnVfx('pillar', this.player.x, this.player.y, this.player.z, '#facc15', { radius: 3.4, life: 1.2 });
        this.pushBanner(`¡SUBISTE A NIVEL ${this.level}!`, gotTal ? '+5 Puntos MU [C] • +1 Talento [N]' : '+5 Puntos de Atributo MU [C]', '#facc15');
        this.addChat('system', `¡Has alcanzado el Nivel ${this.level}! Ganaste +5 Puntos de Atributo MU${gotTal ? ' y +1 Punto de Talento' : ''}.`);
      }
    } else if (this.masterLevel < 40) {
      this.masterXp += amount;
      while (this.masterLevel < 40 && this.masterXp >= this.masterXpForNext(this.masterLevel)) {
        this.masterXp -= this.masterXpForNext(this.masterLevel);
        this.masterLevel++;
        this.masterPoints++;
        leveledUp = true;
        this.recalcStats(true);
        sound.playLevelUp();
        this.pushBanner(`¡MASTER LEVEL ${this.masterLevel}!`, '+1 Punto de Árbol Master Season 6 [N]', '#c084fc');
        this.addChat('system', `¡Has subido a Master Level ${this.masterLevel}!`);
      }
    }
    if (leveledUp) this.checkAchievements();
    this.save(leveledUp);
  }

  gainReputation(repId, amt) {
    const prevTier = getRepTier(this.reputations[repId] || 0).current.name;
    this.reputations[repId] = (this.reputations[repId] || 0) + amt;
    const newTier = getRepTier(this.reputations[repId]).current.name;
    if (newTier !== prevTier) {
      this.pushBanner(`Reputación: ${newTier}`, REPUTATIONS[repId].name, REPUTATIONS[repId].color);
      this.addChat('system', `¡Ahora eres ${newTier} con ${REPUTATIONS[repId].name}!`);
    }
  }

  // Lore Codex & Discoverable 3D Ancient Lore Stones
  unlockLore(loreId, silent = false) {
    const entry = LORE_ENTRIES[loreId];
    if (!entry) return false;
    if (!this.discoveredLore) this.discoveredLore = STARTER_LORE();
    if (this.discoveredLore[loreId]) return false;
    this.discoveredLore[loreId] = Date.now();
    if (!silent) {
      this.addChat('system', `📜 Nueva Crónica en el Códice [J]: ${entry.title}`);
      this.pushBanner('¡Crónica Desbloqueada!', `${entry.title} — Pulsa [J] para leer`, '#f6d784');
    }
    this.checkAchievements();
    this.save(false);
    return true;
  }

  discoverLoreStone(stoneId) {
    const st = LORE_STONES.find(x => x.id === stoneId);
    if (!st) return null;
    if (!this.discoveredStones) this.discoveredStones = {};
    const firstTime = !this.discoveredStones[stoneId];
    if (firstTime) {
      if (this.onlineMode && this.net) {
        const sy = terrainHeight(this.zoneId, st.x, st.z);
        this.spawnVfx('pillar', st.x, sy, st.z, '#f6d784', { radius: 2.0, life: 1.0 });
        this.spawnVfx('ring', st.x, sy, st.z, '#38bdf8', { radius: 3.6, life: 0.9 });
        this.net.sendEcoAction('discover_stone', { stoneId });
        return { stone: st, entry: LORE_ENTRIES[st.loreId] || null, firstTime: true };
      }
      this.discoveredStones[stoneId] = Date.now();
      this.unlockLore(st.loreId, true);
      if (st.xp) this.gainXp(st.xp);
      if (st.zen) this.zen += st.zen;
      if (st.repId && st.rep && REPUTATIONS[st.repId]) this.gainReputation(st.repId, st.rep);
      const sy = terrainHeight(this.zoneId, st.x, st.z);
      this.spawnVfx('pillar', st.x, sy, st.z, '#f6d784', { radius: 2.0, life: 1.0 });
      this.spawnVfx('ring', st.x, sy, st.z, '#38bdf8', { radius: 3.6, life: 0.9 });
      sound.playQuestComplete();
      this.addChat('system', `📜 Descubriste [${st.label}]: +${st.xp} XP, +${st.zen} Zen y capítulo desbloqueado en el Códice [J].`);
      this.pushBanner('¡Piedra de Lore Descubierta!', `${st.label} (+${st.xp} XP, +${st.zen} Zen)`, '#f6d784');
      this.notifyQuestLore();
      this.checkAchievements();
      this.save(true);
    } else {
      sound.playClick();
    }
    return { stone: st, entry: LORE_ENTRIES[st.loreId] || null, firstTime };
  }

  // Quests (supports kill_any, visit_zone, talk_npc, discover_lore, chaos_craft, open_box)
  isQuestAvailable(qId) {
    const q = QUESTS[qId];
    if (!q || this.activeQuests[qId] || this.completedQuests[qId]) return false;
    if (q.pre && !this.completedQuests[q.pre]) return false;
    return true;
  }

  isQuestReady(qId) {
    const q = QUESTS[qId];
    const aq = this.activeQuests[qId];
    return !!(q && aq && aq.progress >= q.objective.count);
  }

  acceptQuest(qId, silent = false) {
    if (!this.isQuestAvailable(qId)) return false;
    if (this.onlineMode && this.net) {
      return !!this.net.sendEcoAction('quest_accept', { questId: qId });
    }
    const q = QUESTS[qId];
    let initProg = 0;
    if (q.objective.type === 'discover_lore') {
      initProg = Math.min(q.objective.count, Object.keys(this.discoveredStones || {}).length);
    } else if (q.objective.type === 'visit_zone' && this.visitedZones?.[q.objective.targetZone]) {
      initProg = 1;
    } else if (q.objective.type === 'talk_npc' && this.talkedNpcs?.[q.objective.targetNpc]) {
      initProg = 1;
    } else if (q.objective.type === 'open_box' && (this.records?.boxesOpened || 0) > 0) {
      initProg = Math.min(q.objective.count, this.records.boxesOpened);
    }
    this.activeQuests[qId] = { progress: initProg };
    if (!silent) {
      this.addChat('system', `Misión aceptada: [${q.title}]`);
      if (initProg >= q.objective.count) {
        sound.playQuestComplete();
        this.pushBanner('¡Misión Lista para Entregar!', q.title, '#fde047');
      } else {
        sound.playClick();
      }
      this.save(true);
    }
    return true;
  }

  notifyQuestKill(tplId) {
    // Auto-unlock Bestiary Lore when slaying iconic regional Bosses!
    const bossLoreMap = {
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
    if (bossLoreMap[tplId]) this.unlockLore(bossLoreMap[tplId], false);

    let updated = false;
    for (const [qId, aq] of Object.entries(this.activeQuests)) {
      const q = QUESTS[qId];
      if (!q || q.objective.type !== 'kill_any') continue;
      if (q.objective.targets.includes(tplId) && aq.progress < q.objective.count) {
        aq.progress++;
        updated = true;
        this.addChat('system', `Misión [${q.title}]: ${aq.progress}/${q.objective.count}`);
        if (aq.progress >= q.objective.count) {
          sound.playQuestComplete();
          this.pushBanner('¡Misión Lista para Entregar!', `${q.title} — Abre [L] o vuelve con el NPC`, '#fde047');
        }
      }
    }
    if (updated) this.save(false);
  }

  notifyQuestZone(zoneId) {
    let updated = false;
    for (const [qId, aq] of Object.entries(this.activeQuests)) {
      const q = QUESTS[qId];
      if (!q || q.objective.type !== 'visit_zone') continue;
      if (q.objective.targetZone === zoneId && aq.progress < q.objective.count) {
        aq.progress = q.objective.count;
        updated = true;
        sound.playQuestComplete();
        this.pushBanner('¡Exploración Completada!', `${q.title} — Lista para entregar`, '#fde047');
      }
    }
    if (updated) this.save(true);
  }

  notifyNpcTalked(npcId) {
    if (!this.talkedNpcs) this.talkedNpcs = {};
    this.talkedNpcs[npcId] = true;
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('npc_talk', { npcId });
      return;
    }
    let updated = false;
    for (const [qId, aq] of Object.entries(this.activeQuests)) {
      const q = QUESTS[qId];
      if (!q || q.objective.type !== 'talk_npc') continue;
      if (q.objective.targetNpc === npcId && aq.progress < q.objective.count) {
        aq.progress = q.objective.count;
        updated = true;
        sound.playQuestComplete();
        this.pushBanner('¡Misión Lista para Entregar!', q.title, '#fde047');
      }
    }
    if (updated) this.save(true);
  }

  notifyQuestLore() {
    const stoneCount = Object.keys(this.discoveredStones || {}).length;
    let updated = false;
    for (const [qId, aq] of Object.entries(this.activeQuests)) {
      const q = QUESTS[qId];
      if (!q || q.objective.type !== 'discover_lore') continue;
      const next = Math.min(q.objective.count, stoneCount);
      if (next > aq.progress) {
        aq.progress = next;
        updated = true;
        if (aq.progress >= q.objective.count) {
          sound.playQuestComplete();
          this.pushBanner('¡Crónica Lista para Entregar!', q.title, '#fde047');
        }
      }
    }
    if (updated) this.save(true);
  }

  notifyQuestBoxOpen() {
    let updated = false;
    for (const [qId, aq] of Object.entries(this.activeQuests)) {
      const q = QUESTS[qId];
      if (!q || q.objective.type !== 'open_box') continue;
      if (aq.progress < q.objective.count) {
        aq.progress = Math.min(q.objective.count, aq.progress + 1);
        updated = true;
        if (aq.progress >= q.objective.count) {
          sound.playQuestComplete();
          this.pushBanner('¡Misión Lista para Entregar!', q.title, '#fde047');
        }
      }
    }
    if (updated) this.save(true);
  }

  notifyQuestChaos() {
    let updated = false;
    for (const [qId, aq] of Object.entries(this.activeQuests)) {
      const q = QUESTS[qId];
      if (!q || q.objective.type !== 'chaos_craft') continue;
      if (aq.progress < q.objective.count) {
        aq.progress = q.objective.count;
        updated = true;
        sound.playQuestComplete();
        this.pushBanner('¡Misión Lista para Entregar!', q.title, '#fde047');
      }
    }
    if (updated) this.save(true);
  }

  completeQuest(qId) {
    if (!this.isQuestReady(qId)) return false;
    if (this.onlineMode && this.net) {
      return !!this.net.sendEcoAction('quest_complete', { questId: qId });
    }
    const q = QUESTS[qId];
    delete this.activeQuests[qId];
    this.completedQuests[qId] = true;

    const r = q.rewards;
    const bonusMult = 1 + (this.seasonalEvent?.xpBonus || 0) + (this.warbandMentors?.xpBonus || 0);
    const finalXp = r.xp ? Math.round(r.xp * bonusMult) : 0;
    if (finalXp) this.gainXp(finalXp);
    if (r.zen) this.zen += r.zen;
    if (r.honor) this.honor += r.honor;
    this.traderCoins = (this.traderCoins || 0) + 15;
    if (r.repId && r.rep && REPUTATIONS[r.repId]) this.gainReputation(r.repId, r.rep);
    if (r.jewels) {
      for (const [jk, qty] of Object.entries(r.jewels)) this.jewels[jk] = (this.jewels[jk] || 0) + qty;
    }
    if (r.item) {
      const rewardItem = r.item.slot === 'wings'
        ? createWingsItem(r.item.tier || 1, this.classId)
        : generateItem({ level: Math.max(this.level, q.reqLv + 2), classId: this.classId, slot: r.item.slot, rarity: r.item.rarity, plus: r.item.plus || 0, bind: 'BoP' });
      this.addItemToInventory(rewardItem);
      this.addChat('loot', `Recompensa de misión: [${getItemDisplayName(rewardItem)}]`);
    }
    this.advanceLocalVault('events', 1);
    sound.playQuestComplete();
    this.pushBanner(`¡Misión Completada!`, `${q.title} (+${finalXp} XP, +${r.zen} Zen, +15 Cupones)`, '#4ade80');
    this.save(true);
    return true;
  }

  getNpcMarker(npc) {
    for (const qId of (npc.quests || [])) if (this.isQuestReady(qId)) return '?';
    // Also show golden '?' if this NPC is the target of an active talk_npc quest!
    for (const [qId, aq] of Object.entries(this.activeQuests)) {
      const q = QUESTS[qId];
      if (q && q.objective.type === 'talk_npc' && q.objective.targetNpc === npc.id) return '?';
    }
    for (const qId of (npc.quests || [])) if (this.isQuestAvailable(qId)) return '!';
    for (const qId of (npc.quests || [])) if (this.activeQuests[qId]) return '?_grey';
    return null;
  }

  requestPhantomBuff() {
    if (this.level > 25) {
      return { ok: false, msg: 'La Bendición del Soldado Fantasma es solo para aventureros de Nivel 1 a 25.' };
    }
    if (this.onlineMode && this.net) {
      if (!this.net.sendEcoAction('phantom_buff')) {
        return { ok: false, msg: 'Sin conexión con el servidor. Intenta de nuevo en un instante.' };
      }
      return { ok: true, pending: true, msg: 'Solicitando Bendición del Soldado Fantasma...' };
    }
    const buff = {
      id: 'phantom_bless',
      name: 'Bendición del Soldado Fantasma',
      dur: 900,
      remain: 900,
      dmgMult: 1.14,
      armorMult: 1.18,
      dmgTakenMult: 0.92
    };
    this.player.buffs[buff.id] = buff;
    this.recalcStats(false);
    this.broadcastVfx('ring', this.player.x, this.player.y, this.player.z, '#67e8f9', { radius: 4.0, life: 0.65 });
    sound.playQuestComplete();
    this.pushBanner('✨ BENDICIÓN DEL FANTASMA', '+14% Daño • +18% DEF • 15 minutos', '#67e8f9');
    this.addChat('system', '✨ ¡Recibiste la Bendición del Soldado Fantasma (+14% Daño, +18% DEF, -8% Daño Recibido durante 15m)!');
    return { ok: true, msg: '✨ ¡Bendición del Soldado Fantasma activada (15m)!' };
  }

  // Equipment & Jewels
  equipItem(uid) {
    const idx = this.inventory.findIndex(i => i && i.uid === uid);
    if (idx < 0) return { ok: false, msg: 'Objeto no encontrado en tu mochila.' };
    const itm = this.inventory[idx];
    if (itm.isBox || itm.slot === 'box') return this.openBox(uid);
    const slot = SLOTS[itm.slot] ? itm.slot : null;
    if (!slot) return { ok: false, msg: 'Este objeto no se puede equipar.' };
    if (!canClassEquipItem(itm, this.classId)) {
      return {
        ok: false,
        msg: `Tu clase no puede equipar [${itm.name}] (Requiere: ${formatAllowedClasses(itm.allowedClasses)}). Guárdalo en el Baúl Compartido [B] o véndelo en la Subasta [H].`
      };
    }
    if (this.onlineMode && this.net) {
      if (!this.net.sendEcoAction('equip_item', { itemUid: uid })) {
        return { ok: false, msg: 'Sin conexión con el servidor. Intenta equipar nuevamente en un instante.' };
      }
      return { ok: true, pending: true, item: itm, slot, msg: `Equipando ${getItemDisplayName(itm)}...` };
    }
    const prev = this.equipment[slot] || null;
    this.inventory.splice(idx, 1);
    if (prev) this.inventory.splice(idx, 0, prev);
    this.equipment[slot] = itm;
    if ((itm.plus || 0) > (this.records.maxPlus || 0)) this.records.maxPlus = itm.plus;
    this.recalcStats(false);
    this.checkAchievements();
    sound.playClick();
    this.save(true);
    return { ok: true, item: itm, slot, msg: `¡Equipaste ${getItemDisplayName(itm)}!` };
  }

  unequipItem(slot) {
    if (!SLOTS[slot] || !this.equipment[slot]) return { ok: false, msg: 'No hay objeto equipado en esa ranura.' };
    if (this.inventory.length >= 32) return { ok: false, msg: 'Tu mochila está llena (32/32). Vende un objeto primero.' };
    const itm = this.equipment[slot];
    if (this.onlineMode && this.net) {
      if (!this.net.sendEcoAction('unequip_item', { slot })) {
        return { ok: false, msg: 'Sin conexión con el servidor. Intenta desequipar nuevamente en un instante.' };
      }
      return { ok: true, pending: true, item: itm, msg: `Desequipando ${getItemDisplayName(itm)}...` };
    }
    this.equipment[slot] = null;
    this.inventory.push(itm);
    this.recalcStats(false);
    sound.playClick();
    this.save(true);
    return { ok: true, item: itm, msg: `Desequipaste ${getItemDisplayName(itm)} a tu mochila.` };
  }

  sellItem(uid) {
    const idx = this.inventory.findIndex(i => i && i.uid === uid);
    if (idx < 0) return { ok: false, msg: 'Objeto no encontrado en tu mochila.' };
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('sell_item', { itemUid: uid });
      return { ok: true, msg: 'Vendiendo objeto en el servidor...' };
    }
    const itm = this.inventory.splice(idx, 1)[0];
    const val = Math.max(10, Math.round(Number(itm.value) || 50));
    this.zen += val;
    this.addChat('loot', `Vendiste [${getItemDisplayName(itm)}] por ${val} Zen.`);
    sound.playClick();
    this.save(true);
    return { ok: true, value: val, msg: `Vendiste ${getItemDisplayName(itm)} por ${val} Zen.` };
  }

  sortInventory() {
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('sort_inv');
      return { ok: true, msg: 'Ordenando mochila...' };
    }
    const rarRank = { legendary: 5, epic: 4, rare: 3, uncommon: 2, common: 1 };
    this.inventory.sort((a, b) =>
      ((b.isBox || b.slot === 'box' ? 1 : 0) - (a.isBox || a.slot === 'box' ? 1 : 0)) ||
      (rarRank[b.rarity] || 0) - (rarRank[a.rarity] || 0) ||
      (b.iLvl || 0) - (a.iLvl || 0) ||
      (b.plus || 0) - (a.plus || 0) ||
      String(a.name || '').localeCompare(String(b.name || ''))
    );
    sound.playClick();
    this.save(true);
    return { ok: true, msg: 'Mochila ordenada por Cajas, rareza e iLvl.' };
  }

  sellCommonItems() {
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('sell_common');
      return { ok: true, msg: 'Vendiendo objetos Comunes en el servidor...' };
    }
    let count = 0, totalZen = 0;
    const kept = [];
    for (const itm of this.inventory) {
      if (itm && itm.rarity === 'common' && !itm.isBox && itm.slot !== 'box') {
        count++;
        totalZen += Math.max(10, Math.round(Number(itm.value) || 50));
      } else if (itm) {
        kept.push(itm);
      }
    }
    if (count === 0) return { ok: false, msg: 'No tienes objetos Comunes en tu mochila.' };
    this.inventory = kept;
    this.zen += totalZen;
    this.addChat('loot', `Vendiste ${count} objeto${count === 1 ? '' : 's'} Común${count === 1 ? '' : 'es'} por ${totalZen.toLocaleString()} Zen.`);
    sound.playClick();
    this.save(true);
    return { ok: true, count, totalZen, msg: `Vendiste ${count} objeto${count === 1 ? '' : 's'} Común${count === 1 ? '' : 'es'} por +${totalZen.toLocaleString()} Zen.` };
  }

  applyJewel(item, jewelKey) {
    if (!item || (this.jewels[jewelKey] || 0) <= 0) return { ok: false, msg: 'No tienes esa Joya.' };
    if (item.isBox || item.slot === 'box') return { ok: false, msg: 'Las Box of Kundun se abren directamente; no usan Joyas.' };
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('apply_jewel', { itemUid: item.uid, jewelKey });
      return { ok: true, msg: 'Aplicando joya en el servidor...' };
    }
    if (jewelKey === 'bless') {
      if (item.plus >= 6) return { ok: false, msg: 'Bless funciona hasta +6. Usa Jewel of Soul para +7 a +9.' };
      this.jewels.bless--;
      item.plus++;
      if (item.plus > (this.records.maxPlus || 0)) this.records.maxPlus = item.plus;
      this.recalcStats(false);
      this.notifyQuestChaos();
      this.checkAchievements();
      sound.playForge(true);
      this.save(true);
      return { ok: true, msg: `¡Éxito 100%! ${item.name} ahora es +${item.plus}.` };
    }
    if (jewelKey === 'soul') {
      if (item.plus < 6 || item.plus >= 9) return { ok: false, msg: 'Soul se usa en objetos +6 a +8 (hasta +9).' };
      this.jewels.soul--;
      const chance = item.luck ? 90 : 75;
      if (Math.random() * 100 < chance) {
        item.plus++;
        if (item.plus > (this.records.maxPlus || 0)) this.records.maxPlus = item.plus;
        this.recalcStats(false);
        this.notifyQuestChaos();
        this.checkAchievements();
        sound.playForge(true);
        this.save(true);
        return { ok: true, msg: `¡Éxito! ${item.name} brilla en +${item.plus}.` };
      } else {
        item.plus = Math.max(0, item.plus - 1);
        this.recalcStats(false);
        sound.playForge(false);
        this.save(true);
        return { ok: false, msg: `Falló Soul... ${item.name} bajó a +${item.plus}.` };
      }
    }
    if (jewelKey === 'life') {
      if ((item.addOpt || 0) >= 16) return { ok: false, msg: 'Opción Adicional ya está al máximo (+16).' };
      this.jewels.life--;
      item.addOpt = (item.addOpt || 0) + 4;
      this.recalcStats(false);
      this.notifyQuestChaos();
      sound.playForge(true);
      this.save(true);
      return { ok: true, msg: `¡Éxito! Opción Adicional aumentada a +${item.addOpt}.` };
    }
    return { ok: false, msg: 'Usa la Chaos Machine para Chaos y Harmony.' };
  }

  chaosUpgradeHigh(item, useHarmony = false) {
    if (!item) return { ok: false, msg: 'Selecciona un objeto.' };
    if (item.plus < 9 || item.plus >= 15) return { ok: false, msg: 'Requiere equipo entre +9 y +14.' };
    const cost = calcChaosUpgradeCost(item.plus);
    if ((this.jewels.chaos || 0) < cost.chaos || (this.jewels.bless || 0) < cost.bless || (this.jewels.soul || 0) < cost.soul || this.zen < cost.zen) {
      return { ok: false, msg: `Faltan materiales: ${cost.chaos} Chaos, ${cost.bless} Bless, ${cost.soul} Soul y ${cost.zen.toLocaleString()} Zen.` };
    }
    if (useHarmony && (this.jewels.harmony || 0) < 1) return { ok: false, msg: 'No tienes Jewel of Harmony.' };
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('chaos_upgrade', { itemUid: item.uid, useHarmony: !!useHarmony });
      return { ok: true, msg: 'Forjando en la Chaos Machine del servidor...' };
    }

    this.jewels.chaos -= cost.chaos;
    this.jewels.bless -= cost.bless;
    this.jewels.soul -= cost.soul;
    this.zen -= cost.zen;
    if (useHarmony) this.jewels.harmony--;

    const bonusPct = this.isCrywolfBlessingActive() ? 10 : 0;
    const rate = calcUpgradeSuccessRate(item.plus, !!item.luck, 'chaos', bonusPct);
    this.notifyQuestChaos();
    if (Math.random() * 100 < rate) {
      item.plus++;
      if (item.plus > (this.records.maxPlus || 0)) this.records.maxPlus = item.plus;
      this.recalcStats(false);
      this.checkAchievements();
      sound.playForge(true);
      this.pushBanner(`¡CHAOS MACHINE +${item.plus}!`, getItemDisplayName(item), '#facc15');
      this.save(true);
      return { ok: true, msg: `¡FORJA EXITOSA (${rate}%)! ${getItemDisplayName(item)} ahora brilla con aura Season 6!` };
    } else {
      if (!useHarmony) item.plus = Math.max(9, item.plus - 1);
      this.recalcStats(false);
      sound.playForge(false);
      this.save(true);
      return { ok: false, msg: useHarmony ? 'La mezcla falló, ¡pero Harmony protegió tu objeto sin perder nivel!' : `La mezcla falló (${rate}%). Bajó a +${item.plus}.` };
    }
  }

  chaosCraftRecipe(recipeId) {
    const rec = CHAOS_RECIPES.find(r => r.id === recipeId);
    if (!rec) return { ok: false, msg: 'Receta inválida.' };
    if (!rec.special && this.inventory.length >= 32) return { ok: false, msg: 'Tu mochila está llena (32/32). Libera un espacio antes de forjar.' };
    for (const [k, qty] of Object.entries(rec.cost)) {
      if (k === 'zen') { if (this.zen < qty) return { ok: false, msg: `Necesitas ${qty} Zen.` }; }
      else if ((this.jewels[k] || 0) < qty) return { ok: false, msg: `Necesitas ${qty}x ${JEWEL_INFO[k].name}.` };
    }
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('chaos_craft', { recipeId });
      return { ok: true, msg: 'Ejecutando receta en la Chaos Machine del servidor...' };
    }
    for (const [k, qty] of Object.entries(rec.cost)) {
      if (k === 'zen') this.zen -= qty; else this.jewels[k] -= qty;
    }
    this.notifyQuestChaos();
    if (Math.random() * 100 < rec.chance) {
      if (rec.special === 'stat_points') {
        this.statPoints = (this.statPoints || 0) + (rec.amount || 5);
        sound.playForge(true);
        this.pushBanner('¡FRUTA DEL CAOS FORJADA!', `+${rec.amount || 5} Puntos de Atributo MU [C]`, '#34d399');
        this.save(true);
        return { ok: true, msg: `¡Forjaste la Fruta del Caos! Ganaste +${rec.amount || 5} Puntos de Atributo MU [C].` };
      }
      const created = rec.make(this.classId, this.level);
      this.addItemToInventory(created);
      sound.playForge(true);
      this.pushBanner('¡COMBINACIÓN ÉPICA EXITOSA!', getItemDisplayName(created), RARITIES[created.rarity].color);
      this.save(true);
      return { ok: true, msg: `¡Forjaste [${getItemDisplayName(created)}]! Revisa tu mochila [B].` };
    } else {
      sound.playForge(false);
      this.save(true);
      return { ok: false, msg: 'La Chaos Machine falló la combinación. ¡Inténtalo de nuevo!' };
    }
  }

  applyHarmonyOption(item) {
    if (!item || item.isBox || item.slot === 'box') return { ok: false, msg: 'Selecciona un arma o pieza de armadura.' };
    if (item.slot === 'ring' || item.slot === 'wings' || item.slot === 'pet' || item.slot === 'trinket') return { ok: false, msg: 'Las opciones Harmony se imbuyen en armas, escudos y armaduras.' };
    if (item.ancientSet) return { ok: false, msg: 'Regla MU Season 6: Los objetos Ancient no aceptan Jewel of Harmony (preserva su identidad exclusiva).' };
    if (item.isSocket) return { ok: false, msg: 'Regla MU Season 6: Los objetos Socket no aceptan Jewel of Harmony; engarza Seed Spheres en su lugar.' };
    if ((this.jewels.harmony || 0) < 1) return { ok: false, msg: 'Necesitas 1x Jewel of Harmony.' };
    if (this.zen < 400) return { ok: false, msg: 'Necesitas 400 Zen para refinar Harmony.' };
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('apply_harmony', { itemUid: item.uid });
      return { ok: true, msg: 'Imbuyendo Harmony en el servidor...' };
    }
    this.jewels.harmony--;
    this.zen -= 400;
    const opt = rollHarmonyOption(item);
    item.harmonyOpt = opt;
    this.recalcStats(false);
    this.notifyQuestChaos();
    sound.playForge(true);
    this.save(true);
    return { ok: true, opt, msg: `¡Opción Amarilla imbuida en ${item.name}: ${opt.label}!` };
  }

  applyPvp380Option(item) {
    if (!item || !item.item380) return { ok: false, msg: 'Solo los objetos Nivel 380 (Dragon Knight, Venom Mist, Sylphid Ray, Bone Blade, Grand Viper, etc.) aceptan la Opción Morada PvP 380.' };
    if (item.pvp380Opt) return { ok: false, msg: 'Esta pieza Nivel 380 ya tiene su Opción Morada PvP 380 activada.' };
    if ((this.jewels.harmony || 0) < 1 || (this.jewels.chaos || 0) < 1 || this.zen < 2000) {
      return { ok: false, msg: 'Necesitas 1x Jewel of Harmony, 1x Jewel of Chaos y 2,000 Zen.' };
    }
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('apply_pvp380', { itemUid: item.uid });
      return { ok: true, msg: 'Refinando Opción 380 PvP en el servidor...' };
    }
    this.jewels.harmony--;
    this.jewels.chaos--;
    this.zen -= 2000;
    this.notifyQuestChaos();
    const rate = 68 + (this.isCrywolfBlessingActive() ? 10 : 0);
    if (Math.random() * 100 < rate) {
      item.pvp380Opt = rollPvp380Option(item);
      this.recalcStats(false);
      sound.playForge(true);
      this.pushBanner('❖ ¡OPCIÓN 380 PvP ACTIVADA!', getItemDisplayName(item), '#c084fc');
      this.save(true);
      return { ok: true, msg: `¡OPCIÓN MORADA 380 ACTIVADA (${rate}%)! ${item.pvp380Opt.label}` };
    }
    sound.playForge(false);
    this.save(true);
    return { ok: false, msg: `La refinación 380 falló (${rate}%), pero tu pieza ${item.name} permanece intacta.` };
  }

  insertSocketSphere(item, socketIdx, sphereKey) {
    if (!item || !item.isSocket) return { ok: false, msg: 'Selecciona una pieza Socket (Brave, Titan, Hades, Seraphim, Royal, Flameberge, etc.).' };
    if (!Array.isArray(item.sockets) || !item.sockets.length) item.sockets = [null, null, null];
    const idx = Math.max(0, Math.min(item.sockets.length - 1, Math.floor(Number(socketIdx) || 0)));
    if (item.sockets[idx]) return { ok: false, msg: `El Socket #${idx + 1} ya está ocupado.` };
    const spDef = SEED_SPHERES[sphereKey];
    if (!spDef) return { ok: false, msg: 'Selecciona una Seed Sphere válida.' };
    if ((this.seedSpheres?.[sphereKey] || 0) < 1) return { ok: false, msg: `No tienes ${spDef.name}.` };
    if ((this.jewels.chaos || 0) < 1) return { ok: false, msg: 'Necesitas 1x Jewel of Chaos.' };
    if (this.zen < 800) return { ok: false, msg: 'Necesitas 800 Zen.' };
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('socket_insert', { itemUid: item.uid, socketIdx: idx, sphereKey });
      return { ok: true, msg: 'Engarzando Seed Sphere en el servidor...' };
    }
    this.seedSpheres[sphereKey]--;
    this.jewels.chaos--;
    this.zen -= 800;
    item.sockets[idx] = sphereKey;
    const bonus = calcSocketBonus(item);
    if (bonus) item.socketBonus = bonus;
    this.recalcStats(false);
    this.notifyQuestChaos();
    sound.playForge(true);
    if (bonus) this.pushBanner('✦ ¡BONO SOCKET ACTIVADO!', bonus.label, '#38bdf8');
    this.save(true);
    return { ok: true, msg: `¡Engarzaste [${spDef.name}] en Socket #${idx + 1}!${bonus ? ` ${bonus.label}` : ''}` };
  }

  applyTransmog(patch) {
    if (!patch || typeof patch !== 'object') return { ok: false, msg: 'Configuración inválida.' };
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('transmog_apply', { transmog: patch });
      return { ok: true, msg: 'Aplicando transfiguración en el servidor...' };
    }
    const wardrobe = this.getUnlockedWardrobe();
    const next = { ...this.transmog };
    let paid = 0;
    if (typeof patch.hideHelm === 'boolean') next.hideHelm = patch.hideHelm;
    const builtinSkins = new Set(LOUIS_CUSTOM_SKINS.map(x => x.id));
    const builtinWings = new Set(LOUIS_CLIENT_WINGS);
    for (const sl of ['helm', 'armor', 'pants', 'gloves', 'boots']) {
      if (patch[sl] === undefined) continue;
      const val = patch[sl] || null;
      if (val && !wardrobe.sets.includes(val) && !(sl === 'armor' && builtinSkins.has(val))) return { ok: false, msg: 'Apariencia no desbloqueada aún.' };
      if (val !== (this.transmog[sl] || null)) {
        if (val) paid++;
        next[sl] = val;
      }
    }
    for (const [sl, bucket] of [['weapon', 'weapons'], ['offhand', 'offhands'], ['wings', 'wings']]) {
      if (patch[sl] === undefined) continue;
      const val = patch[sl] || null;
      if (val && !wardrobe[bucket].includes(val) && !(sl === 'wings' && builtinWings.has(val))) return { ok: false, msg: 'Apariencia no desbloqueada aún.' };
      if (val !== (this.transmog[sl] || null)) {
        if (val) paid++;
        next[sl] = val;
      }
    }
    const cost = paid * 150;
    if (this.zen < cost) return { ok: false, msg: `Necesitas ${cost.toLocaleString()} Zen.` };
    this.zen -= cost;
    this.transmog = next;
    sound.playForge(true);
    this.save(true);
    return { ok: true, msg: cost > 0 ? `✨ Transfiguración aplicada (-${cost.toLocaleString()} Zen).` : '✨ Guardarropa actualizado (Gratis).' };
  }

  claimGremoryItem(gremoryId) {
    if (!gremoryId) return { ok: false, msg: 'Envío inválido.' };
    if (this.inventory.length >= 32) return { ok: false, msg: 'Tu mochila está llena (32/32). Libera espacio primero.' };
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('gremory_claim', { gremoryId });
      return { ok: true, msg: 'Reclamando envío del Buzón Gremory...' };
    }
    const idx = this.gremory.findIndex(g => g && g.id === gremoryId);
    if (idx < 0) return { ok: false, msg: 'Envío no encontrado.' };
    const [entry] = this.gremory.splice(idx, 1);
    this.addItemToInventory(entry.item);
    sound.playJewelDrop();
    this.save(true);
    return { ok: true, msg: `📬 Reclamaste [${getItemDisplayName(entry.item)}].` };
  }

  claimAllGremory() {
    if (!this.gremory.length) return { ok: false, msg: 'Tu Buzón Gremory está vacío.' };
    if (this.inventory.length >= 32) return { ok: false, msg: 'Tu mochila está llena (32/32).' };
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('gremory_claim_all');
      return { ok: true, msg: 'Reclamando todo del Buzón Gremory...' };
    }
    let count = 0;
    while (this.gremory.length > 0 && this.inventory.length < 32) {
      const entry = this.gremory.shift();
      if (entry?.item) { this.addItemToInventory(entry.item); count++; }
    }
    sound.playJewelDrop();
    this.save(true);
    return { ok: true, msg: `📬 Reclamaste ${count} objeto${count === 1 ? '' : 's'} del Buzón Gremory.` };
  }

  harvestResourceNode(nodeId) {
    const node = RESOURCE_NODES.find(n => n.id === nodeId);
    if (!node) return { ok: false, msg: 'Nodo inválido.' };
    const readyAt = this.nodeCooldowns?.[node.id] || 0;
    if (Date.now() < readyAt) {
      const sec = Math.ceil((readyAt - Date.now()) / 1000);
      this.spawnFloatingText(this.player.x, this.player.y + 0.5, this.player.z, `Regenera en ${sec}s`, '#94a3b8');
      return { ok: false, msg: `Este recurso se regenerará en ${sec}s.` };
    }
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('harvest_node', { nodeId });
      return { ok: true, msg: `Recolectando ${node.name}...` };
    }
    this.nodeCooldowns[node.id] = Date.now() + 45000;
    const isOre = node.kind === 'ore';
    const profKey = isOre ? 'mining' : 'herbalism';
    const baseMat = isOre ? 'ore' : 'herb';
    const rareMat = isOre ? 'crystal' : 'essence';
    const baseQty = 1 + (Math.random() < 0.5 ? 1 : 0);
    const rareGot = Math.random() < 0.5 ? 1 : 0;
    this.materials[baseMat] = (this.materials[baseMat] || 0) + baseQty;
    if (rareGot) this.materials[rareMat] = (this.materials[rareMat] || 0) + rareGot;
    if ((this.professions[profKey] || 1) < 100) this.professions[profKey] = (this.professions[profKey] || 1) + 1;
    const xpGain = 50 + node.tier * 35;
    this.gainXp(xpGain);
    this.notifyDailyCompleted(advanceDailyContracts(this.ensureDaily(), { type: 'harvest' }));
    sound.playJewelDrop();
    this.spawnFloatingText(node.x, this.player.y + 0.6, node.z, `+${baseQty} ${MATERIALS_INFO[baseMat].short}`, node.color || '#38bdf8', true);
    const msg = `⛏ Recolectaste ${baseQty}x ${MATERIALS_INFO[baseMat].short}${rareGot ? ` + 1x ${MATERIALS_INFO[rareMat].short}` : ''} (+${xpGain} XP).`;
    this.addChat('loot', msg);
    this.save(true);
    return { ok: true, msg };
  }

  craftProfessionRecipe(recipeId) {
    const rec = PROFESSION_RECIPES.find(r => r.id === recipeId);
    if (!rec) return { ok: false, msg: 'Receta de oficio inválida.' };
    for (const [k, qty] of Object.entries(rec.cost || {})) {
      if (k === 'zen') {
        if (this.zen < qty) return { ok: false, msg: `Necesitas ${qty.toLocaleString()} Zen.` };
      } else if (JEWEL_INFO[k]) {
        if ((this.jewels[k] || 0) < qty) return { ok: false, msg: `Necesitas ${qty}x ${JEWEL_INFO[k].name}.` };
      } else if (MATERIALS_INFO[k]) {
        if ((this.materials?.[k] || 0) < qty) return { ok: false, msg: `Necesitas ${qty}x ${MATERIALS_INFO[k].name} (recolecta nodos 3D con [F]).` };
      }
    }
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('profession_craft', { recipeId });
      return { ok: true, msg: `Elaborando ${rec.name} en el servidor...` };
    }
    for (const [k, qty] of Object.entries(rec.cost || {})) {
      if (k === 'zen') this.zen -= qty;
      else if (JEWEL_INFO[k]) this.jewels[k] -= qty;
      else if (MATERIALS_INFO[k]) this.materials[k] -= qty;
    }
    if (rec.prof && (this.professions[rec.prof] || 1) < 100) this.professions[rec.prof] = (this.professions[rec.prof] || 1) + 1;
    this.gainXp(120);
    if (rec.kind === 'buff' && rec.buff) {
      this.player.buffs[rec.buff.id] = { ...rec.buff, remain: rec.buff.dur };
      this.recalcStats(false);
    } else if (rec.kind === 'pots') {
      this.hpPots += rec.hp || 0;
      this.mpPots += rec.mp || 0;
      this.sdPots = (this.sdPots || 0) + (rec.sd || 0);
    } else if (rec.kind === 'seed_sphere' && rec.element) {
      this.seedSpheres[rec.element] = (this.seedSpheres[rec.element] || 0) + 1;
    } else if (rec.kind === 'jewel' && rec.jewel) {
      this.jewels[rec.jewel] = (this.jewels[rec.jewel] || 0) + (rec.qty || 1);
    }
    sound.playForge(true);
    this.save(true);
    return { ok: true, msg: `¡Elaboraste ${rec.name}! (+120 XP)` };
  }

  gambleMossChest(chestId) {
    const chest = MOSS_CHESTS.find(c => c.id === chestId);
    if (!chest) return { ok: false, msg: 'Cofre de Moss inválido.' };
    if (this.zen < chest.cost) return { ok: false, msg: `Necesitas ${chest.cost.toLocaleString()} Zen.` };
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('moss_gamble', { chestId });
      return { ok: true, msg: `Abriendo ${chest.name}...` };
    }
    this.zen -= chest.cost;
    const rarRoll = Math.random();
    const rarity = rarRoll < 0.12 ? 'legendary' : rarRoll < 0.48 ? 'epic' : 'rare';
    const itm = chest.id === 'moss_pet'
      ? createPetItem(rarRoll < 0.08 ? 'fenrir_red' : rarRoll < 0.25 ? 'dinorant' : rarRoll < 0.55 ? 'panda' : 'guardian_angel', { bind: 'BoE' })
      : generateItem({ level: Math.max(8, this.level + 4), classId: this.classId, slot: chest.id === 'moss_trinket' ? 'trinket' : 'weapon', rarity, plus: rarity === 'legendary' ? 8 : rarity === 'epic' ? 6 : 4, bind: 'BoE' });
    this.addItemToInventory(itm, 'Mercader Moss');
    sound.playQuestComplete();
    this.onBoxReveal?.({ boxName: chest.name, box: { name: chest.name, boxTier: 3 }, item: itm, zen: 0, jewel: null, jewelQty: 0 });
    this.save(true);
    return { ok: true, item: itm, msg: `🎲 ¡Mercader Moss reveló [${getItemDisplayName(itm)}]!` };
  }

  triggerDevilSquare() {
    if (this.zoneId !== 'devilsquare') this.enterZone('devilsquare');
    if (this.onlineMode && this.net) {
      this.net.triggerDevilSquare();
      return { ok: true, msg: 'Iniciando Devil Square en su arena oficial...' };
    }
    this.pushBanner('😈 DEVIL SQUARE (MODO LOCAL)', 'Conéctate al servidor para oleadas multijugador con Ranking S/A/B/C.', '#f97316');
    return { ok: false, msg: 'Devil Square requiere conexión al servidor multijugador.' };
  }

  triggerChaosCastle() {
    if (this.zoneId !== 'chaoscastle') this.enterZone('chaoscastle');
    if (this.onlineMode && this.net) {
      this.net.triggerChaosCastle();
      return { ok: true, msg: 'Iniciando Chaos Castle en la Fortaleza del Caos...' };
    }
    this.pushBanner('🏰 CHAOS CASTLE (MODO LOCAL)', 'Conéctate al servidor para el anillo colapsante y Ancient garantizado.', '#c084fc');
    return { ok: false, msg: 'Chaos Castle requiere conexión al servidor multijugador.' };
  }

  triggerIllusionTemple() {
    if (this.zoneId !== 'illusiontemple') this.enterZone('illusiontemple');
    if (this.onlineMode && this.net) {
      this.net.triggerIllusionTemple();
      return { ok: true, msg: 'Iniciando Illusion Temple en el Templo Sagrado...' };
    }
    this.pushBanner('🔮 ILLUSION TEMPLE (MODO LOCAL)', 'Conéctate al servidor para recuperar las 3 Reliquias Sagradas.', '#38bdf8');
    return { ok: false, msg: 'Illusion Temple requiere conexión al servidor multijugador.' };
  }

  triggerDoppelganger() {
    if (this.zoneId !== 'doppelganger') this.enterZone('doppelganger');
    if (this.onlineMode && this.net) {
      this.net.triggerDoppelganger();
      return { ok: true, msg: 'Iniciando Doppelganger en la Brecha Dimensional...' };
    }
    this.pushBanner('🪞 DOPPELGANGER (MODO LOCAL)', 'Conéctate al servidor para defender el portal y vencer a Ice Walker.', '#38bdf8');
    return { ok: false, msg: 'Doppelganger requiere conexión al servidor multijugador.' };
  }

  triggerImperialGuardian() {
    if (this.zoneId !== 'imperialguardian') this.enterZone('imperialguardian');
    if (this.onlineMode && this.net) {
      this.net.triggerImperialGuardian();
      return { ok: true, msg: 'Iniciando Fortaleza Imperial (Gaion Kharein)...' };
    }
    this.pushBanner('👑 IMPERIAL GUARDIAN (MODO LOCAL)', 'Conéctate al servidor para asaltar los 3 sectores de Gaion Kharein.', '#f59e0b');
    return { ok: false, msg: 'Imperial Guardian requiere conexión al servidor multijugador.' };
  }

  startMythicRun(zoneId, level) {
    const lv = Math.max(0, Math.min(10, Math.floor(Number(level) || 0)));
    if (this.zoneId !== zoneId) this.enterZone(zoneId);
    if (this.onlineMode && this.net) {
      this.net.startMythic(zoneId, lv);
      return { ok: true, msg: lv >= 2 ? `Activando Piedra Angular Mítica +${lv} en ${ZONES[zoneId]?.name || zoneId}...` : `Ingresando en modo Normal a ${ZONES[zoneId]?.name || zoneId}.` };
    }
    return { ok: true, msg: `Ingresaste a ${ZONES[zoneId]?.name || zoneId}.` };
  }

  postLfg(activity, note = '', minLv = 1) {
    if (!this.onlineMode || !this.net?.connected) return { ok: false, msg: 'Conéctate al servidor para publicar en el Buscador de Party.' };
    this.net.lfgPost(activity, note, minLv);
    return { ok: true, msg: 'Publicando anuncio en el Buscador de Party...' };
  }

  joinLfg(listingId) {
    if (!this.onlineMode || !this.net?.connected) return { ok: false, msg: 'Conéctate al servidor para unirte a un grupo.' };
    this.net.lfgJoin(listingId);
    return { ok: true, msg: 'Uniéndote al grupo...' };
  }

  leaveLfg() {
    if (!this.onlineMode || !this.net?.connected) return { ok: false, msg: 'Sin conexión.' };
    this.net.lfgLeave();
    return { ok: true, msg: 'Retirando anuncio del Buscador de Party...' };
  }

  refreshLfg() {
    if (this.onlineMode && this.net?.connected) this.net.lfgList();
  }

  startReadyCheck(label = 'Encuentro de Grupo') {
    if (this.onlineMode && this.net?.connected) {
      this.net.sendReadyCheck(label);
      return { ok: true, msg: 'Comprobación de grupo enviada...' };
    }
    const members = this.party?.members?.length
      ? this.party.members
      : [{ id: this.myNetId || 'self', name: this.playerName }];
    const states = {};
    for (const m of members) {
      states[m.id] = { name: m.name, status: 'ready' };
    }
    this.activeReadyCheck = {
      id: 'rc_local_' + Date.now(),
      initiatorId: this.myNetId || 'self',
      initiatorName: this.playerName,
      label,
      startedAt: Date.now(),
      expiresAt: Date.now() + 8000,
      states,
      done: true
    };
    this.pushBanner('⚔ ¡TODOS LISTOS! (3… 2… 1…)', `${label} — ¡A la carga!`, '#4ade80');
    return { ok: true, msg: '¡Comprobación de grupo iniciada!' };
  }

  replyReadyCheck(ready = true) {
    if (this.onlineMode && this.net?.connected) {
      this.net.sendReadyReply(ready);
      return { ok: true };
    }
    if (this.activeReadyCheck && this.activeReadyCheck.states) {
      const k = this.myNetId || 'self';
      if (this.activeReadyCheck.states[k]) {
        this.activeReadyCheck.states[k].status = ready ? 'ready' : 'not_ready';
      }
      this.activeReadyCheck.done = true;
    }
    return { ok: true };
  }

  fuseKundunBoxes(tier) {
    const t = Math.max(1, Math.min(4, Number(tier) || 1));
    const cost = calcBoxFusionCost(t);
    const matches = this.inventory.filter(i => i && (i.isBox || i.slot === 'box') && (i.boxTier || 1) === t);
    if (matches.length < cost.boxes) return { ok: false, msg: `Necesitas ${cost.boxes}x Box of Kundun +${t} para fusionar en +${t + 1}.` };
    if ((this.jewels.chaos || 0) < cost.chaos) return { ok: false, msg: `Necesitas ${cost.chaos}x Jewel of Chaos para fusionar cajas.` };
    if (this.zen < cost.zen) return { ok: false, msg: `Necesitas ${cost.zen.toLocaleString()} Zen.` };
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('fuse_boxes', { tier: t });
      return { ok: true, msg: 'Fusionando Cajas de Kundun en el servidor...' };
    }
    this.jewels.chaos -= cost.chaos;
    this.zen -= cost.zen;
    let removed = 0;
    this.inventory = this.inventory.filter(i => {
      if (removed < cost.boxes && i && (i.isBox || i.slot === 'box') && (i.boxTier || 1) === t) { removed++; return false; }
      return true;
    });
    const nextBox = createKundunBox(t + 1);
    this.addItemToInventory(nextBox);
    this.notifyQuestChaos();
    sound.playForge(true);
    this.pushBanner(`¡FUSIÓN EXITOSA!`, nextBox.name, '#facc15');
    this.save(true);
    return { ok: true, box: nextBox, msg: `¡Fusionaste ${cost.boxes}x Box +${t} en [${nextBox.name}]!` };
  }

  buyShopItem(shopId) {
    const entry = SHOP_CATALOG.find(x => x.id === shopId);
    if (!entry) return { ok: false, msg: 'Artículo no disponible.' };
    if (this.zen < entry.cost) return { ok: false, msg: `Necesitas ${entry.cost.toLocaleString()} Zen.` };
    if (entry.kind === 'box' && this.inventory.length >= 32) return { ok: false, msg: 'Tu mochila está llena (32/32).' };
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('buy_shop', { shopId });
      return { ok: true, msg: `Comprando ${entry.name}...` };
    }
    this.zen -= entry.cost;
    if (entry.kind === 'hpPots') this.hpPots += entry.qty;
    else if (entry.kind === 'mpPots') this.mpPots += entry.qty;
    else if (entry.kind === 'sdPots') this.sdPots = (this.sdPots || 0) + entry.qty;
    else if (entry.kind === 'box') this.addItemToInventory(createKundunBox(entry.tier || 1));
    else if (entry.kind === 'buff' && entry.buff) {
      this.player.buffs[entry.buff.id] = { ...entry.buff, remain: entry.buff.dur };
      this.recalcStats(false);
      this.broadcastVfx('ring', this.player.x, this.player.y, this.player.z, entry.color || '#fb923c', { radius: 4.0, life: 0.6 });
    }
    sound.playClick();
    this.addChat('loot', `[Tienda] Compraste ${entry.name} (-${entry.cost.toLocaleString()} Zen).`);
    this.save(true);
    return { ok: true, msg: `¡Compraste ${entry.name}!` };
  }

  buyRepReward(rewardId) {
    const rew = REP_REWARDS.find(r => r.id === rewardId);
    if (!rew) return { ok: false, msg: 'Recompensa inválida.' };
    const curPts = this.reputations[rew.repId] || 0;
    if (curPts < rew.reqPts) return { ok: false, msg: `Requiere rango ${rew.reqTier} (${rew.reqPts} pts) con ${REPUTATIONS[rew.repId]?.name}.` };
    if (this.zen < rew.cost) return { ok: false, msg: `Necesitas ${rew.cost.toLocaleString()} Zen.` };
    if (rew.kind !== 'jewels' && this.inventory.length >= 32) return { ok: false, msg: 'Tu mochila está llena (32/32).' };
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('buy_rep', { rewardId });
      return { ok: true, msg: `Adquiriendo ${rew.name}...` };
    }

    this.zen -= rew.cost;
    if (rew.kind === 'jewels' && rew.jewels) {
      for (const [jk, qty] of Object.entries(rew.jewels)) this.jewels[jk] = (this.jewels[jk] || 0) + qty;
    } else if (rew.kind === 'box') {
      this.addItemToInventory(createKundunBox(rew.tier || 2));
    } else if (rew.kind === 'wings') {
      this.addItemToInventory(createWingsItem(rew.tier || 2, this.classId));
    } else if (rew.kind === 'item') {
      const itm = generateItem({ level: Math.max(this.level, rew.level || 20), classId: this.classId, slot: rew.slot, rarity: rew.rarity, plus: rew.plus || 7, bind: 'BoP' });
      this.addItemToInventory(itm);
    }
    sound.playQuestComplete();
    this.addChat('loot', `[Intendente] Adquiriste [${rew.name}] por ${rew.cost.toLocaleString()} Zen.`);
    this.save(true);
    return { ok: true, msg: `¡Recompensa adquirida: ${rew.name}!` };
  }

  checkAchievements(silent = false) {
    let unlocked = 0;
    for (const ach of ACHIEVEMENTS) {
      if (this.achievements[ach.id]) continue;
      if (ach.check(this)) {
        this.achievements[ach.id] = Date.now();
        unlocked++;
        if (!silent) {
          if (ach.rewardZen) this.zen += ach.rewardZen;
          if (ach.rewardJewels) {
            for (const [jk, qty] of Object.entries(ach.rewardJewels)) this.jewels[jk] = (this.jewels[jk] || 0) + qty;
          }
          if (!this.heroTitle && ach.title) this.heroTitle = ach.title;
          sound.playQuestComplete();
          this.pushBanner(`🏆 ¡LOGRO: ${ach.name.toUpperCase()}!`, `Título <${ach.title}> • +${ach.rewardZen} Zen`, '#facc15');
          this.addChat('system', `🏆 ¡Logro desbloqueado: [${ach.name}]! Título <${ach.title}> y +${ach.rewardZen} Zen.`);
        }
      }
    }
    if (unlocked > 0 && !silent) this.save(true);
    return unlocked;
  }

  equipTitle(title) {
    if (!title) {
      if (this.onlineMode && this.net) {
        this.net.sendEcoAction('equip_title', { title: '' });
        return { ok: true, msg: 'Actualizando título...' };
      }
      this.heroTitle = '';
      this.save(true);
      return { ok: true, msg: 'Título ocultado.' };
    }
    const matchAch = ACHIEVEMENTS.find(a => a.title === title && this.achievements[a.id]);
    const matchExtra = Array.isArray(this.unlockedTitles) && this.unlockedTitles.includes(title);
    if (!matchAch && !matchExtra) return { ok: false, msg: 'Aún no has desbloqueado ese título.' };
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('equip_title', { title });
      return { ok: true, msg: `Equipando título «${title}»...` };
    }
    this.heroTitle = title;
    sound.playClick();
    this.save(true);
    return { ok: true, msg: `Título equipado: «${title}».` };
  }

  useRaidUtility() {
    const cls = this.classData;
    const util = cls?.raidUtility;
    if (!util) return { ok: false, msg: 'Tu clase no posee Utilidad de Banda.' };
    const p = this.player;
    if ((p.stunTimer || 0) > 0) {
      this.spawnFloatingText(p.x, p.y, p.z, '¡Aturdido!', '#f87171');
      return { ok: false, msg: 'No puedes usar Utilidad de Banda mientras estás aturdido.' };
    }
    if ((p.raidUtilCd || 0) > 0) {
      this.spawnFloatingText(p.x, p.y, p.z, `${util.name}: ${Math.ceil(p.raidUtilCd)}s`, '#94a3b8');
      return { ok: false, msg: `${util.name} en enfriamiento (${Math.ceil(p.raidUtilCd)}s).` };
    }
    if (util.kind === 'bloodlust' && (p.satedRemain || 0) > 0) {
      const rem = Math.ceil(p.satedRemain);
      this.spawnFloatingText(p.x, p.y, p.z, `Saciado (${rem}s)`, '#f87171');
      this.addChat('combat', `⏳ [Saciado] Aún no puedes recibir otra Furia de Banda (${rem}s restantes).`);
      return { ok: false, msg: `Saciado (${rem}s restantes).` };
    }
    const target = this.getTarget();
    const targetMobUid = target && !target.isRemotePlayer ? target.uid : '';
    if (this.onlineMode && this.net?.connected) {
      this.net.useRaidUtility(targetMobUid);
      return { ok: true, pending: true, msg: `Activando ${util.name}...` };
    }

    // Offline single-player execution
    p.raidUtilCd = util.cd || 90;
    if (util.kind === 'bloodlust') {
      p.satedRemain = 120;
      p.buffs.bloodlust = { id: 'bloodlust', name: util.name, dur: 20, remain: 20, dmgMult: 1.15, hasteFlat: 25, spdMult: 1.15 };
      this.recalcStats(false);
      sound.playLevelUp();
    } else if (util.kind === 'battlerez') {
      const healPct = this.classId === 'fe' ? 0.55 : 0.45;
      const amt = Math.round(p.maxHp * healPct);
      p.hp = Math.min(p.maxHp, p.hp + amt);
      p.battleRezRemain = 60;
      p.buffs.battlerez_pact = { id: 'battlerez_pact', name: util.name, dur: 60, remain: 60, dmgTakenMult: 0.92 };
      this.recalcStats(false);
      this.spawnFloatingText(p.x, p.y + 0.3, p.z, `+${amt} HP`, '#4ade80', true);
      sound.playLevelUp();
    } else {
      const mob = (target && !target.isRemotePlayer ? target : null) || this.mobs.find(m => !m.dead && Math.hypot(m.x - p.x, m.z - p.z) <= 22);
      if (util.kind === 'debuff_phys') {
        if (mob) { mob.sunderTimer = 15; mob.aggro = true; }
        p.buffs.banner_lorencia = { id: 'banner_lorencia', name: util.name, dur: 12, remain: 12, dmgTakenMult: 0.85 };
      } else if (util.kind === 'debuff_magic') {
        if (mob) mob.sunderTimer = 15;
        p.buffs.runic_brand = { id: 'runic_brand', name: util.name, dur: 12, remain: 12, critFlat: 10, dmgMult: 1.08 };
      } else {
        if (mob) mob.weakTimer = 15;
        const sdAmt = Math.round(p.maxSd * 0.40);
        p.sd = Math.min(p.maxSd, (p.sd || 0) + sdAmt);
        this.spawnFloatingText(p.x, p.y + 0.5, p.z, `+${sdAmt} SD`, '#facc15', true);
        p.buffs.martial_pressure = { id: 'martial_pressure', name: util.name, dur: 12, remain: 12, dmgMult: 1.08 };
      }
      this.recalcStats(false);
      sound.playSkill('aura_gold');
    }
    this.broadcastVfx('ring', p.x, p.y, p.z, util.color || '#38bdf8', { radius: 7.5, life: 0.8 });
    this.spawnFloatingText(p.x, p.y + 0.85, p.z, `★ ${util.name}!`, util.color || '#38bdf8', true);
    this.addChat('combat', `★ [Utilidad de Banda] ¡Activaste [${util.name}]!`);
    return { ok: true, msg: `¡Activaste ${util.name}!` };
  }

  selectHeroicPath(pathId) {
    if (this.level < 20) return { ok: false, msg: 'Las Sendas Heroicas se desbloquean en Nivel 20.' };
    const list = HEROIC_PATHS[this.classId] || [];
    const chosen = list.find(hp => hp.id === pathId);
    if (!chosen) return { ok: false, msg: 'Senda Heroica inválida para tu clase.' };
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('select_heroic_path', { pathId });
      return { ok: true, msg: `Activando Senda Heroica: ${chosen.name}...` };
    }
    this.heroicPath = chosen.id;
    this.recalcStats(false);
    sound.playForge(true);
    this.pushBanner(`⚔ SENDA HEROICA: ${chosen.name.toUpperCase()}`, chosen.desc, chosen.color || '#facc15');
    this.save(true);
    return { ok: true, msg: `⚔ ¡Senda Heroica activada: ${chosen.name} (${chosen.desc})!` };
  }

  investApex() {
    if (this.level < 45 && (this.masterLevel || 0) < 1) {
      return { ok: false, msg: 'El Talento Ápice se desbloquea en Nivel 45 o Nivel Master 1.' };
    }
    const apexDef = APEX_TALENTS[this.classId];
    if (!apexDef) return { ok: false, msg: 'Talento Ápice no disponible.' };
    const cur = Math.max(0, Math.min(4, this.apexPoints || 0));
    if (cur >= 4) return { ok: false, msg: 'Tu Talento Ápice ya está en Rango 4/4 (Cúspide).' };
    if ((this.masterPoints || 0) <= 0 && (this.talentPoints || 0) <= 0) {
      return { ok: false, msg: 'Necesitas 1 Punto Master o 1 Punto de Talento.' };
    }
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('invest_apex');
      return { ok: true, msg: `Mejorando ${apexDef.name}...` };
    }
    if ((this.masterPoints || 0) > 0) {
      this.masterPoints--;
      this.apexSpentMaster = (this.apexSpentMaster || 0) + 1;
    } else {
      this.talentPoints--;
      this.apexSpentTalent = (this.apexSpentTalent || 0) + 1;
    }
    this.apexPoints = cur + 1;
    this.recalcStats(false);
    if (this.apexPoints === 4) {
      sound.playLevelUp();
      this.pushBanner('★ CÚSPIDE ÁPICE (4/4)', apexDef.name, apexDef.color || '#facc15');
    } else {
      sound.playForge(true);
    }
    this.save(true);
    return { ok: true, msg: `★ ¡${apexDef.name} ascendió a Rango ${this.apexPoints}/4!` };
  }

  catalyzeItem(itemUid) {
    this.catalyst = refreshCatalystCharges(this.catalyst);
    if ((this.catalyst.charges || 0) <= 0) {
      return { ok: false, msg: 'No te quedan Cargas del Catalizador esta semana (se recarga 1 por semana o con 500 pts M+).' };
    }
    const invIdx = this.inventory.findIndex(i => i && i.uid === itemUid);
    const eqSlot = Object.keys(this.equipment).find(sl => this.equipment[sl]?.uid === itemUid);
    const item = invIdx >= 0 ? this.inventory[invIdx] : (eqSlot ? this.equipment[eqSlot] : null);
    if (!item) return { ok: false, msg: 'Selecciona una pieza válida de tu equipo o mochila.' };
    if (!canCatalyzeToAncient(item)) {
      return { ok: false, msg: 'Requiere un arma, armadura o anillo +7 o superior que no sea ya Ancient, Socket ni 380.' };
    }
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('catalyst_convert', { itemUid });
      return { ok: true, msg: 'Catalizando pieza en el servidor...' };
    }
    const converted = catalyzeItemToAncient(item, this.classId);
    if (!converted) return { ok: false, msg: 'No se pudo catalizar este objeto.' };
    converted.uid = item.uid;
    if (invIdx >= 0) this.inventory[invIdx] = converted;
    else if (eqSlot) this.equipment[eqSlot] = converted;
    this.catalyst.charges = Math.max(0, this.catalyst.charges - 1);
    this.recalcStats(false);
    this.notifyQuestChaos();
    sound.playLevelUp();
    const disp = getItemDisplayName(converted);
    this.pushBanner('⚗️ ¡PIEZA ANCIENT CATALIZADA!', `${disp} (Cargas restantes: ${this.catalyst.charges})`, '#34d399');
    this.save(true);
    return { ok: true, msg: `⚗️ ¡Transformaste tu pieza en [${disp}] conservando +${converted.plus}${converted.luck ? ' y Luck' : ''}!` };
  }

  sealUpgrade(itemUid) {
    const invIdx = this.inventory.findIndex(i => i && i.uid === itemUid);
    const eqSlot = Object.keys(this.equipment).find(sl => this.equipment[sl]?.uid === itemUid);
    const item = invIdx >= 0 ? this.inventory[invIdx] : (eqSlot ? this.equipment[eqSlot] : null);
    if (!item) return { ok: false, msg: 'Selecciona una pieza válida de tu equipo o mochila.' };
    const spec = getSealUpgradeSpec(item);
    if (!spec) return { ok: false, msg: 'Este objeto no admite mejora segura con Sellos.' };
    if (!spec.canUpgrade) {
      return { ok: false, msg: `Esta pieza (${spec.tier.short}) ya alcanzó su tope seguro +${spec.maxSafePlus}. Sigue subiéndola hasta +15 con Joyas y Chaos Machine.` };
    }
    const haveSeals = Number(this.seals?.[spec.origin]) || 0;
    if (haveSeals < spec.costSeals) {
      return { ok: false, msg: `Necesitas ${spec.costSeals}× ${spec.tier.name} (tienes ${haveSeals}).` };
    }
    if (this.zen < spec.costZen) {
      return { ok: false, msg: `Necesitas ${spec.costZen.toLocaleString()} Zen.` };
    }
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('seal_upgrade', { itemUid });
      return { ok: true, msg: `Reforzando ${item.name} con ${spec.tier.name}...` };
    }
    if (!this.seals || typeof this.seals !== 'object') this.seals = createDefaultSeals().seals;
    this.seals[spec.origin] = haveSeals - spec.costSeals;
    this.zen -= spec.costZen;
    item.origin = spec.origin;
    item.plus = spec.curPlus + 1;
    this.records.maxPlus = Math.max(this.records.maxPlus || 0, item.plus);
    this.recalcStats(false);
    this.notifyQuestChaos();
    sound.playForge(true);
    const disp = getItemDisplayName(item);
    this.pushBanner('🛡 ¡MEJORA SEGURA POR SELLO!', `${disp} (0% rotura)`, spec.tier.color || '#4ade80');
    this.save(true);
    return { ok: true, msg: `🛡 ¡[${disp}] reforzado de forma segura (+${item.plus}/${spec.maxSafePlus}) usando ${spec.costSeals}× ${spec.tier.name}!` };
  }

  sealExchange(fromTier) {
    const spec = SEAL_TIERS[fromTier];
    if (!spec || !spec.nextTier) {
      return { ok: false, msg: 'Este Sello ya es el rango máximo y no puede ascenderse más.' };
    }
    const nextSpec = SEAL_TIERS[spec.nextTier];
    const have = Number(this.seals?.[fromTier]) || 0;
    if (have < SEAL_EXCHANGE_RATIO) {
      return { ok: false, msg: `Necesitas ${SEAL_EXCHANGE_RATIO}× ${spec.name} para convertir en 1× ${nextSpec.name} (tienes ${have}).` };
    }
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('seal_exchange', { fromTier });
      return { ok: true, msg: `Intercambiando ${SEAL_EXCHANGE_RATIO}× ${spec.short} → 1× ${nextSpec.short}...` };
    }
    if (!this.seals || typeof this.seals !== 'object') this.seals = createDefaultSeals().seals;
    this.seals[fromTier] = have - SEAL_EXCHANGE_RATIO;
    this.seals[spec.nextTier] = (Number(this.seals[spec.nextTier]) || 0) + 1;
    sound.playForge(true);
    this.save(true);
    return { ok: true, msg: `✦ Convertiste ${SEAL_EXCHANGE_RATIO}× ${spec.name} en 1× ${nextSpec.name}.` };
  }

  startPreyContract(contractId, zoneId = '') {
    const contract = PREY_CONTRACTS.find(c => c.id === contractId);
    if (!contract) return { ok: false, msg: 'Contrato de Presa inválido.' };
    if (this.level < contract.reqLv) return { ok: false, msg: `Este Contrato de Presa requiere Nivel ${contract.reqLv}+.` };
    const zId = contract.zones.includes(zoneId)
      ? zoneId
      : (contract.zones.includes(this.zoneId) ? this.zoneId : contract.defaultZone);
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('prey_start', { contractId, zoneId: zId });
      return { ok: true, msg: `Aceptando ${contract.name}...` };
    }
    this.prey = {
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
    sound.playQuestComplete();
    this.pushBanner('🎯 CONTRATO DE PRESA ACTIVO', `${contract.name} • Caza en ${ZONES[zId]?.name || zId}`, contract.color || '#4ade80');
    this.save(true);
    return { ok: true, msg: `🎯 Contrato aceptado: [${contract.name}] en ${ZONES[zId]?.name || zId}.` };
  }

  abandonPreyContract() {
    if (!this.prey?.active) return { ok: false, msg: 'No tienes ningún Contrato de Presa activo.' };
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('prey_abandon');
      return { ok: true, msg: 'Abandonando Contrato de Presa...' };
    }
    this.prey = null;
    sound.playClick();
    this.save(true);
    return { ok: true, msg: 'Contrato de Presa abandonado.' };
  }

  buyTradingPostItem(shopId) {
    const entry = TRADING_POST_CATALOG.find(e => e.id === shopId);
    if (!entry) return { ok: false, msg: 'Artículo del Puesto Comercial inválido.' };
    if ((this.traderCoins || 0) < entry.cost) {
      return { ok: false, msg: `Necesitas ${entry.cost} Cupones del Viajero (tienes ${this.traderCoins || 0}).` };
    }
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('buy_trading_post', { shopId });
      return { ok: true, msg: `Canjeando ${entry.name}...` };
    }
    if (entry.kind === 'title') {
      if ((this.unlockedTitles || []).includes(entry.title)) {
        return { ok: false, msg: `Ya posees el título «${entry.title}».` };
      }
      this.traderCoins -= entry.cost;
      this.unlockedTitles = [...(this.unlockedTitles || []), entry.title];
      if (!this.heroTitle) this.heroTitle = entry.title;
      sound.playQuestComplete();
      this.pushBanner('🎪 PUESTO COMERCIAL', `Título desbloqueado: «${entry.title}»`, entry.color || '#38bdf8');
      this.save(true);
      return { ok: true, msg: `🎪 ¡Desbloqueaste el título cosmético «${entry.title}»!` };
    }
    if (entry.kind === 'wardrobe') {
      const curW = this.getUnlockedWardrobe();
      if (Array.isArray(curW[entry.bucket]) && curW[entry.bucket].includes(entry.appearanceKey)) {
        return { ok: false, msg: 'Esa apariencia ya está en tu Guardarropa.' };
      }
      this.traderCoins -= entry.cost;
      this.localWardrobe = mergeWardrobe(this.localWardrobe || createDefaultWardrobe(), { [entry.bucket]: [entry.appearanceKey] });
      sound.playLevelUp();
      this.pushBanner('🎪 APARIENCIA DESBLOQUEADA', entry.name, entry.color || '#facc15');
      this.save(true);
      return { ok: true, msg: `🎪 ¡[${entry.name}] añadido a tu Guardarropa [B → Guardarropa]!` };
    }
    return { ok: false, msg: 'Tipo de cosmético desconocido.' };
  }

  buyHonorItem(honorId) {
    const entry = HONOR_SHOP_CATALOG.find(e => e.id === honorId);
    if (!entry) return { ok: false, msg: 'Artículo de Honor inválido.' };
    if ((this.honor || 0) < entry.cost) {
      return { ok: false, msg: `Necesitas ${entry.cost.toLocaleString()} Honor PvP (tienes ${(this.honor || 0).toLocaleString()}).` };
    }
    if (entry.kind === 'item' && this.inventory.length >= 32) {
      return { ok: false, msg: 'Tu mochila está llena (32/32).' };
    }
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('honor_buy', { honorId });
      return { ok: true, msg: `Canjeando ${entry.name}...` };
    }
    this.honor -= entry.cost;
    if (entry.kind === 'sdPots') this.sdPots = (this.sdPots || 0) + (entry.qty || 10);
    else if (entry.kind === 'jewel' && entry.jewel) this.jewels[entry.jewel] = (this.jewels[entry.jewel] || 0) + (entry.qty || 1);
    else if (entry.kind === 'seal' && entry.sealTier && SEAL_TIERS[entry.sealTier]) {
      this.seals[entry.sealTier] = (this.seals[entry.sealTier] || 0) + (entry.qty || 1);
    } else if (entry.kind === 'buff' && entry.buff) {
      this.player.buffs[entry.buff.id] = { ...entry.buff, remain: entry.buff.dur };
      this.recalcStats(false);
    } else if (entry.kind === 'item') {
      const itm = generateItem({ level: entry.level || 55, classId: this.classId, slot: entry.slot || 'ring', rarity: entry.rarity || 'epic', plus: entry.plus || 8, bind: 'BoP', origin: entry.origin || 'dungeon' });
      this.addItemToInventory(itm, 'Tienda de Honor PvP');
    } else if (entry.kind === 'cosmetic') {
      if (entry.title && !(this.unlockedTitles || []).includes(entry.title)) {
        this.unlockedTitles = [...(this.unlockedTitles || []), entry.title];
        if (!this.heroTitle) this.heroTitle = entry.title;
      }
      if (entry.wardrobe) this.localWardrobe = mergeWardrobe(this.localWardrobe || createDefaultWardrobe(), entry.wardrobe);
    }
    sound.playLevelUp();
    this.save(true);
    return { ok: true, msg: `⚔ ¡Canjeaste ${entry.name} (-${entry.cost.toLocaleString()} Honor)!` };
  }

  performPrestigeReset() {
    if ((this.level || 1) < MAX_HERO_LEVEL) {
      return { ok: false, msg: `Necesitas alcanzar el Nivel ${MAX_HERO_LEVEL} para ejecutar un Reset de Prestigio.` };
    }
    const curResets = Math.max(0, Math.floor(Number(this.prestige?.resets) || 0));
    if (curResets >= MAX_PRESTIGE_RESETS) {
      return { ok: false, msg: `Ya alcanzaste el máximo de ${MAX_PRESTIGE_RESETS} Resets de Prestigio.` };
    }
    const costZen = calcPrestigeResetZenCost(curResets);
    if ((this.zen || 0) < costZen) {
      return { ok: false, msg: `Necesitas ${costZen.toLocaleString()} Zen para el Reset #${curResets + 1}.` };
    }
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('prestige_reset', {});
      return { ok: true, msg: `Ejecutando Reset de Prestigio #${curResets + 1}...` };
    }
    this.zen -= costZen;
    const nextResets = curResets + 1;
    this.prestige = {
      resets: nextResets,
      bonusStatPoints: nextResets * RESET_BONUS_STAT_POINTS,
      totalLifetimeLevels: (this.prestige?.totalLifetimeLevels || 0) + this.level
    };
    this.level = 1;
    this.xp = 0;
    this.muStats = { str: 0, agi: 0, vit: 0, ene: 0, cmd: 0 };
    this.statPoints = 15 + this.prestige.bonusStatPoints;
    const title = getPrestigeResetTitle(nextResets);
    if (title) {
      if (!(this.unlockedTitles || []).includes(title)) this.unlockedTitles = [...(this.unlockedTitles || []), title];
      if (!this.heroTitle) this.heroTitle = title;
    }
    this.recalcStats(true);
    sound.playLevelUp();
    this.pushBanner(`🔥 ¡RESET DE PRESTIGIO #${nextResets}!`, `+${this.prestige.bonusStatPoints} Puntos Permanentes • Título «${title}»`, '#f97316');
    this.save(true);
    return { ok: true, msg: `🔥 ¡Reset de Prestigio #${nextResets} completado! (+${this.prestige.bonusStatPoints} pts permanentes).` };
  }

  useMythicTeleport(zoneId) {
    if (!MYTHIC_ZONES.has(zoneId) || !ZONES[zoneId]) return { ok: false, msg: 'Destino de mazmorra inválido.' };
    if (!this.isAdmin && !this.keystone?.portals?.[zoneId]) {
      return { ok: false, msg: `Completa ${ZONES[zoneId].name} Mítica +10 en tiempo para desbloquear su Portal instantáneo.` };
    }
    if (this.onlineMode && this.net?.connected) {
      this.net.mythicTeleport(zoneId);
      return { ok: true, msg: `Teletransportándote a ${ZONES[zoneId].name}...` };
    }
    this.enterZone(zoneId);
    return { ok: true, msg: `⚡ Portal Mítico activado hacia ${ZONES[zoneId].name}.` };
  }

  onServerZoneTeleport(zoneId, x, z, reason = 'mythic') {
    const zDef = ZONES[zoneId];
    if (!zDef) return;
    this.zoneId = zoneId;
    this.player.x = Number.isFinite(x) ? x : zDef.spawn.x;
    this.player.z = Number.isFinite(z) ? z : zDef.spawn.z;
    this.player.y = terrainHeight(zoneId, this.player.x, this.player.z);
    this.player.vy = 0;
    this.player.yaw = zDef.spawn.yaw;
    this.player.facingYaw = zDef.spawn.yaw;
    this.player.casting = null;
    this.targetId = null;
    this.mobs = [];
    this.drops = [];
    this.vfx = [];
    this.telegraphs = [];
    this.remotePlayers.clear();
    this.net?.markTeleport(reason === 'abyss' ? 'abyss_entry' : 'mythic_portal');
    sound.playSkill('blink');
    if (reason === 'abyss') {
      this.addChat('system', `🌀 [Abismos de Kalima] Ingresaste a ${zDef.name} junto a tu Compañero IA.`);
    } else {
      this.pushBanner(`⚡ PORTAL MÍTICO: ${zDef.name.toUpperCase()}`, zDef.subtitle, '#c084fc');
      this.addChat('system', `⚡ [Portal Mítico +10] Llegaste al instante a ${zDef.name}.`);
    }
    if (this.onUiNotify) this.onUiNotify('');
  }

  triggerSeasonalBoss() {
    const ev = this.seasonalEvent || getActiveSeasonalEvent();
    if (!ev) return { ok: false, msg: 'No hay evento estacional activo.' };
    if (this.zoneId !== ev.zoneId) this.enterZone(ev.zoneId);
    if (this.onlineMode && this.net?.connected) {
      this.net.triggerSeasonalBoss();
      return { ok: true, msg: `${ev.icon} Buscando a ${ev.bossName} en ${ZONES[ev.zoneId]?.name || ev.zoneId}...` };
    }
    const existing = this.mobs.find(m => m.isSeasonalBoss && !m.dead);
    if (!existing) {
      const m = this.spawnMob(ev.bossTpl || 'winter_grinch', this.player.x + Math.sin(this.player.yaw) * 11, this.player.z + Math.cos(this.player.yaw) * 11, 4, 0, 1);
      if (m) {
        m.name = ev.bossName;
        m.isSeasonalBoss = true;
        m.noRespawn = true;
        sound.playGoldenHorn();
        this.pushBanner(`${ev.icon} ¡${ev.bossName.toUpperCase()}!`, `Evento Estacional: ${ev.name}`, ev.color || '#38bdf8');
      }
    }
    return { ok: true, msg: `${ev.icon} ¡${ev.bossName} acecha en ${ZONES[ev.zoneId]?.name || ev.zoneId}!` };
  }

  travelLegacyReturnZone() {
    const ev = getActiveLegacyReturnEvent();
    if (!ev?.zoneId || !ZONES[ev.zoneId]) return { ok: false, msg: 'No hay zona de Ecos activa.' };
    this.enterZone(ev.zoneId);
    this.addChat('system', `${ev.icon} [${ev.name}] Viajaste a ${ZONES[ev.zoneId].name} (escalada a tu nivel real).`);
    return { ok: true, msg: `Viajaste a ${ZONES[ev.zoneId].name}.` };
  }

  setAbyssCompanionRole(role = 'healer') {
    const safeRole = COMPANION_ROLES[role] ? role : 'healer';
    this.abyss = { ...createDefaultAbyss(), ...(this.abyss || {}), companionRole: safeRole };
    if (this.abyssRun?.active) {
      const rDef = COMPANION_ROLES[safeRole];
      this.abyssRun = { ...this.abyssRun, role: safeRole, companionName: rDef.name, companionRoleLabel: rDef.roleLabel, companionModelKey: rDef.modelKey, companionColor: rDef.color };
    }
    if (this.onlineMode && this.net?.connected) {
      this.net.setAbyssRole(safeRole);
      return { ok: true, msg: `Cambiando Compañero IA a ${COMPANION_ROLES[safeRole].roleLabel}...` };
    }
    this.save(true);
    return { ok: true, msg: `Compañero IA configurado como ${COMPANION_ROLES[safeRole].name} (${COMPANION_ROLES[safeRole].roleLabel}).` };
  }

  startAbyssRun(tier = 1, role = null) {
    const safeRole = COMPANION_ROLES[role] ? role : (this.abyss?.companionRole || 'healer');
    const maxUnlocked = this.isAdmin ? ABYSS_MAX_TIER : Math.max(1, Math.min(ABYSS_MAX_TIER, Number(this.abyss?.unlockedTier) || 1));
    const safeTier = Math.max(1, Math.min(ABYSS_MAX_TIER, Math.floor(Number(tier) || 1)));
    if (safeTier > maxUnlocked) {
      return { ok: false, msg: `Completa el Abismo Nivel ${maxUnlocked} primero para desbloquear el Nivel ${safeTier}.` };
    }
    if (this.onlineMode && this.net?.connected) {
      this.net.startAbyss(safeTier, safeRole);
      return { ok: true, msg: `🌀 Iniciando Abismo Nivel ${safeTier} junto a ${COMPANION_ROLES[safeRole].name}...` };
    }
    // Offline local Abyss solo run
    if (this.zoneId !== 'kalima') this.enterZone('kalima');
    const tDef = ABYSS_TIERS[safeTier - 1] || ABYSS_TIERS[0];
    const rDef = COMPANION_ROLES[safeRole];
    this.abyss = { ...createDefaultAbyss(), ...(this.abyss || {}), companionRole: safeRole };
    this.abyssRun = {
      active: true, tier: safeTier, role: safeRole,
      companionName: rDef.name, companionRoleLabel: rDef.roleLabel,
      companionModelKey: rDef.modelKey, companionColor: rDef.color,
      zoneId: this.zoneId, wave: 1, maxWaves: 3, remainingMobs: 3
    };
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      const m = this.spawnMob('death_centurion', this.player.x + Math.cos(ang) * 8, this.player.z + Math.sin(ang) * 8, 2, 0, 1);
      if (m) {
        m.name = `${m.name} [Abismo ${safeTier}]`;
        m.noRespawn = true;
        m.maxHp = Math.round(m.maxHp * tDef.hpMult);
        m.hp = m.maxHp;
      }
    }
    this.pushBanner(`🌀 ABISMO NIVEL ${safeTier} · OLEADA 1/3`, `Compañero IA: ${rDef.name} (${rDef.roleLabel})`, '#c084fc');
    return { ok: true, msg: `🌀 Abismo Nivel ${safeTier} iniciado (Compañero: ${rDef.roleLabel}).` };
  }

  leaveAbyssRun() {
    if (this.onlineMode && this.net?.connected) {
      this.net.leaveAbyss();
    }
    this.abyssRun = null;
    return { ok: true, msg: 'Saliste del Abismo actual.' };
  }

  toggleHelper(forceState = null) {
    this.helper.enabled = forceState === null ? !this.helper.enabled : !!forceState;
    if (this.helper.enabled) this.helper.costAccum = 0;
    const costPerMin = HELPER_RATES.zenCostPerMin(this.level);
    sound.playClick();
    this.addChat('system', this.helper.enabled
      ? `⚙ [MU Helper S6] ACTIVADO — 75% XP / 80% Zen · Mantenimiento: ${costPerMin} Zen/min · Sin crédito de Bóveda (juega activo para 100%).`
      : '⚙ [MU Helper S6] DESACTIVADO — Recompensas al 100% y progreso de Bóveda del Reino activo.');
    return this.helper.enabled;
  }

  triggerCrywolf() {
    if (this.zoneId !== 'crywolf') this.enterZone('crywolf');
    if (this.onlineMode && this.net) {
      this.net.send({ t: 'trigger_crywolf' });
      return true;
    }
    this.addChat('system', '🐺 [Crywolf] La Defensa Cooperativa de Crywolf está disponible en modo Multijugador conectado.');
    return false;
  }

  advanceLocalVault(trackId, amount = 1) {
    const tr = VAULT_TRACKS[trackId];
    if (!tr) return false;
    const v = this.ensureLocalVault();
    if (v.claimed) return false;
    v.progress[trackId] = (v.progress[trackId] || 0) + Math.max(1, Math.floor(amount));
    let tier = 0;
    for (const m of tr.milestones) if (v.progress[trackId] >= m) tier++;
    if (tier <= 0) return false;
    const existIdx = v.options.findIndex(o => o && o.trackId === trackId);
    if (existIdx >= 0 && v.options[existIdx].tier >= tier) return false;

    let opt;
    const lv = Math.max(4, Math.min(60, this.level + 2));
    if (trackId === 'hunt') {
      const slots = ['weapon', 'armor', 'helm', 'gloves', 'boots', 'ring'];
      const slot = slots[(this.level + tier) % slots.length];
      const item = generateItem({ level: lv, classId: this.classId, slot, rarity: tier >= 2 ? 'epic' : 'rare', plus: tier >= 3 ? 8 : tier === 2 ? 6 : 4, bind: 'BoP' });
      const zen = tier * 650;
      opt = { slotIndex: 0, trackId: 'hunt', tier, kind: 'item', title: getItemDisplayName(item), subtitle: `Equipo de Caza (Rango ${tier}/3) + ${zen.toLocaleString()} Zen`, item, zen };
    } else if (trackId === 'boss') {
      const jewels = tier >= 3 ? { bless: 4, soul: 3, chaos: 3, harmony: 2 } : tier === 2 ? { bless: 3, soul: 2, chaos: 2, harmony: 1 } : { bless: 2, soul: 1, chaos: 1 };
      const zen = tier >= 3 ? 1500 : tier === 2 ? 900 : 400;
      opt = { slotIndex: 1, trackId: 'boss', tier, kind: 'jewels', title: `Cofre de Joyas de Banda (Rango ${tier}/3)`, subtitle: Object.entries(jewels).map(([k, q]) => `${q}x ${JEWEL_INFO[k]?.short || k}`).join(' · ') + ` + ${zen.toLocaleString()} Zen`, jewels, zen };
    } else {
      const boxTier = Math.min(5, tier + 1);
      const zen = tier >= 3 ? 4000 : tier === 2 ? 2400 : 1200;
      const jewels = tier >= 3 ? { harmony: 1, chaos: 1 } : tier === 2 ? { chaos: 1 } : {};
      opt = { slotIndex: 2, trackId: 'events', tier, kind: 'box', boxTier, title: `Box of Kundun +${boxTier} del Reino`, subtitle: `Recompensa de Eventos (Rango ${tier}/3) + ${zen.toLocaleString()} Zen`, jewels, zen };
    }
    if (existIdx >= 0) v.options[existIdx] = opt;
    else v.options.push(opt);
    v.options.sort((a, b) => a.slotIndex - b.slotIndex);
    sound.playQuestComplete();
    this.addChat('system', `🏛 [Bóveda del Reino] ¡Nueva opción desbloqueada: ${opt.title}! Abre [L] → Bóveda.`);
    return true;
  }

  // ───────────── Fase 6: Ritual Diario (Calendario, Contratos, XP Descansada) ─────────────
  ensureDaily() {
    if (!this.daily || typeof this.daily !== 'object' || !this.daily.contracts || this.daily.contracts.dayKey !== new Date().toISOString().slice(0, 10)) {
      this.daily = normalizeDaily(this.daily, { level: this.level, seedKey: this.dailySeedKey || this.playerName });
    }
    return this.daily;
  }

  getDailyLoginStatus() {
    return getLoginStatus(this.ensureDaily());
  }

  getDailyClaimableCount() {
    return countDailyClaimables(this.ensureDaily());
  }

  notifyDailyCompleted(list) {
    if (!Array.isArray(list) || !list.length) return;
    for (const c of list) {
      sound.playQuestComplete();
      this.pushBanner('📜 ¡CONTRATO DIARIO CUMPLIDO!', `${c.label} — reclámalo en Misiones [L] › Diario`, '#4ade80');
      this.addChat('system', `📜 Contrato diario cumplido: ${c.label}. Reclama tu recompensa en Misiones [L] › Diario.`);
    }
  }

  applyLocalDailyReward(spec = {}) {
    const parts = [];
    if (spec.zen) { this.zen += spec.zen; parts.push(`${spec.zen.toLocaleString()} Zen`); }
    if (spec.xp) { this.gainXp(spec.xp); parts.push(`${spec.xp.toLocaleString()} XP`); }
    if (spec.traderCoins) { this.traderCoins = (this.traderCoins || 0) + spec.traderCoins; parts.push(`${spec.traderCoins} Cupones`); }
    if (spec.pots) { this.hpPots += spec.pots; this.mpPots += spec.pots; parts.push(`${spec.pots} Pociones HP/MP`); }
    if (spec.jewels) {
      for (const [jk, qty] of Object.entries(spec.jewels)) {
        if (qty > 0) { this.jewels[jk] = (this.jewels[jk] || 0) + qty; parts.push(`${qty}× ${JEWEL_INFO[jk]?.name || jk}`); }
      }
    }
    if (spec.boxTier) { this.addItemToInventory(createKundunBox(spec.boxTier)); parts.push(`Caja Kundun +${spec.boxTier}`); }
    return parts.join(' · ');
  }

  claimDailyLogin() {
    const daily = this.ensureDaily();
    const st = getLoginStatus(daily);
    if (!st.canClaim) return { ok: false, msg: 'Ya reclamaste la recompensa de conexión de hoy. ¡Vuelve mañana!' };
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('claim_daily_login');
      return { ok: true, msg: `Reclamando Día ${st.nextDay}/7...` };
    }
    const r = claimDailyLoginShared(daily);
    if (!r.ok) return r;
    const txt = this.applyLocalDailyReward(r.reward);
    r.reward.big ? sound.playLevelUp() : sound.playJewelDrop();
    this.pushBanner(r.reward.big ? '👑 ¡COFRE SEMANAL!' : `🎁 DÍA ${r.day} RECLAMADO`, r.reward.label, r.reward.big ? '#facc15' : '#4ade80');
    this.addChat('loot', `🎁 Día ${r.day}/7 del Calendario de Conexión: ${txt}.`);
    this.save(true);
    return { ok: true, msg: `🎁 Día ${r.day}/7: ${txt}` };
  }

  claimDailyContract(index) {
    const daily = this.ensureDaily();
    if (this.onlineMode && this.net) {
      const c = daily.contracts.list[index];
      if (!c || c.claimed || c.progress < c.goal) return { ok: false, msg: 'Ese contrato aún no está listo.' };
      this.net.sendEcoAction('claim_daily_contract', { slotIndex: index });
      return { ok: true, msg: 'Entregando contrato diario...' };
    }
    const r = claimDailyContractShared(daily, index, this.level);
    if (!r.ok) return r;
    const txt = this.applyLocalDailyReward(r.reward);
    sound.playQuestComplete();
    this.addChat('loot', `📜 Contrato cumplido — ${r.contract.label}: ${txt}.`);
    this.save(true);
    return { ok: true, msg: `📜 ${r.contract.label}: ${txt}` };
  }

  claimDailyBonus() {
    const daily = this.ensureDaily();
    if (this.onlineMode && this.net) {
      if (daily.contracts.bonusClaimed || !daily.contracts.list.every(c => c.claimed)) {
        return { ok: false, msg: 'Reclama los 3 contratos diarios para abrir el Cofre Diario.' };
      }
      this.net.sendEcoAction('claim_daily_bonus');
      return { ok: true, msg: 'Abriendo Cofre Diario...' };
    }
    const r = claimDailyBonusShared(daily, this.level);
    if (!r.ok) return r;
    const txt = this.applyLocalDailyReward(r.reward);
    sound.playLevelUp();
    this.pushBanner('🏆 ¡COFRE DIARIO!', '3/3 contratos cumplidos', '#facc15');
    this.addChat('loot', `🏆 ¡Cofre Diario del Reino abierto! ${txt}.`);
    this.save(true);
    return { ok: true, msg: `🏆 Cofre Diario: ${txt}` };
  }

  claimVaultReward(slotIndex) {
    const v = this.ensureLocalVault();
    if (v.claimed) return { ok: false, msg: 'Ya reclamaste tu recompensa de la Bóveda del Reino hoy.' };
    const idx = Math.max(0, Math.min(2, Math.floor(Number(slotIndex) || 0)));
    const opt = v.options.find(o => o && o.slotIndex === idx);
    if (!opt) return { ok: false, msg: 'Aún no has desbloqueado esa ranura de la Bóveda.' };
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('claim_vault', { slotIndex: idx });
      return { ok: true, msg: 'Reclamando recompensa en la Bóveda del Reino...' };
    }
    if ((opt.kind === 'item' || opt.kind === 'box') && this.inventory.length >= 32) {
      return { ok: false, msg: 'Tu mochila está llena (32/32). Libera espacio primero.' };
    }
    if (opt.zen) this.zen += opt.zen;
    this.traderCoins = (this.traderCoins || 0) + 40;
    if (opt.jewels) {
      for (const [jk, qty] of Object.entries(opt.jewels)) this.jewels[jk] = (this.jewels[jk] || 0) + qty;
    }
    if (opt.kind === 'item' && opt.item) this.addItemToInventory(opt.item);
    else if (opt.kind === 'box') this.addItemToInventory(createKundunBox(opt.boxTier || 2));
    v.claimed = true;
    v.claimedSlot = idx;
    sound.playLevelUp();
    this.pushBanner('🏛 ¡BÓVEDA DEL REINO!', `${opt.title} • +40 Cupones`, '#facc15');
    this.addChat('loot', `🏛 Reclamaste de la Bóveda del Reino: [${opt.title}] (+40 Cupones del Viajero).`);
    this.save(true);
    return { ok: true, msg: `¡Reclamaste ${opt.title} y +40 Cupones del Viajero!` };
  }

  stepMuHelper(dt, input) {
    if (!this.helper.enabled || !this.started) return;
    const p = this.player;
    const cls = this.classData;

    // Authoritative Zen maintenance fee every 60s while MU Helper is active!
    this.helper.costAccum = (this.helper.costAccum || 0) + dt;
    if (this.helper.costAccum >= 60) {
      this.helper.costAccum = 0;
      if (this.onlineMode && this.net) {
        this.net.sendEcoAction('helper_tick');
      } else {
        const fee = HELPER_RATES.zenCostPerMin(this.level);
        if (this.zen < fee) {
          this.helper.enabled = false;
          this.addChat('system', `⚙ [MU Helper] Sin Zen suficiente (${fee} Zen/min). Desactivado automáticamente.`);
          return;
        }
        this.zen -= fee;
      }
    }

    // Auto-Potions (always active even in combat!)
    if (p.hp / p.maxHp < this.helper.autoPotHp && this.hpPots > 0) this.usePotion('hp');
    if (p.mp / p.maxMp < this.helper.autoPotMp && this.mpPots > 0) this.usePotion('mp');
    if (p.sd / (p.maxSd || 1) < this.helper.autoPotSd && (this.sdPots || 0) > 0) this.usePotion('sd');

    if (p.inSafeZone || p.stunTimer > 0) return;

    // Pause movement override while player holds manual WASD
    const manualMove = !!(input.w || input.a || input.s || input.d || Math.abs(input.joyX || 0) > 0.1 || Math.abs(input.joyY || 0) > 0.1);
    if (manualMove) return;

    // Auto-Loot nearby drops within 12m
    if (this.drops.length) this.pickupNearestDrop(12.0);

    // Keep self-buffs active
    this.helper.tickCd = Math.max(0, (this.helper.tickCd || 0) - dt);
    if (this.helper.tickCd <= 0 && !p.casting) {
      for (let i = 0; i < cls.skills.length; i++) {
        const sk = cls.skills[i];
        if (sk.type === 'buff' && sk.buff && !p.buffs[sk.buff.id] && (p.cooldowns[sk.id] || 0) <= 0 && p.mp >= sk.mp) {
          this.useSkill(i);
          this.helper.tickCd = 0.45;
          return;
        }
        if (sk.type === 'heal' && p.hp / p.maxHp < 0.62 && (p.cooldowns[sk.id] || 0) <= 0 && p.mp >= sk.mp) {
          this.useSkill(i);
          this.helper.tickCd = 0.45;
          return;
        }
      }
    }

    // Pick or validate nearest alive target in range
    let target = this.getTarget();
    if (!target || Math.hypot(target.x - p.x, target.z - p.z) > this.helper.range) {
      const alive = this.getTargetableEntities()
        .filter(m => Math.hypot(m.x - p.x, m.z - p.z) <= this.helper.range)
        .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
      target = alive[0] || null;
      this.targetId = target ? target.uid : null;
    }
    if (!target) return;

    const dx = target.x - p.x, dz = target.z - p.z;
    const dist = Math.hypot(dx, dz);
    p.yaw = Math.atan2(dx, dz);
    p.facingYaw = lerpAngle(Number.isFinite(p.facingYaw) ? p.facingYaw : p.yaw, p.yaw, Math.min(1, dt * 14));

    // Move closer if out of primary skill range
    const primaryRange = (cls.skills[0]?.range || 5.5) + (target.scale || 1) - 0.6;
    if (dist > primaryRange) {
      const spd = 11.0 * this.computed.moveSpd;
      const nx = p.x + (dx / (dist || 1)) * spd * dt;
      const nz = p.z + (dz / (dist || 1)) * spd * dt;
      const res = resolveObstacleCollision(this.zoneId, nx, nz, 0.65, p.x, p.z);
      p.x = res.x; p.z = res.z;
      p.y = terrainHeight(this.zoneId, p.x, p.z);
      p.isMoving = true;
      p.walkPhase += dt * 10.5;
      return;
    }

    if (this.helper.tickCd > 0 || p.casting) return;
    this.helper.tickCd = 0.35;

    // 1. Auto-Interrupt enemy cast!
    if (target.casting && target.casting.interruptible) {
      const intIdx = cls.skills.findIndex(sk => sk.interrupt);
      if (intIdx >= 0 && this.useSkill(intIdx)) return;
    }
    // 2. Consume WoW Proc immediately!
    if (p.activeProc && this.useSkill(p.activeProc.slot)) return;
    // 3. Advance MU 3-skill Combo!
    const nextComboSlot = cls.combo?.seq?.[p.combo.step];
    if (nextComboSlot !== undefined && this.useSkill(nextComboSlot)) return;
    // 4. Fallback basic attack
    this.useSkill(0);
  }

  // Talents
  investTalent(nodeId) {
    if (this.talentPoints <= 0) return false;
    for (const tree of this.classData.trees) {
      const treeTotal = tree.nodes.reduce((s, n) => s + (this.talents[n.id] || 0), 0);
      const node = tree.nodes.find(n => n.id === nodeId);
      if (node) {
        const cur = this.talents[nodeId] || 0;
        if (cur >= node.max) return false;
        if (node.req && treeTotal < node.req) return false;
        if (this.onlineMode && this.net) {
          this.net.sendEcoAction('invest_talent', { nodeId });
          return true;
        }
        this.talents[nodeId] = cur + 1;
        this.talentPoints--;
        this.recalcStats(false);
        sound.playClick();
        this.save(true);
        return true;
      }
    }
    return false;
  }

  investMaster(mId) {
    if (this.masterPoints <= 0) return false;
    const node = MASTER_TREE.find(m => m.id === mId);
    if (!node) return false;
    const cur = this.masterTalents[mId] || 0;
    if (cur >= node.max) return false;
    if (this.onlineMode && this.net) {
      this.net.sendEcoAction('invest_master', { nodeId: mId });
      return true;
    }
    this.masterTalents[mId] = cur + 1;
    this.masterPoints--;
    this.recalcStats(false);
    sound.playClick();
    this.save(true);
    return true;
  }

  // Auction House 2.0 (Shared Multiplayer Server OR Local Fallback: Items + Jewels + Cancel + History)
  buyAuction(id) {
    const idx = this.auctionListings.findIndex(a => a.id === id);
    if (idx < 0) return { ok: false, msg: 'Subasta ya expirada.' };
    const a = this.auctionListings[idx];
    if (this.zen < a.buyout) return { ok: false, msg: 'No tienes suficiente Zen.' };
    if (a.type === 'item' && this.inventory.length >= 32) return { ok: false, msg: 'Mochila llena.' };

    if (this.onlineMode && this.net) {
      this.net.send({ t: 'ah_buy', id });
      return { ok: true, msg: 'Procesando compra en el servidor...' };
    }

    this.zen -= a.buyout;
    this.auctionListings.splice(idx, 1);
    const label = a.type === 'item' && a.item ? getItemDisplayName(a.item) : `${a.qty || 1}x ${a.name || JEWEL_INFO[a.jewel]?.name || a.jewel}`;
    if (a.type === 'item') {
      this.addItemToInventory(a.item);
      this.addChat('loot', `Compraste [${label}] en la Subasta por ${a.buyout.toLocaleString()} Zen.`);
    } else {
      this.jewels[a.jewel] = (this.jewels[a.jewel] || 0) + (a.qty || 1);
      this.addChat('loot', `Compraste [${label}] en la Subasta por ${a.buyout.toLocaleString()} Zen.`);
    }
    this.auctionHistory.unshift({
      id: Date.now(), type: a.type, label, jewel: a.jewel, qty: a.qty || 1,
      rarity: a.item?.rarity || 'rare', seller: a.seller || 'Mercader', buyer: this.playerName,
      buyout: a.buyout, soldAt: Date.now()
    });
    if (this.auctionHistory.length > 30) this.auctionHistory.length = 30;
    sound.playForge(true);
    this.save(true);
    return { ok: true, msg: '¡Compra exitosa!' };
  }

  postAuction(itemUid, price) {
    const idx = this.inventory.findIndex(i => i && i.uid === itemUid);
    if (idx < 0) return { ok: false, msg: 'Objeto no encontrado.' };
    const itm = this.inventory[idx];
    if (itm.bind === 'BoP') return { ok: false, msg: 'Los objetos Ligados al Recoger (BoP) no pueden subastarse.' };
    const cleanPrice = Math.max(50, Math.min(5000000, Math.round(Number(price) || itm.value * 1.4)));

    if (this.onlineMode && this.net) {
      if (!this.accountKey) {
        return { ok: false, msg: 'Inicia sesión con una cuenta registrada para publicar en la Casa de Subastas.' };
      }
      this.net.send({ t: 'ah_post', type: 'item', itemUid: itm.uid, buyout: cleanPrice });
      sound.playClick();
      return { ok: true, msg: 'Publicando en la Casa de Subastas del Servidor...' };
    }

    this.inventory.splice(idx, 1);
    const id = 'myah_' + (++this.uidCounter);
    this.myListings.push({ id, type: 'item', item: itm, buyout: cleanPrice, timer: 18 + Math.random() * 14 });
    this.addChat('system', `Publicaste [${getItemDisplayName(itm)}] en la Casa de Subastas por ${cleanPrice.toLocaleString()} Zen.`);
    sound.playClick();
    this.save(true);
    return { ok: true, msg: '¡Publicado en Subasta!' };
  }

  postJewelAuction(jewelKey, qty, price) {
    const info = JEWEL_INFO[jewelKey];
    if (!info) return { ok: false, msg: 'Joya inválida.' };
    const q = Math.max(1, Math.min(20, Math.round(Number(qty) || 1)));
    if ((this.jewels[jewelKey] || 0) < q) return { ok: false, msg: `No tienes suficientes ${info.name}.` };
    const cleanPrice = Math.max(50, Math.min(5000000, Math.round(Number(price) || q * 250)));

    if (this.onlineMode && this.net) {
      if (!this.accountKey) {
        return { ok: false, msg: 'Inicia sesión con una cuenta registrada para subastar Joyas.' };
      }
      this.net.send({ t: 'ah_post', type: 'jewel', jewelKey, qty: q, buyout: cleanPrice });
      sound.playClick();
      return { ok: true, msg: `Publicando ${q}x ${info.name} en la Subasta...` };
    }

    this.jewels[jewelKey] -= q;
    const id = 'myah_j_' + (++this.uidCounter);
    this.myListings.push({ id, type: 'jewel', jewel: jewelKey, qty: q, name: info.name, buyout: cleanPrice, timer: 18 + Math.random() * 14 });
    this.addChat('system', `Publicaste [${q}x ${info.name}] en la Subasta por ${cleanPrice.toLocaleString()} Zen.`);
    sound.playClick();
    this.save(true);
    return { ok: true, msg: `¡${q}x ${info.name} publicado en Subasta!` };
  }

  cancelAuction(listingId) {
    if (this.onlineMode && this.net) {
      if (!this.accountKey) return { ok: false, msg: 'Inicia sesión para cancelar subastas.' };
      this.net.send({ t: 'ah_cancel', id: listingId });
      sound.playClick();
      return { ok: true, msg: 'Cancelando oferta en el servidor...' };
    }
    const idx = this.myListings.findIndex(m => m.id === listingId);
    if (idx < 0) return { ok: false, msg: 'Oferta no encontrada.' };
    const l = this.myListings.splice(idx, 1)[0];
    if (l.type === 'jewel' && l.jewel) {
      this.jewels[l.jewel] = (this.jewels[l.jewel] || 0) + (l.qty || 1);
    } else if (l.item) {
      this.addItemToInventory(l.item);
    }
    sound.playClick();
    this.save(true);
    return { ok: true, msg: 'Subasta cancelada y devuelta a tu inventario.' };
  }

  checkPvpVictory() {
    if (this.zoneId !== 'loren_pvp') return;
    if (this.pvpScore.ally >= 1000) {
      this.pvpScore.ally = 0;
      this.pvpScore.enemy = 0;
      this.honor += 300;
      this.zen += 2000;
      this.gainReputation('pvp', 320);
      const reward = generateItem({ level: Math.max(10, this.level), classId: this.classId, rarity: 'epic', plus: 7, bind: 'BoP' });
      this.addItemToInventory(reward);
      this.pushBanner(`¡VICTORIA DE ${this.factionData.name.toUpperCase()}!`, '+300 Honor, +2000 Zen y Botín PvP Épico', '#4ea8ff');
      sound.playLevelUp();
      this.checkAchievements();
      this.save(true);
    }
  }

  // Main Simulation Step
  update(dt, input) {
    if (!this.started) return;
    const p = this.player;
    const c = this.computed;
    const zone = ZONES[this.zoneId];

    // Timers (calibrated so full MU skeletal attack clips & 3-phase FP swings complete smoothly!)
    if (p.attackAnim > 0) p.attackAnim = Math.max(0, p.attackAnim - dt * 1.85);
    if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt * 2.8);
    if (p.camShake > 0) p.camShake = Math.max(0, p.camShake - dt * 3.2);
    if (p.inCombat > 0) p.inCombat = Math.max(0, p.inCombat - dt);
    if (p.stunTimer > 0) p.stunTimer = Math.max(0, p.stunTimer - dt);
    if (p.townPortalCd > 0) p.townPortalCd = Math.max(0, p.townPortalCd - dt);
    if (p.raidUtilCd > 0) p.raidUtilCd = Math.max(0, p.raidUtilCd - dt);
    if (p.satedRemain > 0) p.satedRemain = Math.max(0, p.satedRemain - dt);
    if (p.battleRezRemain > 0) p.battleRezRemain = Math.max(0, p.battleRezRemain - dt);
    if (this.killStreakRemain > 0) {
      this.killStreakRemain = Math.max(0, this.killStreakRemain - dt);
      if (this.killStreakRemain <= 0) this.killStreak = 0;
    }

    if (p.combo && p.combo.step > 0) {
      p.combo.timer -= dt;
      if (p.combo.timer <= 0) { p.combo.step = 0; p.combo.timer = 0; }
    }
    if (p.activeProc) {
      p.activeProc.remain -= dt;
      if (p.activeProc.remain <= 0) p.activeProc = null;
    }

    for (const k of Object.keys(p.cooldowns)) {
      if (p.cooldowns[k] > 0) p.cooldowns[k] = Math.max(0, p.cooldowns[k] - dt);
    }

    let buffExpired = false;
    for (const [k, bf] of Object.entries(p.buffs)) {
      bf.remain -= dt;
      if (bf.remain <= 0) { delete p.buffs[k]; buffExpired = true; }
    }
    if (buffExpired) this.recalcStats(false);

    // Player Movement (True First-Person WASD + Jump + Sprint; locked while stunned)
    let moveF = p.stunTimer > 0 ? 0 : ((input.w ? 1 : 0) - (input.s ? 1 : 0) + (input.joyY || 0));
    let moveS = p.stunTimer > 0 ? 0 : ((input.d ? 1 : 0) - (input.a ? 1 : 0) + (input.joyX || 0));
    if (input.turnLeft) p.yaw += dt * 2.1;
    if (input.turnRight) p.yaw -= dt * 2.1;

    const mag = Math.hypot(moveF, moveS);
    p.isMoving = mag > 0.05;
    p.sprinting = p.isMoving && !!input.shift;
    p.inSafeZone = isMuSafeZone(this.zoneId, p.x, p.z);
    let moveDirX = 0, moveDirZ = 0;
    if (p.isMoving) {
      if (mag > 1) { moveF /= mag; moveS /= mag; }
      const spd = 11.5 * c.moveSpd * (input.shift ? 1.38 : 1.0);
      const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
      const rx = -Math.cos(p.yaw), rz = Math.sin(p.yaw);
      moveDirX = fx * moveF + rx * moveS;
      moveDirZ = fz * moveF + rz * moveS;
      let nx = p.x + moveDirX * spd * dt;
      let nz = p.z + moveDirZ * spd * dt;
      const lim = zone.bounds - 3;
      nx = Math.max(-lim, Math.min(lim, nx));
      nz = Math.max(-lim, Math.min(lim, nz));
      const res = resolveObstacleCollision(this.zoneId, nx, nz, 0.65, p.x, p.z);
      p.x = res.x; p.z = res.z;
      p.inSafeZone = isMuSafeZone(this.zoneId, p.x, p.z);
      p.walkPhase += dt * (input.shift ? 13 : 9.5);
      if (this.tutorial && !this.tutorial.done && this.tutorial.step === 0) this.advanceTutorial('move');
    }

    // Realistic 3rd-Person / MU Isometric Body Orientation (faces lateral A/D, diagonal & backward movement!)
    if (!p.thirdPerson) {
      p.facingYaw = p.yaw;
    } else {
      const curFacing = Number.isFinite(p.facingYaw) ? p.facingYaw : p.yaw;
      if (p.attackAnim > 0.25 || p.casting) {
        const t = this.getTarget();
        const atkYaw = (t && Number.isFinite(t.x) && Number.isFinite(t.z))
          ? Math.atan2(t.x - p.x, t.z - p.z)
          : (p.isMoving && Math.hypot(moveDirX, moveDirZ) > 0.01 ? Math.atan2(moveDirX, moveDirZ) : p.yaw);
        p.facingYaw = lerpAngle(curFacing, atkYaw, Math.min(1, dt * 18));
      } else if (p.isMoving && Math.hypot(moveDirX, moveDirZ) > 0.01) {
        const moveYaw = Math.atan2(moveDirX, moveDirZ);
        p.facingYaw = lerpAngle(curFacing, moveYaw, Math.min(1, dt * 13));
      } else if (input.turnLeft || input.turnRight) {
        p.facingYaw = lerpAngle(curFacing, p.yaw, Math.min(1, dt * 12));
      }
    }

    // Jump & Gravity
    const groundY = terrainHeight(this.zoneId, p.x, p.z);
    if (input.jump && p.grounded && p.stunTimer <= 0) {
      p.vy = 9.2;
      p.grounded = false;
    }
    p.vy -= 24 * dt;
    p.y += p.vy * dt;
    if (p.y <= groundY) {
      p.y = groundY;
      p.vy = 0;
      p.grounded = true;
    }

    // Casting progress
    if (p.casting) {
      p.casting.elapsed += dt;
      if (p.casting.elapsed >= p.casting.duration) {
        const { skill, index, targetId } = p.casting;
        p.casting = null;
        const prevT = this.targetId;
        if (targetId) this.targetId = targetId;
        const t = this.getTarget();
        this.targetId = prevT;
        this.executeSkill(skill, t, index ?? -1, false);
      }
    }

    // Natural Regen (HP, MP & MU Shield Defense SD — faster out of combat)
    this.regenTimer += dt;
    if (this.regenTimer >= 1.0) {
      this.regenTimer = 0;
      const hpReg = p.inCombat > 0 ? p.maxHp * 0.015 : p.maxHp * 0.075;
      const mpReg = p.inCombat > 0 ? p.maxMp * 0.05 : p.maxMp * 0.14;
      const sdReg = p.inCombat > 0 ? p.maxSd * (c.sdRegen || 0.015) : p.maxSd * (0.14 + (c.sdRegen || 0));
      p.hp = Math.min(p.maxHp, p.hp + Math.round(hpReg));
      p.mp = Math.min(p.maxMp, p.mp + Math.round(mpReg));
      p.sd = Math.min(p.maxSd, (p.sd || 0) + Math.round(sdReg));
      // Decay live DPS meter cleanly after 10s of inactivity
      if (this.combatLogDps.length && (performance.now() - this.combatLogDps[this.combatLogDps.length - 1].t > 10000)) {
        this.combatLogDps = [];
        this.liveDps = 0;
      }
    }

    // MU Helper S6 Auto-Combat, Auto-Combo, Auto-Interrupt, Auto-Potion & Auto-Loot
    this.stepMuHelper(dt, input);

    // Auto-pickup nearby 3D Drops (brief 0.45s pop on ground so players see drops, plus manual [F]/[Z]/Click anytime!)
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const dr = this.drops[i];
      dr.age = (dr.age || 0) + dt;
      dr.life -= dt;
      if (dr.life <= 0) { this.drops.splice(i, 1); continue; }
      if (dr.age >= 0.45 && Math.hypot(dr.x - p.x, dr.z - p.z) < 5.0) {
        if (this.pickupDrop(dr)) this.drops.splice(i, 1);
      }
    }

    // Smoothly interpolate Remote 3D Players!
    const lerp = Math.min(1, dt * 11);
    for (const rp of this.remotePlayers.values()) {
      rp.x += (rp.tx - rp.x) * lerp;
      rp.y += (rp.ty - rp.y) * lerp;
      rp.z += (rp.tz - rp.z) * lerp;
      let dyaw = rp.tyaw - rp.yaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      rp.yaw += dyaw * lerp;
      if (rp.isMoving) rp.walkPhase += dt * 9.5;
      if (rp.attackAnim > 0) rp.attackAnim = Math.max(0, rp.attackAnim - dt * 1.85);
    }

    if (this.onlineMode) {
      // Golden Event client countdown mirror
      if (this.goldenEvent.active && this.goldenEvent.remain > 0) {
        this.goldenEvent.remain = Math.max(0, this.goldenEvent.remain - dt);
        if (this.goldenEvent.remain <= 0) this.goldenEvent.active = false;
      }
      // Online Mode: Smoothly interpolate authoritative server mobs & Raid Bosses
      for (const m of this.mobs) {
        if (m.dead) continue;
        if (m.tx !== undefined) {
          const moved = Math.hypot(m.tx - m.x, m.tz - m.z);
          m.x += (m.tx - m.x) * lerp;
          m.y += (m.ty - m.y) * lerp;
          m.z += (m.tz - m.z) * lerp;
          m.yaw = m.tyaw;
          if (moved > 0.04) m.walkPhase += dt * 7;
        }
        if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt);
        if (m.swingAnim > 0) m.swingAnim = Math.max(0, m.swingAnim - dt * 1.45);
      }
      if (this.net) this.net.tick(dt);
    } else {
      // Offline Golden Invasion Event Scheduler
      if (this.goldenEvent.active) {
        this.goldenEvent.remain -= dt;
        const stillAlive = this.mobs.some(m => m.golden && !m.dead);
        if (!stillAlive || this.goldenEvent.remain <= 0) {
          this.goldenEvent.active = false;
          this.goldenEvent.remain = 0;
          this.mobs = this.mobs.filter(m => !(m.golden && m.noRespawn));
        }
      } else if (zone.type === 'open') {
        this.goldenEvent.nextIn = (this.goldenEvent.nextIn ?? 180) - dt;
        if (this.goldenEvent.nextIn <= 0) {
          this.triggerGoldenInvasion(false);
        }
      }

      // Offline Single-Player Fallback Simulation
      for (const m of this.mobs) {
        if (m.dead) {
          if (m.noRespawn) continue;
          m.respawnTimer -= dt;
          if (m.respawnTimer <= 0) {
            m.dead = false; m.hp = m.maxHp; m.aggro = false; m.casting = null;
            m.phaseIdx = 0; m.dmg = m.baseDmg || m.dmg;
            const safeSp = findNearestMuWalkable(
              this.zoneId,
              m.homeX + (Math.random() - 0.5) * m.homeR,
              m.homeZ + (Math.random() - 0.5) * m.homeR,
              { avoidSafe: zone.type === 'open' || this.zoneId === 'kanturu', maxRadiusTiles: 16 }
            );
            m.x = safeSp.x; m.z = safeSp.z;
            m.y = terrainHeight(this.zoneId, m.x, m.z);
          }
          continue;
        }
        if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt);
        if (m.swingAnim > 0) m.swingAnim = Math.max(0, m.swingAnim - dt * 1.45);

        // WoW Multi-Phase Raid Boss Transitions (65% & 30% HP)!
        if (m.phases && m.phaseIdx < m.phases.length) {
          const ph = m.phases[m.phaseIdx];
          if (ph && m.hp / m.maxHp <= ph.hpPct) {
            m.phaseIdx++;
            m.dmg = Math.round((m.baseDmg || m.dmg) * (ph.dmgMult || 1.2));
            this.spawnVfx('ring', m.x, m.y, m.z, '#ef4444', { radius: 8.5, life: 0.75 });
            sound.playBossWarn();
            this.pushBanner(`⚠ FASE ${m.phaseIdx + 1}: ${m.name.toUpperCase()}`, ph.yell, '#ef4444');
            this.addChat('combat', `⚠ [${m.name}] ${ph.yell} (Daño x${ph.dmgMult})`);
          }
        }

        if (m.stunTimer > 0) { m.stunTimer = Math.max(0, m.stunTimer - dt); continue; }
        if (m.slowTimer > 0) m.slowTimer = Math.max(0, m.slowTimer - dt);
        if (m.sunderTimer > 0) m.sunderTimer = Math.max(0, m.sunderTimer - dt);
        if (m.weakTimer > 0) m.weakTimer = Math.max(0, m.weakTimer - dt);
        if (m.atkCd > 0) m.atkCd = Math.max(0, m.atkCd - dt);
        if (!m.mechCds) m.mechCds = {};
        for (const mk of Object.keys(m.mechCds)) m.mechCds[mk] = Math.max(0, m.mechCds[mk] - dt);

        const dx = p.x - m.x, dz = p.z - m.z;
        const dist = Math.hypot(dx, dz);
        const distHome = Math.hypot(m.x - m.homeX, m.z - m.homeZ);
        const inSafe = isMuSafeZone(this.zoneId, p.x, p.z);

        if (inSafe) { m.aggro = false; m.casting = null; }
        else if (dist < (m.rank === 'boss' ? 34 : m.pvp ? 30 : 20)) m.aggro = true;
        if (distHome > 72 && m.rank !== 'boss') { m.aggro = false; m.hp = m.maxHp; }

        if (m.casting) {
          m.casting.elapsed += dt;
          m.yaw = Math.atan2(dx, dz);
          if (m.casting.elapsed >= m.casting.duration) {
            const mech = m.casting.mech; m.casting = null;
            if (mech.type === 'heal_interrupt') {
              const hAmt = Math.round(m.maxHp * mech.healPct);
              m.hp = Math.min(m.maxHp, m.hp + hAmt);
              this.spawnFloatingText(m.x, m.y + 1.5, m.z, `+${hAmt} CURA`, '#4ade80', true);
              this.addChat('combat', `¡${m.name} completó [${mech.name}] y recuperó ${hAmt} HP!`);
            } else if (mech.type === 'cast_interrupt') {
              this.damagePlayer(Math.round(m.dmg * mech.dmgMult), `${m.name}: ${mech.name}`);
              this.spawnVfx('pillar', p.x, p.y, p.z, mech.color, { radius: 2.2, life: 0.55 });
            }
          }
          continue;
        }

        if (m.aggro) {
          m.yaw = Math.atan2(dx, dz);
          if (m.mechanics?.length && dist < 24) {
            for (const mech of m.mechanics) {
              if ((m.mechCds[mech.name] || 0) <= 0) {
                if (mech.type === 'heal_interrupt' && m.hp / m.maxHp > 0.72) continue;
                m.mechCds[mech.name] = mech.cd;
                m.casting = { mech, name: mech.name, elapsed: 0, duration: mech.cast, interruptible: mech.type !== 'aoe_ground' };
                sound.playBossWarn();
                if (mech.type === 'aoe_ground') {
                  this.telegraphs.push({
                    mobUid: m.uid, name: mech.name, x: p.x, z: p.z, radius: mech.radius,
                    elapsed: 0, duration: mech.cast, dmg: Math.round(m.dmg * mech.dmgMult),
                    rgb: hexToRgb(mech.color), color: mech.color
                  });
                  this.pushBanner(`¡ALERTA: ${mech.name}!`, '¡Sal de la zona marcada en el suelo!', mech.color);
                } else {
                  this.pushBanner(`¡INTERRUMPE: ${mech.name}!`, `Usa tu habilidad [4] contra ${m.name}`, '#fde047');
                }
                break;
              }
            }
          }
          if (dist > m.range && m.speed > 0) {
            const spd = m.speed * (m.slowTimer > 0 ? 0.5 : 1.0);
            const wp = findNextWaypoint(this.zoneId, m.x, m.z, p.x, p.z);
            const wx = wp.x - m.x, wz = wp.z - m.z;
            const wd = Math.hypot(wx, wz) || 1;
            const pos = resolveObstacleCollision(this.zoneId, m.x + (wx / wd) * spd * dt, m.z + (wz / wd) * spd * dt, 0.75 * m.scale, m.x, m.z);
            m.x = pos.x; m.z = pos.z;
            m.yaw = Math.atan2(wx, wz);
            m.y = terrainHeight(this.zoneId, m.x, m.z);
            m.walkPhase += dt * 7;
          } else if (m.atkCd <= 0) {
            m.atkCd = 1.65; m.swingAnim = 1.0;
            const raw = Math.round(m.dmg * (m.weakTimer > 0 ? 0.72 : 1.0) * (0.88 + Math.random() * 0.24));
            this.damagePlayer(raw, m.name);
            if (c.reflect > 0) {
              const ref = Math.round(raw * c.reflect);
              m.hp -= ref;
              this.spawnFloatingText(m.x, m.y, m.z, `${ref} Reflejo`, '#e879f9');
              if (m.hp <= 0) this.onMobKilled(m);
            }
          }
        } else if (m.speed > 0 && distHome > m.homeR + 3) {
          const wp = findNextWaypoint(this.zoneId, m.x, m.z, m.homeX, m.homeZ);
          const hx = wp.x - m.x, hz = wp.z - m.z;
          const hd = Math.hypot(hx, hz) || 1;
          const pos = resolveObstacleCollision(this.zoneId, m.x + (hx / hd) * m.speed * 0.6 * dt, m.z + (hz / hd) * m.speed * 0.6 * dt, 0.75 * m.scale);
          m.x = pos.x; m.z = pos.z;
          m.yaw = Math.atan2(hx, hz);
          m.y = terrainHeight(this.zoneId, m.x, m.z);
          m.walkPhase += dt * 4;
        }
      }

      for (let i = this.telegraphs.length - 1; i >= 0; i--) {
        const tg = this.telegraphs[i];
        tg.elapsed += dt;
        if (tg.elapsed >= tg.duration) {
          this.telegraphs.splice(i, 1);
          this.spawnVfx('pillar', tg.x, terrainHeight(this.zoneId, tg.x, tg.z), tg.z, tg.color, { radius: tg.radius * 0.55, life: 0.65 });
          if (Math.hypot(p.x - tg.x, p.z - tg.z) <= tg.radius) {
            this.damagePlayer(tg.dmg, tg.name); p.camShake = 0.85;
          } else {
            this.spawnFloatingText(p.x, p.y, p.z, '¡ESQUIVADO!', '#4ade80', true);
          }
        }
      }

      if (this.zoneId === 'loren_pvp' && this.capturePoints.length) {
        let allyOwned = 0, enemyOwned = 0;
        for (const cp of this.capturePoints) {
          if (Math.hypot(p.x - cp.x, p.z - cp.z) < 6.5 && cp.owner !== 'ally') {
            cp.progress = Math.min(100, cp.progress + dt * 28);
            if (cp.progress >= 100) {
              cp.owner = 'ally'; this.honor += 65;
              this.addChat('world', `[Valle de Loren] ¡${this.playerName} capturó ${cp.name} para ${this.factionData.name}! (+65 Honor)`);
              sound.playQuestComplete();
            }
          }
          if (cp.owner === 'ally') allyOwned++;
          if (cp.owner === 'enemy') enemyOwned++;
        }
        this.pvpScore.ally = Math.min(1000, this.pvpScore.ally + allyOwned * dt * 10);
        this.pvpScore.enemy = Math.min(1000, this.pvpScore.enemy + enemyOwned * dt * 6);
        if (this.pvpScore.ally >= 1000) this.checkPvpVictory();
      }
    }

    // Update VFX, Floating Texts, Banners
    for (let i = this.vfx.length - 1; i >= 0; i--) {
      const v = this.vfx[i];
      v.life -= dt; v.x += v.vx * dt; v.y += v.vy * dt; v.z += v.vz * dt;
      if (v.life <= 0) this.vfx.splice(i, 1);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y += dt * 0.65;
      ft.ox = (ft.ox || 0) + (ft.ovx || 0) * dt;
      ft.oy = (ft.oy || 0) + (ft.ovy || -36) * dt;
      ft.ovx = (ft.ovx || 0) * Math.max(0, 1 - dt * 2.8);
      ft.ovy = (ft.ovy || -36) + dt * 24;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
    for (let i = this.banners.length - 1; i >= 0; i--) {
      this.banners[i].life -= dt;
      if (this.banners[i].life <= 0) this.banners.splice(i, 1);
    }

    // Local AH timer (offline mode only)
    for (let i = this.myListings.length - 1; i >= 0; i--) {
      const ml = this.myListings[i];
      ml.timer -= dt;
      if (ml.timer <= 0) {
        this.myListings.splice(i, 1);
        this.zen += ml.buyout;
        const lbl = ml.type === 'jewel' ? `${ml.qty || 1}x ${ml.name || JEWEL_INFO[ml.jewel]?.name || ml.jewel}` : getItemDisplayName(ml.item);
        this.addChat('loot', `[Casa de Subastas] ¡Vendiste [${lbl}] por ${ml.buyout.toLocaleString()} Zen!`);
        this.auctionHistory.unshift({
          id: Date.now(), type: ml.type || 'item', label: lbl, jewel: ml.jewel, qty: ml.qty || 1,
          rarity: ml.item?.rarity || 'rare', seller: this.playerName, buyer: 'Mercader de Lorencia',
          buyout: ml.buyout, soldAt: Date.now()
        });
        if (this.auctionHistory.length > 30) this.auctionHistory.length = 30;
        sound.playJewelDrop();
      }
    }

    // Ambient chatter (offline mode only)
    if (!this.onlineMode) {
      this.ambientChatTimer -= dt;
      if (this.ambientChatTimer <= 0) {
        this.ambientChatTimer = 26 + Math.random() * 20;
        const chatter = [
          '[Mundo] ArthasDK: LFM Kalima Raid (Lord of Kundun) — falta 1 Fairy Elf Healer y 1 DPS!',
          '[Mundo] SylvanasElf: Vendo Wings of Dragon +7 en Casa de Subastas [H]!',
          '[Invasión] ¡Los Dragones Dorados patrullan Lorencia y Noria! Usa /invasion o cázalos para Box of Kundun.',
          '[Mundo] JainaDW: Consejo: encadena tu Combo MU de 3 habilidades y usa [4] para interrumpir a Kundun.',
          '[PvP] Mariscal de Loren: ¡La batalla por el Trono de Loren está activa en el Buscador [I]!'
        ];
        this.addChat('world', chatter[Math.floor(Math.random() * chatter.length)]);
      }
    }

    this.saveTimer -= dt;
    if (this.saveTimer <= 0) { this.saveTimer = 10; this.save(false); }
  }

  damagePlayer(rawDmg, sourceName, opts = {}) {
    const p = this.player;
    const c = this.computed;

    // AGI / Harmony / Talent Dodge check
    const dodgeChance = Math.min(45, c.dodge || 0);
    if (!opts.noDodge && Math.random() * 100 < dodgeChance) {
      this.spawnFloatingText(p.x, p.y, p.z, '¡ESQUIVADO!', '#38bdf8');
      return 0;
    }

    const armorMit = c.armor / (c.armor + 160 + this.level * 12);
    const finalDmg = Math.max(2, Math.round(rawDmg * (1 - armorMit) * (1 - c.dmgRed) * c.dmgTakenMult));

    // MU Online SD (Shield Defense) absorbs 45% PvE / 70% PvP unless bypassed by Harmony/IgnoreDef
    let hpDmg = finalDmg;
    if (!opts.bypassSd && (p.sd || 0) > 0) {
      const sdRatio = opts.pvp ? 0.70 : 0.45;
      const sdAbsorb = Math.min(p.sd, Math.round(finalDmg * sdRatio));
      if (sdAbsorb > 0) {
        p.sd -= sdAbsorb;
        hpDmg = Math.max(1, finalDmg - sdAbsorb);
        this.spawnFloatingText(p.x, p.y + 0.55, p.z, `-${sdAbsorb} SD`, '#facc15');
      }
    }

    p.hp -= hpDmg;
    p.inCombat = 6;
    p.hitFlash = 0.85;
    p.camShake = Math.max(p.camShake, 0.35);
    this.spawnFloatingText(p.x, p.y, p.z, `-${hpDmg}`, '#ff5252');

    // Offline Defensive Trinket Proc (e.g. Escama de la Hidra SD Barrier on low HP)
    if (!this.onlineMode && p.hp > 0 && c.trinketProc?.trigger === 'low_hp') {
      const tp = c.trinketProc;
      const nowMs = Date.now();
      if (p.hp / Math.max(1, p.maxHp) <= (tp.threshold || 0.38) && (!p.trinketDefProcAt || (nowMs - p.trinketDefProcAt) >= (tp.cd || 26) * 1000)) {
        p.trinketDefProcAt = nowMs;
        const sdAmt = Math.round(p.maxSd * (tp.sdRestorePct || 0.45));
        p.sd = Math.min(p.maxSd, (p.sd || 0) + sdAmt);
        this.spawnFloatingText(p.x, p.y + 0.5, p.z, `+${sdAmt} SD (${tp.label})`, tp.color || '#22d3ee', true);
        this.spawnVfx('ring', p.x, p.y, p.z, tp.color || '#22d3ee', { radius: 3.4, life: 0.55 });
        this.addChat('combat', `✦ [Abalorio] ¡${tp.label} restauró +${sdAmt} Escudo SD!`);
      }
    }

    if (p.hp <= 0) {
      if ((p.battleRezRemain || 0) > 0 || p.buffs?.battlerez_pact) {
        p.battleRezRemain = 0;
        if (p.buffs?.battlerez_pact) delete p.buffs.battlerez_pact;
        this.recalcStats(false);
        p.hp = Math.max(1, Math.round(p.maxHp * 0.55));
        p.sd = Math.max(1, Math.round(p.maxSd * 0.55));
        p.stunTimer = 0;
        this.broadcastVfx('pillar', p.x, p.y, p.z, '#4ade80', { radius: 3.4, life: 1.0 });
        sound.playLevelUp();
        this.pushBanner('✚ ¡RENACIMIENTO EN COMBATE!', 'Tu Pacto de Resurrección evitó la muerte (55% HP y Escudo SD)', '#4ade80');
        this.addChat('combat', '✚ ¡Renacimiento en Combate activado! Resucitaste en el lugar con 55% HP y SD.');
        return finalDmg;
      }
      this.lastPvpAttackerId = null;
      p.hp = p.maxHp;
      p.mp = p.maxMp;
      p.sd = p.maxSd;
      p.stunTimer = 0;
      p.combo.step = 0;
      p.combo.timer = 0;
      p.activeProc = null;
      p.casting = null;
      const z = ZONES[this.zoneId];
      p.x = z.spawn.x; p.z = z.spawn.z; p.y = terrainHeight(this.zoneId, p.x, p.z);
      this.net?.markTeleport('respawn');
      for (const m of this.mobs) m.aggro = false;
      this.telegraphs = [];
      this.pushBanner('Has Caído en Combate', 'El Ángel de la Resurrección te restauró en el punto seguro', '#f87171');
      this.addChat('combat', `Fuiste derrotado por ${sourceName} y resucitado en la zona segura.`);
    }
    return finalDmg;
  }
}
