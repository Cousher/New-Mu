// Collective Realm Events Engine:
// 1. Defensa Cooperativa de Crywolf (2 Altares del Lobo, 3 oleadas escaladas 1..5+ defensores, Balgass + Bendición de Crywolf 30 min)
// 2. Asedio Compacto del Valle de Loren (Switch Norte + Switch Sur -> Sello Real + Marcador de Méritos por Rol)
import { CRYWOLF_ALTARS, ZONES } from '../src/data/world.js';
import { terrainHeight } from '../src/engine/math.js';

export const CRYWOLF_BLESSING_MS = 30 * 60 * 1000;
export const CRYWOLF_INTERVAL_SEC = 480; // Every 8 minutes when players are online
export const CRYWOLF_MAX_DURATION_SEC = 240;

export class WorldEventsManager {
  constructor(worldSim, callbacks = {}) {
    this.world = worldSim;
    this.cb = callbacks;

    this.crywolf = {
      active: false,
      zoneId: 'lorencia',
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

  // ==================== DEFENSA COOPERATIVA DE CRYWOLF ====================
  triggerCrywolf(nowMs = Date.now()) {
    if (this.crywolf.active) {
      return { ok: false, active: true, state: this.getCrywolfState(nowMs) };
    }
    const z = this.world.zones.lorencia;
    if (!z) return { ok: false };

    const playersInZone = this.cb.getPlayersInZone?.('lorencia') || [];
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
      sub: `Protege los 2 Altares del Lobo en Lorencia (Oleada 1/3 · Escala ${scale}x) para activar la Bendición +10% Chaos!`,
      color: '#f59e0b'
    });
    this.cb.broadcastAll?.({
      t: 'chat',
      channel: 'world',
      text: `🐺 [CRYWOLF] ¡Balgass marcha sobre los Altares del Lobo al Este y Sur de Lorencia! Defiende al menos 1 altar durante 3 oleadas para activar la Bendición del Reino (+10% Chaos Machine y +10% Joyas durante 30 min).`
    });
    return { ok: true, state: snap };
  }

  spawnCrywolfWave(waveNum) {
    const z = this.world.zones.lorencia;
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
      const mob = this.world.createMob('lorencia', tplId, targetAltar.spawnX, targetAltar.spawnZ, 5, i, toSpawn.length);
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

    const z = this.world.zones.lorencia;
    const remainingAlive = z ? z.mobs.filter(m => m.crywolfEvent && !m.dead).length : 0;
    if (remainingAlive > 0) return;

    if (this.crywolf.wave < this.crywolf.maxWaves) {
      this.crywolf.wave++;
      this.spawnCrywolfWave(this.crywolf.wave);
      const isBossWave = this.crywolf.wave === this.crywolf.maxWaves;
      this.cb.broadcastAll?.({ t: 'crywolf_event', ...this.getCrywolfState() });
      this.cb.broadcastZone?.('lorencia', {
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
    const z = this.world.zones.lorencia;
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

    // Also include defenders currently standing near an altar in Lorencia
    const zonePlayers = this.cb.getPlayersInZone?.('lorencia') || [];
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
        sub: `¡Bendición del Reino ACTIVA 30 min (+10% Chaos Machine y +10% Drop de Joyas)! (${intactAltars}/2 Altares intactos)`,
        color: '#4ade80'
      });
      this.cb.broadcastAll?.({
        t: 'chat',
        channel: 'system',
        text: `🐺 [CRYWOLF] ¡Los héroes rechazaron a Balgass con ${intactAltars}/2 Altares intactos! Bendición de Crywolf activa por 30 min (+10% éxito en Chaos Machine +10% drop de Joyas).`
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
        text: '🐺 [CRYWOLF] Los Altares del Lobo cayeron ante Balgass. La Bendición de Crywolf no pudo activarse.'
      });
    }
  }

  stepCrywolf(dt, anyOnline, nowMs = Date.now()) {
    if (!this.crywolf.active) {
      if (anyOnline) {
        this.crywolf.nextIn -= dt;
        if (this.crywolf.nextIn <= 0) {
          this.crywolf.nextIn = CRYWOLF_INTERVAL_SEC;
          const lorPlayers = this.cb.getPlayersInZone?.('lorencia') || [];
          if (lorPlayers.length > 0) this.triggerCrywolf(nowMs);
        }
      }
      return;
    }

    this.crywolf.remain -= dt;
    if (this.crywolf.remain <= 0) {
      this.finishCrywolf(false, nowMs);
      return;
    }

    const z = this.world.zones.lorencia;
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
        m.y = terrainHeight('lorencia', m.x, m.z);
        m.yaw = Math.atan2(dx, dz);
      } else if (m.atkCd <= 0) {
        m.atkCd = 1.85;
        m.swingAnim = 1.0;
        const dmg = Math.max(15, Math.round((m.dmg || 30) * 1.15));
        altar.hp = Math.max(0, altar.hp - dmg);
        this.cb.broadcastZone?.('lorencia', {
          t: 'float_text',
          x: altar.x,
          y: terrainHeight('lorencia', altar.x, altar.z) + 2.4,
          z: altar.z,
          text: `-${dmg} ALTAR`,
          color: '#f87171',
          big: true
        });
        if (altar.hp <= 0) {
          this.cb.broadcastZone?.('lorencia', {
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
      this.siege.merits.clear();
    }
  }

  step(dt, anyOnline, nowMs = Date.now()) {
    this.stepCrywolf(dt, anyOnline, nowMs);
    this.stepLorenSiege(dt);
  }
}
