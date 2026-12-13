// Collective Realm Events Engine (Louis S6 Update 43 — Every Event on its Official Dedicated Map!):
// 1. Defensa Cooperativa de Crywolf (Fortaleza de Crywolf — 2 Altares del Lobo, 3 oleadas, Balgass + Bendición 30 min)
// 2. Devil Square (Mapa Oficial Devil Square — 4 oleadas contrarreloj)
// 3. Chaos Castle (Fortaleza Chaos Castle — 3 fases colapsables, botín Ancient)
// 4. Illusion Temple (Templo Sagrado Illusion Temple — 3 fases de reliquias)
// 5. Asedio Compacto del Valle de Loren (Switch Norte + Switch Sur -> Sello Real + Marcador de Méritos por Rol)
import {
  CRYWOLF_ALTARS, DEVIL_SQUARE_ARENA, CHAOS_CASTLE_ARENA, ILLUSION_TEMPLE_ARENA,
  DOPPELGANGER_ARENA, IMPERIAL_GUARDIAN_ARENA, ZONES
} from '../src/data/world.js';
import { terrainHeight } from '../src/engine/math.js';
import { notifyDiscord } from './discord.js';

export const CRYWOLF_BLESSING_MS = 30 * 60 * 1000;
export const CRYWOLF_INTERVAL_SEC = 480; // Every 8 minutes when players are online
export const CRYWOLF_MAX_DURATION_SEC = 240;

export class WorldEventsManager {
  constructor(worldSim, callbacks = {}) {
    this.world = worldSim;
    this.cb = callbacks;

    this.crywolf = {
      active: false,
      zoneId: CRYWOLF_ALTARS[0]?.zoneId || 'crywolf',
      wave: 0,
      maxWaves: 3,
      scale: 1,
      remain: 0,
      nextIn: 300, // First auto-Crywolf 5 min after launch if online
      altars: [],
      mobUids: new Set(),
      participants: new Set(),
      blessingUntil: 0,
      lastResult: null
    };

    this.devilSquare = {
      active: false,
      zoneId: DEVIL_SQUARE_ARENA.zoneId,
      wave: 0,
      maxWaves: DEVIL_SQUARE_ARENA.maxWaves,
      scale: 1,
      score: 0,
      remain: 0,
      mobUids: new Set(),
      participants: new Set(),
      lastResult: null
    };

    this.chaosCastle = {
      active: false,
      zoneId: CHAOS_CASTLE_ARENA.zoneId,
      phase: 0,
      maxPhases: CHAOS_CASTLE_ARENA.maxPhases,
      safeRadius: CHAOS_CASTLE_ARENA.phaseRadii[0],
      scale: 1,
      remain: 0,
      voidTickCd: 0,
      mobUids: new Set(),
      participants: new Set(),
      lastResult: null
    };

    this.illusionTemple = {
      active: false,
      zoneId: ILLUSION_TEMPLE_ARENA.zoneId,
      phase: 0,
      maxPhases: ILLUSION_TEMPLE_ARENA.maxPhases,
      relicsSecured: 0,
      score: 0,
      scale: 1,
      remain: 0,
      mobUids: new Set(),
      participants: new Set(),
      lastResult: null
    };

    this.doppelganger = {
      active: false,
      zoneId: DOPPELGANGER_ARENA.zoneId,
      wave: 0,
      maxWaves: DOPPELGANGER_ARENA.maxWaves,
      score: 0,
      scale: 1,
      remain: 0,
      mobUids: new Set(),
      participants: new Set(),
      lastResult: null
    };

    this.imperialGuardian = {
      active: false,
      zoneId: IMPERIAL_GUARDIAN_ARENA.zoneId,
      stage: 0,
      maxStages: IMPERIAL_GUARDIAN_ARENA.maxStages,
      score: 0,
      scale: 1,
      remain: 0,
      mobUids: new Set(),
      participants: new Set(),
      lastResult: null
    };

    this.siege = {
      requiredSwitches: 1,
      sealUnlockedBy: null, // 'alliance' | 'legion' | null
      sealProgress: { alliance: 0, legion: 0 },
      merits: new Map(), // playerId -> { id, name, factionId, classId, switchSec, sealSec, interrupts, allyHeals, kills }
      lastSummary: null
    };
  }

  isCrywolfBlessingActive(nowMs = Date.now()) {
    return this.crywolf.blessingUntil > nowMs;
  }

  getCrywolfState(nowMs = Date.now()) {
    const blessingRemainSec = Math.max(0, Math.round((this.crywolf.blessingUntil - nowMs) / 1000));
    const aliveMobs = this.crywolf.active
      ? (this.world.zones[this.crywolf.zoneId]?.mobs.filter(m => !m.dead && m.crywolfEvent).length || 0)
      : 0;
    return {
      active: this.crywolf.active,
      zoneId: this.crywolf.zoneId,
      wave: this.crywolf.wave,
      maxWaves: this.crywolf.maxWaves,
      scale: this.crywolf.scale,
      remain: Math.max(0, Math.round(this.crywolf.remain)),
      nextIn: Math.max(0, Math.round(this.crywolf.nextIn)),
      aliveMobs,
      altars: this.crywolf.altars.map(a => ({
        id: a.id,
        name: a.name,
        x: a.x,
        z: a.z,
        hp: Math.max(0, Math.round(a.hp)),
        maxHp: a.maxHp,
        alive: a.hp > 0
      })),
      blessingActive: blessingRemainSec > 0,
      blessingUntil: this.crywolf.blessingUntil,
      blessingRemainSec,
      lastResult: this.crywolf.lastResult
    };
  }

  getSiegeState() {
    const z = this.world.zones.loren_pvp;
    const switches = (z?.capturePoints || [])
      .filter(cp => cp.role === 'switch')
      .map(cp => ({ id: cp.id, name: cp.name, owner: cp.owner, progress: Math.round(cp.progress || 0) }));
    const sealCp = (z?.capturePoints || []).find(cp => cp.role === 'seal');
    return {
      requiredSwitches: this.siege.requiredSwitches,
      sealUnlockedBy: this.siege.sealUnlockedBy,
      sealProgress: {
        alliance: Math.round(this.siege.sealProgress.alliance),
        legion: Math.round(this.siege.sealProgress.legion)
      },
      switches,
      sealName: sealCp?.name || 'Altar del Sello Real',
      topMerits: this.getSortedMerits().slice(0, 6),
      lastSummary: this.siege.lastSummary
    };
  }

  // ==================== DEFENSA COOPERATIVA DE CRYWOLF (MAPA DEDICADO: CRYWOLF) ====================
  triggerCrywolf(nowMs = Date.now()) {
    if (this.crywolf.active) {
      return { ok: false, active: true, state: this.getCrywolfState(nowMs) };
    }
    const zId = this.crywolf.zoneId;
    const z = this.world.zones[zId];
    if (!z) return { ok: false };

    const playersInZone = this.cb.getPlayersInZone?.(zId) || [];
    const scale = Math.max(1, Math.min(5, playersInZone.length || 1));
    const altarMaxHp = 1400 + (scale - 1) * 500;

    this.crywolf.active = true;
    this.crywolf.wave = 1;
    this.crywolf.scale = scale;
    this.crywolf.remain = CRYWOLF_MAX_DURATION_SEC;
    this.crywolf.nextIn = CRYWOLF_INTERVAL_SEC;
    this.crywolf.mobUids = new Set();
    this.crywolf.participants = new Set();
    this.crywolf.altars = CRYWOLF_ALTARS.map(a => ({
      id: a.id,
      name: a.name,
      x: a.x,
      z: a.z,
      spawnX: a.spawnX,
      spawnZ: a.spawnZ,
      hp: altarMaxHp,
      maxHp: altarMaxHp
    }));

    this.spawnCrywolfWave(1);
    const snap = this.getCrywolfState(nowMs);
    this.cb.broadcastAll?.({ t: 'crywolf_event', ...snap, announce: true });
    this.cb.broadcastAll?.({
      t: 'banner',
      title: '🐺 ¡DEFENSA DE CRYWOLF INICIADA!',
      sub: `Protege los 2 Altares del Lobo en Fortaleza de Crywolf (Oleada 1/3 · Escala ${scale}x) para activar la Bendición +10% Chaos!`,
      color: '#f59e0b'
    });
    this.cb.broadcastAll?.({
      t: 'chat',
      channel: 'world',
      text: `🐺 [CRYWOLF] ¡Balgass marcha sobre los Altares del Lobo en la Fortaleza de Crywolf! Defiende al menos 1 altar durante 3 oleadas para activar la Bendición del Reino (+10% Chaos Machine y +10% Joyas durante 30 min).`
    });
    return { ok: true, state: snap };
  }

