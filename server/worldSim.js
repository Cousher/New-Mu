// Authoritative Shared World Simulation for MU: Crónicas de Lorencia
// 13 Zones, Server-Calculated PvE & PvP Combat, Raid Bosses, Threat Table, Golden Invasions, AOI & Delta Snapshots
import {
  ZONES,
  MOB_TEMPLATES,
  GOLDEN_INVASION_SPOTS,
  MYTHIC_ZONES,
  MYTHIC_AFFIXES,
  getActiveMythicAffixes,
  getMythicAffixesForLevel,
  getActiveSeasonalEvent,
  getActiveLegacyReturnEvent,
  ABYSS_MAX_TIER,
  ABYSS_TIERS,
  COMPANION_ROLES
} from '../src/data/world.js';
import { CLASS_DATA } from '../src/data/classes.js';
import { terrainHeight } from '../src/engine/math.js';
import { findNextWaypoint, resolveObstacleCollision } from '../src/game/pathfinding.js';
import { findNearestMuWalkable, isMuSafeZone } from '../src/engine/muMapData.js';
import {
  MAX_MYTHIC_LEVEL,
  MAX_MYTHIC_LOOT_LEVEL,
  WORLD_BOSS_IDS,
  scaleMobCombatStats,
  calcWorldBossHpMultiplier,
  computeHeroStats,
  computeServerHit,
  getMaxSkillReach,
  PARTY_SUPPORT_BY_CLASS
} from '../shared/rules.js';
import {
  SKILL_AURA_PROCS,
  applyAuraToEntity,
  notifyEntityDamagedAuras,
  tickEntityAuras,
  getEntityAuraModifiers,
  serializeEntityAuras,
  applyPvpDiminishingReturns,
  KILL_STREAK_WINDOW_MS,
  calcKillStreakTier
} from '../shared/auras.js';
import { RealmHooks } from './hooks.js';
import { WorldEventsManager } from './worldEvents.js';
import { notifyDiscord } from './discord.js';

const AOI_RADIUS = 168;
export const MIN_SERVER_GCD_MS = 260;

export class WorldSim {
  constructor(callbacks) {
    this.cb = callbacks; // { broadcastZone, broadcastAll, sendToPlayer, getPlayersInZone, getPlayerById, getPartyMemberIds, onAntiCheat }
    this.hooks = new RealmHooks();
    this.zones = {};
    this.uidSeq = 1;
    this._playerRegenAccum = 0;
    this.goldenEvent = { active: false, zoneId: null, mobUid: null, mobName: '', label: '', remain: 0, nextIn: 210 };
    this.mythicRuns = {}; // zoneId -> { active, zoneId, level, affixes, remain, totalSec, volcanicCd, sanguinePools, participants, completed }
    this.abyssRuns = new Map(); // playerId -> { active, tier, role, zoneId, wave, maxWaves, mobUids, companionCd, startedAt }

    for (const zId of Object.keys(ZONES)) {
      this.initZone(zId);
    }

    this.events = new WorldEventsManager(this, callbacks);
  }

  getCrywolfState() { return this.events.getCrywolfState(); }
  isCrywolfBlessingActive() { return this.events.isCrywolfBlessingActive(); }
  triggerCrywolf() { return this.events.triggerCrywolf(); }
  getDevilSquareState() { return this.events.getDevilSquareState(); }
  triggerDevilSquare() { return this.events.triggerDevilSquare(); }
  getChaosCastleState() { return this.events.getChaosCastleState(); }
  triggerChaosCastle() { return this.events.triggerChaosCastle(); }
  getIllusionTempleState() { return this.events.getIllusionTempleState(); }
  triggerIllusionTemple() { return this.events.triggerIllusionTemple(); }
  getDoppelgangerState() { return this.events.getDoppelgangerState(); }
  triggerDoppelganger() { return this.events.triggerDoppelganger(); }
  getImperialGuardianState() { return this.events.getImperialGuardianState(); }
  triggerImperialGuardian() { return this.events.triggerImperialGuardian(); }
  getSiegeState() { return this.events.getSiegeState(); }

  recordPlayerDamage(player, dmg, now = Date.now()) {
    if (!player || dmg <= 0) return;
    const cutoff = now - 10000;
    const arr = Array.isArray(player._dpsHits) ? player._dpsHits.filter(h => h.at >= cutoff) : [];
    arr.push({ at: now, dmg });
    player._dpsHits = arr;
  }

  getPlayerDps(player, now = Date.now()) {
    if (!player || !Array.isArray(player._dpsHits) || !player._dpsHits.length) return 0;
    const cutoff = now - 10000;
    const recent = player._dpsHits.filter(h => h.at >= cutoff);
    player._dpsHits = recent;
    if (!recent.length) return 0;
    const sum = recent.reduce((a, b) => a + (b.dmg || 0), 0);
    const spanSec = Math.max(1.2, Math.min(10, (now - recent[0].at) / 1000 + 0.6));
    return Math.round(sum / spanSec);
  }

  /**
   * Non-linear dynamic HP scaling for open-world / seasonal / golden bosses (1..40+ players).
   * Preserves current HP ratio as players join so the fight scales smoothly without punishing late arrivals.
   */
  updateWorldBossScaling(zId, mob, playersInZone = null) {
    if (!mob || mob.dead || !mob.scalableWorldBoss || !mob.baseWorldHp) return false;
    const players = Array.isArray(playersInZone) ? playersInZone : this.cb.getPlayersInZone(zId);
    const activeSet = new Set(mob.contributors ? mob.contributors.keys() : []);
    for (const p of players) {
      if (isMuSafeZone(zId, p.x, p.z)) continue;
      if (Math.hypot(p.x - mob.x, p.z - mob.z) <= 45) activeSet.add(p.id);
    }
    const count = Math.max(1, activeSet.size);
    const mult = calcWorldBossHpMultiplier(count);
    const targetMaxHp = Math.max(mob.baseWorldHp, Math.round(mob.baseWorldHp * mult));
    if (targetMaxHp === mob.maxHp && mob.scaledPlayerCount === count) return false;
    const ratio = Math.max(0.01, Math.min(1, mob.hp / Math.max(1, mob.maxHp)));
    mob.maxHp = targetMaxHp;
    mob.hp = Math.max(1, Math.round(targetMaxHp * ratio));
    mob.scaledPlayerCount = count;
    return true;
  }

  spawnPreyAmbush(player, preyInfo) {
    if (!player || !preyInfo) return { ok: false };
    const z = this.zones[player.zoneId];
    if (!z) return { ok: false };
    const tplId = MOB_TEMPLATES[preyInfo.stalkerTpl] ? preyInfo.stalkerTpl : 'prey_stalker_normal';
    const mob = this.createMob(player.zoneId, tplId, player.x, player.z, 6.5, 0, 1);
    mob.noRespawn = true;
    mob.preyOwnerId = player.id;
    mob.preyTier = preyInfo.tier || 'normal';
    mob.aggroTarget = player.id;
    mob.threatMap.set(player.id, 400);
    z.mobs.push(mob);
    this.cb.broadcastZone(player.zoneId, {
      t: 'vfx', kind: 'pillar', x: mob.x, y: mob.y, z: mob.z,
      color: '#e879f9', radius: 3.4, life: 0.9
    });
    this.cb.sendToPlayer(player.id, {
      t: 'banner',
      title: '🎯 ¡EMBOSCADA DE PRESA!',
      sub: `¡${mob.name} emergió de las sombras! Derrótalo para completar tu contrato.`,
      color: '#e879f9'
    });
    this.cb.sendToPlayer(player.id, {
      t: 'chat',
      channel: 'combat',
      text: `🎯 [Contrato de Presa] ¡${mob.name} te ha tendido una emboscada en ${ZONES[player.zoneId]?.name || player.zoneId}!`
    });
    return { ok: true, mob };
  }

  spawnSeasonalBoss(_player = null, { force = false } = {}) {
    const ev = getActiveSeasonalEvent();
    const zId = ev?.zoneId || 'devias';
    const z = this.zones[zId];
    if (!z) return { ok: false };
    const existing = z.mobs.find(m => m.isSeasonalBoss && !m.dead);
    if (existing) {
      return { ok: false, active: true, mob: existing, event: ev };
    }
    const now = Date.now();
    const SEASONAL_BOSS_COOLDOWN_MS = 10 * 60 * 1000;
    if (!force && this._seasonalBossSpawnedAt && now - this._seasonalBossSpawnedAt < SEASONAL_BOSS_COOLDOWN_MS) {
      return { ok: false, cooldownSec: Math.ceil((SEASONAL_BOSS_COOLDOWN_MS - (now - this._seasonalBossSpawnedAt)) / 1000), event: ev };
    }
    this._seasonalBossSpawnedAt = now;
    const zDef = ZONES[zId];
    // Fixed anchor near the zone spawn (it used to appear next to whoever summoned it).
    const anchorX = zDef.spawn.x + 18;
    const anchorZ = zDef.spawn.z + 18;
    const tplId = MOB_TEMPLATES[ev.bossTpl] ? ev.bossTpl : 'winter_grinch';
    const mob = this.createMob(zId, tplId, anchorX, anchorZ, 5, 0, 1);
    mob.name = ev.bossName || mob.name;
    mob.noRespawn = true;
    mob.isSeasonalBoss = true;
    mob.scalableWorldBoss = true;
    mob.baseWorldHp = mob.maxHp;
    mob.scaledPlayerCount = 1;
    this.updateWorldBossScaling(zId, mob);
    z.mobs.push(mob);
    this.cb.broadcastAll({
      t: 'banner',
      title: `${ev.icon} ¡JEFE ESTACIONAL EN ${zDef.name.toUpperCase()}!`,
      sub: `${mob.name} apareció • Recompensa: +${ev.traderCoins} Cupones del Viajero y Título "${ev.title}"`,
      color: ev.color || '#38bdf8'
    });
    this.cb.broadcastAll({
      t: 'chat',
      channel: 'world',
      text: `${ev.icon} [${ev.name}] ¡${mob.name} apareció en ${zDef.name}! Derrótalo para ganar +${ev.traderCoins} Cupones del Viajero.`
    });
    return { ok: true, mob, event: ev };
  }

  getMythicState(zoneId = null) {
    const affixes = getActiveMythicAffixes();
    if (zoneId) {
      const r = this.mythicRuns[zoneId];
      if (!r || !r.active) return { active: false, zoneId, level: 0, affixes, remain: 0, totalSec: 0 };
      return {
        active: true,
        zoneId: r.zoneId,
        level: r.level,
        affixes: r.affixes,
        remain: Math.max(0, Math.round(r.remain)),
        totalSec: r.totalSec,
        completed: !!r.completed
      };
    }
    const activeRuns = {};
    for (const zId of MYTHIC_ZONES) {
      const st = this.getMythicState(zId);
      if (st.active) activeRuns[zId] = st;
    }
    return { affixes, activeRuns };
  }

  startMythicRun(zoneId, level = 2, starter = null) {
    if (!MYTHIC_ZONES.has(zoneId) || !this.zones[zoneId]) {
      return { ok: false, error: 'Piedras Angulares Míticas+ solo se activan en Blood Castle, Kalima, Kanturu, Raklion, Swamp o Land of Trials.' };
    }
    const lv = Math.max(0, Math.min(MAX_MYTHIC_LEVEL, Math.floor(Number(level) || 0)));
    if (lv < 2) {
      delete this.mythicRuns[zoneId];
      this.initZone(zoneId);
      const snap = this.getMythicState(zoneId);
      this.cb.broadcastZone(zoneId, { t: 'mythic_event', ...snap });
      return { ok: true, state: snap };
    }

    const affixes = getMythicAffixesForLevel(lv);
    this.initZone(zoneId);
    const z = this.zones[zoneId];
    const prestigeMult = lv > MAX_MYTHIC_LOOT_LEVEL ? Math.pow(1.08, lv - MAX_MYTHIC_LOOT_LEVEL) : 1.0;
    const baseHpScale = (1 + (lv - 1) * 0.16) * prestigeMult;
    const baseDmgScale = (1 + (lv - 1) * 0.11) * (lv > MAX_MYTHIC_LOOT_LEVEL ? Math.pow(1.05, lv - MAX_MYTHIC_LOOT_LEVEL) : 1.0);
    const rewardScale = 1 + (Math.min(MAX_MYTHIC_LOOT_LEVEL, lv) - 1) * 0.18;

    for (const m of z.mobs) {
      let hpMult = baseHpScale;
      let dmgMult = baseDmgScale;
      if (m.rank === 'boss' && affixes.includes('tyrannical')) {
        hpMult *= 1.30;
        dmgMult *= 1.15;
      }
      if (m.rank !== 'boss' && affixes.includes('fortified')) {
        hpMult *= 1.25;
        dmgMult *= 1.15;
      }
      m.maxHp = Math.round(m.maxHp * hpMult);
      m.hp = m.maxHp;
      m.dmg = Math.round(m.dmg * dmgMult);
      m.baseDmg = m.dmg;
      m.xp = Math.round(m.xp * rewardScale);
      m.zen = Math.round(m.zen * rewardScale);
      m.mythicLevel = lv;
    }

    const totalSec = 360 + Math.min(MAX_MYTHIC_LOOT_LEVEL, lv) * 15;
    const participants = new Set();
    if (starter?.id) participants.add(starter.id);
    for (const p of this.cb.getPlayersInZone(zoneId)) participants.add(p.id);

    this.mythicRuns[zoneId] = {
      active: true,
      zoneId,
      level: lv,
      affixes,
      remain: totalSec,
      totalSec,
      volcanicCd: 5.5,
      sanguinePools: [],
      participants,
      completed: false
    };

    const snap = this.getMythicState(zoneId);
    const affixNames = affixes.map(a => MYTHIC_AFFIXES[a]?.name || a).join(' + ');
    const deathPen = lv >= 7 ? 15 : 5;
    this.cb.broadcastAll({ t: 'mythic_event', ...snap, announce: true });
    this.cb.broadcastZone(zoneId, {
      t: 'banner',
      title: `🔑 ¡PIEDRA ANGULAR MÍTICA +${lv}!${lv > MAX_MYTHIC_LOOT_LEVEL ? ' (PRESTIGIO)' : ''}`,
      sub: `${ZONES[zoneId].name} • Afijos: ${affixNames} • Tiempo: ${Math.floor(totalSec / 60)}m ${totalSec % 60}s (-${deathPen}s/muerte)`,
      color: '#a855f7'
    });
    this.cb.broadcastAll({
      t: 'chat',
      channel: 'world',
      text: `🔑 [MÍTICA +${lv}] ${starter?.name || 'Un grupo'} activó ${ZONES[zoneId].name} Mítica +${lv} (${affixNames}, penalización -${deathPen}s por muerte).`
    });
    return { ok: true, state: snap };
  }

  initZone(zoneId) {
    const def = ZONES[zoneId];
    const mobs = [];
    for (const sp of def.spawns) {
      for (let i = 0; i < sp.count; i++) {
        mobs.push(this.createMob(zoneId, sp.tpl, sp.cx, sp.cz, sp.r, i, sp.count));
      }
    }
    this.zones[zoneId] = {
      id: zoneId,
      mobs,
      telegraphs: [],
      heroZones: [],
      capturePoints: (def.capturePoints || []).map(cp => ({ ...cp })),
      pvpScore: { alliance: 0, legion: 0 }
    };
  }

  createMob(zoneId, tplId, cx, cz, radius, idx = 0, total = 1) {
    const tpl = MOB_TEMPLATES[tplId];
    const def = ZONES[zoneId];
    const angle = total > 1 ? (idx / total) * Math.PI * 2 + (Math.random() - 0.5) * 0.5 : Math.random() * Math.PI * 2;
    const dist = total > 1 ? radius * (0.35 + Math.random() * 0.65) : Math.random() * radius;
    const rx = cx + Math.cos(angle) * dist;
    const rz = cz + Math.sin(angle) * dist;
    const safe = findNearestMuWalkable(zoneId, rx, rz, { avoidSafe: def.type === 'open' || zoneId === 'kanturu', maxRadiusTiles: 16 });
    const x = safe.x, z = safe.z;
    const scaled = scaleMobCombatStats(tpl);
    const isWorldBoss = WORLD_BOSS_IDS.has(tplId) || !!tpl.isSeasonalBoss;
    return {
      uid: 'smob_' + (++this.uidSeq),
      tplId,
      modelTpl: tpl.modelTpl || tplId,
      name: tpl.name,
      level: tpl.level,
      rank: tpl.rank,
      golden: !!tpl.golden,
      isPreyStalker: !!tpl.isPreyStalker,
      preyTier: tpl.preyTier || null,
      isSeasonalBoss: !!tpl.isSeasonalBoss,
      scalableWorldBoss: isWorldBoss,
      boxTier: tpl.boxTier || 1,
      pvp: !!tpl.pvp,
      shape: tpl.shape,
      wings: !!tpl.wings,
      scale: tpl.scale,
      bodyColor: tpl.bodyColor,
      accentColor: tpl.accentColor,
      homeX: cx, homeZ: cz, homeR: radius,
      x, z, y: terrainHeight(zoneId, x, z),
      yaw: Math.random() * Math.PI * 2,
      hp: scaled.hp, maxHp: scaled.hp, baseMaxHp: scaled.hp,
      dmg: scaled.dmg, baseDmg: scaled.dmg,
      xp: tpl.xp, zen: tpl.zen,
      speed: tpl.speed, range: tpl.range,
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
      physVulnTimer: 0,
      magicVulnTimer: 0,
      aggroTarget: null,
      threatMap: new Map(),
      contributors: new Map(),
      dead: false,
      noRespawn: false,
      respawnTimer: 0,
      walkPhase: Math.random() * 6,
      swingAnim: 0,
      hitFlash: 0
    };
  }

