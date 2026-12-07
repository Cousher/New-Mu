// Authoritative Shared World Simulation for MU: Crónicas de Lorencia (13 Zones, Raid Bosses, Threat, Golden Invasions, Party Co-op Loot & PvP)
import { ZONES, MOB_TEMPLATES, GOLDEN_INVASION_SPOTS } from '../src/data/world.js';
import { terrainHeight } from '../src/engine/math.js';
import { findNextWaypoint, resolveObstacleCollision } from '../src/game/pathfinding.js';
import { findNearestMuWalkable, isMuSafeZone } from '../src/engine/muMapData.js';

export class WorldSim {
  constructor(callbacks) {
    this.cb = callbacks; // { broadcastZone, broadcastAll, sendToPlayer, getPlayersInZone, getPlayerById, getPartyMemberIds }
    this.zones = {};
    this.uidSeq = 1;
    this.goldenEvent = { active: false, zoneId: null, mobUid: null, mobName: '', label: '', remain: 0, nextIn: 210 };

    for (const zId of Object.keys(ZONES)) {
      this.initZone(zId);
    }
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
      capturePoints: (def.capturePoints || []).map(cp => ({ ...cp })),
      pvpScore: { alliance: 0, legion: 0 }
    };
  }

  createMob(zoneId, tplId, cx, cz, radius, idx = 0, total = 1) {
    const tpl = MOB_TEMPLATES[tplId];
    const def = ZONES[zoneId];
    const angle = total > 1 ? (idx / total) * Math.PI * 2 + (Math.random() - 0.5) * 0.5 : Math.random() * Math.PI * 2;
    const dist = total > 1 ? radius * (0.35 + Math.random() * 0.65) : Math.random() * radius;
    let rx = cx + Math.cos(angle) * dist;
    let rz = cz + Math.sin(angle) * dist;
    const safe = findNearestMuWalkable(zoneId, rx, rz, { avoidSafe: def.type === 'open' || zoneId === 'kanturu', maxRadiusTiles: 16 });
    const x = safe.x, z = safe.z;
    return {
      uid: 'smob_' + (++this.uidSeq),
      tplId,
      modelTpl: tpl.modelTpl || tplId,
      name: tpl.name,
      level: tpl.level,
      rank: tpl.rank,
      golden: !!tpl.golden,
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
      hp: tpl.hp, maxHp: tpl.hp,
      dmg: tpl.dmg, baseDmg: tpl.dmg,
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
      aggroTarget: null,
      threatMap: new Map(),     // playerId -> accumulated threat (WoW Aggro Table)
      contributors: new Map(),  // playerId -> totalDamage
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
    return { ok: true, mob, event: ev };
  }

  getZoneSnapshot(zoneId) {
    const z = this.zones[zoneId];
    if (!z) return null;
    const players = this.cb.getPlayersInZone(zoneId).map(p => ({
      id: p.id,
      name: p.name,
      heroTitle: p.heroTitle || '',
      classId: p.classId,
      factionId: p.factionId,
      partyId: p.partyId || null,
      level: p.level,
      masterLevel: p.masterLevel || 0,
      hp: p.hp, maxHp: p.maxHp,
      sd: p.sd || 0, maxSd: p.maxSd || 100,
      x: p.x, y: p.y, z: p.z, yaw: p.yaw,
      isMoving: p.isMoving,
      sprinting: !!p.sprinting,
      attackAnim: p.attackAnim,
      attackStyle: p.attackStyle || 'slash',
      wingsTier: p.wingsTier || 0,
      wingColor: p.wingColor || null,
      vis: p.vis || null
    }));

    const mobs = z.mobs.map(m => m.dead ? {
      uid: m.uid,
      tplId: m.tplId,
      dead: true
    } : {
      uid: m.uid,
      tplId: m.tplId,
      modelTpl: m.modelTpl || m.tplId,
      golden: !!m.golden,
      boxTier: m.boxTier || 1,
      phaseIdx: m.phaseIdx || 0,
      aggroName: m.aggroTarget ? (this.cb.getPlayerById(m.aggroTarget)?.name || '') : '',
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
      hitFlash: m.hitFlash,
      swingAnim: m.swingAnim,
      casting: m.casting ? {
        name: m.casting.name,
        elapsed: +m.casting.elapsed.toFixed(2),
        duration: m.casting.duration,
        interruptible: m.casting.interruptible
      } : null
    });

    return {
      t: 'zone_snap',
      zoneId,
      players,
      mobs,
      telegraphs: z.telegraphs.map(tg => ({
        name: tg.name, x: tg.x, z: tg.z, radius: tg.radius,
        elapsed: +tg.elapsed.toFixed(2), duration: tg.duration, color: tg.color
      })),
      capturePoints: z.capturePoints,
      pvpScore: z.pvpScore
    };
  }

  // Player attacks a shared world mob or Raid Boss
  handleMobDamage(player, msg) {
    const z = this.zones[player.zoneId];
    if (!z) return;
    const mob = z.mobs.find(m => m.uid === msg.mobUid);
    if (!mob || mob.dead) return;

    const dmg = Math.max(1, Math.min(35000, Math.round(Number(msg.dmg) || 0)));
    mob.hp -= dmg;
    mob.hitFlash = 0.22;
    mob.contributors.set(player.id, (mob.contributors.get(player.id) || 0) + dmg);

    // WoW Real Threat Table & Tank Taunt!
    const threatMult = Math.max(0.25, Math.min(5.0, Number(msg.threatMult) || 1.0));
    if (msg.taunt) {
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

    // WoW Multi-Phase Raid Boss Transitions (65% & 30% HP)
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

    // Interrupt boss cast for EVERYONE in the zone!
    if (msg.interrupt && mob.casting) {
      const spellName = mob.casting.name;
      mob.casting = null;
      z.telegraphs = z.telegraphs.filter(t => t.mobUid !== mob.uid);
      this.cb.broadcastZone(player.zoneId, {
        t: 'combat_event',
        kind: 'interrupt',
        actorName: player.name,
        mobUid: mob.uid,
        mobName: mob.name,
        spellName,
        x: mob.x, y: mob.y, z: mob.z
      });
    }
    if (msg.stun) mob.stunTimer = Math.max(mob.stunTimer, mob.rank === 'boss' ? msg.stun * 0.6 : msg.stun);
    if (msg.slow) mob.slowTimer = Math.max(mob.slowTimer, msg.slow);
    if (msg.debuff === 'sunder') mob.sunderTimer = 8;
    if (msg.debuff === 'weakness') mob.weakTimer = 8;

    // Broadcast hit visual number to other players in the zone
    this.cb.broadcastZone(player.zoneId, {
      t: 'float_text',
      x: mob.x, y: mob.y + mob.scale * 0.6, z: mob.z,
      text: `${dmg}${msg.tag || ''}`,
      color: msg.color || '#f8fafc',
      big: !!msg.big
    }, player.id);

    if (mob.hp <= 0) {
      this.killMob(z, mob, player);
    }
  }

  killMob(z, mob, killer) {
    mob.dead = true;
    mob.hp = 0;
    mob.casting = null;
    mob.aggroTarget = null;
    mob.threatMap.clear();
    mob.respawnTimer = mob.noRespawn ? 1.5 : (mob.rank === 'boss' ? 32 : (mob.rank === 'elite' || mob.pvp) ? 14 : 8);

    const zoneDef = ZONES[z.id];
    const recipients = new Set(mob.contributors.keys());
    if (killer) recipients.add(killer.id);
    // Share XP, Loot & Quest kills with Party members in the same zone!
    const snapshotIds = [...recipients];
    let hasPartyBoost = false;
    for (const pid of snapshotIds) {
      const partyMembers = this.cb.getPartyMemberIds?.(pid) || [];
      let inZoneCount = 0;
      for (const mId of partyMembers) {
        const mp = this.cb.getPlayerById(mId);
        if (mp && mp.zoneId === z.id) {
          recipients.add(mId);
          inZoneCount++;
        }
      }
      if (inZoneCount > 1) hasPartyBoost = true;
    }
    mob.contributors.clear();

    const recList = [...recipients];
    const baseCoopBonus = recList.length > 1 ? Math.min(0.35, (recList.length - 1) * 0.15) : 0;
    const partyBonus = Math.min(0.55, baseCoopBonus + (hasPartyBoost ? 0.25 : 0));

    // Award Personal Loot, XP, Zen, Reputation & Quest Kill Credit to ALL participants + Party!
    for (const pid of recList) {
      const p = this.cb.getPlayerById(pid);
      if (!p || p.zoneId !== z.id) continue;
      this.cb.sendToPlayer(pid, {
        t: 'mob_reward',
        tplId: mob.tplId,
        mobName: mob.name,
        rank: mob.rank,
        golden: !!mob.golden,
        boxTier: mob.boxTier || 1,
        pvp: mob.pvp,
        level: mob.level,
        xp: mob.xp,
        zen: mob.zen,
        repId: zoneDef.repId,
        x: mob.x, z: mob.z,
        partyBonus
      });
    }

    // Valle de Loren PvP NPC Champion kill -> award Faction Score!
    if (z.id === 'loren_pvp' && mob.pvp && killer) {
      if (killer.factionId === 'alliance') z.pvpScore.alliance = Math.min(1000, z.pvpScore.alliance + 150);
      else z.pvpScore.legion = Math.min(1000, z.pvpScore.legion + 150);
      this.cb.broadcastZone('loren_pvp', {
        t: 'chat', channel: 'combat',
        text: `⚔ [Valle de Loren] ¡${killer.name} abatió a ${mob.name}! (+150 pts de Facción)`
      });
    }

    // Blood Castle Crystal Gate Shattered!
    if (mob.tplId === 'crystal_gate') {
      this.cb.broadcastZone(z.id, {
        t: 'banner',
        title: '✦ ¡PUERTA DE CRISTAL DESTRUIDA!',
        sub: '¡El escudo del Ángel Caído se rompió! Ahora recibe 100% de daño.',
        color: '#67e8f9'
      });
    }

    // Golden Invasion Mob Defeated!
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

  // Real Player vs Player combat in Valle de Loren!
  handlePvpHit(attacker, msg) {
    if (attacker.zoneId !== 'loren_pvp') return;
    const victim = this.cb.getPlayerById(msg.targetPlayerId);
    if (!victim || victim.zoneId !== 'loren_pvp') return;
    if (victim.factionId === attacker.factionId) return; // Same faction cannot harm each other

    const dist = Math.hypot(victim.x - attacker.x, victim.z - attacker.z);
    if (dist > 34) return;

    const raw = Math.max(5, Math.min(4000, Math.round((Number(msg.dmg) || 20) * 0.45)));
    this.cb.sendToPlayer(victim.id, {
      t: 'pvp_incoming',
      fromId: attacker.id,
      fromName: attacker.name,
      dmg: raw,
      skillName: msg.skillName || 'Ataque PvP',
      stun: msg.stun ? Math.min(2.0, msg.stun) : 0,
      bypassSd: !!msg.bypassSd
    });

    this.cb.broadcastZone('loren_pvp', {
      t: 'float_text',
      x: victim.x, y: victim.y + 1.8, z: victim.z,
      text: `${raw}${msg.tag || ''}`,
      color: '#ff6b6b',
      big: !!msg.big
    });
  }

  // Co-op Fairy Elf Heals & Dark Lord / DK / Elf Auras shared with Party + nearby faction allies!
  handleAllySupport(caster, msg) {
    const partySet = new Set(this.cb.getPartyMemberIds?.(caster.id) || []);
    const allies = this.cb.getPlayersInZone(caster.zoneId)
      .filter(p => p.id !== caster.id && (partySet.has(p.id) || p.factionId === caster.factionId) && Math.hypot(p.x - caster.x, p.z - caster.z) <= 26);
    for (const ally of allies) {
      this.cb.sendToPlayer(ally.id, {
        t: 'ally_support_rx',
        fromName: caster.name,
        healPct: msg.healPct || 0,
        buff: msg.buff || null
      });
    }
  }

  step(dt) {
    // Global Golden Invasion Event Timer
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
      if (!players.length) continue; // Zero CPU spent on empty zones!

      let pruneDeadNoRespawn = false;

      // 1. Update Mobs & Shared Raid Boss AI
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
        if (m.stunTimer > 0) { m.stunTimer = Math.max(0, m.stunTimer - dt); continue; }
        if (m.slowTimer > 0) m.slowTimer = Math.max(0, m.slowTimer - dt);
        if (m.sunderTimer > 0) m.sunderTimer = Math.max(0, m.sunderTimer - dt);
        if (m.weakTimer > 0) m.weakTimer = Math.max(0, m.weakTimer - dt);
        if (m.atkCd > 0) m.atkCd = Math.max(0, m.atkCd - dt);
        for (const mk of Object.keys(m.mechCds)) m.mechCds[mk] = Math.max(0, m.mechCds[mk] - dt);

        // Pick best target from WoW Threat Table (highest threat valid player nearby), else nearest non-safe player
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
        } else {
          let bestDist = m.rank === 'boss' ? 28 : 16;
          for (const p of players) {
            if (isMuSafeZone(zId, p.x, p.z)) continue;
            const d = Math.hypot(p.x - m.x, p.z - m.z);
            if (d < bestDist) { bestDist = d; target = p; }
          }
          if (target) m.aggroTarget = target.id;
        }

        const distHome = Math.hypot(m.x - m.homeX, m.z - m.homeZ);
        if (!target || (distHome > 46 && m.rank !== 'boss' && !m.golden)) {
          m.aggroTarget = null;
          m.threatMap.clear();
          m.casting = null;
          if (distHome > m.homeR + 3 && m.speed > 0) {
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

        // Boss/Elite Casting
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
              this.cb.sendToPlayer(target.id, { t: 'mob_hit', dmg: Math.round(m.dmg * mech.dmgMult), source: `${m.name}: ${mech.name}` });
              this.cb.broadcastZone(zId, { t: 'vfx', kind: 'pillar', x: target.x, y: target.y, z: target.z, color: mech.color, radius: 2.2, life: 0.55 });
            }
          }
          continue;
        }

        // Trigger Boss / Elite Mechanics
        if (m.mechanics.length && dist < 24) {
          for (const mech of m.mechanics) {
            if ((m.mechCds[mech.name] || 0) <= 0) {
              if (mech.type === 'heal_interrupt' && m.hp / m.maxHp > 0.72) continue;
              m.mechCds[mech.name] = mech.cd;
              m.casting = { mech, name: mech.name, elapsed: 0, duration: mech.cast, interruptible: mech.type !== 'aoe_ground' };
              if (mech.type === 'aoe_ground') {
                z.telegraphs.push({
                  mobUid: m.uid, name: mech.name,
                  x: target.x, z: target.z, radius: mech.radius,
                  elapsed: 0, duration: mech.cast,
                  dmg: Math.round(m.dmg * mech.dmgMult),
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

        // Chase (A* obstacle-aware navigation) or Melee/Ranged Attack
        if (dist > m.range && m.speed > 0) {
          const spd = m.speed * (m.slowTimer > 0 ? 0.5 : 1.0);
          const wp = findNextWaypoint(zId, m.x, m.z, target.x, target.z);
          const wx = wp.x - m.x, wz = wp.z - m.z;
          const wd = Math.hypot(wx, wz) || 1;
          const pos = resolveObstacleCollision(zId, m.x + (wx / wd) * spd * dt, m.z + (wz / wd) * spd * dt, 0.75 * m.scale, m.x, m.z);
          m.x = pos.x; m.z = pos.z;
          m.yaw = Math.atan2(wx, wz);
          m.y = terrainHeight(zId, m.x, m.z);
        } else if (m.atkCd <= 0) {
          m.atkCd = 1.65;
          m.swingAnim = 1.0;
          const raw = Math.round(m.dmg * (m.weakTimer > 0 ? 0.72 : 1.0) * (0.88 + Math.random() * 0.24));
          this.cb.sendToPlayer(target.id, { t: 'mob_hit', dmg: raw, source: m.name, mobUid: m.uid });
        }
      }

      if (pruneDeadNoRespawn) {
        z.mobs = z.mobs.filter(m => !(m.dead && m.noRespawn && m.respawnTimer <= 0));
      }

      // 2. Shared Ground Telegraphs (affect ALL players standing in the zone!)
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
              this.cb.sendToPlayer(p.id, { t: 'mob_hit', dmg: tg.dmg, source: tg.name, shake: 0.85 });
            }
          }
        }
      }

      // 3. Shared Valle de Loren PvP Altars & Faction Scoreboard!
      if (zId === 'loren_pvp' && z.capturePoints.length) {
        let al = 0, lg = 0;
        for (const cp of z.capturePoints) {
          let nearAl = 0, nearLg = 0;
          for (const p of players) {
            if (Math.hypot(p.x - cp.x, p.z - cp.z) < 6.8) {
              if (p.factionId === 'alliance') nearAl++; else nearLg++;
            }
          }
          if (nearAl > nearLg && cp.owner !== 'alliance') {
            cp.progress = Math.min(100, cp.progress + dt * 26 * (nearAl - nearLg));
            if (cp.progress >= 100) {
              cp.owner = 'alliance';
              this.cb.broadcastZone(zId, { t: 'chat', channel: 'world', text: `⚔ [Valle de Loren] ¡La Alianza de la Luz capturó ${cp.name}!` });
            }
          } else if (nearLg > nearAl && cp.owner !== 'legion') {
            cp.progress = Math.min(100, cp.progress + dt * 26 * (nearLg - nearAl));
            if (cp.progress >= 100) {
              cp.owner = 'legion';
              this.cb.broadcastZone(zId, { t: 'chat', channel: 'world', text: `⚔ [Valle de Loren] ¡La Legión de Kundun capturó ${cp.name}!` });
            }
          }
          if (cp.owner === 'alliance') al++;
          else if (cp.owner === 'legion') lg++;
        }
        z.pvpScore.alliance = Math.min(1000, z.pvpScore.alliance + al * dt * 9);
        z.pvpScore.legion   = Math.min(1000, z.pvpScore.legion   + lg * dt * 9);

        if (z.pvpScore.alliance >= 1000 || z.pvpScore.legion >= 1000) {
          const winner = z.pvpScore.alliance >= 1000 ? 'alliance' : 'legion';
          z.pvpScore.alliance = 0;
          z.pvpScore.legion = 0;
          for (const p of players) {
            if (p.factionId === winner) {
              this.cb.sendToPlayer(p.id, { t: 'pvp_victory', winner });
            }
          }
          this.cb.broadcastAll({
            t: 'chat', channel: 'system',
            text: `⚔ ¡${winner === 'alliance' ? 'La Alianza de la Luz' : 'La Legión de Kundun'} ganó la batalla en el Valle de Loren!`
          });
        }
      }
    }
  }
}
