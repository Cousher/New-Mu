// Authoritative Shared World Simulation for MU: Crónicas de Lorencia (7 Zones, Raid Bosses, Threat, Co-op Loot & PvP)
import { ZONES, MOB_TEMPLATES } from '../src/data/world.js';
import { terrainHeight } from '../src/engine/math.js';
import { findNextWaypoint, resolveObstacleCollision } from '../src/game/pathfinding.js';
import { findNearestMuWalkable, isMuSafeZone } from '../src/engine/muMapData.js';

export class WorldSim {
  constructor(callbacks) {
    this.cb = callbacks; // { broadcastZone, broadcastAll, sendToPlayer, getPlayersInZone, getPlayerById }
    this.zones = {};
    this.uidSeq = 1;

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
      name: tpl.name,
      level: tpl.level,
      rank: tpl.rank,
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
      dmg: tpl.dmg, xp: tpl.xp, zen: tpl.zen,
      speed: tpl.speed, range: tpl.range,
      mechanics: tpl.mechanics || [],
      mechCds: {},
      casting: null,
      atkCd: 0,
      stunTimer: 0,
      slowTimer: 0,
      sunderTimer: 0,
      weakTimer: 0,
      aggroTarget: null,
      contributors: new Map(), // playerId -> totalDamage
      dead: false,
      respawnTimer: 0,
      walkPhase: Math.random() * 6,
      swingAnim: 0,
      hitFlash: 0
    };
  }

  getZoneSnapshot(zoneId) {
    const z = this.zones[zoneId];
    if (!z) return null;
    const players = this.cb.getPlayersInZone(zoneId).map(p => ({
      id: p.id,
      name: p.name,
      classId: p.classId,
      factionId: p.factionId,
      level: p.level,
      masterLevel: p.masterLevel || 0,
      hp: p.hp, maxHp: p.maxHp,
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

    const dmg = Math.max(1, Math.min(25000, Math.round(Number(msg.dmg) || 0)));
    mob.hp -= dmg;
    mob.hitFlash = 0.22;
    mob.aggroTarget = player.id;
    mob.contributors.set(player.id, (mob.contributors.get(player.id) || 0) + dmg);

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
    mob.respawnTimer = mob.rank === 'boss' ? 32 : (mob.rank === 'elite' || mob.pvp) ? 14 : 8;

    const zoneDef = ZONES[z.id];
    const contributors = Array.from(mob.contributors.keys());
    if (!contributors.includes(killer.id)) contributors.push(killer.id);
    mob.contributors.clear();

    // Award Personal Loot, XP, Zen, Reputation & Quest Kill Credit to ALL participants!
    for (const pid of contributors) {
      const p = this.cb.getPlayerById(pid);
      if (!p || p.zoneId !== z.id) continue;
      this.cb.sendToPlayer(pid, {
        t: 'mob_reward',
        tplId: mob.tplId,
        mobName: mob.name,
        rank: mob.rank,
        pvp: mob.pvp,
        level: mob.level,
        xp: mob.xp,
        zen: mob.zen,
        repId: zoneDef.repId,
        x: mob.x, z: mob.z,
        partyBonus: contributors.length > 1 ? Math.min(0.5, (contributors.length - 1) * 0.15) : 0
      });
    }

    if (mob.rank === 'boss') {
      const names = contributors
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
      stun: msg.stun ? Math.min(2.0, msg.stun) : 0
    });

    this.cb.broadcastZone('loren_pvp', {
      t: 'float_text',
      x: victim.x, y: victim.y + 1.8, z: victim.z,
      text: `${raw}${msg.tag || ''}`,
      color: '#ff6b6b',
      big: !!msg.big
    });
  }

  // Co-op Fairy Elf Heals & Dark Lord / Elf Auras shared with nearby faction allies!
  handleAllySupport(caster, msg) {
    const allies = this.cb.getPlayersInZone(caster.zoneId)
      .filter(p => p.id !== caster.id && p.factionId === caster.factionId && Math.hypot(p.x - caster.x, p.z - caster.z) <= 22);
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
    for (const zId of Object.keys(this.zones)) {
      const z = this.zones[zId];
      const def = ZONES[zId];
      const players = this.cb.getPlayersInZone(zId);
      if (!players.length) continue; // Zero CPU spent on empty zones!

      // 1. Update Mobs & Shared Raid Boss AI
      for (const m of z.mobs) {
        if (m.dead) {
          m.respawnTimer -= dt;
          if (m.respawnTimer <= 0) {
            m.dead = false;
            m.hp = m.maxHp;
            m.casting = null;
            m.aggroTarget = null;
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

        // Pick best target (highest threat contributor still nearby, else nearest non-safe player)
        let target = null;
        let bestDist = m.rank === 'boss' ? 28 : 16;
        if (m.aggroTarget) {
          const cur = players.find(p => p.id === m.aggroTarget);
          if (cur) {
            const inSafe = isMuSafeZone(zId, cur.x, cur.z);
            const d = Math.hypot(cur.x - m.x, cur.z - m.z);
            if (!inSafe && d < 36) target = cur;
          }
        }
        if (!target) {
          for (const p of players) {
            if (isMuSafeZone(zId, p.x, p.z)) continue;
            const d = Math.hypot(p.x - m.x, p.z - m.z);
            if (d < bestDist) { bestDist = d; target = p; }
          }
          if (target) m.aggroTarget = target.id;
        }

        const distHome = Math.hypot(m.x - m.homeX, m.z - m.homeZ);
        if (!target || (distHome > 46 && m.rank !== 'boss')) {
          m.aggroTarget = null;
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