  getGoldenState() {
    if (!this.goldenEvent.active) return { active: false };
    return {
      active: true,
      zoneId: this.goldenEvent.zoneId,
      mobName: this.goldenEvent.mobName,
      label: this.goldenEvent.label,
      remain: Math.max(0, Math.round(this.goldenEvent.remain))
    };
  }

  triggerGoldenInvasion(preferredZoneId = null, anchorPos = null) {
    if (this.goldenEvent.active && this.goldenEvent.zoneId) {
      const zActive = this.zones[this.goldenEvent.zoneId];
      const alive = zActive?.mobs.find(m => m.uid === this.goldenEvent.mobUid && !m.dead);
      if (alive) {
        this.cb.broadcastAll({ t: 'golden_event', ...this.getGoldenState() });
        return { ok: false, active: true, event: this.getGoldenState() };
      }
    }

    let targetZoneId = preferredZoneId && this.zones[preferredZoneId] ? preferredZoneId : null;
    let spot = null;

    if (targetZoneId) {
      const matching = GOLDEN_INVASION_SPOTS.filter(s => s.zoneId === targetZoneId);
      if (matching.length) spot = matching[Math.floor(Math.random() * matching.length)];
    } else {
      const populatedSpots = GOLDEN_INVASION_SPOTS.filter(s => this.cb.getPlayersInZone(s.zoneId).length > 0);
      const pool = populatedSpots.length ? populatedSpots : GOLDEN_INVASION_SPOTS;
      spot = pool[Math.floor(Math.random() * pool.length)];
      targetZoneId = spot.zoneId;
    }

    const z = this.zones[targetZoneId];
    if (!z) return { ok: false };
    const zoneDef = ZONES[targetZoneId];
    const tplId = spot ? spot.tplId : 'golden_dragon';
    const cx = spot ? spot.x : ((anchorPos?.x ?? zoneDef.spawn.x) + 12);
    const cz = spot ? spot.z : ((anchorPos?.z ?? zoneDef.spawn.z) + 12);
    const label = spot ? spot.label : zoneDef.name;

    const mob = this.createMob(targetZoneId, tplId, cx, cz, 4, 0, 1);
    mob.noRespawn = true;
    mob.scalableWorldBoss = true;
    mob.baseWorldHp = mob.maxHp;
    mob.scaledPlayerCount = 1;
    this.updateWorldBossScaling(targetZoneId, mob);
    z.mobs.push(mob);

    this.goldenEvent = {
      active: true,
      zoneId: targetZoneId,
      mobUid: mob.uid,
      mobName: mob.name,
      label,
      remain: 210,
      nextIn: 240
    };

    const ev = this.getGoldenState();
    this.cb.broadcastAll({ t: 'golden_event', ...ev, announce: true });
    this.cb.broadcastAll({
      t: 'banner',
      title: '★ ¡INVASIÓN DE DRAGONES DORADOS!',
      sub: `${mob.name} apareció en ${label} — ¡Drop garantizado de Box of Kundun!`,
      color: '#facc15'
    });
    this.cb.broadcastAll({
      t: 'chat',
      channel: 'world',
      text: `★ [INVASIÓN DORADA] ¡${mob.name} invadió ${label}! Derrótalo para conseguir Box of Kundun +${mob.boxTier} y Joyas.`
    });
    notifyDiscord('golden_invasion', {
      title: '🐉 ¡Invasión de Dragones Dorados!',
      description: `**${mob.name}** invadió **${label}** — drop garantizado de **Box of Kundun +${mob.boxTier}**.`,
      color: 'gold'
    });
    return { ok: true, mob, event: ev };
  }

