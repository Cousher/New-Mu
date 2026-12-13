// WebSocket World, Movement, Combat, Events, Mythic+, Abyss, Chat & Economy Handlers
import { evaluateChatSpam } from '../../shared/escape.js';
import {
  validateMoveStep,
  MAX_MYTHIC_LEVEL,
  ABYSS_START_COOLDOWN_MS
} from '../../shared/rules.js';
import {
  executeEconomyAction,
  loadLiveChar,
  onServerZoneVisited,
  syncSessionFromChar,
  setAbyssCompanionRole
} from '../economy.js';
import {
  ZONES,
  MYTHIC_ZONES,
  ABYSS_MAX_TIER,
  ABYSS_TIERS,
  COMPANION_ROLES,
  findWarpById
} from '../../src/data/world.js';
import { CLASS_DATA, FACTION_DATA } from '../../src/data/classes.js';
import { terrainHeight } from '../../src/engine/math.js';

export function createWorldHandlers(ctx) {
  const {
    db,
    world,
    trades,
    eventCooldowns,
    getPlayersInZone,
    broadcastZone,
    broadcastAll,
    broadcastRoster,
    syncParty,
    recordAntiCheat
  } = ctx;

  const executeValidatedZoneTransition = (session, ws, targetZoneId, via = 'portal', opts = null) => {
    const zDef = ZONES[targetZoneId];
    if (!zDef) return false;
    const nowMs = Date.now();
    const curDef = ZONES[session.zoneId];
    const reqGateId = opts?.gateId || '';
    const reqWarpId = opts?.warpId || '';
    const sameZone = targetZoneId === session.zoneId;

    // Locate specific physical portal (if gateId provided) or nearest matching portal to targetZoneId
    const curPortals = curDef?.portals || [];
    let matchedGate = null;
    if (reqGateId) {
      const candidate = curPortals.find(pt => pt.id === reqGateId && pt.target === targetZoneId);
      if (candidate && Math.hypot(candidate.x - session.x, candidate.z - session.z) <= 18) {
        matchedGate = candidate;
      }
    } else {
      matchedGate = curPortals.find(pt => pt.target === targetZoneId && Math.hypot(pt.x - session.x, pt.z - session.z) <= 18) || null;
    }
    const nearPortal = !!matchedGate;

    // Locate authorized Move.txt sub-warp destination (e.g. Lost Tower 2..7, Dungeon 2..3, Devias 2..4)
    const matchedWarp = reqWarpId ? findWarpById(targetZoneId, reqWarpId) : null;

    // Same-zone travel is ONLY permitted via an adjacent physical same-map gate OR an authorized Move.txt sub-warp (never raw same-zone teleport!)
    if (sameZone && !matchedGate && !matchedWarp) {
      return false;
    }
    if (sameZone && matchedWarp && !matchedGate && !session.isAdmin) {
      if (session._lastWarpAt && (nowMs - session._lastWarpAt) < 12000) {
        ws.send({ t: 'pos_correct', zoneId: session.zoneId, x: session.x, y: session.y, z: session.z });
        return false;
      }
    }

    const baseReqLv = matchedWarp?.minLv ?? matchedGate?.minLv ?? zDef.reqLv ?? zDef.minLv ?? 1;
    const minAllowedLv = Math.max(1, baseReqLv - 5);

    if (!session.isAdmin && targetZoneId !== 'lorencia') {
      const altFreeBypass = !!(session.altFreeMode && zDef.type === 'open');
      if ((session.level || 1) < minAllowedLv && !nearPortal && !altFreeBypass) {
        recordAntiCheat(session, 'zone_minlv', `zone=${targetZoneId} lv=${session.level} req=${minAllowedLv}`);
        ws.send({
          t: 'chat',
          channel: 'system',
          text: `⛔ [${zDef.name}] Requiere al menos Nivel ${minAllowedLv} para viajar directamente.`
        });
        ws.send({ t: 'pos_correct', zoneId: session.zoneId, x: session.x, y: session.y, z: session.z });
        return false;
      }
      if (via === 'move_raw' && !nearPortal && !(session.allowTeleportUntil && nowMs < session.allowTeleportUntil)) {
        recordAntiCheat(session, 'unauth_zone_jump', `from=${session.zoneId} to=${targetZoneId}`);
        ws.send({ t: 'pos_correct', zoneId: session.zoneId, x: session.x, y: session.y, z: session.z });
        return false;
      }
    }

    // Authoritative landing point: Gate.txt target coords > Move.txt warp coords > Zone spawn
    const destX = Number.isFinite(matchedGate?.destX)
      ? matchedGate.destX
      : (matchedWarp ? matchedWarp.x : zDef.spawn.x);
    const destZ = Number.isFinite(matchedGate?.destZ)
      ? matchedGate.destZ
      : (matchedWarp ? matchedWarp.z : zDef.spawn.z);
    const destY = terrainHeight(targetZoneId, destX, destZ);

    const oldZone = session.zoneId;
    if (oldZone !== targetZoneId) {
      trades.cancelTradeForPlayer(session.id, 'Intercambio cancelado al cambiar de zona.');
    }
    if (sameZone && matchedWarp && !matchedGate) {
      session._lastWarpAt = nowMs;
    }
    session.zoneId = targetZoneId;
    session.x = destX;
    session.z = destZ;
    session.y = destY;
    session.allowTeleportUntil = nowMs + 4500;
    session.serverTeleportTarget = { x: destX, z: destZ, zoneId: targetZoneId };
    session.lastMoveAt = nowMs;
    session._deltaCache = null;
    if (oldZone !== targetZoneId) {
      const updatedChar = onServerZoneVisited(session, session.zoneId, db);
      if (updatedChar) ws.send({ t: 'char_sync', character: updatedChar });
    }
    ws.send(world.getZoneSnapshot(session.zoneId, session));
    if (sameZone || Number.isFinite(matchedGate?.destX) || matchedWarp) {
      ws.send({ t: 'pos_correct', zoneId: session.zoneId, x: destX, y: destY, z: destZ });
    }
    if (session.partyId) syncParty(session.partyId);
    broadcastRoster();
    return true;
  };

  const ZONE_EVENT_SPECS = {
    trigger_devilsquare: {
      zoneId: 'devilsquare', cdKey: 'devilSquareAt', label: '😈 [DEVIL SQUARE]', cdMsg: 'Las puertas se recargarán en',
      getState: () => world.getDevilSquareState(), trigger: () => world.triggerDevilSquare(),
      activeMsg: s => `😈 [DEVIL SQUARE] Ya está activo en Devil Square (Oleada ${s.wave}/4, ${s.remain}s rest.).`
    },
    trigger_chaoscastle: {
      zoneId: 'chaoscastle', cdKey: 'chaosCastleAt', label: '🏰 [CHAOS CASTLE]', cdMsg: 'La fortaleza abrirá nuevamente en',
      getState: () => world.getChaosCastleState(), trigger: () => world.triggerChaosCastle(),
      activeMsg: s => `🏰 [CHAOS CASTLE] Ya está activo en Chaos Castle (Fase ${s.phase}/3, radio seguro ${s.safeRadius}m).`
    },
    trigger_illusiontemple: {
      zoneId: 'illusiontemple', cdKey: 'illusionTempleAt', label: '🔮 [ILLUSION TEMPLE]', cdMsg: 'El templo reabrirá en',
      getState: () => world.getIllusionTempleState(), trigger: () => world.triggerIllusionTemple(),
      activeMsg: s => `🔮 [ILLUSION TEMPLE] Ya está activo en Illusion Temple (Fase ${s.phase}/3, ${s.remain}s rest.).`
    },
    trigger_doppelganger: {
      zoneId: 'doppelganger', cdKey: 'doppelgangerAt', label: '🪞 [DOPPELGANGER]', cdMsg: 'La brecha dimensional reabrirá en',
      getState: () => world.getDoppelgangerState(), trigger: () => world.triggerDoppelganger(),
      activeMsg: s => `🪞 [DOPPELGANGER] Ya está activo en Doppelganger (Oleada ${s.wave}/3, ${s.remain}s rest.).`
    },
    trigger_imperialguardian: {
      zoneId: 'imperialguardian', cdKey: 'imperialGuardianAt', label: '👑 [IMPERIAL GUARDIAN]', cdMsg: 'La fortaleza reabrirá en',
      getState: () => world.getImperialGuardianState(), trigger: () => world.triggerImperialGuardian(),
      activeMsg: s => `👑 [IMPERIAL GUARDIAN] Ya está activo en Fortaleza Imperial (Sector ${s.stage}/3, ${s.remain}s rest.).`
    }
  };

  const handleZoneEventTrigger = (session, msg, ws) => {
    const spec = ZONE_EVENT_SPECS[msg.t];
    if (!spec) return;
    const zDef = ZONES[spec.zoneId];
    const nowMs = Date.now();
    if (!session.isAdmin && session.zoneId !== spec.zoneId) {
      ws.send({ t: 'chat', channel: 'system', text: `⛔ ${spec.label} Debes entrar primero a ${zDef?.name || spec.zoneId} para iniciar este evento.` });
      return;
    }
    const EVENT_CD_MS = 180000;
    const lastAt = eventCooldowns[spec.cdKey] || 0;
    if (!session.isAdmin && lastAt && (nowMs - lastAt) < EVENT_CD_MS && !spec.getState()?.active) {
      const waitSec = Math.ceil((EVENT_CD_MS - (nowMs - lastAt)) / 1000);
      ws.send({ t: 'chat', channel: 'system', text: `${spec.label} ${spec.cdMsg} ${waitSec}s.` });
      return;
    }
    const res = spec.trigger();
    if (res.ok) {
      eventCooldowns[spec.cdKey] = nowMs;
      for (const p of getPlayersInZone(spec.zoneId)) {
        p.ws.send(world.getZoneSnapshot(spec.zoneId, p));
      }
    } else if (res.active) {
      ws.send({ t: 'chat', channel: 'world', text: spec.activeMsg(res.state) });
    }
  };

  return new Map([
    ['ping', (_session, msg, ws) => {
      ws.send({ t: 'pong', c: msg.c, s: Date.now() });
    }],

    ['zone_travel', (session, msg, ws) => {
      if (!ZONES[msg.zoneId]) return;
      if (msg.zoneId === session.zoneId && !msg.gateId && !msg.warpId) return;
      executeValidatedZoneTransition(session, ws, msg.zoneId, msg.via || 'map', {
        gateId: msg.gateId || '',
        warpId: msg.warpId || ''
      });
    }],

    ['move', (session, msg, ws) => {
      const now = Date.now();
      const dtSec = (now - session.lastMoveAt) / 1000;
      session.lastMoveAt = now;

      const changedZone = ZONES[msg.zoneId] && msg.zoneId !== session.zoneId;
      if (changedZone) {
        if (!executeValidatedZoneTransition(session, ws, msg.zoneId, 'move_raw')) return;
      } else {
        let hasServerGrant = Boolean(session.allowTeleportUntil && now < session.allowTeleportUntil);
        let tpTarget = hasServerGrant && session.serverTeleportTarget?.zoneId === session.zoneId
          ? session.serverTeleportTarget
          : null;
        if (hasServerGrant && !tpTarget) hasServerGrant = false;
        const curSpawn = ZONES[session.zoneId]?.spawn;
        if (!hasServerGrant && msg.teleportReason === 'portal' && curSpawn && Math.hypot(msg.x - curSpawn.x, msg.z - curSpawn.z) <= 5.0) {
          if (!session._lastTownSnapAt || (now - session._lastTownSnapAt) >= 12000) {
            session._lastTownSnapAt = now;
            hasServerGrant = true;
            tpTarget = { x: curSpawn.x, z: curSpawn.z, zoneId: session.zoneId };
          }
        }
        if (msg.teleportReason === 'blink') {
          const blinkSkill = (CLASS_DATA[session.classId]?.skills || []).find(sk => sk.type === 'blink');
          const blinkCdMs = blinkSkill ? Math.round((blinkSkill.cd || 9) * 1000 * 0.55) : Infinity;
          if (!blinkSkill || (session._lastBlinkAt && now - session._lastBlinkAt < blinkCdMs)) {
            recordAntiCheat(session, 'fake_blink', `class=${session.classId}`);
            ws.send({ t: 'pos_correct', zoneId: session.zoneId, x: session.x, y: session.y, z: session.z });
            return;
          }
        }
        const spdCheck = validateMoveStep(
          { x: session.x, z: session.z },
          { x: msg.x, z: msg.z },
          dtSec,
          {
            sprinting: msg.sprinting,
            teleportReason: msg.teleportReason,
            moveSpdMult: session.moveSpdMult || 1.0,
            serverTeleportGrant: hasServerGrant,
            serverTeleportTarget: tpTarget
          }
        );
        if (!spdCheck.ok) {
          const alertKind = msg.teleportReason && msg.teleportReason !== 'blink' ? 'fake_teleport' : 'speed_hack';
          recordAntiCheat(session, alertKind, `dist=${spdCheck.actualDist.toFixed(1)} > max=${spdCheck.maxDist.toFixed(1)} in ${dtSec.toFixed(2)}s`);
          ws.send({ t: 'pos_correct', zoneId: session.zoneId, x: session.x, y: session.y, z: session.z });
          return;
        }
        if (msg.teleportReason === 'blink') session._lastBlinkAt = now;
        if (spdCheck.usedTeleportGrant) {
          session.allowTeleportUntil = 0;
          session.serverTeleportTarget = null;
        }
        session.x = msg.x;
        session.y = msg.y;
        session.z = msg.z;
      }

      session.yaw = msg.yaw;
      session.isMoving = msg.isMoving;
      session.sprinting = msg.sprinting;
      session.attackAnim = msg.attackAnim;
      if (msg.attackStyle) session.attackStyle = msg.attackStyle;
      if (msg.vis) session.vis = msg.vis;
    }],

    ['trigger_invasion', (session, msg, ws) => {
      if (!session.isAdmin) {
        ws.send({ t: 'chat', channel: 'system', text: '⛔ Solo los Administradores pueden invocar una Invasión Dorada manualmente (ocurren automáticamente cada 4 minutos).' });
        return;
      }
      const zId = ZONES[msg.zoneId] ? msg.zoneId : session.zoneId;
      const res = world.triggerGoldenInvasion(zId, { x: session.x, z: session.z });
      if (res.ok) {
        db.logAdminAction(session.accountKey || session.name, 'trigger_invasion', zId, res.event.mobName);
        for (const p of getPlayersInZone(res.event.zoneId)) {
          p.ws.send(world.getZoneSnapshot(res.event.zoneId, p));
        }
      } else if (res.active) {
        ws.send({ t: 'chat', channel: 'world', text: `★ [INVASIÓN DORADA] Ya está activa: ${res.event.mobName} en ${res.event.label}.` });
      }
    }],

    ['trigger_crywolf', (session, _msg, ws) => {
      if (!session.isAdmin) {
        ws.send({ t: 'chat', channel: 'system', text: '⛔ Solo los Administradores pueden iniciar Crywolf manualmente (ocurre automáticamente cada 8 minutos en Fortaleza de Crywolf).' });
        return;
      }
      const res = world.triggerCrywolf();
      if (res.ok) {
        db.logAdminAction(session.accountKey || session.name, 'trigger_crywolf', 'crywolf', `scale=${res.state.scale}`);
        for (const p of getPlayersInZone('crywolf')) {
          p.ws.send(world.getZoneSnapshot('crywolf', p));
        }
      } else if (res.active) {
        ws.send({ t: 'chat', channel: 'world', text: `🐺 [CRYWOLF] Ya está en curso en Fortaleza de Crywolf (Oleada ${res.state.wave}/3, ${res.state.remain}s restantes).` });
      }
    }],

    ['trigger_devilsquare', handleZoneEventTrigger],
    ['trigger_chaoscastle', handleZoneEventTrigger],
    ['trigger_illusiontemple', handleZoneEventTrigger],
    ['trigger_doppelganger', handleZoneEventTrigger],
    ['trigger_imperialguardian', handleZoneEventTrigger],

    ['start_mythic', (session, msg, ws) => {
      const zId = MYTHIC_ZONES.has(msg.zoneId) ? msg.zoneId : session.zoneId;
      if (!MYTHIC_ZONES.has(zId)) {
        ws.send({ t: 'chat', channel: 'system', text: '🔑 [Mítica+] Selecciona Blood Castle, Kalima, Kanturu, Raklion, Swamp o Land of Trials para activar una Piedra Angular.' });
        return;
      }
      const activeRun = world.mythicRuns?.[zId];
      if (!session.isAdmin && activeRun?.active && !activeRun.completed && !activeRun.participants?.has(session.id)) {
        ws.send({ t: 'chat', channel: 'system', text: '🔑 [Mítica+] Otro grupo ya tiene una Piedra Angular activa en esa mazmorra. Espera a que termine.' });
        return;
      }
      const char = loadLiveChar(session, db);
      const maxAllowed = session.isAdmin ? MAX_MYTHIC_LEVEL : Math.max(2, Math.min(MAX_MYTHIC_LEVEL, Number(char?.keystone?.level) || 2));
      const reqLv = Math.max(0, Math.min(MAX_MYTHIC_LEVEL, Number(msg.level) || 0));
      if (!session.isAdmin && reqLv < 2) {
        ws.send({ t: 'chat', channel: 'system', text: '🔑 [Mítica+] El nivel mínimo de Piedra Angular es +2.' });
        return;
      }
      if (reqLv > maxAllowed) {
        ws.send({ t: 'chat', channel: 'system', text: `🔑 [Mítica+] Tu Piedra Angular actual es +${maxAllowed}. Completa +${maxAllowed} en tiempo para desbloquear +${maxAllowed + 1}.` });
        return;
      }
      const res = world.startMythicRun(zId, reqLv, session);
      if (!res.ok) {
        ws.send({ t: 'chat', channel: 'system', text: `🔑 [Mítica+] ${res.error || 'No se pudo iniciar.'}` });
        return;
      }
      for (const p of getPlayersInZone(zId)) {
        p.ws.send(world.getZoneSnapshot(zId, p));
      }
    }],

    ['cast_vfx', (session, msg) => {
      broadcastZone(session.zoneId, {
        t: 'vfx', kind: msg.kind, x: msg.x, y: msg.y, z: msg.z,
        color: msg.color, radius: msg.radius, scale: msg.scale, life: msg.life,
        skillId: msg.skillId || '', vfxTag: msg.vfxTag || '', yaw: msg.yaw || 0
      }, session.id);
    }],

    ['mob_hit', (session, msg) => { world.handleMobDamage(session, msg); }],
    ['pvp_hit', (session, msg) => { world.handlePvpHit(session, msg); }],
    ['ally_support', (session, msg) => { world.handleAllySupport(session, msg); }],
    ['raid_utility', (session, msg) => { world.handleRaidUtility(session, msg); }],

    ['trigger_seasonal_boss', (session, _msg, ws) => {
      const res = world.spawnSeasonalBoss(session, { force: session.isAdmin });
      if (res.ok) {
        for (const p of getPlayersInZone(res.event.zoneId)) {
          p.ws.send(world.getZoneSnapshot(res.event.zoneId, p));
        }
      } else if (res.cooldownSec) {
        ws.send({ t: 'chat', channel: 'system', text: `${res.event.icon} [${res.event.name}] El jefe festivo reaparecerá automáticamente en ${res.cooldownSec}s.` });
      } else if (res.active && res.mob) {
        ws.send({
          t: 'chat', channel: 'world',
          text: `${res.event.icon} [${res.event.name}] ¡${res.mob.name} ya está activo en ${ZONES[res.event.zoneId]?.name || res.event.zoneId}!`
        });
      }
    }],

    ['mythic_teleport', (session, msg, ws) => {
      const zId = msg.zoneId;
      if (!MYTHIC_ZONES.has(zId) || !ZONES[zId]) {
        ws.send({ t: 'chat', channel: 'system', text: '⚡ [Portal Mítico] Destino de mazmorra inválido.' });
        return;
      }
      const char = loadLiveChar(session, db);
      if (!session.isAdmin && !char?.keystone?.portals?.[zId]) {
        ws.send({ t: 'chat', channel: 'system', text: `⚡ [Portal Mítico] Completa ${ZONES[zId].name} Mítica +10 en tiempo para desbloquear su Portal instantáneo.` });
        return;
      }
      const oldZone = session.zoneId;
      const zDef = ZONES[zId];
      const nowMs = Date.now();
      session.zoneId = zId;
      session.x = zDef.spawn.x;
      session.z = zDef.spawn.z;
      session.y = terrainHeight(zId, zDef.spawn.x, zDef.spawn.z);
      session.allowTeleportUntil = nowMs + 4500;
      session.serverTeleportTarget = { x: zDef.spawn.x, z: zDef.spawn.z, zoneId: zId };
      session.lastMoveAt = nowMs;
      session._deltaCache = null;
      const updatedChar = onServerZoneVisited(session, zId, db);
      ws.send({ t: 'mythic_teleport_ok', zoneId: zId, x: session.x, z: session.z, character: updatedChar });
      ws.send(world.getZoneSnapshot(zId, session));
      if (oldZone !== zId) {
        if (session.partyId) syncParty(session.partyId);
        broadcastRoster();
      }
    }],

    ['start_abyss', (session, msg, ws) => {
      const char = loadLiveChar(session, db);
      const nowMs = Date.now();
      const maxUnlocked = session.isAdmin ? ABYSS_MAX_TIER : Math.max(1, Math.min(ABYSS_MAX_TIER, Number(char?.abyss?.unlockedTier) || 1));
      const reqTier = Math.max(1, Math.min(ABYSS_MAX_TIER, Math.floor(Number(msg.tier) || 1)));
      const tDef = ABYSS_TIERS[reqTier - 1] || ABYSS_TIERS[0];
      const targetZone = 'kalima';
      const kalimaMinLv = Math.max(1, (ZONES[targetZone]?.reqLv ?? 35) - 5);
      const minAbyssLv = Math.max(kalimaMinLv, tDef?.reqLv || 1);
      const heroLv = Number(char?.level ?? session.level) || 1;
      if (!session.isAdmin && heroLv < minAbyssLv) {
        ws.send({ t: 'chat', channel: 'system', text: `🌀 [Abismos] Requiere al menos Nivel ${minAbyssLv} para iniciar ${tDef.name} en Kalima (eres Nv.${heroLv}).` });
        return;
      }
      if (reqTier > maxUnlocked) {
        ws.send({ t: 'chat', channel: 'system', text: `🌀 [Abismos] Completa el Nivel ${maxUnlocked} primero para desbloquear el Nivel ${reqTier}.` });
        return;
      }
      if (!session.isAdmin && session._lastAbyssStartAt && (nowMs - session._lastAbyssStartAt) < ABYSS_START_COOLDOWN_MS) {
        const waitSec = Math.ceil((ABYSS_START_COOLDOWN_MS - (nowMs - session._lastAbyssStartAt)) / 1000);
        ws.send({ t: 'chat', channel: 'system', text: `🌀 [Abismos] Espera ${waitSec}s antes de iniciar otra incursión al Abismo.` });
        return;
      }
      session._lastAbyssStartAt = nowMs;
      const role = COMPANION_ROLES[msg.role] ? msg.role : (char?.abyss?.companionRole || 'healer');
      const updatedRoleChar = setAbyssCompanionRole(session, role, db);
      const oldZone = session.zoneId;
      if (oldZone !== targetZone && ZONES[targetZone]) {
        const zDef = ZONES[targetZone];
        session.zoneId = targetZone;
        session.x = zDef.spawn.x;
        session.z = zDef.spawn.z;
        session.y = terrainHeight(targetZone, zDef.spawn.x, zDef.spawn.z);
        session.allowTeleportUntil = nowMs + 4500;
        session.serverTeleportTarget = { x: zDef.spawn.x, z: zDef.spawn.z, zoneId: targetZone };
        session.lastMoveAt = nowMs;
        session._deltaCache = null;
        const visitedChar = onServerZoneVisited(session, targetZone, db);
        ws.send({ t: 'mythic_teleport_ok', reason: 'abyss', zoneId: targetZone, x: session.x, z: session.z, character: visitedChar || updatedRoleChar });
        ws.send(world.getZoneSnapshot(targetZone, session));
        if (session.partyId) syncParty(session.partyId);
        broadcastRoster();
      } else if (updatedRoleChar) {
        ws.send({ t: 'char_sync', character: updatedRoleChar });
      }
      world.startAbyssRun(session, reqTier, role);
    }],

    ['abyss_role', (session, msg, ws) => {
      const role = COMPANION_ROLES[msg.role] ? msg.role : 'healer';
      const updatedChar = setAbyssCompanionRole(session, role, db);
      world.setAbyssRole(session.id, role);
      if (updatedChar) ws.send({ t: 'char_sync', character: updatedChar });
      const rDef = COMPANION_ROLES[role];
      ws.send({ t: 'chat', channel: 'system', text: `🌀 [Compañero IA] Rol cambiado a ${rDef.name} (${rDef.roleLabel}).` });
    }],

    ['abyss_leave', session => {
      world.leaveAbyssRun(session.id, false);
    }],

    ['chat', (session, msg, ws) => {
      if (!msg.text) return;
      session._chatSpam = session._chatSpam || {};
      const spamCheck = evaluateChatSpam(session._chatSpam, msg.text);
      if (!spamCheck.ok) {
        if (spamCheck.msg) ws.send({ t: 'chat', channel: 'system', text: spamCheck.msg });
        return;
      }
      const fac = FACTION_DATA[session.factionId]?.short || 'Reino';
      const gTag = session.guildTag ? `[${session.guildTag}] ` : '';
      const titleTag = session.heroTitle ? ` <${session.heroTitle}>` : '';
      broadcastAll({
        t: 'chat', channel: 'world',
        text: `[${fac}] ${gTag}${session.name}${titleTag}: ${spamCheck.text}`
      });
    }],

    ['save_char', (session, msg, ws) => {
      if (!session.accountKey || !msg.character) return;
      const safePatch = {
        ...msg.character,
        zoneId: session.zoneId,
        px: session.x,
        pz: session.z,
        pyaw: session.yaw
      };
      const res = db.saveCharacter(session.accountKey, safePatch);
      if (res.ok && res.character) {
        syncSessionFromChar(session, res.character);
        if (msg.force) ws.send({ t: 'save_ack', ts: Date.now() });
      }
    }],

    ['eco_action', (session, msg, ws) => {
      const res = executeEconomyAction(session, msg, db, Math.random, {
        crywolfBlessing: world.isCrywolfBlessingActive()
      });
      ws.send({ t: 'eco_res', ...res });
    }]
  ]);
}