  spawnCrywolfWave(waveNum) {
    const zId = this.crywolf.zoneId;
    const z = this.world.zones[zId];
    if (!z) return;
    const s = this.crywolf.scale;
    const hpMult = 0.72 + s * 0.28; // 1.0x solo, 1.84x with 4 players, 2.12x with 5 players

    const toSpawn = [];
    if (waveNum === 1) {
      const count = s + 1;
      for (let i = 0; i < count; i++) toSpawn.push('crywolf_balram');
    } else if (waveNum === 2) {
      for (let i = 0; i < s; i++) toSpawn.push('crywolf_balram');
      const elites = Math.max(1, Math.ceil(s / 2));
      for (let i = 0; i < elites; i++) toSpawn.push('crywolf_darkelf');
    } else {
      const elites = Math.max(1, Math.floor(s / 2));
      for (let i = 0; i < elites; i++) toSpawn.push('crywolf_darkelf');
      toSpawn.push('balgass_boss');
    }

    const livingAltars = this.crywolf.altars.filter(a => a.hp > 0);
    const fallbackAltar = livingAltars[0] || this.crywolf.altars[0];

    toSpawn.forEach((tplId, i) => {
      const targetAltar = livingAltars.length ? livingAltars[i % livingAltars.length] : fallbackAltar;
      const mob = this.world.createMob(zId, tplId, targetAltar.spawnX, targetAltar.spawnZ, 5, i, toSpawn.length);
      mob.noRespawn = true;
      mob.crywolfEvent = true;
      mob.crywolfAltarId = targetAltar.id;
      mob.maxHp = Math.max(180, Math.round(mob.maxHp * hpMult));
      mob.hp = mob.maxHp;
      mob.homeX = targetAltar.x;
      mob.homeZ = targetAltar.z;
      mob.homeR = 8;
      z.mobs.push(mob);
      this.crywolf.mobUids.add(mob.uid);
    });
  }

  registerCrywolfParticipant(playerId) {
    if (this.crywolf.active && playerId) {
      this.crywolf.participants.add(playerId);
    }
  }

  onCrywolfMobKilled(mob, contributorIds = []) {
    if (!this.crywolf.active || !mob?.crywolfEvent) return;
    this.crywolf.mobUids.delete(mob.uid);
    for (const pid of contributorIds) this.crywolf.participants.add(pid);

    const zId = this.crywolf.zoneId;
    const z = this.world.zones[zId];
    const remainingAlive = z ? z.mobs.filter(m => m.crywolfEvent && !m.dead).length : 0;
    if (remainingAlive > 0) return;

    if (this.crywolf.wave < this.crywolf.maxWaves) {
      this.crywolf.wave++;
      this.spawnCrywolfWave(this.crywolf.wave);
      const isBossWave = this.crywolf.wave === this.crywolf.maxWaves;
      this.cb.broadcastAll?.({ t: 'crywolf_event', ...this.getCrywolfState() });
      this.cb.broadcastZone?.(zId, {
        t: 'banner',
        title: isBossWave ? '🔥 ¡OLEADA FINAL 3/3: GENERAL BALGASS!' : `🐺 ¡CRYWOLF OLEADA ${this.crywolf.wave}/3!`,
        sub: isBossWave ? '¡Derrota a Balgass antes de que destruya los Altares del Lobo!' : '¡Refuerzos oscuros marchan hacia los Altares!',
        color: isBossWave ? '#ef4444' : '#f59e0b'
      });
    } else {
      this.finishCrywolf(true);
    }
  }

  finishCrywolf(victory, nowMs = Date.now()) {
    const zId = this.crywolf.zoneId;
    const z = this.world.zones[zId];
    if (z) {
      z.mobs = z.mobs.filter(m => !m.crywolfEvent);
    }
    const intactAltars = this.crywolf.altars.filter(a => a.hp > 0).length;
    this.crywolf.active = false;
    this.crywolf.mobUids.clear();
    this.crywolf.remain = 0;
    this.crywolf.nextIn = CRYWOLF_INTERVAL_SEC;
    this.crywolf.lastResult = { victory, intactAltars, at: nowMs };

    if (victory) {
      this.crywolf.blessingUntil = nowMs + CRYWOLF_BLESSING_MS;
    }

    // Also include defenders currently standing near an altar in Fortaleza de Crywolf
    const zonePlayers = this.cb.getPlayersInZone?.(zId) || [];
    for (const p of zonePlayers) {
      for (const a of this.crywolf.altars) {
        if (Math.hypot(p.x - a.x, p.z - a.z) <= 34) {
          this.crywolf.participants.add(p.id);
        }
      }
    }

    for (const pid of this.crywolf.participants) {
      const p = this.cb.getPlayerById?.(pid);
      if (p) {
        this.cb.onCrywolfReward?.(p, { victory, intactAltars, scale: this.crywolf.scale });
      }
    }
    this.crywolf.participants.clear();

    const snap = this.getCrywolfState(nowMs);
    this.cb.broadcastAll?.({ t: 'crywolf_event', ...snap });

    if (victory) {
      this.cb.broadcastAll?.({
        t: 'banner',
        title: '★ ¡VICTORIA EN CRYWOLF!',
        sub: `¡Bendición del Reino ACTIVA 30 min (+10% Chaos, +10% Joyas y -15% HP enemigos)! (${intactAltars}/2 Altares)`,
        color: '#4ade80'
      });
      this.cb.broadcastAll?.({
        t: 'chat',
        channel: 'system',
        text: `🐺 [CRYWOLF] ¡Los héroes rechazaron a Balgass en la Fortaleza de Crywolf con ${intactAltars}/2 Altares intactos! Bendición de Crywolf activa por 30 min (+10% éxito en Chaos Machine, +10% drop de Joyas y enemigos -15% HP efectivo).`
      });
      notifyDiscord('crywolf', {
        title: '🐺 ¡Victoria en la Defensa de Crywolf!',
        description: `Los defensores rechazaron a Balgass (${intactAltars}/2 Altares intactos). **Bendición del Reino activa por 30 min.**`,
        color: 'emerald'
      });
    } else {
      this.cb.broadcastAll?.({
        t: 'banner',
        title: '✖ LOS ALTARES DE CRYWOLF CAYERON',
        sub: 'Balgass se retira... Reagrupa a los defensores para la próxima oleada.',
        color: '#f87171'
      });
      this.cb.broadcastAll?.({
        t: 'chat',
        channel: 'system',
        text: '🐺 [CRYWOLF] Los Altares del Lobo cayeron ante Balgass en Crywolf. La Bendición de Crywolf no pudo activarse.'
      });
    }
  }

  stepCrywolf(dt, anyOnline, nowMs = Date.now()) {
    const zId = this.crywolf.zoneId;
    if (!this.crywolf.active) {
      if (anyOnline) {
        this.crywolf.nextIn -= dt;
        if (this.crywolf.nextIn <= 0) {
          this.crywolf.nextIn = CRYWOLF_INTERVAL_SEC;
          const cwPlayers = this.cb.getPlayersInZone?.(zId) || [];
          if (cwPlayers.length > 0) this.triggerCrywolf(nowMs);
        }
      }
      return;
    }

    this.crywolf.remain -= dt;
    if (this.crywolf.remain <= 0) {
      this.finishCrywolf(false, nowMs);
      return;
    }

    const z = this.world.zones[zId];
    if (!z) return;

    // Move un-aggroed Crywolf raiders toward their assigned living altar and attack it
    for (const m of z.mobs) {
      if (!m.crywolfEvent || m.dead || m.stunTimer > 0) continue;
      if (m.aggroTarget) continue; // Defender peeled aggro!

      let altar = this.crywolf.altars.find(a => a.id === m.crywolfAltarId && a.hp > 0);
      if (!altar) {
        altar = this.crywolf.altars.find(a => a.hp > 0);
        if (altar) m.crywolfAltarId = altar.id;
      }
      if (!altar) {
        this.finishCrywolf(false, nowMs);
        return;
      }

      const dx = altar.x - m.x;
      const dz = altar.z - m.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 3.6) {
        const spd = (m.speed || 4.6) * (m.slowTimer > 0 ? 0.5 : 1.0);
        m.x += (dx / dist) * spd * dt;
        m.z += (dz / dist) * spd * dt;
        m.y = terrainHeight(zId, m.x, m.z);
        m.yaw = Math.atan2(dx, dz);
      } else if (m.atkCd <= 0) {
        m.atkCd = 1.85;
        m.swingAnim = 1.0;
        const dmg = Math.max(15, Math.round((m.dmg || 30) * 1.15));
        altar.hp = Math.max(0, altar.hp - dmg);
        this.cb.broadcastZone?.(zId, {
          t: 'float_text',
          x: altar.x,
          y: terrainHeight(zId, altar.x, altar.z) + 2.4,
          z: altar.z,
          text: `-${dmg} ALTAR`,
          color: '#f87171',
          big: true
        });
        if (altar.hp <= 0) {
          this.cb.broadcastZone?.(zId, {
            t: 'chat',
            channel: 'combat',
            text: `🐺 [CRYWOLF] ¡${altar.name} ha sido destruido!`
          });
        }
      }
    }