  serializePlayer(p) {
    return {
      id: p.id,
      name: p.name,
      guildTag: p.guildTag || '',
      heroTitle: p.heroTitle || '',
      classId: p.classId,
      factionId: p.factionId,
      partyId: p.partyId || null,
      level: p.level,
      masterLevel: p.masterLevel || 0,
      hp: Math.round(p.hp), maxHp: Math.round(p.maxHp),
      sd: Math.round(p.sd || 0), maxSd: Math.round(p.maxSd || 100),
      x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), yaw: +p.yaw.toFixed(2),
      isMoving: p.isMoving,
      sprinting: !!p.sprinting,
      attackAnim: +Number(p.attackAnim || 0).toFixed(2),
      attackStyle: p.attackStyle || 'slash',
      wingsTier: p.wingsTier || 0,
      wingColor: p.wingColor || null,
      vis: p.vis || null
    };
  }

  serializeMob(m) {
    if (m.dead) return { uid: m.uid, tplId: m.tplId, dead: true };
    return {
      uid: m.uid,
      tplId: m.tplId,
      modelTpl: m.modelTpl || m.tplId,
      ...(m.isSeasonalBoss || m.isPreyStalker ? { name: m.name, isSeasonalBoss: !!m.isSeasonalBoss, isPreyStalker: !!m.isPreyStalker } : {}),
      golden: !!m.golden,
      boxTier: m.boxTier || 1,
      phaseIdx: m.phaseIdx || 0,
      aggroId: m.aggroTarget || '',
      aggroName: m.aggroTarget ? (this.cb.getPlayerById(m.aggroTarget)?.name || '') : '',
      evading: !!m.evading,
      hp: Math.max(0, Math.round(m.hp)),
      maxHp: m.maxHp,
      x: +m.x.toFixed(2),
      y: +m.y.toFixed(2),
      z: +m.z.toFixed(2),
      yaw: +m.yaw.toFixed(2),
      dead: false,
      stun: m.stunTimer > 0,
      slow: m.slowTimer > 0,
      sunder: m.sunderTimer > 0,
      weak: m.weakTimer > 0,
      auras: serializeEntityAuras(m),
      hitFlash: +m.hitFlash.toFixed(2),
      swingAnim: +m.swingAnim.toFixed(2),
      casting: m.casting ? {
        name: m.casting.name,
        elapsed: +m.casting.elapsed.toFixed(2),
        duration: m.casting.duration,
        interruptible: m.casting.interruptible
      } : null
    };
  }

  inAoi(viewer, x, z, alwaysVisible = false) {
    if (!viewer || alwaysVisible) return true;
    return Math.hypot(x - viewer.x, z - viewer.z) <= AOI_RADIUS;
  }

  // Full zone snapshot (filtered by AOI for viewer) & seeds delta cache!
  getZoneSnapshot(zoneId, viewer = null) {
    const z = this.zones[zoneId];
    if (!z) return null;
    const allPlayers = this.cb.getPlayersInZone(zoneId);
    const players = [];
    const pMap = new Map();
    for (const p of allPlayers) {
      if (viewer && p.id !== viewer.id && !this.inAoi(viewer, p.x, p.z, false)) continue;
      const sp = this.serializePlayer(p);
      players.push(sp);
      if (viewer) pMap.set(sp.id, JSON.stringify(sp));
    }

    const mobs = [];
    const mMap = new Map();
    for (const m of z.mobs) {
      const always = m.rank === 'boss' || m.golden || m.isPreyStalker || m.isSeasonalBoss || m.crywolfEvent || m.dsEvent || m.ccEvent || m.itEvent || m.dgEvent || m.igEvent;
      if (viewer && !m.dead && !this.inAoi(viewer, m.x, m.z, always)) continue;
      const sm = this.serializeMob(m);
      mobs.push(sm);
      if (viewer) mMap.set(sm.uid, JSON.stringify(sm));
    }

    const telegraphs = z.telegraphs.map(tg => ({
      name: tg.name, x: +tg.x.toFixed(2), z: +tg.z.toFixed(2), radius: tg.radius,
      elapsed: +tg.elapsed.toFixed(2), duration: tg.duration, color: tg.color
    }));

    const crywolf = zoneId === 'crywolf' ? this.events.getCrywolfState() : null;
    const devilSquare = zoneId === 'devilsquare' ? this.events.getDevilSquareState() : null;
    const chaosCastle = zoneId === 'chaoscastle' ? this.events.getChaosCastleState() : null;
    const illusionTemple = zoneId === 'illusiontemple' ? this.events.getIllusionTempleState() : null;
    const doppelganger = zoneId === 'doppelganger' ? this.events.getDoppelgangerState() : null;
    const imperialGuardian = zoneId === 'imperialguardian' ? this.events.getImperialGuardianState() : null;
    const mythicRun = MYTHIC_ZONES.has(zoneId) ? this.getMythicState(zoneId) : null;
    const siege = zoneId === 'loren_pvp' ? this.events.getSiegeState() : null;

    const snap = {
      t: 'zone_snap',
      zoneId,
      players,
      mobs,
      telegraphs,
      capturePoints: z.capturePoints,
      pvpScore: z.pvpScore,
      ...(crywolf ? { crywolf } : {}),
      ...(devilSquare ? { devilSquare } : {}),
      ...(chaosCastle ? { chaosCastle } : {}),
      ...(illusionTemple ? { illusionTemple } : {}),
      ...(doppelganger ? { doppelganger } : {}),
      ...(imperialGuardian ? { imperialGuardian } : {}),
      ...(mythicRun ? { mythicRun } : {}),
      ...(siege ? { siege } : {})
    };

    if (viewer) {
      viewer._deltaCache = {
        zoneId,
        players: pMap,
        mobs: mMap,
        teleSig: JSON.stringify(telegraphs),
        pvpSig: JSON.stringify({ c: z.capturePoints, s: z.pvpScore, siege }),
        crySig: crywolf ? JSON.stringify({ a: crywolf.active, w: crywolf.wave, r: crywolf.remain, al: crywolf.altars, bl: crywolf.blessingActive }) : '',
        evSig: JSON.stringify({
          ds: devilSquare ? [devilSquare.active, devilSquare.wave, devilSquare.score, devilSquare.remain] : null,
          cc: chaosCastle ? [chaosCastle.active, chaosCastle.phase, chaosCastle.safeRadius, chaosCastle.remain] : null,
          it: illusionTemple ? [illusionTemple.active, illusionTemple.phase, illusionTemple.relicsSecured, illusionTemple.score, illusionTemple.remain] : null,
          dg: doppelganger ? [doppelganger.active, doppelganger.wave, doppelganger.score, doppelganger.remain, doppelganger.aliveMobs] : null,
          ig: imperialGuardian ? [imperialGuardian.active, imperialGuardian.stage, imperialGuardian.score, imperialGuardian.remain, imperialGuardian.aliveMobs] : null,
          my: mythicRun ? [mythicRun.active, mythicRun.level, mythicRun.remain] : null
        })
      };
    }
    return snap;
  }

  // Bandwidth-optimized Area-of-Interest Delta Snapshot (only sends changed entities!)
  getZoneDeltaForViewer(zoneId, viewer) {
    const z = this.zones[zoneId];
    if (!z) return null;
    if (!viewer._deltaCache || viewer._deltaCache.zoneId !== zoneId) {
      return this.getZoneSnapshot(zoneId, viewer);
    }

    const cache = viewer._deltaCache;
    const allPlayers = this.cb.getPlayersInZone(zoneId);
    const nextPlayers = new Map();
    const playersUpsert = [];
    for (const p of allPlayers) {
      if (p.id !== viewer.id && !this.inAoi(viewer, p.x, p.z, false)) continue;
      const sp = this.serializePlayer(p);
      const sig = JSON.stringify(sp);
      nextPlayers.set(sp.id, sig);
      if (cache.players.get(sp.id) !== sig) playersUpsert.push(sp);
    }
    const playersRemove = [];
    for (const oldId of cache.players.keys()) {
      if (!nextPlayers.has(oldId)) playersRemove.push(oldId);
    }

    const nextMobs = new Map();
    const mobsUpsert = [];
    for (const m of z.mobs) {
      const always = m.rank === 'boss' || m.golden || m.isPreyStalker || m.isSeasonalBoss || m.crywolfEvent || m.dsEvent || m.ccEvent || m.itEvent || m.dgEvent || m.igEvent;
      if (!m.dead && !this.inAoi(viewer, m.x, m.z, always)) continue;
      const sm = this.serializeMob(m);
      const sig = JSON.stringify(sm);
      nextMobs.set(sm.uid, sig);
      if (cache.mobs.get(sm.uid) !== sig) mobsUpsert.push(sm);
    }
    const mobsRemove = [];
    for (const oldUid of cache.mobs.keys()) {
      if (!nextMobs.has(oldUid)) mobsRemove.push(oldUid);
    }

    const telegraphs = z.telegraphs.map(tg => ({
      name: tg.name, x: +tg.x.toFixed(2), z: +tg.z.toFixed(2), radius: tg.radius,
      elapsed: +tg.elapsed.toFixed(2), duration: tg.duration, color: tg.color
    }));
    const crywolf = zoneId === 'crywolf' ? this.events.getCrywolfState() : null;
    const devilSquare = zoneId === 'devilsquare' ? this.events.getDevilSquareState() : null;
    const chaosCastle = zoneId === 'chaoscastle' ? this.events.getChaosCastleState() : null;
    const illusionTemple = zoneId === 'illusiontemple' ? this.events.getIllusionTempleState() : null;
    const doppelganger = zoneId === 'doppelganger' ? this.events.getDoppelgangerState() : null;
    const imperialGuardian = zoneId === 'imperialguardian' ? this.events.getImperialGuardianState() : null;
    const mythicRun = MYTHIC_ZONES.has(zoneId) ? this.getMythicState(zoneId) : null;
    const siege = zoneId === 'loren_pvp' ? this.events.getSiegeState() : null;

    const teleSig = JSON.stringify(telegraphs);
    const pvpSig = JSON.stringify({ c: z.capturePoints, s: z.pvpScore, siege });
    const crySig = crywolf ? JSON.stringify({ a: crywolf.active, w: crywolf.wave, r: crywolf.remain, al: crywolf.altars, bl: crywolf.blessingActive }) : '';
    const evSig = JSON.stringify({
      ds: devilSquare ? [devilSquare.active, devilSquare.wave, devilSquare.score, devilSquare.remain] : null,
      cc: chaosCastle ? [chaosCastle.active, chaosCastle.phase, chaosCastle.safeRadius, chaosCastle.remain] : null,
      it: illusionTemple ? [illusionTemple.active, illusionTemple.phase, illusionTemple.relicsSecured, illusionTemple.score, illusionTemple.remain] : null,
      dg: doppelganger ? [doppelganger.active, doppelganger.wave, doppelganger.score, doppelganger.remain, doppelganger.aliveMobs] : null,
      ig: imperialGuardian ? [imperialGuardian.active, imperialGuardian.stage, imperialGuardian.score, imperialGuardian.remain, imperialGuardian.aliveMobs] : null,
      my: mythicRun ? [mythicRun.active, mythicRun.level, mythicRun.remain] : null
    });

    const teleChanged = teleSig !== cache.teleSig;
    const pvpChanged = pvpSig !== cache.pvpSig;
    const cryChanged = crySig !== (cache.crySig || '');
    const evChanged = evSig !== (cache.evSig || '');

    cache.players = nextPlayers;
    cache.mobs = nextMobs;
    cache.teleSig = teleSig;
    cache.pvpSig = pvpSig;
    cache.crySig = crySig;
    cache.evSig = evSig;

    if (!playersUpsert.length && !playersRemove.length && !mobsUpsert.length && !mobsRemove.length && !teleChanged && !pvpChanged && !cryChanged && !evChanged) {
      return null; // Nothing changed -> send 0 bytes!
    }

    const delta = { t: 'zone_delta', zoneId };
    if (playersUpsert.length) delta.playersUpsert = playersUpsert;
    if (playersRemove.length) delta.playersRemove = playersRemove;
    if (mobsUpsert.length) delta.mobsUpsert = mobsUpsert;
    if (mobsRemove.length) delta.mobsRemove = mobsRemove;
    if (teleChanged) delta.telegraphs = telegraphs;
    if (pvpChanged) {
      delta.capturePoints = z.capturePoints;
      delta.pvpScore = z.pvpScore;
      if (siege) delta.siege = siege;
    }
    if (cryChanged && crywolf) delta.crywolf = crywolf;
    if (evChanged) {
      if (devilSquare) delta.devilSquare = devilSquare;
      if (chaosCastle) delta.chaosCastle = chaosCastle;
      if (illusionTemple) delta.illusionTemple = illusionTemple;
      if (doppelganger) delta.doppelganger = doppelganger;
      if (imperialGuardian) delta.imperialGuardian = imperialGuardian;
      if (mythicRun) delta.mythicRun = mythicRun;
    }
    return delta;
  }

  getAttackerStats(player) {
    const base = player.authChar
      ? computeHeroStats(player.authChar)
      : computeHeroStats({
          classId: player.classId,
          level: player.level,
          masterLevel: player.masterLevel || 0
        });
    const now = Date.now();
    let dmgMult = 1.0;
    let armorMult = 1.0;
    let critAdd = 0;
    if (player.phantomBuffUntil && now < player.phantomBuffUntil) {
      dmgMult *= 1.14;
      armorMult *= 1.18;
    }
    if (player.phoenixBuffUntil && now < player.phoenixBuffUntil) {
      dmgMult *= 1.18;
    }
    if (player.weaponOilUntil && now < player.weaponOilUntil) {
      dmgMult *= 1.12;
      critAdd += 6;
    }
    if (dmgMult !== 1.0 || armorMult !== 1.0 || critAdd > 0) {
      return {
        ...base,
        ap: Math.round(base.ap * dmgMult),
        sp: Math.round(base.sp * dmgMult),
        armor: Math.round(base.armor * armorMult),
        crit: Math.min(85, base.crit + critAdd)
      };
    }
    return base;
  }

  maybeTriggerDefensiveTrinket(player) {
    if (!player) return false;
    const stats = this.getAttackerStats(player);
    const proc = stats.trinketProc;
    if (!proc || proc.trigger !== 'low_hp') return false;
    const maxHp = Math.max(1, player.maxHp || stats.maxHp || 100);
    const curHp = Number.isFinite(player.hp) ? player.hp : maxHp;
    if (curHp / maxHp > (proc.threshold || 0.38)) return false;
    const now = Date.now();
    const cdMs = (proc.cd || 26) * 1000;
    if (player.trinketDefProcAt && (now - player.trinketDefProcAt) < cdMs) return false;
    player.trinketDefProcAt = now;
    const sdPct = proc.sdRestorePct || 0.45;
    const maxSd = Math.max(80, player.maxSd || stats.maxSd || 100);
    player.sd = Math.min(maxSd, (player.sd || 0) + Math.round(maxSd * sdPct));
    this.cb.sendToPlayer(player.id, {
      t: 'trinket_proc',
      label: proc.label || 'Barrera Abisal',
      color: proc.color || '#22d3ee',
      sdRestorePct: sdPct
    });
    this.cb.broadcastZone(player.zoneId, {
      t: 'vfx', kind: 'ring', x: player.x, y: player.y, z: player.z,
      color: proc.color || '#22d3ee', radius: 3.6, life: 0.6
    });
    return true;
  }

  /**
   * Authoritative Server PvE Damage Application (Server owns player HP, MP & SD!).
   * Applies armor mitigation, defensive buffs, 45% PvE SD absorption, Battle Rez pact (55% HP/SD), and PvE death/respawn.
   */
  applyMobDamageToPlayer(target, rawDmg, sourceName, extra = {}) {
    if (!target || rawDmg <= 0) return null;
    const now = Date.now();
    const stats = this.getAttackerStats(target);
    const maxHp = Math.max(100, target.maxHp || stats.maxHp || 200);
    const maxSd = Math.max(60, target.maxSd || stats.maxSd || 100);
    target.maxHp = maxHp;
    target.maxSd = maxSd;
    if (!Number.isFinite(target.hp)) target.hp = maxHp;
    if (!Number.isFinite(target.sd)) target.sd = maxSd;

    // AGI / Dodge check
    const dodgePct = Math.min(42, stats.dodge || 0);
    if (!extra.noDodge && Math.random() * 100 < dodgePct) {
      this.cb.sendToPlayer(target.id, {
        t: 'mob_hit',
        dmg: 0,
        dodged: true,
        newHp: Math.round(target.hp),
        newSd: Math.round(target.sd),
        source: sourceName
      });
      return { dmg: 0, dodged: true };
    }

    const lv = Math.max(1, target.level || 1);
    const armorMit = stats.armor / (stats.armor + 160 + lv * 12);
    let dmgMult = (1 - armorMit) * (1 - Math.min(0.68, stats.dmgRed || 0));
    if (stats.mechanics?.apex?.kind === 'imperial_ward') {
      dmgMult *= (stats.mechanics.apex.dmgTakenMult || 0.92);
    }
    const abyssRun = this.abyssRuns.get(target.id);
    if (abyssRun?.active && abyssRun.role === 'tank') {
      dmgMult *= (COMPANION_ROLES.tank.dmgTakenMult || 0.65);
    }
    if (target.bannerMitUntil && now < target.bannerMitUntil) dmgMult *= 0.85;
    if (target.battleRezUntil && now < target.battleRezUntil) dmgMult *= 0.92;
    const finalDmg = Math.max(2, Math.round(rawDmg * dmgMult));

    // MU Online 45% PvE Shield Defense (SD) absorption
    let hpDmg = finalDmg;
    if (target.sd > 0) {
      const sdAbsorb = Math.min(target.sd, Math.round(finalDmg * 0.45));
      if (sdAbsorb > 0) {
        target.sd = Math.max(0, target.sd - sdAbsorb);
        hpDmg = Math.max(1, finalDmg - sdAbsorb);
      }
    }

    target.hp = Math.max(0, target.hp - hpDmg);
    target.lastCombatAt = now;
    this.maybeTriggerDefensiveTrinket(target);

    // Damage Reflection is resolved here, on the server (clients can no longer send reflect hits).
    if (extra.mobUid && target.reflectUntil && now < target.reflectUntil && target.hp > 0
        && (!target._lastReflectAt || now - target._lastReflectAt >= 400)) {
      target._lastReflectAt = now;
      this.handleMobDamage(target, { mobUid: extra.mobUid, skillIdx: 0, isReflect: true }, Math.random, { serverReflect: true });
    }

    let died = false;
    let battleRezTriggered = false;
    let respawnPos = null;
    let mythicPenaltySec = 0;
    if (target.hp <= 0) {
      if (target.battleRezUntil && now < target.battleRezUntil) {
        target.battleRezUntil = 0;
        target.hp = Math.max(1, Math.round(maxHp * 0.55));
        target.sd = Math.max(1, Math.round(maxSd * 0.55));
        battleRezTriggered = true;
        this.cb.broadcastZone(target.zoneId, {
          t: 'vfx', kind: 'pillar', x: target.x, y: target.y, z: target.z,
          color: '#4ade80', radius: 3.4, life: 1.0
        });
      } else {
        died = true;
        target.killStreak = 0;
        target.hp = maxHp;
        target.mp = Math.max(50, target.maxMp || stats.maxMp || 100);
        target.sd = maxSd;
        if (target.auras) target.auras.clear();
        const sp = ZONES[target.zoneId]?.spawn || { x: 0, z: 0 };
        target.x = sp.x;
        target.z = sp.z;
        target.y = terrainHeight(target.zoneId, sp.x, sp.z);
        target.allowTeleportUntil = now + 4500;
        target.serverTeleportTarget = { x: sp.x, z: sp.z, zoneId: target.zoneId };
        respawnPos = { x: target.x, y: target.y, z: target.z };
        const z = this.zones[target.zoneId];
        if (z) {
          for (const mm of z.mobs) {
            mm.threatMap?.delete(target.id);
            if (mm.aggroTarget === target.id) mm.aggroTarget = null;
          }
        }
        // Mythic+ Progressive Death Timer Penalty (-5s for +2..+6, -15s for +7..+20)
        const mRun = this.mythicRuns[target.zoneId];
        if (mRun && mRun.active && !mRun.completed) {
          mythicPenaltySec = mRun.level >= 7 ? 15 : 5;
          mRun.remain = Math.max(0, mRun.remain - mythicPenaltySec);
          this.cb.broadcastZone(target.zoneId, {
            t: 'mythic_event',
            ...this.getMythicState(target.zoneId)
          });
          this.cb.broadcastZone(target.zoneId, {
            t: 'chat',
            channel: 'combat',
            text: `☠ [Mítica +${mRun.level}] ${target.name} cayó en combate (-${mythicPenaltySec}s al temporizador).`
          });
        }
      }
    }

    this.cb.sendToPlayer(target.id, {
      t: 'mob_hit',
      dmg: finalDmg,
      hpDmg,
      newHp: Math.round(target.hp),
      newSd: Math.round(target.sd),
      died,
      battleRezTriggered,
      ...(mythicPenaltySec ? { mythicPenaltySec } : {}),
      ...(respawnPos ? { respawnPos } : {}),
      source: sourceName,
      ...(extra.mobUid ? { mobUid: extra.mobUid } : {}),
      ...(extra.shake ? { shake: extra.shake } : {})
    });
    return { dmg: finalDmg, died, battleRezTriggered, mythicPenaltySec };
  }

  /**
   * Server-owned passive HP/MP/SD regeneration & player HoT/DoT aura ticks (runs at 1 Hz).
   */
  stepPlayersVitals(dt) {
    this._playerRegenAccum += dt;
    if (this._playerRegenAccum < 1.0) return;
    const stepSec = this._playerRegenAccum;
    this._playerRegenAccum = 0;
    const now = Date.now();

    for (const zId of Object.keys(this.zones)) {
      const players = this.cb.getPlayersInZone(zId);
      for (const p of players) {
        const stats = this.getAttackerStats(p);
        p.maxHp = Math.max(100, stats.maxHp || p.maxHp || 200);
        p.maxMp = Math.max(40, stats.maxMp || p.maxMp || 100);
        p.maxSd = Math.max(60, stats.maxSd || p.maxSd || 100);
        if (!Number.isFinite(p.hp)) p.hp = p.maxHp;
        if (!Number.isFinite(p.mp)) p.mp = p.maxMp;
        if (!Number.isFinite(p.sd)) p.sd = p.maxSd;

        const prevHp = Math.round(p.hp);
        const prevMp = Math.round(p.mp);
        const prevSd = Math.round(p.sd);

        // Tick player HoTs / DoTs (e.g. Renovación de Noria)
        tickEntityAuras(p, stepSec, ({ kind, amount }) => {
          if (kind === 'hot') {
            p.hp = Math.min(p.maxHp, p.hp + amount);
          } else if (kind === 'dot') {
            p.hp = Math.max(1, p.hp - amount);
          }
        });

        const inSafe = isMuSafeZone(zId, p.x, p.z);
        const outOfCombat = inSafe || !p.lastCombatAt || (now - p.lastCombatAt) > 6000;
        const hpRate = inSafe ? 0.08 : outOfCombat ? 0.035 : 0.008;
        const mpRate = inSafe ? 0.10 : outOfCombat ? 0.055 : 0.025;
        const sdRate = inSafe ? 0.12 : outOfCombat ? 0.05 : 0.01;

        if (p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * hpRate * stepSec);
        if (p.mp < p.maxMp) p.mp = Math.min(p.maxMp, p.mp + p.maxMp * mpRate * stepSec);
        if (p.sd < p.maxSd) p.sd = Math.min(p.maxSd, p.sd + p.maxSd * sdRate * stepSec);

        if (Math.round(p.hp) !== prevHp || Math.round(p.mp) !== prevMp || Math.round(p.sd) !== prevSd) {
          this.cb.sendToPlayer(p.id, {
            t: 'vitals_sync',
            hp: Math.round(p.hp),
            maxHp: Math.round(p.maxHp),
            mp: Math.round(p.mp),
            maxMp: Math.round(p.maxMp),
            sd: Math.round(p.sd),
            maxSd: Math.round(p.maxSd)
          });
        }
      }
    }
  }

  checkSkillCooldown(player, skillIdx, isCombo, isReflect, castSeq, targetId = null) {
    // isReflect only reaches here from the server-side reflect path (client reflect hits are dropped earlier).
    if (isReflect) return true;
    const now = Date.now();
    player.skillLastCast = player.skillLastCast || {};
    const key = isCombo ? 'combo' : `s_${skillIdx}`;
    const last = player.skillLastCast[key];

    const cls = CLASS_DATA[player.classId] || CLASS_DATA.dk;
    const sk = cls.skills[skillIdx] || cls.skills[0];

    // Extra targets of the SAME cast (AoE / combo): same castSeq, within 1.5s, each target once,
    // and never more targets than the skill can legitimately hit.
    if (last && castSeq && last.seq === castSeq && (now - last.at) < 1500) {
      const maxTargets = isCombo ? 6 : (sk?.aoe ? 10 : 1);
      last.targets = last.targets || new Set();
      if (!targetId || last.targets.has(targetId) || last.targets.size >= maxTargets) return false;
      last.targets.add(targetId);
      return true;
    }

    // Authoritative Global Cooldown (GCD) across distinct active skills (exempts basic attack 0, combos, reflect & emergency interrupts)
    if (!isCombo && skillIdx > 0 && !sk?.interrupt && player.lastGcdAt && (now - player.lastGcdAt) < MIN_SERVER_GCD_MS) {
      return false;
    }

    // Minimum legitimate cooldown accounting for max 45% CDR + proc + latency tolerance
    const minCdMs = isCombo ? 1400 : Math.max(380, Math.round((sk?.cd || 1.2) * 420));
    if (last && (now - last.at) < minCdMs) {
      return false;
    }
    player.skillLastCast[key] = { at: now, seq: castSeq || 0, targets: new Set(targetId ? [targetId] : []) };
    if (!isCombo && skillIdx > 0 && !sk?.interrupt) {
      player.lastGcdAt = now;
    }
    return true;
  }

  recordComboSkillStep(player, skillIdx, now = Date.now()) {
    const cls = CLASS_DATA[player.classId] || CLASS_DATA.dk;
    const seq = cls.combo?.seq;
    if (!Array.isArray(seq) || seq.length < 2) return;
    const st = player.comboState || (player.comboState = { step: 0, expiresAt: 0, readyUntil: 0, activeCastSeq: 0 });
    if (st.expiresAt && now > st.expiresAt) st.step = 0;
    if (skillIdx === seq[st.step]) {
      st.step++;
      st.expiresAt = now + 7000;
      if (st.step >= seq.length) {
        st.step = 0;
        st.expiresAt = 0;
        st.readyUntil = now + 2500;
      }
    } else if (skillIdx === seq[0]) {
      st.step = 1;
      st.expiresAt = now + 7000;
    }
  }

  validateComboDetonation(player, castSeq, sameCastExtraTarget, now = Date.now()) {
    const cls = CLASS_DATA[player.classId] || CLASS_DATA.dk;
    const seq = cls.combo?.seq;
    if (!Array.isArray(seq) || seq.length < 2) return { ok: false, reason: 'no_combo' };
    const st = player.comboState;
    if (sameCastExtraTarget && st && castSeq && st.activeCastSeq === castSeq) {
      return { ok: true, mpCost: 0 };
    }
    if (!st || !st.readyUntil || now > st.readyUntil) {
      return { ok: false, reason: 'combo_unearned' };
    }
    const finisherSkill = cls.skills[seq[seq.length - 1]] || cls.skills[0];
    const mpCost = Math.max(6, Math.round((finisherSkill?.mp || 16) * 0.35));
    if (Number.isFinite(player.mp) && player.mp < mpCost) {
      return { ok: false, reason: 'mp' };
    }
    return { ok: true, mpCost };
  }

  consumeComboDetonation(player, castSeq, mpCost) {
    if (player.comboState) {
      player.comboState.readyUntil = 0;
      player.comboState.activeCastSeq = castSeq || 0;
    }
    if (mpCost > 0 && Number.isFinite(player.mp)) {
      player.mp = Math.max(0, player.mp - mpCost);
    }
  }

  // Authoritative Server-Calculated Damage against Shared World Mob or Raid Boss!
  handleMobDamage(player, msg, rng = Math.random, { serverReflect = false } = {}) {
    if (msg.isReflect && !serverReflect) return { ok: false, reason: 'client_reflect' };
    const z = this.zones[player.zoneId];
    if (!z) return { ok: false, reason: 'zone' };
    const mob = z.mobs.find(m => m.uid === msg.mobUid);
    if (!mob || mob.dead) return { ok: false, reason: 'dead' };
    if (mob.evading) {
      this.cb.sendToPlayer(player.id, {
        t: 'float_text',
        x: mob.x, y: mob.y + mob.scale * 0.8, z: mob.z,
        text: '¡EVADE!',
        color: '#38bdf8',
        big: true
      });
      return { ok: false, reason: 'evading' };
    }

    const rawSkillIdx = Number.isInteger(msg.skillIdx) ? msg.skillIdx : 0;
    const skillIdx = Math.max(0, Math.min(5, rawSkillIdx));
    const isCombo = !!msg.isCombo;
    const isReflect = !!msg.isReflect;
    const cls = CLASS_DATA[player.classId] || CLASS_DATA.dk;
    const sk = cls.skills[skillIdx];

    // Reject non-damaging skill slots (buffs/heals/blinks) as extra attack channels!
    if (!isReflect && !isCombo && (!sk || !(Number(sk.dmgMult) > 0))) {
      this.cb.onAntiCheat?.(player, 'non_dmg_skill', `skill=${rawSkillIdx}`);
      return { ok: false, reason: 'non_damage_skill' };
    }

    // 0. Crowd control applies in PvE too (it was only enforced in PvP)
    if (!isReflect) {
      const ccMods = getEntityAuraModifiers(player);
      if (ccMods.stunned) return { ok: false, reason: 'stunned' };
      if (ccMods.silenced && skillIdx > 0) return { ok: false, reason: 'silenced' };
    }

    // 1. Authoritative Range Check
    const maxReach = getMaxSkillReach(player.classId, skillIdx, isCombo, isReflect) + (mob.scale || 1) * 1.4;
    const dist = Math.hypot(mob.x - player.x, mob.z - player.z);
    if (dist > maxReach) {
      this.cb.onAntiCheat?.(player, 'range_mob', `dist=${dist.toFixed(1)} max=${maxReach.toFixed(1)}`);
      return { ok: false, reason: 'range' };
    }

    // 2. Authoritative Combo Sequence + Cooldown Check
    const now = Date.now();
    const sameCastExtraTarget = !!(msg.castSeq && player.skillLastCast?.[isCombo ? 'combo' : `s_${skillIdx}`]?.seq === msg.castSeq);
    let comboCheck = null;
    if (isCombo && !isReflect) {
      comboCheck = this.validateComboDetonation(player, msg.castSeq || 0, sameCastExtraTarget, now);
      if (!comboCheck.ok) {
        if (comboCheck.reason === 'combo_unearned') {
          this.cb.onAntiCheat?.(player, 'fake_combo', `skill=${skillIdx}`);
        }
        return { ok: false, reason: comboCheck.reason };
      }
    }
    if (!this.checkSkillCooldown(player, skillIdx, isCombo, isReflect, msg.castSeq, mob.uid)) {
      this.cb.onAntiCheat?.(player, 'cd_mob', `skill=${skillIdx}`);
      return { ok: false, reason: 'cooldown' };
    }

    // 3. Authoritative Server Damage Calculation (client dmg is completely ignored!)
    player.lastCombatAt = now;
    const wasIdle = !mob.aggroTarget && mob.threatMap.size === 0;
    const attackerStats = this.getAttackerStats(player);
    const hit = computeServerHit({
      attackerStats,
      skillIdx,
      isCombo,
      isReflect,
      targetSundered: mob.sunderTimer > 0,
      isPvp: false,
      targetIsBoss: mob.rank === 'boss',
      targetHpRatio: mob.maxHp > 0 ? mob.hp / mob.maxHp : 1,
      attackerHpRatio: (player.maxHp || attackerStats.maxHp || 1) > 0 ? (player.hp || 0) / (player.maxHp || attackerStats.maxHp || 1) : 1,
      rng
    });
    if (!isReflect && !isCombo && hit.dmg <= 0) {
      return { ok: false, reason: 'non_damage_skill' };
    }
    // Deduct server MP cost once per cast; a cast without enough MP is rejected
    if (isCombo && !isReflect && !sameCastExtraTarget && comboCheck) {
      this.consumeComboDetonation(player, msg.castSeq || 0, comboCheck.mpCost);
    } else if (!isReflect && !isCombo && !sameCastExtraTarget && hit.skill?.mp > 0 && Number.isFinite(player.mp)) {
      const mpCost = hit.skill.mp * 0.5;
      if (player.mp < mpCost) {
        if (player.skillLastCast) delete player.skillLastCast[`s_${skillIdx}`];
        return { ok: false, reason: 'mp' };
      }
      player.mp = Math.max(0, player.mp - mpCost);
    }
    // Advance server-authoritative combo sequence on valid non-combo casts
    if (!isReflect && !isCombo && !sameCastExtraTarget) {
      this.recordComboSkillStep(player, skillIdx, now);
    }

    // Authentic MU S6 Crywolf Realm Benefit: -15% effective HP on open-world monsters (+18% damage vs open-world mobs)
    const crywolfOpenBonus = this.events.isCrywolfBlessingActive() && ZONES[player.zoneId]?.type === 'open';
    let raidMult = crywolfOpenBonus ? 1.18 : 1.0;
    // Punto 9: Per-player Legacy Return level sync (veterans fighting in the weekly featured classic zone don't one-shot low-lv mobs)
    const legacyEv = getActiveLegacyReturnEvent(now);
    if (!mob.abyssOwnerId && legacyEv?.zoneId === player.zoneId && (attackerStats.level || 1) > (mob.level || 1) + 6) {
      const lvGap = (attackerStats.level || 1) - (mob.level || 1);
      raidMult *= Math.max(0.28, 1 / (1 + lvGap * 0.045));
    }
    if (mob.physVulnTimer > 0 && attackerStats.ap >= attackerStats.sp) raidMult *= 1.08;
    if (mob.magicVulnTimer > 0 && attackerStats.sp >= attackerStats.ap) raidMult *= 1.08;
    if (player.bloodlustUntil && now < player.bloodlustUntil) raidMult *= 1.15;

    // Real Mechanical Heroic Path & Apex Capstone Modifiers (Server-Authoritative!)
    const heroMech = attackerStats.mechanics?.heroic || null;
    const apexMech = attackerStats.mechanics?.apex || null;
    let extraTag = hit.tag;
    let floatColor = hit.color;
    let isBig = hit.big;
    const mechanicProcs = [];

    if (!isReflect && heroMech?.kind === 'execute_burst' && mob.maxHp > 0 && (mob.hp / mob.maxHp) <= (heroMech.hpThreshold || 0.30)) {
      raidMult *= (1 + (heroMech.dmgMult || 0.22));
      extraTag = `${extraTag} ¡EJECUCIÓN!`;
      floatColor = '#f43f5e';
      isBig = true;
      mechanicProcs.push('execute_burst');
    }
    if (!isReflect && apexMech) {
      if (apexMech.kind === 'combo_burst_sd' && isCombo) {
        raidMult *= (1 + (apexMech.comboDmgMult || 0.22));
        mechanicProcs.push('apex_combo_burst');
      } else if (apexMech.dmgBonus > 0) {
        raidMult *= (1 + apexMech.dmgBonus);
      }
    }

    const dmg = Math.max(5, Math.round(hit.dmg * raidMult));

    this.recordPlayerDamage(player, dmg, now);
    mob.hp -= dmg;
    mob.hitFlash = 0.22;
    notifyEntityDamagedAuras(mob, dmg);
    mob.contributors.set(player.id, (mob.contributors.get(player.id) || 0) + dmg);
    if (mob.scalableWorldBoss && !mob.dead && mob.hp > 0) {
      this.updateWorldBossScaling(player.zoneId, mob);
    }
    if (!mob.helperContributors) mob.helperContributors = new Map();
    mob.helperContributors.set(player.id, !!msg.helperActive);
    if (mob.crywolfEvent) this.events.registerCrywolfParticipant(player.id);
    if (mob.dsEvent && this.events.devilSquare.active) this.events.devilSquare.participants.add(player.id);
    if (mob.ccEvent && this.events.chaosCastle.active) this.events.chaosCastle.participants.add(player.id);
    if (mob.itEvent && this.events.illusionTemple.active) this.events.illusionTemple.participants.add(player.id);
    if (mob.dgEvent && this.events.doppelganger.active) this.events.doppelganger.participants.add(player.id);
    if (mob.igEvent && this.events.imperialGuardian.active) this.events.imperialGuardian.participants.add(player.id);
    if (this.mythicRuns[player.zoneId]?.active) this.mythicRuns[player.zoneId].participants.add(player.id);

    // Post-hit Apex / Heroic Path sustain & ground-zone mechanics (once per cast!)
    let vitalsChanged = false;
    if (!isReflect && !sameCastExtraTarget) {
      const maxHp = Math.max(100, player.maxHp || attackerStats.maxHp || 200);
      const maxSd = Math.max(80, player.maxSd || attackerStats.maxSd || 100);
      if (apexMech?.kind === 'combo_burst_sd' && isCombo) {
        const sdGain = Math.round(maxSd * (apexMech.sdRestorePct || 0.15));
        player.sd = Math.min(maxSd, (player.sd || 0) + sdGain);
        vitalsChanged = true;
        this.cb.sendToPlayer(player.id, {
          t: 'float_text', x: player.x, y: player.y + 0.9, z: player.z,
          text: `+${sdGain} SD (Ápice)`, color: '#38bdf8', big: false
        });
      }
      if (apexMech?.kind === 'hit_sd_barrier') {
        const sdGain = Math.max(4, Math.round(maxSd * (apexMech.sdRestorePct || 0.06)));
        player.sd = Math.min(maxSd, (player.sd || 0) + sdGain);
        vitalsChanged = true;
      }
      if (attackerStats.leech > 0 && dmg > 0 && (player.hp || 0) < maxHp) {
        const leechHeal = Math.max(2, Math.round(dmg * attackerStats.leech));
        player.hp = Math.min(maxHp, (player.hp || maxHp) + leechHeal);
        vitalsChanged = true;
      }
      if (apexMech?.kind === 'hybrid_leech_burst') {
        const healGain = Math.max(3, Math.round(dmg * (apexMech.hpLeechPct || 0.04)));
        player.hp = Math.min(maxHp, (player.hp || maxHp) + healGain);
        vitalsChanged = true;
      }

      // Combo Ground Zone (MG Hoja del Duelo, DK Apex R4 Grieta de Acero, RF Apex R4 Onda de Chi)
      const zoneSpec = isCombo
        ? (heroMech?.kind === 'combo_ground_zone' ? heroMech : (apexMech?.spawnZone ? apexMech : null))
        : null;
      if (zoneSpec) {
        if (!Array.isArray(z.heroZones)) z.heroZones = [];
        if (z.heroZones.length < 12) {
          const pwr = Math.max(attackerStats.ap, attackerStats.sp);
          z.heroZones.push({
            casterId: player.id,
            casterName: player.name,
            name: zoneSpec.name || 'Runa de Combate',
            x: mob.x,
            z: mob.z,
            radius: zoneSpec.radius || 6.5,
            remain: zoneSpec.duration || 4.0,
            tickCd: 0.9,
            tickDmg: Math.max(12, Math.round(pwr * (zoneSpec.dmgScale || 0.55))),
            color: zoneSpec.color || '#f43f5e'
          });
          mechanicProcs.push('combo_ground_zone');
          this.cb.broadcastZone(player.zoneId, {
            t: 'vfx', kind: 'ring', x: mob.x, y: mob.y, z: mob.z,
            color: zoneSpec.color || '#f43f5e', radius: zoneSpec.radius || 6.5, life: 1.2
          });
          this.cb.broadcastZone(player.zoneId, {
            t: 'float_text', x: mob.x, y: mob.y + mob.scale * 1.15, z: mob.z,
            text: `✦ ${zoneSpec.name || 'Runa de Combate'}`, color: zoneSpec.color || '#f43f5e', big: true
          });
        }
      }
    }

    // Social Pack Aggro ("Call for Help"): idle camp mates within 8u assist when attacked!
    if (wasIdle && mob.rank !== 'boss' && !mob.golden && !mob.crywolfEvent && !mob.dsEvent && !mob.ccEvent && !mob.itEvent && !mob.dgEvent && !mob.igEvent) {
      let alerted = 0;
      for (const ally of z.mobs) {
        if (alerted >= 2) break;
        if (ally === mob || ally.dead || ally.evading || ally.aggroTarget || ally.tplId !== mob.tplId) continue;
        if (Math.hypot(ally.x - mob.x, ally.z - mob.z) <= 8.0) {
          ally.aggroTarget = player.id;
          ally.threatMap.set(player.id, 40);
          alerted++;
        }
      }
    }

    // Real Threat Table & Tank Taunt (only if skill actually has taunt!)
    const skillDef = hit.skill;
    const allowTaunt = !!(skillDef?.taunt && msg.taunt);
    const threatMult = Math.max(0.25, Math.min(3.5, Number(skillDef?.threatMult) || (isReflect ? 0.7 : 1.0)));
    if (allowTaunt) {
      let maxThreat = 0;
      for (const tv of mob.threatMap.values()) if (tv > maxThreat) maxThreat = tv;
      mob.threatMap.set(player.id, Math.max(maxThreat * 1.15 + 60, (mob.threatMap.get(player.id) || 0) + dmg * 2.5));
      mob.aggroTarget = player.id;
      this.cb.broadcastZone(player.zoneId, {
        t: 'float_text',
        x: mob.x, y: mob.y + mob.scale * 0.9, z: mob.z,
        text: `¡PROVOCADO (${player.name})!`,
        color: '#fb923c',
        big: true
      });
    } else {
      const nextThreat = (mob.threatMap.get(player.id) || 0) + dmg * threatMult;
      mob.threatMap.set(player.id, nextThreat);
      const curTankThreat = mob.aggroTarget ? (mob.threatMap.get(mob.aggroTarget) || 0) : 0;
      if (!mob.aggroTarget || nextThreat > curTankThreat * 1.10) {
        mob.aggroTarget = player.id;
      }
    }

    // Multi-Phase Raid Boss Transitions (65% & 30% HP)
    if (mob.hp > 0 && mob.phases && mob.phaseIdx < mob.phases.length) {
      const ph = mob.phases[mob.phaseIdx];
      if (ph && mob.hp / mob.maxHp <= ph.hpPct) {
        mob.phaseIdx++;
        mob.dmg = Math.round((mob.baseDmg || mob.dmg) * (ph.dmgMult || 1.2));
        this.cb.broadcastZone(player.zoneId, { t: 'vfx', kind: 'ring', x: mob.x, y: mob.y, z: mob.z, color: '#ef4444', radius: 8.5, life: 0.75 });
        this.cb.broadcastZone(player.zoneId, {
          t: 'banner',
          title: `⚠ FASE ${mob.phaseIdx + 1}: ${mob.name.toUpperCase()}`,
          sub: ph.yell,
          color: '#ef4444'
        });
        this.cb.broadcastZone(player.zoneId, {
          t: 'chat', channel: 'combat',
          text: `⚠ [${mob.name}] ${ph.yell} (Daño x${ph.dmgMult})`
        });
      }
    }

    // Interrupt boss cast ONLY if skill legitimately interrupts (+ Failed Interrupt Feedback + Heroic interrupt_cdr!)
    if (skillDef?.interrupt && msg.interrupt) {
      if (mob.casting) {
        const spellName = mob.casting.name;
        mob.casting = null;
        z.telegraphs = z.telegraphs.filter(t => t.mobUid !== mob.uid);
        this.cb.onInterruptCredit?.(player);
        this.events.creditSiegeMerit(player, 'interrupt', 1);
        this.cb.broadcastZone(player.zoneId, {
          t: 'combat_event',
          kind: 'interrupt',
          actorName: player.name,
          mobUid: mob.uid,
          mobName: mob.name,
          spellName,
          x: mob.x, y: mob.y, z: mob.z
        });
        if (heroMech?.kind === 'interrupt_cdr') {
          const cdrSec = heroMech.cdrSec || 3;
          const cdrMs = cdrSec * 1000;
          if (player.skillLastCast) {
            for (const rec of Object.values(player.skillLastCast)) {
              if (rec && Number.isFinite(rec.at)) rec.at -= cdrMs;
            }
          }
          const ruptureDmg = Math.max(10, Math.round(dmg * (heroMech.bonusDmgMult || 0.25)));
          mob.hp -= ruptureDmg;
          mob.contributors.set(player.id, (mob.contributors.get(player.id) || 0) + ruptureDmg);
          this.recordPlayerDamage(player, ruptureDmg, now);
          mechanicProcs.push('interrupt_cdr');
          this.cb.sendToPlayer(player.id, { t: 'cd_reduce', sec: cdrSec, label: attackerStats.mechanics?.heroicName || 'Ruptura' });
          this.cb.broadcastZone(player.zoneId, {
            t: 'float_text', x: mob.x, y: mob.y + mob.scale * 1.25, z: mob.z,
            text: `⚡ +${ruptureDmg} RUPTURA (-${cdrSec}s CD)`, color: '#fde047', big: true
          });
        }
      } else {
        this.cb.sendToPlayer(player.id, {
          t: 'combat_event',
          kind: 'interrupt_miss',
          actorName: player.name,
          mobUid: mob.uid,
          mobName: mob.name,
          x: mob.x, y: mob.y, z: mob.z
        });
      }
    }
    if (skillDef?.stun) mob.stunTimer = Math.max(mob.stunTimer, mob.rank === 'boss' ? skillDef.stun * 0.6 : skillDef.stun);
    if (skillDef?.slow) mob.slowTimer = Math.max(mob.slowTimer, skillDef.slow);
    if (skillDef?.debuff === 'sunder') mob.sunderTimer = 8;
    if (skillDef?.debuff === 'weakness') mob.weakTimer = 8;
    if (skillDef?.raidDebuff === 'phys_vuln') mob.physVulnTimer = Math.max(mob.physVulnTimer || 0, 12);
    if (skillDef?.raidDebuff === 'magic_vuln') mob.magicVulnTimer = Math.max(mob.magicVulnTimer || 0, 12);
    if (skillDef?.raidDebuff === 'weak_blows') mob.weakTimer = Math.max(mob.weakTimer || 0, 10);

    // Data-Driven Skill Aura Proc (DoT, Root, Snare, Silence)
    const auraProc = skillDef?.id ? SKILL_AURA_PROCS[skillDef.id] : null;
    if (auraProc?.targetAura && mob.hp > 0) {
      const auraRes = applyAuraToEntity(mob, auraProc.targetAura, {
        casterId: player.id,
        casterName: player.name,
        ap: attackerStats.ap,
        sp: attackerStats.sp,
        isPvp: false,
        isBoss: mob.rank === 'boss',
        nowMs: now
      });
      if (auraRes.applied) {
        this.hooks.emit('auraApplied', { target: mob, aura: auraRes.aura, caster: player });
      }
    }

    // Heroic Path Talent Aura Proc (Chispa de Kundun, Descarga Rúnica, Sifón Abisal)
    if (!isReflect && heroMech?.kind === 'talent_aura_proc' && heroMech.auraId && mob.hp > 0 && rng() < (heroMech.chance || 0.45)) {
      const extraAura = applyAuraToEntity(mob, heroMech.auraId, {
        casterId: player.id,
        casterName: player.name,
        ap: attackerStats.ap,
        sp: attackerStats.sp,
        isPvp: false,
        isBoss: mob.rank === 'boss',
        nowMs: now
      });
      if (extraAura.applied) {
        mechanicProcs.push('talent_aura_proc');
        this.hooks.emit('auraApplied', { target: mob, aura: extraAura.aura, caster: player });
      }
      if (heroMech.leechSdPct > 0) {
        const maxSd = Math.max(80, player.maxSd || attackerStats.maxSd || 100);
        player.sd = Math.min(maxSd, (player.sd || 0) + Math.max(4, Math.round(maxSd * heroMech.leechSdPct)));
        vitalsChanged = true;
      }
    }

    if (vitalsChanged) {
      this.cb.sendToPlayer(player.id, {
        t: 'vitals_sync',
        hp: Math.round(player.hp || 0),
        maxHp: Math.round(player.maxHp || attackerStats.maxHp || 200),
        mp: Math.round(player.mp || 0),
        maxMp: Math.round(player.maxMp || attackerStats.maxMp || 100),
        sd: Math.round(player.sd || 0),
        maxSd: Math.round(player.maxSd || attackerStats.maxSd || 100)
      });
    }

    // Broadcast authoritative damage number to ALL players in zone (including attacker!)
    this.cb.broadcastZone(player.zoneId, {
      t: 'float_text',
      x: mob.x, y: mob.y + mob.scale * 0.6, z: mob.z,
      text: `${dmg}${extraTag}`,
      color: floatColor,
      big: isBig
    });

    // 4. Authoritative Trinket On-Hit Proc!
    let procTriggered = null;
    const proc = attackerStats.trinketProc;
    if (!isReflect && proc && proc.trigger === 'hit') {
      const now = Date.now();
      const cdMs = (proc.cd || 6) * 1000;
      if ((!player.trinketProcAt || (now - player.trinketProcAt) >= cdMs) && rng() < (proc.chance || 0.16)) {
        player.trinketProcAt = now;
        procTriggered = proc.id;
        let procDmg = 0;
        if (proc.dmgScale) {
          const pwr = Math.max(attackerStats.ap, attackerStats.sp);
          procDmg = Math.max(8, Math.round(pwr * proc.dmgScale));
          this.recordPlayerDamage(player, procDmg, now);
          mob.hp -= procDmg;
          mob.contributors.set(player.id, (mob.contributors.get(player.id) || 0) + procDmg);
          this.cb.broadcastZone(player.zoneId, {
            t: 'float_text',
            x: mob.x, y: mob.y + mob.scale * 1.05, z: mob.z,
            text: `✦ ${procDmg} ${proc.label}`,
            color: proc.color || '#38bdf8',
            big: true
          });
          this.cb.broadcastZone(player.zoneId, {
            t: 'vfx', kind: 'pillar', x: mob.x, y: mob.y, z: mob.z,
            color: proc.color || '#38bdf8', radius: 2.0, life: 0.45
          });
        }
        if (proc.slow) {
          mob.slowTimer = Math.max(mob.slowTimer, proc.slow);
        }
        if (proc.healPct || proc.buffDur) {
          const payload = { t: 'trinket_proc', label: proc.label, color: proc.color || '#c084fc' };
          if (proc.healPct) {
            const maxHp = Math.max(100, player.maxHp || attackerStats.maxHp);
            player.hp = Math.min(maxHp, (player.hp || maxHp) + Math.round(maxHp * proc.healPct));
            payload.healPct = proc.healPct;
          }
          if (proc.buffDur) {
            player.phoenixBuffUntil = now + proc.buffDur * 1000;
            payload.buff = {
              id: proc.id,
              name: proc.label,
              dur: proc.buffDur,
              dmgMult: proc.dmgMult || 1.18,
              hasteFlat: proc.hasteFlat || 15
            };
          }
          this.cb.sendToPlayer(player.id, payload);
        }
      }
    }

    if (mob.hp <= 0) {
      this.killMob(z, mob, player);
    }
    return { ok: true, dmg, killed: mob.dead, procTriggered, mechanicProcs };
  }

  killMob(z, mob, killer) {
    mob.dead = true;
    mob.hp = 0;
    mob.evading = false;
    mob.casting = null;
    mob.aggroTarget = null;
    mob.threatMap.clear();
    if (mob.auras) mob.auras.clear();
    if (mob.noRespawn) {
      mob.respawnTimer = 1.5;
    } else if (mob.rank === 'boss') {
      // World Bosses respawn every 30-45 minutes; dungeon/field bosses respawn in 3 minutes (instead of 32s faucet!)
      mob.respawnTimer = WORLD_BOSS_IDS.has(mob.tplId)
        ? (1800 + Math.floor(Math.random() * 900))
        : 180;
    } else if (mob.rank === 'elite' || mob.pvp) {
      mob.respawnTimer = 28;
    } else {
      mob.respawnTimer = 10;
    }

    const zoneDef = ZONES[z.id];
    const recipients = new Set(mob.contributors.keys());
    if (killer) recipients.add(killer.id);
    const snapshotIds = [...recipients];
    let hasPartyBoost = false;
    let hasSetParty = false;
    for (const pid of snapshotIds) {
      const partyMembers = this.cb.getPartyMemberIds?.(pid) || [];
      let inZoneCount = 0;
      const partyClasses = new Set();
      for (const mId of partyMembers) {
        const mp = this.cb.getPlayerById(mId);
        if (mp && mp.zoneId === z.id) {
          recipients.add(mId);
          inZoneCount++;
          if (mp.classId) partyClasses.add(mp.classId);
        }
      }
      if (inZoneCount > 1) hasPartyBoost = true;
      // MU Season 6 Set Party Bonus (GameServerInfo - Common.txt): +10% extra XP when 3+ distinct classes hunt together!
      if (partyClasses.size >= 3) hasSetParty = true;
    }
    const helperMap = mob.helperContributors || new Map();
    mob.contributors.clear();
    mob.helperContributors = new Map();

    const recList = [...recipients];
    const baseCoopBonus = recList.length > 1 ? Math.min(0.35, (recList.length - 1) * 0.15) : 0;
    const setPartyBonus = hasSetParty ? 0.10 : 0;
    const partyBonus = Math.min(0.65, baseCoopBonus + (hasPartyBoost ? 0.25 : 0) + setPartyBonus);
    const crywolfBlessing = this.events.isCrywolfBlessingActive();
    const now = Date.now();

    for (const pid of recList) {
      const p = this.cb.getPlayerById(pid);
      if (!p || p.zoneId !== z.id) continue;

      // Authoritative MU Kill Combo Streak (15s window)
      if (p.killStreakAt && (now - p.killStreakAt) <= KILL_STREAK_WINDOW_MS) {
        p.killStreak = (p.killStreak || 0) + 1;
      } else {
        p.killStreak = 1;
      }
      p.killStreakAt = now;
      const streakInfo = calcKillStreakTier(p.killStreak);

      // Authoritative server reward & server-rolled personal drops!
      const ecoRes = this.cb.onMobKillReward
        ? this.cb.onMobKillReward(p, mob, zoneDef, partyBonus, {
            helperActive: !!helperMap.get(pid),
            crywolfBlessing,
            setPartyBonus: hasSetParty,
            seasonalActive: true,
            streakXpBonus: streakInfo.xpBonus,
            streakZenBonus: streakInfo.zenBonus,
            killStreak: p.killStreak
          })
        : null;
      this.cb.sendToPlayer(pid, {
        t: 'mob_reward',
        tplId: mob.tplId,
        mobName: mob.name,
        rank: mob.rank,
        golden: !!mob.golden,
        boxTier: mob.boxTier || 1,
        pvp: mob.pvp,
        level: mob.level,
        xp: ecoRes ? ecoRes.xpGain : mob.xp,
        zen: ecoRes ? ecoRes.zenGain : mob.zen,
        helperActive: !!ecoRes?.helperActive,
        vaultUnlocked: !!ecoRes?.vaultUnlocked,
        repId: zoneDef.repId,
        x: mob.x, z: mob.z,
        partyBonus,
        setPartyBonus: hasSetParty,
        killStreak: p.killStreak,
        streakTier: streakInfo.tier,
        restedBonus: ecoRes?.restedBonus || 0,
        dailyCompleted: ecoRes?.dailyCompleted || [],
        drops: ecoRes?.drops || [],
        lvlInfo: ecoRes?.lvlInfo || null,
        unlockedAch: ecoRes?.unlockedAch?.map(a => ({ id: a.id, name: a.name, title: a.title, rewardZen: a.rewardZen })) || [],
        character: ecoRes?.character || null
      });
    }

    if (mob.crywolfEvent) {
      this.events.onCrywolfMobKilled(mob, recList);
    }
    if (mob.dsEvent) {
      this.events.onDevilSquareMobKilled(mob, recList);
    }
    if (mob.ccEvent) {
      this.events.onChaosCastleMobKilled(mob, recList);
    }
    if (mob.itEvent) {
      this.events.onIllusionTempleMobKilled(mob, recList);
    }
    if (mob.dgEvent) {
      this.events.onDoppelgangerMobKilled(mob, recList);
    }
    if (mob.igEvent) {
      this.events.onImperialGuardianMobKilled(mob, recList);
    }

    // Mythic+ Sanguine pool on mob death + Boss completion check
    const mRun = this.mythicRuns[z.id];
    if (mRun && mRun.active) {
      for (const pid of recList) mRun.participants.add(pid);
      if (mRun.affixes.includes('sanguine') && mob.rank !== 'boss') {
        mRun.sanguinePools.push({ x: mob.x, z: mob.z, radius: 4.5, life: 7.0, tickCd: 1.0 });
        this.cb.broadcastZone(z.id, {
          t: 'vfx', kind: 'ring', x: mob.x, y: mob.y, z: mob.z,
          color: '#e11d48', radius: 4.5, life: 2.0
        });
      }
      if (mob.rank === 'boss') {
        const remainingBosses = z.mobs.filter(b => b.rank === 'boss' && !b.dead).length;
        if (remainingBosses === 0) {
          const timed = mRun.remain > 0;
          const remainSec = Math.max(0, Math.round(mRun.remain));
          const level = mRun.level;
          const affixes = [...mRun.affixes];
          mRun.active = false;
          mRun.completed = true;
          const partIds = new Set([...mRun.participants, ...recList]);
          for (const pid of partIds) {
            const p = this.cb.getPlayerById(pid);
            if (p) this.cb.onMythicComplete?.(p, { zoneId: z.id, level, timed, remainSec, affixes });
          }
          const names = [...partIds].map(pid => this.cb.getPlayerById(pid)?.name).filter(Boolean).slice(0, 5).join(', ');
          this.cb.broadcastAll({ t: 'mythic_event', ...this.getMythicState(z.id) });
          this.cb.broadcastZone(z.id, {
            t: 'banner',
            title: timed ? `🔑 ¡MÍTICA +${level} EN TIEMPO!` : `🔑 ¡MÍTICA +${level} COMPLETADA!`,
            sub: `${zoneDef.name} ${timed ? `(+1 Nivel de Piedra Angular • ${remainSec}s restantes)` : '(Fuera de tiempo — botín otorgado)'}`,
            color: timed ? '#4ade80' : '#facc15'
          });
          notifyDiscord('mythic_plus', {
            title: `🔑 ¡${zoneDef.name} Mítica +${level} ${timed ? 'En Tiempo' : 'Completada'}!`,
            description: `Grupo: **${names || killer?.name || 'Héroes'}** • Afijos: ${affixes.map(a => MYTHIC_AFFIXES[a]?.name || a).join(' + ')}`,
            color: timed ? 'purple' : 'amber'
          });
        }
      }
    }

    if (mob.abyssOwnerId) {
      this.onAbyssMobKilled(z, mob);
    }

    if (z.id === 'loren_pvp' && mob.pvp && killer) {
      if (killer.factionId === 'alliance') z.pvpScore.alliance = Math.min(1000, z.pvpScore.alliance + 150);
      else z.pvpScore.legion = Math.min(1000, z.pvpScore.legion + 150);
      this.events.creditSiegeMerit(killer, 'kill', 1);
      this.cb.broadcastZone('loren_pvp', {
        t: 'chat', channel: 'combat',
        text: `⚔ [Valle de Loren] ¡${killer.name} abatió a ${mob.name}! (+150 pts de Facción)`
      });
    }

    if (mob.tplId === 'crystal_gate') {
      this.cb.broadcastZone(z.id, {
        t: 'banner',
        title: '✦ ¡PUERTA DE CRISTAL DESTRUIDA!',
        sub: '¡El escudo del Ángel Caído se rompió! Ahora recibe 100% de daño.',
        color: '#67e8f9'
      });
    }

    if (mob.golden) {
      if (this.goldenEvent.mobUid === mob.uid) {
        this.goldenEvent.active = false;
        this.goldenEvent.mobUid = null;
        this.goldenEvent.remain = 0;
        this.cb.broadcastAll({ t: 'golden_event', active: false });
      }
      this.cb.broadcastAll({
        t: 'chat', channel: 'system',
        text: `★ [INVASIÓN DORADA] ¡${killer?.name || 'Un héroe'} abatió a ${mob.name} en ${zoneDef.name} y reclamó Box of Kundun +${mob.boxTier}!`
      });
    }

    if (mob.rank === 'boss') {
      const names = recList
        .map(pid => this.cb.getPlayerById(pid)?.name)
        .filter(Boolean)
        .slice(0, 4)
        .join(', ');
      this.cb.broadcastAll({
        t: 'chat',
        channel: 'system',
        text: `★ ¡BANDA COMPLETADA! [${names || killer.name}] derrotó a ${mob.name} en ${zoneDef.name}!`
      });
    }
  }

  // Authoritative Player vs Player Combat & Death in Valle de Loren!
  handlePvpHit(attacker, msg) {
    if (attacker.isGuest || !attacker.accountKey) {
      this.cb.sendToPlayer(attacker.id, {
        t: 'chat', channel: 'system',
        text: '⛔ [PvP] Las sesiones de Invitado no pueden participar en combate PvP. Crea una cuenta gratuita para competir.'
      });
      return { ok: false, reason: 'guest' };
    }
    if (attacker.zoneId !== 'loren_pvp') return { ok: false, reason: 'zone' };
    const victim = this.cb.getPlayerById(msg.targetPlayerId);
    if (!victim || victim.zoneId !== 'loren_pvp') return { ok: false, reason: 'target' };
    if (victim.isGuest || !victim.accountKey) {
      this.cb.sendToPlayer(attacker.id, {
        t: 'chat', channel: 'system',
        text: `⛔ [PvP] ${victim.name} está en modo Invitado protegido y no puede participar en PvP.`
      });
      return { ok: false, reason: 'guest_target' };
    }
    if (victim.factionId === attacker.factionId) return { ok: false, reason: 'ally' };

    const rawSkillIdx = Number.isInteger(msg.skillIdx) ? msg.skillIdx : 0;
    const skillIdx = Math.max(0, Math.min(5, rawSkillIdx));
    const isCombo = !!msg.isCombo;
    const cls = CLASS_DATA[attacker.classId] || CLASS_DATA.dk;
    const sk = cls.skills[skillIdx];
    if (!isCombo && (!sk || !(Number(sk.dmgMult) > 0))) {
      this.cb.onAntiCheat?.(attacker, 'non_dmg_pvp', `skill=${rawSkillIdx}`);
      return { ok: false, reason: 'non_damage_skill' };
    }
    const atkAuraMods = getEntityAuraModifiers(attacker);
    if (atkAuraMods.stunned) {
      this.cb.sendToPlayer(attacker.id, {
        t: 'float_text',
        x: attacker.x, y: attacker.y + 1.6, z: attacker.z,
        text: '¡ATURDIDO!',
        color: '#fbbf24',
        big: true
      });
      return { ok: false, reason: 'stunned' };
    }
    if (atkAuraMods.silenced && skillIdx > 0) {
      this.cb.sendToPlayer(attacker.id, {
        t: 'float_text',
        x: attacker.x, y: attacker.y + 1.6, z: attacker.z,
        text: '¡SILENCIADO!',
        color: '#a855f7',
        big: true
      });
      return { ok: false, reason: 'silenced' };
    }

    const maxReach = getMaxSkillReach(attacker.classId, skillIdx, isCombo, false) + 2;
    const dist = Math.hypot(victim.x - attacker.x, victim.z - attacker.z);
    if (dist > maxReach) {
      this.cb.onAntiCheat?.(attacker, 'range_pvp', `dist=${dist.toFixed(1)}`);
      return { ok: false, reason: 'range' };
    }

    const now = Date.now();
    const sameCastExtraTarget = !!(msg.castSeq && attacker.skillLastCast?.[isCombo ? 'combo' : `s_${skillIdx}`]?.seq === msg.castSeq);
    let comboCheck = null;
    if (isCombo) {
      comboCheck = this.validateComboDetonation(attacker, msg.castSeq || 0, sameCastExtraTarget, now);
      if (!comboCheck.ok) {
        if (comboCheck.reason === 'combo_unearned') {
          this.cb.onAntiCheat?.(attacker, 'fake_combo_pvp', `skill=${skillIdx}`);
        }
        return { ok: false, reason: comboCheck.reason };
      }
    }
    if (!this.checkSkillCooldown(attacker, skillIdx, isCombo, false, msg.castSeq || 0, victim.id)) {
      this.cb.onAntiCheat?.(attacker, 'cd_pvp', `skill=${skillIdx}`);
      return { ok: false, reason: 'cooldown' };
    }

    attacker.lastCombatAt = now;
    victim.lastCombatAt = now;
    const atkStats = this.getAttackerStats(attacker);
    const vicStats = this.getAttackerStats(victim);
    const hit = computeServerHit({
      attackerStats: atkStats,
      skillIdx,
      isCombo,
      targetArmor: vicStats.armor,
      isPvp: true
    });
    if (!isCombo && hit.dmg <= 0) return { ok: false, reason: 'non_damage_skill' };
    if (isCombo && !sameCastExtraTarget && comboCheck) {
      this.consumeComboDetonation(attacker, msg.castSeq || 0, comboCheck.mpCost);
    } else if (!isCombo && !sameCastExtraTarget && hit.skill?.mp > 0 && Number.isFinite(attacker.mp)) {
      const mpCost = hit.skill.mp * 0.5;
      if (attacker.mp < mpCost) {
        if (attacker.skillLastCast) delete attacker.skillLastCast[`s_${skillIdx}`];
        return { ok: false, reason: 'mp' };
      }
      attacker.mp = Math.max(0, attacker.mp - mpCost);
    }
    if (!isCombo && !sameCastExtraTarget) {
      this.recordComboSkillStep(attacker, skillIdx, now);
    }

    // Authoritative SD + HP deduction on server!
    let dmgToHp = hit.dmg;
    const bypassSd = !!msg.bypassSd && isCombo;
    if (!bypassSd && (victim.sd || 0) > 0) {
      const sdAbsorb = Math.min(victim.sd, Math.round(hit.dmg * 0.72));
      victim.sd = Math.max(0, victim.sd - sdAbsorb);
      dmgToHp = Math.max(1, hit.dmg - sdAbsorb);
    }
    victim.hp = Math.max(0, (victim.hp || vicStats.maxHp) - dmgToHp);
    notifyEntityDamagedAuras(victim, dmgToHp);
    const killed = victim.hp <= 0;

    // PvP Crowd-Control Diminishing Returns (100% -> 50% -> 25% -> IMMUNE 18s!)
    let stunDur = 0;
    let drImmune = false;
    if (!killed && hit.skill?.stun) {
      const baseStun = Math.min(2.2, hit.skill.stun);
      const dr = applyPvpDiminishingReturns(victim, 'stun', baseStun, now);
      if (dr.immune) drImmune = true;
      else stunDur = dr.duration;
    }
    const auraProc = !killed && hit.skill?.id ? SKILL_AURA_PROCS[hit.skill.id] : null;
    if (auraProc?.targetAura) {
      const auraRes = applyAuraToEntity(victim, auraProc.targetAura, {
        casterId: attacker.id,
        casterName: attacker.name,
        ap: atkStats.ap,
        sp: atkStats.sp,
        isPvp: true,
        nowMs: now
      });
      if (auraRes.reason === 'dr_immune') drImmune = true;
    }
    if (drImmune) {
      this.cb.broadcastZone('loren_pvp', {
        t: 'float_text',
        x: victim.x, y: victim.y + 2.2, z: victim.z,
        text: '¡INMUNE (DR)!',
        color: '#38bdf8',
        big: true
      });
    }

    this.cb.sendToPlayer(victim.id, {
      t: 'pvp_incoming',
      fromId: attacker.id,
      fromName: attacker.name,
      dmg: hit.dmg,
      newHp: Math.round(victim.hp),
      newSd: Math.round(victim.sd || 0),
      died: killed,
      skillName: hit.skill?.name || msg.skillName || 'Ataque PvP',
      stun: stunDur,
      bypassSd
    });

    this.cb.broadcastZone('loren_pvp', {
      t: 'float_text',
      x: victim.x, y: victim.y + 1.8, z: victim.z,
      text: `${hit.dmg}${hit.tag}`,
      color: '#ff6b6b',
      big: hit.big
    });

    if (killed) {
      // ONLY the server awards PvP kills and faction score!
      const z = this.zones.loren_pvp;
      if (attacker.factionId === 'alliance') z.pvpScore.alliance = Math.min(1000, z.pvpScore.alliance + 150);
      else z.pvpScore.legion = Math.min(1000, z.pvpScore.legion + 150);
      this.events.creditSiegeMerit(attacker, 'kill', 1);

      const updatedChar = this.cb.onPvpKillReward?.(attacker, victim) || null;
      // Reset victim HP/SD to respawn state on server + grant teleport grace
      victim.hp = vicStats.maxHp;
      victim.sd = vicStats.maxSd;
      victim.killStreak = 0;
      if (victim.auras) victim.auras.clear();
      const sp = ZONES.loren_pvp.spawn;
      victim.x = sp.x;
      victim.z = sp.z;
      victim.allowTeleportUntil = now + 4500;
      victim.serverTeleportTarget = { x: sp.x, z: sp.z, zoneId: 'loren_pvp' };

      this.hooks.emit('pvpKill', { attacker, victim });
      this.cb.sendToPlayer(attacker.id, { t: 'pvp_kill_credit', victimName: victim.name, honor: 120, character: updatedChar });
      this.cb.broadcastZone('loren_pvp', {
        t: 'chat', channel: 'combat',
        text: `⚔ [PvP] ¡${attacker.name} derrotó a ${victim.name} en el Valle de Loren! (+150 pts de Facción)`
      });
    }
    return { ok: true, dmg: hit.dmg, killed, stunDur, drImmune };
  }

  /**
   * Applies healing to a player and converts excess overheal into Shield Defense (SD)
   * when either caster or target has an `overheal_to_sd` Heroic Path mechanic!
   * Also applies FE Apex Rank 4 `support_sd_shield` bonus SD when triggered by caster.
   */
  applyHealWithOverhealSd(caster, target, rawHealAmt, casterStats = null) {
    if (!target) return { healed: 0, overhealSd: 0, apexSd: 0 };
    const tStats = this.getAttackerStats(target);
    const cStats = casterStats || (caster ? this.getAttackerStats(caster) : null);
    const maxHp = Math.max(100, target.maxHp || tStats.maxHp || 200);
    const maxSd = Math.max(80, target.maxSd || tStats.maxSd || 100);
    target.maxHp = maxHp;
    target.maxSd = maxSd;
    if (!Number.isFinite(target.hp)) target.hp = maxHp;
    if (!Number.isFinite(target.sd)) target.sd = maxSd;

    const healAmt = Math.max(0, Math.round(rawHealAmt || 0));
    const missing = Math.max(0, maxHp - target.hp);
    const actualHeal = Math.min(missing, healAmt);
    const overheal = Math.max(0, healAmt - actualHeal);
    target.hp = Math.min(maxHp, target.hp + actualHeal);

    let overhealSd = 0;
    const cMech = cStats?.mechanics?.heroic;
    const tMech = tStats?.mechanics?.heroic;
    const ohMech = cMech?.kind === 'overheal_to_sd' ? cMech : (tMech?.kind === 'overheal_to_sd' ? tMech : null);
    if (ohMech && overheal > 0) {
      const ratio = ohMech.ratio || 0.75;
      const beforeSd = target.sd;
      target.sd = Math.min(maxSd, target.sd + Math.round(overheal * ratio));
      overhealSd = Math.max(0, Math.round(target.sd - beforeSd));
    }

    let apexSd = 0;
    if (cStats?.mechanics?.apex?.kind === 'support_sd_shield') {
      const beforeSd = target.sd;
      target.sd = Math.min(maxSd, target.sd + Math.round(maxSd * (cStats.mechanics.apex.sdRestorePct || 0.12)));
      apexSd = Math.max(0, Math.round(target.sd - beforeSd));
    }

    const totalSdGain = overhealSd + apexSd;
    if (totalSdGain > 0) {
      this.cb.sendToPlayer(target.id, {
        t: 'vitals_sync',
        hp: Math.round(target.hp),
        maxHp: Math.round(maxHp),
        mp: Math.round(target.mp || 0),
        maxMp: Math.round(target.maxMp || tStats.maxMp || 100),
        sd: Math.round(target.sd),
        maxSd: Math.round(maxSd)
      });
      this.cb.broadcastZone(target.zoneId, {
        t: 'float_text',
        x: target.x, y: target.y + 0.9, z: target.z,
        text: `+${totalSdGain} SD`,
        color: '#38bdf8',
        big: false
      });
    }
    return { healed: actualHeal, overhealSd, apexSd };
  }

  /**
   * Authoritative 7-Class Party Support Handler:
   * Strictly validates caster.classId against PARTY_SUPPORT_BY_CLASS and applies server-owned buff values & cooldown.
   */
  handleAllySupport(caster, msg) {
    const allow = PARTY_SUPPORT_BY_CLASS[caster.classId];
    if (!allow) return { ok: false, reason: 'class' };

    const now = Date.now();
    if (caster._lastSupportAt && (now - caster._lastSupportAt) < 3500) {
      return { ok: false, reason: 'cooldown' };
    }

    const reqHeal = Math.max(0, Number(msg.healPct) || 0);
    const healPct = allow.maxHealPct > 0 ? Math.min(allow.maxHealPct, reqHeal) : 0;

    let validatedBuff = null;
    const reqBuffId = msg.buff?.id ? String(msg.buff.id) : '';
    if (reqBuffId && allow.buffs?.[reqBuffId]) {
      validatedBuff = { id: reqBuffId, ...allow.buffs[reqBuffId] };
    }

    if (healPct <= 0 && !validatedBuff) {
      this.cb.onAntiCheat?.(caster, 'spoof_support', `class=${caster.classId} buff=${reqBuffId} heal=${reqHeal}`);
      return { ok: false, reason: 'unauthorized' };
    }

    caster._lastSupportAt = now;
    const casterStats = this.getAttackerStats(caster);
    let totalOverhealSd = 0;
    if (validatedBuff?.reflect > 0) {
      const ownSkill = (CLASS_DATA[caster.classId]?.skills || []).find(sk => sk.buff?.id === reqBuffId);
      const selfDur = ownSkill?.buff?.dur || validatedBuff.dur || 14;
      caster.reflectUntil = now + selfDur * 1000;
    }
    if (healPct > 0 || casterStats.mechanics?.apex?.kind === 'support_sd_shield') {
      const selfRes = this.applyHealWithOverhealSd(caster, caster, Math.round((caster.maxHp || casterStats.maxHp || 200) * healPct), casterStats);
      totalOverhealSd += selfRes.overhealSd + selfRes.apexSd;
      if (healPct > 0 && caster.classId === 'fe') applyAuraToEntity(caster, 'fe_rejuv', { casterId: caster.id, casterName: caster.name });
    }
    const partySet = new Set(this.cb.getPartyMemberIds?.(caster.id) || []);
    const allies = this.cb.getPlayersInZone(caster.zoneId)
      .filter(p => p.id !== caster.id && (partySet.has(p.id) || p.factionId === caster.factionId) && Math.hypot(p.x - caster.x, p.z - caster.z) <= 26);

    for (const ally of allies) {
      if (validatedBuff?.reflect > 0) ally.reflectUntil = now + (validatedBuff.dur || 14) * 1000;
      if (healPct > 0 || casterStats.mechanics?.apex?.kind === 'support_sd_shield') {
        const allyRes = this.applyHealWithOverhealSd(caster, ally, Math.round((ally.maxHp || 200) * healPct), casterStats);
        totalOverhealSd += allyRes.overhealSd + allyRes.apexSd;
        if (healPct > 0 && caster.classId === 'fe') applyAuraToEntity(ally, 'fe_rejuv', { casterId: caster.id, casterName: caster.name });
      }
      this.cb.sendToPlayer(ally.id, {
        t: 'ally_support_rx',
        fromName: caster.name,
        fromClass: caster.classId,
        healPct,
        buff: validatedBuff
      });
    }

    if (allies.length > 0 && caster.zoneId === 'loren_pvp') {
      this.events.creditSiegeMerit(caster, 'allyHeal', 1);
    }
    return { ok: true, count: allies.length, healPct, buff: validatedBuff, overhealSd: totalOverhealSd };
  }

  /**
   * Utilidades Estratégicas de Banda [X]
   * - Furia de Banda (DL, DW): +25% Celeridad, +15% Daño, +15% Velocidad 20s + Saciado 120s
   * - Resurrección en Combate (FE, SUM): Cura grupal + Pacto auto-resurrección 60s
   * - Marcas Únicas de Banda (DK, MG, RF): Vulnerabilidad Física/Mágica/Debilitamiento sobre Jefes + buff de grupo
   */
  handleRaidUtility(caster, msg = {}) {
    const cls = CLASS_DATA[caster.classId];
    const util = cls?.raidUtility;
    if (!util) return { ok: false, reason: 'class' };

    const now = Date.now();
    const minCdMs = Math.round((util.cd || 90) * 850);
    if (caster._lastRaidUtilAt && (now - caster._lastRaidUtilAt) < minCdMs) {
      return { ok: false, reason: 'cooldown' };
    }

    const partySet = new Set(this.cb.getPartyMemberIds?.(caster.id) || []);
    const groupTargets = this.cb.getPlayersInZone(caster.zoneId)
      .filter(p => p.id === caster.id || ((partySet.has(p.id) || p.factionId === caster.factionId) && Math.hypot(p.x - caster.x, p.z - caster.z) <= 28));

    if (util.kind === 'bloodlust') {
      if (caster.satedUntil && now < caster.satedUntil) {
        const rem = Math.ceil((caster.satedUntil - now) / 1000);
        this.cb.sendToPlayer(caster.id, {
          t: 'chat', channel: 'combat',
          text: `⏳ [Saciado] Aún no puedes recibir otra Furia de Banda (${rem}s restantes).`
        });
        return { ok: false, reason: 'sated', remainSec: rem };
      }
      caster._lastRaidUtilAt = now;
      let applied = 0;
      for (const ally of groupTargets) {
        if (ally.satedUntil && now < ally.satedUntil) continue;
        ally.bloodlustUntil = now + 20000;
        ally.satedUntil = now + 120000;
        applied++;
        this.cb.sendToPlayer(ally.id, {
          t: 'raid_utility_rx',
          kind: 'bloodlust',
          fromName: caster.name,
          utilName: util.name,
          color: util.color,
          cd: util.cd,
          isCaster: ally.id === caster.id,
          satedDur: 120,
          buff: { id: 'bloodlust', name: util.name, dur: 20, dmgMult: 1.15, hasteFlat: 25, spdMult: 1.15 }
        });
      }
      this.cb.broadcastZone(caster.zoneId, {
        t: 'vfx', kind: 'ring', x: caster.x, y: caster.y, z: caster.z,
        color: util.color, radius: 9.0, life: 0.85
      });
      return { ok: true, kind: 'bloodlust', applied };
    }

    if (util.kind === 'battlerez') {
      caster._lastRaidUtilAt = now;
      const casterStats = this.getAttackerStats(caster);
      const healPct = caster.classId === 'fe' ? 0.55 : 0.45;
      for (const ally of groupTargets) {
        this.applyHealWithOverhealSd(caster, ally, Math.round((ally.maxHp || 240) * healPct), casterStats);
        ally.battleRezUntil = now + 60000;
        this.cb.sendToPlayer(ally.id, {
          t: 'raid_utility_rx',
          kind: 'battlerez',
          fromName: caster.name,
          utilName: util.name,
          color: util.color,
          cd: util.cd,
          isCaster: ally.id === caster.id,
          healPct,
          battleRezDur: 60,
          buff: { id: 'battlerez_pact', name: util.name, dur: 60, dmgTakenMult: 0.92 }
        });
      }
      this.cb.broadcastZone(caster.zoneId, {
        t: 'vfx', kind: 'ring', x: caster.x, y: caster.y, z: caster.z,
        color: util.color, radius: 8.0, life: 0.85
      });
      return { ok: true, kind: 'battlerez', applied: groupTargets.length };
    }

    // Raid Debuffs + Group Tactical Buffs (DK, MG, RF)
    caster._lastRaidUtilAt = now;
    const z = this.zones[caster.zoneId];
    let targetMob = null;
    if (z) {
      if (msg.targetMobUid) {
        targetMob = z.mobs.find(m => m.uid === msg.targetMobUid && !m.dead && Math.hypot(m.x - caster.x, m.z - caster.z) <= 24);
      }
      if (!targetMob) {
        const nearby = z.mobs.filter(m => !m.dead && Math.hypot(m.x - caster.x, m.z - caster.z) <= 22);
        nearby.sort((a, b) => ((b.rank === 'boss' ? 2 : b.rank === 'elite' ? 1 : 0) - (a.rank === 'boss' ? 2 : a.rank === 'elite' ? 1 : 0)));
        targetMob = nearby[0] || null;
      }
    }

    let partyBuff = null;
    let sdRestorePct = 0;
    if (util.kind === 'debuff_phys') {
      if (targetMob) {
        targetMob.physVulnTimer = 15;
        targetMob.aggroTarget = caster.id;
        targetMob.threatMap.set(caster.id, (targetMob.threatMap.get(caster.id) || 0) + 600);
      }
      partyBuff = { id: 'banner_lorencia', name: util.name, dur: 12, dmgTakenMult: 0.85 };
    } else if (util.kind === 'debuff_magic') {
      if (targetMob) {
        targetMob.magicVulnTimer = 15;
        targetMob.physVulnTimer = Math.max(targetMob.physVulnTimer || 0, 15);
      }
      partyBuff = { id: 'runic_brand', name: util.name, dur: 12, critFlat: 10, dmgMult: 1.08 };
    } else {
      if (targetMob) targetMob.weakTimer = 15;
      sdRestorePct = 0.40;
      partyBuff = { id: 'martial_pressure', name: util.name, dur: 12, dmgMult: 1.08 };
    }

    for (const ally of groupTargets) {
      if (sdRestorePct > 0) {
        ally.sd = Math.min(ally.maxSd || 200, (ally.sd || 0) + Math.round((ally.maxSd || 200) * sdRestorePct));
      }
      this.cb.sendToPlayer(ally.id, {
        t: 'raid_utility_rx',
        kind: util.kind,
        fromName: caster.name,
        utilName: util.name,
        color: util.color,
        cd: util.cd,
        isCaster: ally.id === caster.id,
        sdRestorePct,
        targetMobName: targetMob?.name || '',
        buff: partyBuff
      });
    }
    this.cb.broadcastZone(caster.zoneId, {
      t: 'vfx', kind: 'ring', x: caster.x, y: caster.y, z: caster.z,
      color: util.color, radius: 7.5, life: 0.75
    });
    return { ok: true, kind: util.kind, targetMobUid: targetMob?.uid || null };
  }

  step(dt) {
    let anyOnline = false;
    for (const zId of Object.keys(this.zones)) {
      if (this.cb.getPlayersInZone(zId).length > 0) { anyOnline = true; break; }
    }
    if (this.goldenEvent.active) {
      this.goldenEvent.remain -= dt;
      if (this.goldenEvent.remain <= 0) {
        const zGold = this.zones[this.goldenEvent.zoneId];
        if (zGold) zGold.mobs = zGold.mobs.filter(m => m.uid !== this.goldenEvent.mobUid);
        this.goldenEvent.active = false;
        this.goldenEvent.mobUid = null;
        this.goldenEvent.remain = 0;
        this.cb.broadcastAll({ t: 'golden_event', active: false });
        this.cb.broadcastAll({ t: 'chat', channel: 'world', text: '★ [INVASIÓN DORADA] Los Dragones Dorados se retiraron a las nubes.' });
      }
    } else if (anyOnline) {
      this.goldenEvent.nextIn -= dt;
      if (this.goldenEvent.nextIn <= 0) {
        this.goldenEvent.nextIn = 240;
        this.triggerGoldenInvasion(null);
      }
    }

    for (const zId of Object.keys(this.zones)) {
      const z = this.zones[zId];
      const def = ZONES[zId];
      const players = this.cb.getPlayersInZone(zId);
      if (!players.length) continue;

      let pruneDeadNoRespawn = false;

      for (const m of z.mobs) {
        if (m.dead) {
          m.respawnTimer -= dt;
          if (m.noRespawn) {
            if (m.respawnTimer <= 0) pruneDeadNoRespawn = true;
            continue;
          }
          if (m.respawnTimer <= 0) {
            m.dead = false;
            m.hp = m.maxHp;
            m.dmg = m.baseDmg || m.dmg;
            m.phaseIdx = 0;
            m.casting = null;
            m.aggroTarget = null;
            m.threatMap.clear();
            m.contributors.clear();
            const safeSp = findNearestMuWalkable(
              zId,
              m.homeX + (Math.random() - 0.5) * m.homeR,
              m.homeZ + (Math.random() - 0.5) * m.homeR,
              { avoidSafe: def.type === 'open' || zId === 'kanturu', maxRadiusTiles: 16 }
            );
            m.x = safeSp.x;
            m.z = safeSp.z;
            m.y = terrainHeight(zId, m.x, m.z);
          }
          continue;
        }

        if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt);
        if (m.swingAnim > 0) m.swingAnim = Math.max(0, m.swingAnim - dt * 1.45);
        if (m.slowTimer > 0) m.slowTimer = Math.max(0, m.slowTimer - dt);
        if (m.sunderTimer > 0) m.sunderTimer = Math.max(0, m.sunderTimer - dt);
        if (m.weakTimer > 0) m.weakTimer = Math.max(0, m.weakTimer - dt);
        if (m.physVulnTimer > 0) m.physVulnTimer = Math.max(0, m.physVulnTimer - dt);
        if (m.magicVulnTimer > 0) m.magicVulnTimer = Math.max(0, m.magicVulnTimer - dt);
        if (m.atkCd > 0) m.atkCd = Math.max(0, m.atkCd - dt);
        for (const mk of Object.keys(m.mechCds)) m.mechCds[mk] = Math.max(0, m.mechCds[mk] - dt);

        if (m.scalableWorldBoss && !m.evading) {
          this.updateWorldBossScaling(zId, m, players);
        }

        // Tick periodic DoT auras on live mob (+ SUM Apex R4 dot_amplify!)
        if (m.auras && m.auras.size > 0 && !m.evading) {
          let killedByDot = false;
          let dotKiller = null;
          tickEntityAuras(m, dt, ({ kind, aura, def: aDef, amount }) => {
            if (kind !== 'dot' || m.dead) return;
            const casterP = aura.casterId ? this.cb.getPlayerById(aura.casterId) : null;
            let dotDmg = amount;
            if (casterP) {
              const cStats = this.getAttackerStats(casterP);
              if (cStats?.mechanics?.apex?.kind === 'dot_amplify') {
                dotDmg = Math.round(dotDmg * (1 + (cStats.mechanics.apex.dotMult || 0.18)));
              }
            }
            m.hp -= dotDmg;
            if (aura.casterId) {
              m.contributors.set(aura.casterId, (m.contributors.get(aura.casterId) || 0) + dotDmg);
              if (casterP) {
                this.recordPlayerDamage(casterP, dotDmg);
                dotKiller = casterP;
              }
            }
            this.cb.broadcastZone(zId, {
              t: 'float_text',
              x: m.x, y: m.y + m.scale * 0.85, z: m.z,
              text: `${aDef.badge} ${dotDmg}`,
              color: aDef.color || '#fb923c',
              big: false
            });
            if (m.hp <= 0) killedByDot = true;
          });
          if (killedByDot && !m.dead) {
            this.killMob(z, m, dotKiller);
            continue;
          }
        }

        // Complete EVADE state: immune return to spawn + full heal when dragged past leash!
        const distHome = Math.hypot(m.x - m.homeX, m.z - m.homeZ);
        if (m.evading) {
          m.aggroTarget = null;
          m.threatMap.clear();
          m.casting = null;
          m.hp = m.maxHp;
          if (distHome <= Math.max(3.5, m.homeR * 0.5)) {
            m.evading = false;
          } else if (m.speed > 0) {
            const wp = findNextWaypoint(zId, m.x, m.z, m.homeX, m.homeZ);
            const hx = wp.x - m.x, hz = wp.z - m.z;
            const hd = Math.hypot(hx, hz) || 1;
            const pos = resolveObstacleCollision(zId, m.x + (hx / hd) * m.speed * 1.8 * dt, m.z + (hz / hd) * m.speed * 1.8 * dt, 0.75 * m.scale, m.x, m.z);
            m.x = pos.x; m.z = pos.z;
            m.yaw = Math.atan2(hx, hz);
            m.y = terrainHeight(zId, m.x, m.z);
          }
          continue;
        }

        if (m.stunTimer > 0) { m.stunTimer = Math.max(0, m.stunTimer - dt); continue; }
        const auraMod = getEntityAuraModifiers(m);
        if (auraMod.stunned) continue; // Fase 6: Conmoción (RF Uppercut) — no movement, no attacks, no mechanics

        // Authentic MU S6 Lord of Kundun passive dark regeneration during combat (suppressed by stun or weakness!)
        if (m.tplId === 'kundun_boss' && m.aggroTarget && m.hp < m.maxHp && m.weakTimer <= 0) {
          m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.006 * dt);
        }

        let target = null;
        let bestThreat = -1;
        for (const p of players) {
          if (isMuSafeZone(zId, p.x, p.z)) continue;
          const th = m.threatMap.get(p.id) || 0;
          if (th > 0 && Math.hypot(p.x - m.x, p.z - m.z) < 38) {
            if (th > bestThreat) { bestThreat = th; target = p; }
          }
        }
        if (target) {
          m.aggroTarget = target.id;
        } else if (!m.crywolfEvent) {
          let bestDist = m.rank === 'boss' ? 28 : 16;
          for (const p of players) {
            if (isMuSafeZone(zId, p.x, p.z)) continue;
            const d = Math.hypot(p.x - m.x, p.z - m.z);
            if (d < bestDist) { bestDist = d; target = p; }
          }
          if (target) m.aggroTarget = target.id;
        }

        const maxLeash = m.rank === 'boss' ? 96 : 72;
        const leashExceeded = distHome > maxLeash && !m.golden && !m.crywolfEvent && !m.dsEvent && !m.ccEvent;
        if (leashExceeded) {
          m.evading = true;
          m.aggroTarget = null;
          m.threatMap.clear();
          m.contributors.clear();
          m.casting = null;
          m.hp = m.maxHp;
          if (m.auras) m.auras.clear();
          this.cb.broadcastZone(zId, {
            t: 'float_text',
            x: m.x, y: m.y + m.scale * 0.9, z: m.z,
            text: '¡EVADE!',
            color: '#38bdf8',
            big: true
          });
          continue;
        }

        if (!target) {
          m.aggroTarget = null;
          m.threatMap.clear();
          m.casting = null;
          if (m.hp < m.maxHp && !m.crywolfEvent && !m.dsEvent && !m.ccEvent) {
            m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.08 * dt);
          }
          if (!m.crywolfEvent && distHome > m.homeR + 3 && m.speed > 0) {
            const wp = findNextWaypoint(zId, m.x, m.z, m.homeX, m.homeZ);
            const hx = wp.x - m.x, hz = wp.z - m.z;
            const hd = Math.hypot(hx, hz) || 1;
            const pos = resolveObstacleCollision(zId, m.x + (hx / hd) * m.speed * 0.65 * dt, m.z + (hz / hd) * m.speed * 0.65 * dt, 0.75 * m.scale, m.x, m.z);
            m.x = pos.x; m.z = pos.z;
            m.yaw = Math.atan2(hx, hz);
            m.y = terrainHeight(zId, m.x, m.z);
          }
          continue;
        }

        const dx = target.x - m.x, dz = target.z - m.z;
        const dist = Math.hypot(dx, dz);
        m.yaw = Math.atan2(dx, dz);

        if (m.casting) {
          m.casting.elapsed += dt;
          if (m.casting.elapsed >= m.casting.duration) {
            const mech = m.casting.mech;
            m.casting = null;
            if (mech.type === 'heal_interrupt') {
              const hAmt = Math.round(m.maxHp * mech.healPct);
              m.hp = Math.min(m.maxHp, m.hp + hAmt);
              this.cb.broadcastZone(zId, { t: 'float_text', x: m.x, y: m.y + 1.8, z: m.z, text: `+${hAmt} CURA`, color: '#4ade80', big: true });
            } else if (mech.type === 'cast_interrupt') {
              const effMult = m.rank === 'boss' ? Math.max(3.2, mech.dmgMult || 2.5) : (mech.dmgMult || 2.0);
              this.applyMobDamageToPlayer(target, Math.round(m.dmg * effMult), `${m.name}: ${mech.name}`, { mobUid: m.uid });
              this.cb.broadcastZone(zId, { t: 'vfx', kind: 'pillar', x: target.x, y: target.y, z: target.z, color: mech.color, radius: 2.2, life: 0.55 });
            }
          }
          continue;
        }

        if (m.mechanics.length && dist < 32 && !auraMod.silenced) {
          for (const mech of m.mechanics) {
            if ((m.mechCds[mech.name] || 0) <= 0) {
              if (mech.type === 'heal_interrupt' && m.hp / m.maxHp > 0.72) continue;
              m.mechCds[mech.name] = mech.cd;
              m.casting = { mech, name: mech.name, elapsed: 0, duration: mech.cast, interruptible: mech.type !== 'aoe_ground' };
              if (mech.type === 'aoe_ground') {
                const aoeMult = m.rank === 'boss' ? Math.max(3.2, mech.dmgMult || 2.4) : (mech.dmgMult || 1.9);
                z.telegraphs.push({
                  mobUid: m.uid, name: mech.name,
                  x: target.x, z: target.z, radius: mech.radius,
                  elapsed: 0, duration: mech.cast,
                  dmg: Math.round(m.dmg * aoeMult),
                  color: mech.color
                });
                this.cb.broadcastZone(zId, { t: 'banner', title: `¡ALERTA: ${mech.name}!`, sub: '¡Esquiva la zona marcada en el suelo!', color: mech.color });
              } else {
                this.cb.broadcastZone(zId, { t: 'banner', title: `¡INTERRUMPE: ${mech.name}!`, sub: `Usa [4] contra ${m.name}`, color: '#fde047' });
              }
              break;
            }
          }
        }

        if (dist > m.range && m.speed > 0) {
          const spd = m.speed * (m.slowTimer > 0 ? 0.5 : 1.0) * auraMod.slowMult;
          if (spd > 0.01) {
            const wp = findNextWaypoint(zId, m.x, m.z, target.x, target.z);
            const wx = wp.x - m.x, wz = wp.z - m.z;
            const wd = Math.hypot(wx, wz) || 1;
            const pos = resolveObstacleCollision(zId, m.x + (wx / wd) * spd * dt, m.z + (wz / wd) * spd * dt, 0.75 * m.scale, m.x, m.z);
            m.x = pos.x; m.z = pos.z;
            m.yaw = Math.atan2(wx, wz);
            m.y = terrainHeight(zId, m.x, m.z);
          }
        } else if (dist <= m.range && m.atkCd <= 0) {
          m.atkCd = 1.65;
          m.swingAnim = 1.0;
          const raw = Math.round(m.dmg * (m.weakTimer > 0 ? 0.72 : 1.0) * (0.88 + Math.random() * 0.24));
          this.applyMobDamageToPlayer(target, raw, m.name, { mobUid: m.uid });
        }
      }

      if (pruneDeadNoRespawn) {
        z.mobs = z.mobs.filter(m => !(m.dead && m.noRespawn && m.respawnTimer <= 0));
      }

      // Step active Mythic+ run (timer + Volcanic plumes + Sanguine pools)
      const mRun = this.mythicRuns[zId];
      if (mRun && mRun.active) {
        mRun.remain = Math.max(0, mRun.remain - dt);
        if (mRun.affixes.includes('volcanic')) {
          mRun.volcanicCd -= dt;
          if (mRun.volcanicCd <= 0) {
            mRun.volcanicCd = 6.5;
            const combatPlayers = players.filter(p => !isMuSafeZone(zId, p.x, p.z));
            if (combatPlayers.length) {
              const victim = combatPlayers[Math.floor(Math.random() * combatPlayers.length)];
              z.telegraphs.push({
                mobUid: 'mythic_volcanic',
                name: 'Suelo Ígneo (M+)',
                x: victim.x,
                z: victim.z,
                radius: 3.4,
                elapsed: 0,
                duration: 1.9,
                dmg: Math.round(65 + mRun.level * 18),
                color: '#fbbf24'
              });
            }
          }
        }
        if (mRun.sanguinePools.length) {
          for (let si = mRun.sanguinePools.length - 1; si >= 0; si--) {
            const pool = mRun.sanguinePools[si];
            pool.life -= dt;
            pool.tickCd -= dt;
            if (pool.tickCd <= 0) {
              pool.tickCd = 1.0;
              for (const mm of z.mobs) {
                if (!mm.dead && mm.hp < mm.maxHp && Math.hypot(mm.x - pool.x, mm.z - pool.z) <= pool.radius) {
                  const heal = Math.round(mm.maxHp * 0.04);
                  mm.hp = Math.min(mm.maxHp, mm.hp + heal);
                }
              }
              for (const p of players) {
                if (Math.hypot(p.x - pool.x, p.z - pool.z) <= pool.radius) {
                  const dmg = Math.max(12, Math.round((p.maxHp || 240) * 0.06));
                  this.applyMobDamageToPlayer(p, dmg, 'Icor Sanguino (M+)', { noDodge: true });
                }
              }
            }
            if (pool.life <= 0) mRun.sanguinePools.splice(si, 1);
          }
        }
      }

      for (let i = z.telegraphs.length - 1; i >= 0; i--) {
        const tg = z.telegraphs[i];
        tg.elapsed += dt;
        if (tg.elapsed >= tg.duration) {
          z.telegraphs.splice(i, 1);
          this.cb.broadcastZone(zId, {
            t: 'vfx', kind: 'pillar', x: tg.x, y: terrainHeight(zId, tg.x, tg.z), z: tg.z,
            color: tg.color, radius: tg.radius * 0.55, life: 0.65
          });
          for (const p of players) {
            if (Math.hypot(p.x - tg.x, p.z - tg.z) <= tg.radius) {
              this.applyMobDamageToPlayer(p, tg.dmg, tg.name, { shake: 0.85, noDodge: true });
            }
          }
        }
      }

      // Tick Heroic Path / Apex Capstone ground AoE zones (e.g. Sello Carmesí, Grieta de Acero, Onda de Chi)
      if (Array.isArray(z.heroZones) && z.heroZones.length) {
        for (let hi = z.heroZones.length - 1; hi >= 0; hi--) {
          const hz = z.heroZones[hi];
          hz.remain -= dt;
          hz.tickCd -= dt;
          if (hz.tickCd <= 0) {
            hz.tickCd = 1.0;
            const casterP = hz.casterId ? this.cb.getPlayerById(hz.casterId) : null;
            this.cb.broadcastZone(zId, {
              t: 'vfx', kind: 'ring', x: hz.x, y: terrainHeight(zId, hz.x, hz.z), z: hz.z,
              color: hz.color, radius: hz.radius, life: 0.65
            });
            for (const mm of z.mobs) {
              if (mm.dead || mm.evading) continue;
              if (Math.hypot(mm.x - hz.x, mm.z - hz.z) <= hz.radius + (mm.scale || 1)) {
                mm.hp -= hz.tickDmg;
                if (hz.casterId) mm.contributors.set(hz.casterId, (mm.contributors.get(hz.casterId) || 0) + hz.tickDmg);
                if (casterP) this.recordPlayerDamage(casterP, hz.tickDmg);
                this.cb.broadcastZone(zId, {
                  t: 'float_text',
                  x: mm.x, y: mm.y + mm.scale * 0.8, z: mm.z,
                  text: `✦ ${hz.tickDmg}`,
                  color: hz.color,
                  big: false
                });
                if (mm.hp <= 0) {
                  this.killMob(z, mm, casterP);
                }
              }
            }
          }
          if (hz.remain <= 0) z.heroZones.splice(hi, 1);
        }
      }
    }

    // Step Authoritative Player Vitals (Regen + HoTs)
    if (anyOnline) this.stepPlayersVitals(dt);

    // Step Solo Abyss Runs & AI Companions (Punto 11)
    if (this.abyssRuns.size > 0) this.stepAbyssRuns(dt);

    // Step Collective Events (Crywolf + Devil Square + Chaos Castle + Loren Siege)
    this.events.step(dt, anyOnline);
  }

  // =========================================================================
  // PUNTO 11: ABISMOS DE KALIMA (CONTENIDO SOLO POR NIVELES 1..11 + COMPAÑERO IA)
  // =========================================================================
  getAbyssStateForPlayer(playerId) {
    const run = this.abyssRuns.get(playerId);
    if (!run || !run.active) return { active: false };
    const roleDef = COMPANION_ROLES[run.role] || COMPANION_ROLES.healer;
    return {
      active: true,
      tier: run.tier,
      role: run.role,
      companionName: roleDef.name,
      companionRoleLabel: roleDef.roleLabel,
      companionModelKey: roleDef.modelKey,
      companionColor: roleDef.color,
      zoneId: run.zoneId,
      wave: run.wave,
      maxWaves: run.maxWaves,
      remainingMobs: run.mobUids.size
    };
  }

  _spawnAbyssWave(player, run) {
    const z = this.zones[run.zoneId];
    if (!z || !player) return;
    const tDef = ABYSS_TIERS[run.tier - 1] || ABYSS_TIERS[0];
    run.mobUids.clear();

    const waveTemplates = run.wave === 1
      ? ['death_centurion', 'death_centurion', 'aegis']
      : run.wave === 2
        ? ['necromancer', 'schriker', 'death_angel']
        : ['kundun_boss'];
    const isBossWave = run.wave >= run.maxWaves;
    const baseLv = Math.max(player.level || 10, tDef.reqLv);

    waveTemplates.forEach((rawTpl, idx) => {
      const tplId = MOB_TEMPLATES[rawTpl] ? rawTpl : (isBossWave ? 'balrog_boss' : 'skeleton_war');
      const ang = (idx / Math.max(1, waveTemplates.length)) * Math.PI * 2 + 0.5;
      const dist = isBossWave ? 8.5 : 7.5;
      const mob = this.createMob(run.zoneId, tplId, player.x + Math.cos(ang) * dist, player.z + Math.sin(ang) * dist, 1.5, 0, 1);
      mob.noRespawn = true;
      mob.abyssOwnerId = player.id;
      mob.abyssTier = run.tier;
      mob.level = Math.min(60, baseLv + (isBossWave ? 2 : 0));
      mob.rank = isBossWave ? 'boss' : (run.wave === 2 ? 'elite' : 'normal');
      const baseHp = (isBossWave ? 2600 : 720) * (1 + (baseLv - 1) * 0.085);
      mob.maxHp = Math.max(240, Math.round(baseHp * tDef.hpMult));
      mob.hp = mob.maxHp;
      mob.dmg = Math.max(14, Math.round((isBossWave ? 42 : 20) * (1 + (baseLv - 1) * 0.045) * tDef.dmgMult));
      mob.name = isBossWave ? `${tDef.bossName} (Abismo Nv.${run.tier})` : `${mob.name} [Abismo ${run.tier}]`;
      mob.aggroTarget = player.id;
      mob.threatMap.set(player.id, 300);
      z.mobs.push(mob);
      run.mobUids.add(mob.uid);
      this.cb.broadcastZone(run.zoneId, {
        t: 'vfx', kind: 'pillar', x: mob.x, y: mob.y, z: mob.z,
        color: isBossWave ? '#c084fc' : '#38bdf8', radius: isBossWave ? 3.8 : 2.4, life: 0.9
      });
    });

    this.cb.sendToPlayer(player.id, { t: 'abyss_state', ...this.getAbyssStateForPlayer(player.id) });
    this.cb.sendToPlayer(player.id, {
      t: 'banner',
      title: isBossWave ? `⚔ ¡JEFE DEL ABISMO NIVEL ${run.tier}!` : `🌀 ABISMO NIVEL ${run.tier} · OLEADA ${run.wave}/${run.maxWaves}`,
      sub: isBossWave
        ? `Derrota a ${tDef.bossName} junto a tu Compañero IA para reclamar el Cofre del Abismo (tope +${tDef.maxPlus}).`
        : `Derrota a los guardianes de la oleada ${run.wave} junto a tu Compañero IA.`,
      color: isBossWave ? '#c084fc' : '#38bdf8'
    });
  }

  startAbyssRun(player, tier = 1, role = 'healer') {
    if (!player) return { ok: false, msg: 'Jugador inválido.' };
    const safeTier = Math.max(1, Math.min(ABYSS_MAX_TIER, Math.floor(Number(tier) || 1)));
    const safeRole = COMPANION_ROLES[role] ? role : 'healer';
    this.leaveAbyssRun(player.id, true);

    const zId = ZONES[player.zoneId] ? player.zoneId : 'kalima';
    const run = {
      active: true,
      tier: safeTier,
      role: safeRole,
      zoneId: zId,
      wave: 1,
      maxWaves: 3,
      mobUids: new Set(),
      companionCd: 1.4,
      startedAt: Date.now()
    };
    this.abyssRuns.set(player.id, run);
    this._spawnAbyssWave(player, run);
    return { ok: true, state: this.getAbyssStateForPlayer(player.id) };
  }

  setAbyssRole(playerId, role) {
    if (!COMPANION_ROLES[role]) return { ok: false };
    const run = this.abyssRuns.get(playerId);
    if (run && run.active) {
      run.role = role;
      this.cb.sendToPlayer(playerId, { t: 'abyss_state', ...this.getAbyssStateForPlayer(playerId) });
    }
    return { ok: true, role };
  }

  leaveAbyssRun(playerId, silent = false) {
    const run = this.abyssRuns.get(playerId);
    if (!run) return false;
    const z = this.zones[run.zoneId];
    if (z && Array.isArray(z.mobs)) {
      z.mobs = z.mobs.filter(m => m.abyssOwnerId !== playerId);
    }
    this.abyssRuns.delete(playerId);
    if (!silent) {
      this.cb.sendToPlayer(playerId, { t: 'abyss_state', active: false });
      this.cb.sendToPlayer(playerId, { t: 'chat', channel: 'system', text: '🌀 Saliste del Abismo actual.' });
    }
    return true;
  }

  onAbyssMobKilled(z, mob) {
    if (!mob?.abyssOwnerId) return;
    const run = this.abyssRuns.get(mob.abyssOwnerId);
    if (!run || !run.active) return;
    run.mobUids.delete(mob.uid);
    const owner = this.cb.getPlayerById(mob.abyssOwnerId);
    if (!owner) {
      this.leaveAbyssRun(mob.abyssOwnerId, true);
      return;
    }
    if (run.mobUids.size > 0) {
      this.cb.sendToPlayer(owner.id, { t: 'abyss_state', ...this.getAbyssStateForPlayer(owner.id) });
      return;
    }
    if (run.wave < run.maxWaves) {
      run.wave += 1;
      this._spawnAbyssWave(owner, run);
      return;
    }
    // Final Wave Cleared -> Complete Abyss Run!
    const clearedTier = run.tier;
    run.active = false;
    this.abyssRuns.delete(owner.id);
    this.cb.sendToPlayer(owner.id, { t: 'abyss_state', active: false, lastClearedTier: clearedTier });
    this.cb.onAbyssComplete?.(owner, clearedTier);
  }

  stepAbyssRuns(dt) {
    for (const [playerId, run] of [...this.abyssRuns.entries()]) {
      const player = this.cb.getPlayerById(playerId);
      if (!player || player.zoneId !== run.zoneId) {
        this.leaveAbyssRun(playerId, true);
        continue;
      }
      const z = this.zones[run.zoneId];
      if (!z) continue;
      const roleDef = COMPANION_ROLES[run.role] || COMPANION_ROLES.healer;
      run.companionCd -= dt;
      if (run.companionCd > 0) continue;
      run.companionCd = roleDef.tickSec || 3.0;

      const livingMobs = z.mobs.filter(m => !m.dead && m.abyssOwnerId === playerId);
      if (!livingMobs.length) continue;

      if (run.role === 'healer') {
        const stats = this.getAttackerStats(player);
        const maxHp = Math.max(100, player.maxHp || stats.maxHp || 200);
        const maxSd = Math.max(60, player.maxSd || stats.maxSd || 100);
        const healHp = Math.round(maxHp * (roleDef.healHpPct || 0.14));
        const healSd = Math.round(maxSd * (roleDef.healSdPct || 0.12));
        player.hp = Math.min(maxHp, (player.hp || maxHp) + healHp);
        player.sd = Math.min(maxSd, (player.sd || maxSd) + healSd);
        this.cb.sendToPlayer(player.id, {
          t: 'vitals_sync',
          hp: Math.round(player.hp), maxHp: Math.round(maxHp),
          mp: Math.round(player.mp ?? stats.maxMp ?? 100), maxMp: Math.round(player.maxMp || stats.maxMp || 100),
          sd: Math.round(player.sd), maxSd: Math.round(maxSd)
        });
        this.cb.broadcastZone(run.zoneId, {
          t: 'float_text', x: player.x, y: player.y + 1.6, z: player.z,
          text: `✚ +${healHp} HP / +${healSd} SD (${roleDef.roleLabel})`, color: roleDef.color, big: false
        });
      } else {
        // DPS or Tank Companion strikes nearest living Abyss mob
        livingMobs.sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z));
        const tgt = livingMobs[0];
        const stats = this.getAttackerStats(player);
        const power = Math.max(stats.ap, stats.sp);
        const ratio = run.role === 'dps' ? (roleDef.dmgRatio || 0.85) : 0.45;
        const dmg = Math.max(12, Math.round(power * ratio));
        tgt.hp -= dmg;
        tgt.contributors.set(player.id, (tgt.contributors.get(player.id) || 0) + dmg);
        if (run.role === 'tank') {
          tgt.slowTimer = Math.max(tgt.slowTimer || 0, 1.8);
        }
        this.cb.broadcastZone(run.zoneId, {
          t: 'float_text', x: tgt.x, y: tgt.y + tgt.scale * 0.9, z: tgt.z,
          text: `${run.role === 'tank' ? '🛡' : '⚡'} ${dmg} (${roleDef.roleLabel})`, color: roleDef.color, big: false
        });
        if (tgt.hp <= 0) {
          this.killMob(z, tgt, player);
        }
      }
    }
  }
}