    if (this.crywolf.altars.every(a => a.hp <= 0)) {
      this.finishCrywolf(false, nowMs);
    }
  }

  // ==================== DEVIL SQUARE (4 OLEADAS CONTRARRELOJ EN MAPA DEDICADO) ====================
  getDevilSquareState() {
    const z = this.world.zones[this.devilSquare.zoneId];
    const aliveMobs = this.devilSquare.active && z
      ? z.mobs.filter(m => !m.dead && m.dsEvent).length
      : 0;
    return {
      active: this.devilSquare.active,
      zoneId: this.devilSquare.zoneId,
      name: DEVIL_SQUARE_ARENA.name,
      cx: DEVIL_SQUARE_ARENA.x,
      cz: DEVIL_SQUARE_ARENA.z,
      radius: DEVIL_SQUARE_ARENA.radius,
      wave: this.devilSquare.wave,
      maxWaves: this.devilSquare.maxWaves,
      score: this.devilSquare.score,
      remain: Math.max(0, Math.round(this.devilSquare.remain)),
      aliveMobs,
      lastResult: this.devilSquare.lastResult
    };
  }

  triggerDevilSquare(nowMs = Date.now()) {
    if (this.devilSquare.active) {
      return { ok: false, active: true, state: this.getDevilSquareState() };
    }
    const z = this.world.zones[DEVIL_SQUARE_ARENA.zoneId];
    if (!z) return { ok: false };
    const players = this.cb.getPlayersInZone?.(DEVIL_SQUARE_ARENA.zoneId) || [];
    const scale = Math.max(1, Math.min(5, players.length || 1));

    this.devilSquare.active = true;
    this.devilSquare.wave = 1;
    this.devilSquare.scale = scale;
    this.devilSquare.score = 0;
    this.devilSquare.remain = DEVIL_SQUARE_ARENA.durationSec;
    this.devilSquare.mobUids = new Set();
    this.devilSquare.participants = new Set(players.map(p => p.id));

    this.spawnDevilSquareWave(1);
    const snap = this.getDevilSquareState();
    this.cb.broadcastAll?.({ t: 'devilsquare_event', ...snap, announce: true });
    this.cb.broadcastAll?.({
      t: 'banner',
      title: '😈 ¡DEVIL SQUARE ABIERTO!',
      sub: `Sobrevive 4 oleadas en la Plaza de Devil Square (${DEVIL_SQUARE_ARENA.durationSec}s) por Rango S, Joyas y Seed Spheres!`,
      color: '#ef4444'
    });
    this.cb.broadcastAll?.({
      t: 'chat',
      channel: 'world',
      text: '😈 [DEVIL SQUARE] ¡Las puertas infernales de Devil Square se abrieron en su arena oficial! Derrota las 4 oleadas antes de que acabe el tiempo.'
    });
    return { ok: true, state: snap };
  }

  spawnDevilSquareWave(waveNum) {
    const z = this.world.zones[DEVIL_SQUARE_ARENA.zoneId];
    if (!z) return;
    const s = this.devilSquare.scale;
    const hpMult = 0.78 + s * 0.22;
    const list = [];
    if (waveNum === 1) {
      for (let i = 0; i < 3 + s; i++) list.push('ds_hound');
    } else if (waveNum === 2) {
      for (let i = 0; i < 2 + s; i++) list.push('ds_hound');
      list.push('ds_knight');
    } else if (waveNum === 3) {
      for (let i = 0; i < 2 + Math.ceil(s / 2); i++) list.push('ds_knight');
    } else {
      list.push('ds_knight');
      list.push('ds_boss');
    }
    list.forEach((tplId, i) => {
      const mob = this.world.createMob(DEVIL_SQUARE_ARENA.zoneId, tplId, DEVIL_SQUARE_ARENA.x, DEVIL_SQUARE_ARENA.z, 10, i, list.length);
      mob.noRespawn = true;
      mob.dsEvent = true;
      mob.maxHp = Math.max(220, Math.round(mob.maxHp * hpMult));
      mob.hp = mob.maxHp;
      z.mobs.push(mob);
      this.devilSquare.mobUids.add(mob.uid);
    });
  }

  onDevilSquareMobKilled(mob, contributorIds = []) {
    if (!this.devilSquare.active || !mob?.dsEvent) return;
    this.devilSquare.mobUids.delete(mob.uid);
    for (const pid of contributorIds) this.devilSquare.participants.add(pid);
    const pts = mob.rank === 'boss' ? 900 : mob.rank === 'elite' ? 320 : 140;
    this.devilSquare.score += pts;

    const z = this.world.zones[DEVIL_SQUARE_ARENA.zoneId];
    const alive = z ? z.mobs.filter(m => m.dsEvent && !m.dead).length : 0;
    if (alive > 0) return;

    if (this.devilSquare.wave < this.devilSquare.maxWaves) {
      this.devilSquare.wave++;
      this.spawnDevilSquareWave(this.devilSquare.wave);
      const isFinal = this.devilSquare.wave === this.devilSquare.maxWaves;
      this.cb.broadcastAll?.({ t: 'devilsquare_event', ...this.getDevilSquareState() });
      this.cb.broadcastZone?.(DEVIL_SQUARE_ARENA.zoneId, {
        t: 'banner',
        title: isFinal ? '😈 ¡DEVIL SQUARE — OLEADA FINAL 4/4!' : `😈 ¡DEVIL SQUARE OLEADA ${this.devilSquare.wave}/4!`,
        sub: isFinal ? '¡El Señor de Devil Square ha descendido!' : `Puntuación actual: ${this.devilSquare.score.toLocaleString()} pts`,
        color: isFinal ? '#ef4444' : '#f97316'
      });
    } else {
      this.finishDevilSquare(true);
    }
  }

  finishDevilSquare(victory, nowMs = Date.now()) {
    const z = this.world.zones[DEVIL_SQUARE_ARENA.zoneId];
    if (z) z.mobs = z.mobs.filter(m => !m.dsEvent);
    const timeBonus = victory ? Math.round(this.devilSquare.remain * 15) : 0;
    const totalScore = this.devilSquare.score + timeBonus;
    const rank = victory ? (this.devilSquare.remain >= 45 ? 'S' : 'A') : (totalScore >= 600 ? 'B' : 'C');

    const zonePlayers = this.cb.getPlayersInZone?.(DEVIL_SQUARE_ARENA.zoneId) || [];
    for (const p of zonePlayers) {
      if (Math.hypot(p.x - DEVIL_SQUARE_ARENA.x, p.z - DEVIL_SQUARE_ARENA.z) <= DEVIL_SQUARE_ARENA.radius + 14) {
        this.devilSquare.participants.add(p.id);
      }
    }

    this.devilSquare.active = false;
    this.devilSquare.mobUids.clear();
    this.devilSquare.remain = 0;
    this.devilSquare.lastResult = { victory, rank, score: totalScore, at: nowMs };

    for (const pid of this.devilSquare.participants) {
      const p = this.cb.getPlayerById?.(pid);
      if (p) this.cb.onDevilSquareReward?.(p, { victory, rank, score: totalScore });
    }
    this.devilSquare.participants.clear();

    const snap = this.getDevilSquareState();
    this.cb.broadcastAll?.({ t: 'devilsquare_event', ...snap });
    this.cb.broadcastAll?.({
      t: 'banner',
      title: victory ? `😈 ¡DEVIL SQUARE COMPLETADO — RANGO ${rank}!` : '😈 DEVIL SQUARE FINALIZADO',
      sub: `Puntuación Final: ${totalScore.toLocaleString()} pts`,
      color: victory ? '#4ade80' : '#f87171'
    });
    if (victory) {
      notifyDiscord('devil_square', {
        title: `😈 ¡Devil Square Completado (Rango ${rank})!`,
        description: `Los héroes superaron las 4 oleadas con **${totalScore.toLocaleString()} pts**.`,
        color: 'crimson'
      });
    }
  }

  stepDevilSquare(dt, nowMs = Date.now()) {
    if (!this.devilSquare.active) return;
    this.devilSquare.remain -= dt;
    if (this.devilSquare.remain <= 0) {
      this.finishDevilSquare(false, nowMs);
    }
  }

  // ==================== CHAOS CASTLE (ANILLO COLAPSABLE EN MAPA DEDICADO) ====================
  getChaosCastleState() {
    const z = this.world.zones[this.chaosCastle.zoneId];
    const aliveMobs = this.chaosCastle.active && z
      ? z.mobs.filter(m => !m.dead && m.ccEvent).length
      : 0;
    return {
      active: this.chaosCastle.active,
      zoneId: this.chaosCastle.zoneId,
      name: CHAOS_CASTLE_ARENA.name,
      cx: CHAOS_CASTLE_ARENA.x,
      cz: CHAOS_CASTLE_ARENA.z,
      phase: this.chaosCastle.phase,
      maxPhases: this.chaosCastle.maxPhases,
      safeRadius: this.chaosCastle.safeRadius,
      remain: Math.max(0, Math.round(this.chaosCastle.remain)),
      aliveMobs,
      lastResult: this.chaosCastle.lastResult
    };
  }

  triggerChaosCastle(nowMs = Date.now()) {
    if (this.chaosCastle.active) {
      return { ok: false, active: true, state: this.getChaosCastleState() };
    }
    const z = this.world.zones[CHAOS_CASTLE_ARENA.zoneId];
    if (!z) return { ok: false };
    const players = this.cb.getPlayersInZone?.(CHAOS_CASTLE_ARENA.zoneId) || [];
    const scale = Math.max(1, Math.min(5, players.length || 1));

    this.chaosCastle.active = true;
    this.chaosCastle.phase = 1;
    this.chaosCastle.safeRadius = CHAOS_CASTLE_ARENA.phaseRadii[0];
    this.chaosCastle.scale = scale;
    this.chaosCastle.remain = CHAOS_CASTLE_ARENA.durationSec;
    this.chaosCastle.voidTickCd = 1.5;
    this.chaosCastle.mobUids = new Set();
    this.chaosCastle.participants = new Set(players.map(p => p.id));

    this.spawnChaosCastlePhase(1);
    const snap = this.getChaosCastleState();
    this.cb.broadcastAll?.({ t: 'chaoscastle_event', ...snap, announce: true });
    this.cb.broadcastAll?.({
      t: 'banner',
      title: '🏰 ¡CHAOS CASTLE INICIADO!',
      sub: 'Mantente dentro del anillo violeta en la Fortaleza de Chaos Castle — ¡Premio Ancient Garantizado!',
      color: '#c084fc'
    });
    this.cb.broadcastAll?.({
      t: 'chat',
      channel: 'world',
      text: '🏰 [CHAOS CASTLE] ¡La plataforma flotante de Chaos Castle ha comenzado a colapsar! Sobrevive las 3 fases dentro del círculo seguro para ganar una pieza Ancient garantizada y Seed Spheres.'
    });
    return { ok: true, state: snap };
  }

  spawnChaosCastlePhase(phaseNum) {
    const z = this.world.zones[CHAOS_CASTLE_ARENA.zoneId];
    if (!z) return;
    const s = this.chaosCastle.scale;
    const hpMult = 0.78 + s * 0.22;
    const list = [];
    if (phaseNum === 1) {
      for (let i = 0; i < 2 + s; i++) list.push('cc_guard');
    } else if (phaseNum === 2) {
      for (let i = 0; i < 3 + s; i++) list.push('cc_guard');
    } else {
      list.push('cc_guard');
      list.push('cc_champion');
    }
    const spawnR = Math.max(4, this.chaosCastle.safeRadius * 0.45);
    list.forEach((tplId, i) => {
      const mob = this.world.createMob(CHAOS_CASTLE_ARENA.zoneId, tplId, CHAOS_CASTLE_ARENA.x, CHAOS_CASTLE_ARENA.z, spawnR, i, list.length);
      mob.noRespawn = true;
      mob.ccEvent = true;
      mob.maxHp = Math.max(260, Math.round(mob.maxHp * hpMult));
      mob.hp = mob.maxHp;
      z.mobs.push(mob);
      this.chaosCastle.mobUids.add(mob.uid);
    });
  }

  onChaosCastleMobKilled(mob, contributorIds = []) {
    if (!this.chaosCastle.active || !mob?.ccEvent) return;
    this.chaosCastle.mobUids.delete(mob.uid);
    for (const pid of contributorIds) this.chaosCastle.participants.add(pid);

    const z = this.world.zones[CHAOS_CASTLE_ARENA.zoneId];
    const alive = z ? z.mobs.filter(m => m.ccEvent && !m.dead).length : 0;
    if (alive > 0) return;

    if (this.chaosCastle.phase < this.chaosCastle.maxPhases) {
      this.chaosCastle.phase++;
      this.chaosCastle.safeRadius = CHAOS_CASTLE_ARENA.phaseRadii[this.chaosCastle.phase - 1] || 13;
      this.spawnChaosCastlePhase(this.chaosCastle.phase);
      const snap = this.getChaosCastleState();
      this.cb.broadcastAll?.({ t: 'chaoscastle_event', ...snap });
      this.cb.broadcastZone?.(CHAOS_CASTLE_ARENA.zoneId, {
        t: 'banner',
        title: `🏰 ¡CHAOS CASTLE FASE ${this.chaosCastle.phase}/3 — EL SUELO COLAPSA!`,
        sub: `Radio seguro reducido a ${this.chaosCastle.safeRadius}m — ¡Acércate al centro!`,
        color: '#c084fc'
      });
    } else {
      this.finishChaosCastle(true);
    }
  }

  finishChaosCastle(victory, nowMs = Date.now()) {
    const z = this.world.zones[CHAOS_CASTLE_ARENA.zoneId];
    if (z) z.mobs = z.mobs.filter(m => !m.ccEvent);

    const zonePlayers = this.cb.getPlayersInZone?.(CHAOS_CASTLE_ARENA.zoneId) || [];
    for (const p of zonePlayers) {
      if (Math.hypot(p.x - CHAOS_CASTLE_ARENA.x, p.z - CHAOS_CASTLE_ARENA.z) <= CHAOS_CASTLE_ARENA.phaseRadii[0] + 10) {
        this.chaosCastle.participants.add(p.id);
      }
    }

    const phase = this.chaosCastle.phase;
    this.chaosCastle.active = false;
    this.chaosCastle.mobUids.clear();
    this.chaosCastle.remain = 0;
    this.chaosCastle.safeRadius = CHAOS_CASTLE_ARENA.phaseRadii[0];
    this.chaosCastle.lastResult = { victory, phase, at: nowMs };

    for (const pid of this.chaosCastle.participants) {
      const p = this.cb.getPlayerById?.(pid);
      if (p) this.cb.onChaosCastleReward?.(p, { victory, phase });
    }
    this.chaosCastle.participants.clear();

    const snap = this.getChaosCastleState();
    this.cb.broadcastAll?.({ t: 'chaoscastle_event', ...snap });
    this.cb.broadcastAll?.({
      t: 'banner',
      title: victory ? '🏰 ¡VICTORIA EN CHAOS CASTLE!' : '🏰 CHAOS CASTLE FINALIZADO',
      sub: victory ? '¡Pieza Ancient garantizada + Seed Sphere otorgadas a los sobrevivientes!' : 'El vacío se ha cerrado sobre Chaos Castle.',
      color: victory ? '#c084fc' : '#f87171'
    });
    if (victory) {
      notifyDiscord('chaos_castle', {
        title: '🏰 ¡Victoria en Chaos Castle!',
        description: 'Los sobrevivientes conquistaron las 3 fases de la plataforma colapsable y reclamaron equipo **Ancient**.',
        color: 'purple'
      });
    }
  }

  stepChaosCastle(dt, nowMs = Date.now()) {
    if (!this.chaosCastle.active) return;
    this.chaosCastle.remain -= dt;
    if (this.chaosCastle.remain <= 0) {
      this.finishChaosCastle(false, nowMs);
      return;
    }
    this.chaosCastle.voidTickCd -= dt;
    if (this.chaosCastle.voidTickCd <= 0) {
      this.chaosCastle.voidTickCd = 1.5;
      const players = this.cb.getPlayersInZone?.(CHAOS_CASTLE_ARENA.zoneId) || [];
      for (const p of players) {
        const dist = Math.hypot(p.x - CHAOS_CASTLE_ARENA.x, p.z - CHAOS_CASTLE_ARENA.z);
        // Only damage players who entered the arena perimeter (> safeRadius and < 52u from arena center)
        if (dist > this.chaosCastle.safeRadius && dist < 52) {
          const dmg = Math.max(18, Math.round((p.maxHp || 240) * 0.12));
          this.cb.sendToPlayer?.(p.id, { t: 'mob_hit', dmg, source: 'Vacío de Chaos Castle', shake: 0.6 });
          this.cb.broadcastZone?.(CHAOS_CASTLE_ARENA.zoneId, {
            t: 'float_text',
            x: p.x,
            y: (p.y || 0) + 2.0,
            z: p.z,
            text: `-${dmg} VACÍO`,
            color: '#c084fc',
            big: true
          });
        }
      }
    }
  }

  // ==================== ILLUSION TEMPLE (RELIQUIAS SAGRADAS — MAPA DEDICADO) ====================
  getIllusionTempleState() {
    const z = this.world.zones[this.illusionTemple.zoneId];
    const aliveMobs = this.illusionTemple.active && z
      ? z.mobs.filter(m => !m.dead && m.itEvent).length
      : 0;
    return {
      active: this.illusionTemple.active,
      zoneId: this.illusionTemple.zoneId,
      name: ILLUSION_TEMPLE_ARENA.name,
      cx: ILLUSION_TEMPLE_ARENA.x,
      cz: ILLUSION_TEMPLE_ARENA.z,
      radius: ILLUSION_TEMPLE_ARENA.radius,
      phase: this.illusionTemple.phase,
      maxPhases: this.illusionTemple.maxPhases,
      relicsSecured: this.illusionTemple.relicsSecured,
      score: this.illusionTemple.score,
      remain: Math.max(0, Math.round(this.illusionTemple.remain)),
      aliveMobs,
      lastResult: this.illusionTemple.lastResult
    };
  }

  triggerIllusionTemple(nowMs = Date.now()) {
    if (this.illusionTemple.active) {
      return { ok: false, active: true, state: this.getIllusionTempleState() };
    }
    const z = this.world.zones[ILLUSION_TEMPLE_ARENA.zoneId];
    if (!z) return { ok: false };
    const players = this.cb.getPlayersInZone?.(ILLUSION_TEMPLE_ARENA.zoneId) || [];
    const scale = Math.max(1, Math.min(5, players.length || 1));

    this.illusionTemple.active = true;
    this.illusionTemple.phase = 1;
    this.illusionTemple.relicsSecured = 0;
    this.illusionTemple.score = 0;
    this.illusionTemple.scale = scale;
    this.illusionTemple.remain = ILLUSION_TEMPLE_ARENA.durationSec;
    this.illusionTemple.mobUids = new Set();
    this.illusionTemple.participants = new Set(players.map(p => p.id));

    this.spawnIllusionTemplePhase(1);
    const snap = this.getIllusionTempleState();
    this.cb.broadcastAll?.({ t: 'illusiontemple_event', ...snap, announce: true });
    this.cb.broadcastAll?.({
      t: 'banner',
      title: '🔮 ¡ILLUSION TEMPLE ABIERTO!',
      sub: `Recupera las 3 Reliquias Sagradas de Miragen en Illusion Temple (${ILLUSION_TEMPLE_ARENA.durationSec}s)!`,
      color: '#38bdf8'
    });
    this.cb.broadcastAll?.({
      t: 'chat',
      channel: 'world',
      text: '🔮 [ILLUSION TEMPLE] ¡Las Reliquias Sagradas de Miragen han despertado en Illusion Temple! Purga las 3 fases de espíritus ilusorios y vence al Guardián de la Reliquia.'
    });
    return { ok: true, state: snap };
  }

  spawnIllusionTemplePhase(phaseNum) {
    const z = this.world.zones[ILLUSION_TEMPLE_ARENA.zoneId];
    if (!z) return;
    const s = this.illusionTemple.scale;
    const hpMult = 0.78 + s * 0.22;
    const list = [];
    if (phaseNum === 1) {
      for (let i = 0; i < 3 + s; i++) list.push('it_sorcerer');
    } else if (phaseNum === 2) {
      for (let i = 0; i < 4 + s; i++) list.push('it_sorcerer');
    } else {
      for (let i = 0; i < 2 + Math.floor(s / 2); i++) list.push('it_sorcerer');
      list.push('it_guardian');
    }
    list.forEach((tplId, i) => {
      const mob = this.world.createMob(ILLUSION_TEMPLE_ARENA.zoneId, tplId, ILLUSION_TEMPLE_ARENA.x, ILLUSION_TEMPLE_ARENA.z, 10, i, list.length);
      mob.noRespawn = true;
      mob.itEvent = true;
      mob.maxHp = Math.max(320, Math.round(mob.maxHp * hpMult));
      mob.hp = mob.maxHp;
      z.mobs.push(mob);
      this.illusionTemple.mobUids.add(mob.uid);
    });
  }

  onIllusionTempleMobKilled(mob, contributorIds = []) {
    if (!this.illusionTemple.active || !mob?.itEvent) return;
    this.illusionTemple.mobUids.delete(mob.uid);
    for (const pid of contributorIds) this.illusionTemple.participants.add(pid);
    this.illusionTemple.score += mob.rank === 'boss' ? 1200 : 280;

    const z = this.world.zones[ILLUSION_TEMPLE_ARENA.zoneId];
    const alive = z ? z.mobs.filter(m => m.itEvent && !m.dead).length : 0;
    if (alive > 0) return;

    this.illusionTemple.relicsSecured = Math.min(this.illusionTemple.maxPhases, this.illusionTemple.phase);
    if (this.illusionTemple.phase < this.illusionTemple.maxPhases) {
      this.illusionTemple.phase++;
      this.spawnIllusionTemplePhase(this.illusionTemple.phase);
      const isFinal = this.illusionTemple.phase === this.illusionTemple.maxPhases;
      this.cb.broadcastAll?.({ t: 'illusiontemple_event', ...this.getIllusionTempleState() });
      this.cb.broadcastZone?.(ILLUSION_TEMPLE_ARENA.zoneId, {
        t: 'banner',
        title: isFinal ? '🔮 ¡ILLUSION TEMPLE — GUARDIÁN DE LA RELIQUIA!' : `🔮 ¡RELIQUIA ${this.illusionTemple.relicsSecured}/3 ASEGURADA!`,
        sub: isFinal ? '¡Derrota al Guardián de la Reliquia para completar el Templo!' : `Fase ${this.illusionTemple.phase}/3 iniciada · Puntos: ${this.illusionTemple.score.toLocaleString()}`,
        color: '#38bdf8'
      });
    } else {
      this.finishIllusionTemple(true);
    }
  }

  finishIllusionTemple(victory, nowMs = Date.now()) {
    const z = this.world.zones[ILLUSION_TEMPLE_ARENA.zoneId];
    if (z) z.mobs = z.mobs.filter(m => !m.itEvent);
    const timeBonus = victory ? Math.round(this.illusionTemple.remain * 14) : 0;
    const totalScore = this.illusionTemple.score + timeBonus;
    const relicsSecured = victory ? this.illusionTemple.maxPhases : this.illusionTemple.relicsSecured;

    const zonePlayers = this.cb.getPlayersInZone?.(ILLUSION_TEMPLE_ARENA.zoneId) || [];
    for (const p of zonePlayers) {
      this.illusionTemple.participants.add(p.id);
    }

    this.illusionTemple.active = false;
    this.illusionTemple.mobUids.clear();
    this.illusionTemple.remain = 0;
    this.illusionTemple.lastResult = { victory, relicsSecured, score: totalScore, at: nowMs };

    for (const pid of this.illusionTemple.participants) {
      const p = this.cb.getPlayerById?.(pid);
      if (p) this.cb.onIllusionTempleReward?.(p, { victory, relicsSecured, score: totalScore });
    }
    this.illusionTemple.participants.clear();

    const snap = this.getIllusionTempleState();
    this.cb.broadcastAll?.({ t: 'illusiontemple_event', ...snap });
    this.cb.broadcastAll?.({
      t: 'banner',
      title: victory ? '🔮 ¡ILLUSION TEMPLE COMPLETADO!' : '🔮 ILLUSION TEMPLE FINALIZADO',
      sub: victory ? `¡3/3 Reliquias Sagradas recuperadas (${totalScore.toLocaleString()} pts) — Box of Kundun +4 y Seed Sphere!` : `Reliquias aseguradas: ${relicsSecured}/3`,
      color: victory ? '#38bdf8' : '#f87171'
    });
    if (victory) {
      notifyDiscord('illusion_temple', {
        title: '🔮 ¡Victoria en Illusion Temple!',
        description: `Los héroes aseguraron las 3 Reliquias Sagradas con **${totalScore.toLocaleString()} pts**.`,
        color: 'cyan'
      });
    }
  }

  stepIllusionTemple(dt, nowMs = Date.now()) {
    if (!this.illusionTemple.active) return;
    this.illusionTemple.remain -= dt;
    if (this.illusionTemple.remain <= 0) {
      this.finishIllusionTemple(false, nowMs);
    }
  }

  // ==================== DOPPELGANGER (DOUBLE GOER — MAPA DEDICADO) ====================
  getDoppelgangerState() {
    const z = this.world.zones[this.doppelganger.zoneId];
    const aliveMobs = this.doppelganger.active && z
      ? z.mobs.filter(m => !m.dead && m.dgEvent).length
      : 0;
    return {
      active: this.doppelganger.active,
      zoneId: this.doppelganger.zoneId,
      name: DOPPELGANGER_ARENA.name,
      cx: DOPPELGANGER_ARENA.x,
      cz: DOPPELGANGER_ARENA.z,
      radius: DOPPELGANGER_ARENA.radius,
      wave: this.doppelganger.wave,
      maxWaves: this.doppelganger.maxWaves,
      score: this.doppelganger.score,
      remain: Math.max(0, Math.round(this.doppelganger.remain)),
      aliveMobs,
      lastResult: this.doppelganger.lastResult
    };
  }

  triggerDoppelganger(nowMs = Date.now()) {
    if (this.doppelganger.active) {
      return { ok: false, active: true, state: this.getDoppelgangerState() };
    }
    const z = this.world.zones[DOPPELGANGER_ARENA.zoneId];
    if (!z) return { ok: false };
    const players = this.cb.getPlayersInZone?.(DOPPELGANGER_ARENA.zoneId) || [];
    const scale = Math.max(1, Math.min(5, players.length || 1));

    this.doppelganger.active = true;
    this.doppelganger.wave = 1;
    this.doppelganger.score = 0;
    this.doppelganger.scale = scale;
    this.doppelganger.remain = DOPPELGANGER_ARENA.durationSec;
    this.doppelganger.mobUids = new Set();
    this.doppelganger.participants = new Set(players.map(p => p.id));

    this.spawnDoppelgangerWave(1);
    const snap = this.getDoppelgangerState();
    this.cb.broadcastAll?.({ t: 'doppelganger_event', ...snap, announce: true });
    this.cb.broadcastAll?.({
      t: 'banner',
      title: '🪞 ¡DOPPELGANGER ABIERTO!',
      sub: `Defiende el portal dimensional contra 3 oleadas e Ice Walker (${DOPPELGANGER_ARENA.durationSec}s)!`,
      color: '#38bdf8'
    });
    this.cb.broadcastAll?.({
      t: 'chat',
      channel: 'world',
      text: '🪞 [DOPPELGANGER] ¡La brecha dimensional se ha abierto en Doppelganger! Detén las oleadas de Slaughterers y derrota a Ice Walker.'
    });
    return { ok: true, state: snap };
  }

  spawnDoppelgangerWave(waveNum) {
    const z = this.world.zones[DOPPELGANGER_ARENA.zoneId];
    if (!z) return;
    const s = this.doppelganger.scale;
    const hpMult = 0.78 + s * 0.22;
    const list = [];
    if (waveNum === 1) {
      for (let i = 0; i < 3 + s; i++) list.push('dg_larva');
      list.push('dg_slaughterer', 'dg_slaughterer');
    } else if (waveNum === 2) {
      for (let i = 0; i < 3 + s; i++) list.push('dg_slaughterer');
      list.push('dg_furious');
    } else {
      list.push('dg_furious', 'dg_slaughterer', 'dg_icewalker');
    }
    list.forEach((tplId, i) => {
      const mob = this.world.createMob(DOPPELGANGER_ARENA.zoneId, tplId, DOPPELGANGER_ARENA.x, DOPPELGANGER_ARENA.z, 10, i, list.length);
      mob.noRespawn = true;
      mob.dgEvent = true;
      mob.maxHp = Math.max(360, Math.round(mob.maxHp * hpMult));
      mob.hp = mob.maxHp;
      z.mobs.push(mob);
      this.doppelganger.mobUids.add(mob.uid);
    });
  }

  onDoppelgangerMobKilled(mob, contributorIds = []) {
    if (!this.doppelganger.active || !mob?.dgEvent) return;
    this.doppelganger.mobUids.delete(mob.uid);
    for (const pid of contributorIds) this.doppelganger.participants.add(pid);
    this.doppelganger.score += mob.rank === 'boss' ? 1600 : mob.rank === 'elite' ? 650 : 320;

    const z = this.world.zones[DOPPELGANGER_ARENA.zoneId];
    const alive = z ? z.mobs.filter(m => m.dgEvent && !m.dead).length : 0;
    if (alive > 0) return;

    if (this.doppelganger.wave < this.doppelganger.maxWaves) {
      this.doppelganger.wave++;
      this.spawnDoppelgangerWave(this.doppelganger.wave);
      const isFinal = this.doppelganger.wave === this.doppelganger.maxWaves;
      this.cb.broadcastAll?.({ t: 'doppelganger_event', ...this.getDoppelgangerState() });
      this.cb.broadcastZone?.(DOPPELGANGER_ARENA.zoneId, {
        t: 'banner',
        title: isFinal ? '🪞 ¡DOPPELGANGER — ICE WALKER HA APARECIDO!' : `🪞 ¡DOPPELGANGER OLEADA ${this.doppelganger.wave}/3!`,
        sub: isFinal ? '¡Elimina a Ice Walker para reclamar el Cofre Dorado de Doppelganger!' : `Puntos: ${this.doppelganger.score.toLocaleString()}`,
        color: '#38bdf8'
      });
    } else {
      this.finishDoppelganger(true);
    }
  }

  finishDoppelganger(victory, nowMs = Date.now()) {
    const z = this.world.zones[DOPPELGANGER_ARENA.zoneId];
    if (z) z.mobs = z.mobs.filter(m => !m.dgEvent);
    const totalScore = this.doppelganger.score + (victory ? Math.round(this.doppelganger.remain * 16) : 0);
    const wave = this.doppelganger.wave;
    for (const p of (this.cb.getPlayersInZone?.(DOPPELGANGER_ARENA.zoneId) || [])) {
      this.doppelganger.participants.add(p.id);
    }
    this.doppelganger.active = false;
    this.doppelganger.mobUids.clear();
    this.doppelganger.remain = 0;
    this.doppelganger.lastResult = { victory, wave, score: totalScore, at: nowMs };

    for (const pid of this.doppelganger.participants) {
      const p = this.cb.getPlayerById?.(pid);
      if (p) this.cb.onDoppelgangerReward?.(p, { victory, wave, score: totalScore });
    }
    this.doppelganger.participants.clear();

    this.cb.broadcastAll?.({ t: 'doppelganger_event', ...this.getDoppelgangerState() });
    this.cb.broadcastAll?.({
      t: 'banner',
      title: victory ? '🪞 ¡VICTORIA EN DOPPELGANGER!' : '🪞 DOPPELGANGER FINALIZADO',
      sub: victory ? `¡Portal sellado (${totalScore.toLocaleString()} pts) — Box of Kundun +4, Creation & Guardian!` : `Oleadas superadas: ${wave}/3`,
      color: victory ? '#38bdf8' : '#f87171'
    });
  }

  stepDoppelganger(dt, nowMs = Date.now()) {
    if (!this.doppelganger.active) return;
    this.doppelganger.remain -= dt;
    if (this.doppelganger.remain <= 0) this.finishDoppelganger(false, nowMs);
  }

  // ==================== IMPERIAL GUARDIAN (FORTALEZA DE GAION — MAPA DEDICADO) ====================
  getImperialGuardianState() {
    const z = this.world.zones[this.imperialGuardian.zoneId];
    const aliveMobs = this.imperialGuardian.active && z
      ? z.mobs.filter(m => !m.dead && m.igEvent).length
      : 0;
    return {
      active: this.imperialGuardian.active,
      zoneId: this.imperialGuardian.zoneId,
      name: IMPERIAL_GUARDIAN_ARENA.name,
      cx: IMPERIAL_GUARDIAN_ARENA.x,
      cz: IMPERIAL_GUARDIAN_ARENA.z,
      radius: IMPERIAL_GUARDIAN_ARENA.radius,
      stage: this.imperialGuardian.stage,
      maxStages: this.imperialGuardian.maxStages,
      score: this.imperialGuardian.score,
      remain: Math.max(0, Math.round(this.imperialGuardian.remain)),
      aliveMobs,
      lastResult: this.imperialGuardian.lastResult
    };
  }

  triggerImperialGuardian(nowMs = Date.now()) {
    if (this.imperialGuardian.active) {
      return { ok: false, active: true, state: this.getImperialGuardianState() };
    }
    const z = this.world.zones[IMPERIAL_GUARDIAN_ARENA.zoneId];
    if (!z) return { ok: false };
    const players = this.cb.getPlayersInZone?.(IMPERIAL_GUARDIAN_ARENA.zoneId) || [];
    const scale = Math.max(1, Math.min(5, players.length || 1));

    this.imperialGuardian.active = true;
    this.imperialGuardian.stage = 1;
    this.imperialGuardian.score = 0;
    this.imperialGuardian.scale = scale;
    this.imperialGuardian.remain = IMPERIAL_GUARDIAN_ARENA.durationSec;
    this.imperialGuardian.mobUids = new Set();
    this.imperialGuardian.participants = new Set(players.map(p => p.id));

    this.spawnImperialGuardianStage(1);
    const snap = this.getImperialGuardianState();
    this.cb.broadcastAll?.({ t: 'imperialguardian_event', ...snap, announce: true });
    this.cb.broadcastAll?.({
      t: 'banner',
      title: '👑 ¡FORTALEZA IMPERIAL ABIERTA!',
      sub: `Asalta los 3 bastiones y vence al Emperador Gaion Kharein (${IMPERIAL_GUARDIAN_ARENA.durationSec}s)!`,
      color: '#f59e0b'
    });
    this.cb.broadcastAll?.({
      t: 'chat',
      channel: 'world',
      text: '👑 [IMPERIAL GUARDIAN] ¡Las puertas de la Fortaleza Imperial se han abierto! Derrota a Destler, Jerint y Gaion Kharein por botín Ancient & Socket.'
    });
    return { ok: true, state: snap };
  }

  spawnImperialGuardianStage(stageNum) {
    const z = this.world.zones[IMPERIAL_GUARDIAN_ARENA.zoneId];
    if (!z) return;
    const s = this.imperialGuardian.scale;
    const hpMult = 0.78 + s * 0.22;
    const list = [];
    if (stageNum === 1) {
      list.push('ig_captain', 'ig_wizard', 'ig_assassin', 'ig_raymond', 'ig_destler');
    } else if (stageNum === 2) {
      list.push('ig_ercanne', 'ig_vermont', 'ig_kato', 'ig_jerint');
    } else {
      list.push('ig_galia', 'ig_captain', 'ig_gaion');
    }
    list.forEach((tplId, i) => {
      const mob = this.world.createMob(IMPERIAL_GUARDIAN_ARENA.zoneId, tplId, IMPERIAL_GUARDIAN_ARENA.x, IMPERIAL_GUARDIAN_ARENA.z, 11, i, list.length);
      mob.noRespawn = true;
      mob.igEvent = true;
      mob.maxHp = Math.max(420, Math.round(mob.maxHp * hpMult));
      mob.hp = mob.maxHp;
      z.mobs.push(mob);
      this.imperialGuardian.mobUids.add(mob.uid);
    });
  }

  onImperialGuardianMobKilled(mob, contributorIds = []) {
    if (!this.imperialGuardian.active || !mob?.igEvent) return;
    this.imperialGuardian.mobUids.delete(mob.uid);
    for (const pid of contributorIds) this.imperialGuardian.participants.add(pid);
    this.imperialGuardian.score += mob.rank === 'boss' ? 2000 : mob.rank === 'elite' ? 800 : 380;

    const z = this.world.zones[IMPERIAL_GUARDIAN_ARENA.zoneId];
    const alive = z ? z.mobs.filter(m => m.igEvent && !m.dead).length : 0;
    if (alive > 0) return;

    if (this.imperialGuardian.stage < this.imperialGuardian.maxStages) {
      this.imperialGuardian.stage++;
      this.spawnImperialGuardianStage(this.imperialGuardian.stage);
      const isFinal = this.imperialGuardian.stage === this.imperialGuardian.maxStages;
      this.cb.broadcastAll?.({ t: 'imperialguardian_event', ...this.getImperialGuardianState() });
      this.cb.broadcastZone?.(IMPERIAL_GUARDIAN_ARENA.zoneId, {
        t: 'banner',
        title: isFinal ? '👑 ¡GAION KHAREIN DESCIENDE AL TRONO!' : `👑 ¡FORTALEZA IMPERIAL — SECTOR ${this.imperialGuardian.stage}/3!`,
        sub: isFinal ? '¡Derrota a Gaion Kharein para conquistar la Fortaleza Imperial!' : `Puntos: ${this.imperialGuardian.score.toLocaleString()}`,
        color: '#f59e0b'
      });
    } else {
      this.finishImperialGuardian(true);
    }
  }

  finishImperialGuardian(victory, nowMs = Date.now()) {
    const z = this.world.zones[IMPERIAL_GUARDIAN_ARENA.zoneId];
    if (z) z.mobs = z.mobs.filter(m => !m.igEvent);
    const totalScore = this.imperialGuardian.score + (victory ? Math.round(this.imperialGuardian.remain * 18) : 0);
    const stage = this.imperialGuardian.stage;
    for (const p of (this.cb.getPlayersInZone?.(IMPERIAL_GUARDIAN_ARENA.zoneId) || [])) {
      this.imperialGuardian.participants.add(p.id);
    }
    this.imperialGuardian.active = false;
    this.imperialGuardian.mobUids.clear();
    this.imperialGuardian.remain = 0;
    this.imperialGuardian.lastResult = { victory, stage, score: totalScore, at: nowMs };

    for (const pid of this.imperialGuardian.participants) {
      const p = this.cb.getPlayerById?.(pid);
      if (p) this.cb.onImperialGuardianReward?.(p, { victory, stage, score: totalScore });
    }
    this.imperialGuardian.participants.clear();

    this.cb.broadcastAll?.({ t: 'imperialguardian_event', ...this.getImperialGuardianState() });
    this.cb.broadcastAll?.({
      t: 'banner',
      title: victory ? '👑 ¡GAION KHAREIN DERROTADO!' : '👑 FORTALEZA IMPERIAL FINALIZADA',
      sub: victory ? `¡Bastión conquistado (${totalScore.toLocaleString()} pts) — Box of Kundun +5 & Sello de Gaion!` : `Sectores superados: ${stage}/3`,
      color: victory ? '#f59e0b' : '#f87171'
    });
  }

  stepImperialGuardian(dt, nowMs = Date.now()) {
    if (!this.imperialGuardian.active) return;
    this.imperialGuardian.remain -= dt;
    if (this.imperialGuardian.remain <= 0) this.finishImperialGuardian(false, nowMs);
  }

  // ==================== ASEDIO COMPACTO DEL VALLE DE LOREN ====================
  ensureMeritRow(player) {
    if (!player?.id) return null;
    let row = this.siege.merits.get(player.id);
    if (!row) {
      row = {
        id: player.id,
        name: player.name || 'Héroe',
        factionId: player.factionId || 'alliance',
        classId: player.classId || 'dk',
        switchSec: 0,
        sealSec: 0,
        interrupts: 0,
        allyHeals: 0,
        kills: 0
      };
      this.siege.merits.set(player.id, row);
    } else {
      row.name = player.name || row.name;
      row.factionId = player.factionId || row.factionId;
    }
    return row;
  }

  creditSiegeMerit(player, kind, amount = 1) {
    if (!player || player.zoneId !== 'loren_pvp') return;
    const row = this.ensureMeritRow(player);
    if (!row) return;
    if (kind === 'kill') row.kills += amount;
    else if (kind === 'interrupt') row.interrupts += amount;
    else if (kind === 'allyHeal') row.allyHeals += amount;
    else if (kind === 'switchSec') row.switchSec += amount;
    else if (kind === 'sealSec') row.sealSec += amount;
  }

  computeMeritScore(row) {
    return Math.round(
      (row.switchSec || 0) * 3 +
      (row.sealSec || 0) * 5 +
      (row.interrupts || 0) * 25 +
      (row.allyHeals || 0) * 22 +
      (row.kills || 0) * 35
    );
  }

  getSortedMerits() {
    return [...this.siege.merits.values()]
      .map(r => ({
        ...r,
        switchSec: Math.round(r.switchSec),
        sealSec: Math.round(r.sealSec),
        score: this.computeMeritScore(r)
      }))
      .sort((a, b) => b.score - a.score);
  }

  stepLorenSiege(dt) {
    const z = this.world.zones.loren_pvp;
    if (!z || !z.capturePoints?.length) return;
    const players = this.cb.getPlayersInZone?.('loren_pvp') || [];
    if (!players.length) return;

    // Adaptive compact siege threshold: 1 switch when < 4 players, both switches when >= 4 players
    this.siege.requiredSwitches = players.length < 4 ? 1 : 2;

    const switches = z.capturePoints.filter(cp => cp.role === 'switch');
    const sealCp = z.capturePoints.find(cp => cp.role === 'seal');

    let alSwitches = 0;
    let lgSwitches = 0;

    for (const cp of switches) {
      const nearAl = [];
      const nearLg = [];
      for (const p of players) {
        if (Math.hypot(p.x - cp.x, p.z - cp.z) < 10.5) {
          if (p.factionId === 'alliance') nearAl.push(p);
          else nearLg.push(p);
        }
      }
      if (nearAl.length > nearLg.length) {
        for (const p of nearAl) this.creditSiegeMerit(p, 'switchSec', dt);
        if (cp.owner !== 'alliance') {
          cp.progress = Math.min(100, (cp.progress || 0) + dt * 28 * (nearAl.length - nearLg.length));
          if (cp.progress >= 100) {
            cp.owner = 'alliance';
            this.cb.broadcastZone?.('loren_pvp', {
              t: 'chat', channel: 'world',
              text: `⚔ [Asedio Loren] ¡La Alianza de la Luz aseguró ${cp.name}!`
            });
          }
        }
      } else if (nearLg.length > nearAl.length) {
        for (const p of nearLg) this.creditSiegeMerit(p, 'switchSec', dt);
        if (cp.owner !== 'legion') {
          cp.progress = Math.min(100, (cp.progress || 0) + dt * 28 * (nearLg.length - nearAl.length));
          if (cp.progress >= 100) {
            cp.owner = 'legion';
            this.cb.broadcastZone?.('loren_pvp', {
              t: 'chat', channel: 'world',
              text: `⚔ [Asedio Loren] ¡La Legión de Kundun aseguró ${cp.name}!`
            });
          }
        }
      }
      if (cp.owner === 'alliance') alSwitches++;
      else if (cp.owner === 'legion') lgSwitches++;
    }

    // Determine which faction unlocked the Central Seal Altar
    let unlockedBy = null;
    if (alSwitches >= this.siege.requiredSwitches && alSwitches > lgSwitches) unlockedBy = 'alliance';
    else if (lgSwitches >= this.siege.requiredSwitches && lgSwitches > alSwitches) unlockedBy = 'legion';
    this.siege.sealUnlockedBy = unlockedBy;

    // Channel the Central Seal Altar when unlocked!
    if (sealCp) {
      const nearAl = [];
      const nearLg = [];
      for (const p of players) {
        if (Math.hypot(p.x - sealCp.x, p.z - sealCp.z) < 11.0) {
          if (p.factionId === 'alliance') nearAl.push(p);
          else nearLg.push(p);
        }
      }

      if (unlockedBy === 'alliance' && nearAl.length > nearLg.length) {
        for (const p of nearAl) this.creditSiegeMerit(p, 'sealSec', dt);
        this.siege.sealProgress.alliance = Math.min(100, this.siege.sealProgress.alliance + dt * (6.5 + (nearAl.length - 1) * 1.5));
        sealCp.owner = 'alliance';
        sealCp.progress = Math.round(this.siege.sealProgress.alliance);
      } else if (unlockedBy === 'legion' && nearLg.length > nearAl.length) {
        for (const p of nearLg) this.creditSiegeMerit(p, 'sealSec', dt);
        this.siege.sealProgress.legion = Math.min(100, this.siege.sealProgress.legion + dt * (6.5 + (nearLg.length - 1) * 1.5));
        sealCp.owner = 'legion';
        sealCp.progress = Math.round(this.siege.sealProgress.legion);
      } else {
        // Contesting/defending the seal still awards seal merit
        if (nearAl.length && nearLg.length) {
          for (const p of nearAl) this.creditSiegeMerit(p, 'sealSec', dt * 0.6);
          for (const p of nearLg) this.creditSiegeMerit(p, 'sealSec', dt * 0.6);
        }
        // Slow decay if faction lost required switches
        if (unlockedBy !== 'alliance' && this.siege.sealProgress.alliance > 0) {
          this.siege.sealProgress.alliance = Math.max(0, this.siege.sealProgress.alliance - dt * 1.5);
        }
        if (unlockedBy !== 'legion' && this.siege.sealProgress.legion > 0) {
          this.siege.sealProgress.legion = Math.max(0, this.siege.sealProgress.legion - dt * 1.5);
        }
        sealCp.progress = Math.round(Math.max(this.siege.sealProgress.alliance, this.siege.sealProgress.legion));
      }
    }

    // Legacy faction score also ticks smoothly from held switches so both Seal capture AND sustained skirmishing advance the round
    z.pvpScore.alliance = Math.min(1000, z.pvpScore.alliance + alSwitches * dt * 6);
    z.pvpScore.legion   = Math.min(1000, z.pvpScore.legion   + lgSwitches * dt * 6);

    const winner = this.siege.sealProgress.alliance >= 100 || z.pvpScore.alliance >= 1000
      ? 'alliance'
      : this.siege.sealProgress.legion >= 100 || z.pvpScore.legion >= 1000
        ? 'legion'
        : null;

    if (winner) {
      const reason = (this.siege.sealProgress[winner] >= 100) ? 'Sello Real completado (100%)' : 'Control total de Loren (1000 pts)';
      const rankedMerits = this.getSortedMerits();
      this.siege.lastSummary = { winner, reason, topMerits: rankedMerits.slice(0, 5), at: Date.now() };

      // Reset round
      z.pvpScore.alliance = 0;
      z.pvpScore.legion = 0;
      this.siege.sealProgress.alliance = 0;
      this.siege.sealProgress.legion = 0;
      this.siege.sealUnlockedBy = null;
      for (const cp of z.capturePoints) {
        cp.owner = 'neutral';
        cp.progress = 0;
      }

      // Reward winners + top role merit contributors (even losing-side defenders with high merit get Vault progress!)
      for (const p of players) {
        const meritRow = rankedMerits.find(m => m.id === p.id);
        if (p.factionId === winner && !p.isGuest && p.accountKey) {
          const updatedChar = this.cb.onPvpVictoryReward?.(p, meritRow) || null;
          this.cb.sendToPlayer?.(p.id, {
            t: 'pvp_victory',
            winner,
            reason,
            merits: rankedMerits.slice(0, 5),
            character: updatedChar
          });
        } else if (meritRow && meritRow.score >= 30 && !p.isGuest && p.accountKey) {
          this.cb.onSiegeMeritReward?.(p, meritRow);
        }
      }

      const mvpTxt = rankedMerits[0]
        ? ` | MVP de Rol: ${rankedMerits[0].name} (${rankedMerits[0].score} pts — Sw:${rankedMerits[0].switchSec}s, Sello:${rankedMerits[0].sealSec}s, Curas:${rankedMerits[0].allyHeals}, Int:${rankedMerits[0].interrupts})`
        : '';
      this.cb.broadcastAll?.({
        t: 'chat', channel: 'system',
        text: `⚔ ¡${winner === 'alliance' ? 'La Alianza de la Luz' : 'La Legión de Kundun'} ganó el Asedio del Valle de Loren (${reason})!${mvpTxt}`
      });
      notifyDiscord('loren_siege', {
        title: `⚔ ¡${winner === 'alliance' ? 'Alianza de la Luz' : 'Legión de Kundun'} conquistó el Valle de Loren!`,
        description: `${reason}${mvpTxt}`,
        color: winner === 'alliance' ? 'cyan' : 'crimson'
      });
      this.siege.merits.clear();
    }
  }

  step(dt, anyOnline, nowMs = Date.now()) {
    this.stepCrywolf(dt, anyOnline, nowMs);
    this.stepDevilSquare(dt, nowMs);
    this.stepChaosCastle(dt, nowMs);
    this.stepIllusionTemple(dt, nowMs);
    this.stepDoppelganger(dt, nowMs);
    this.stepImperialGuardian(dt, nowMs);
    this.stepLorenSiege(dt);
  }
}
