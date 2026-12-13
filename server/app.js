// MU: Crónicas de Lorencia — Hardened Authoritative Multiplayer Server
// Features: Whitelisted Static + Gzip/Brotli + Immutable Cache, SQLite WAL, Async scrypt, Auth/WS Rate Limits,
// Authoritative PvE/PvP Combat, Speed-Hack Guard, AOI Delta Snapshots, Atomic Auctions, Direct Trade, Guilds & Admin Tools
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { attachWebSocketServer } from './ws.js';
import { RealmDB } from './db.js';
import { WorldSim } from './worldSim.js';
import { TradeManager } from './trade.js';
import { AuthRateLimiter, WsRateLimiter, SECURITY_HEADERS, resolveSafeStaticPath, isReservedAccountName } from './security.js';
import { validateClientMessage } from '../shared/protocol.js';
import { cleanPlayerText } from '../shared/escape.js';
import {
  MAX_ACCOUNT_SLOTS,
  MAX_MYTHIC_LOOT_LEVEL,
  SEAL_TIERS
} from '../shared/rules.js';
import {
  applyServerMobReward,
  applyServerPvpReward,
  grantEventReward,
  loadLiveChar,
  prepareDailyOnEnter,
  onServerInterruptCredit,
  syncSessionFromChar,
  grantAbyssClearReward
} from './economy.js';
import {
  ZONES,
  getActiveSeasonalEvent,
  LEGACY_RETURN_COSMETIC
} from '../src/data/world.js';
import { CLASS_DATA, FACTION_DATA } from '../src/data/classes.js';
import { createKundunBox, generateItem, getItemDisplayName, makeItemUid, SEED_SPHERE_KEYS } from '../src/data/items.js';
import { MU_MAP_ORIGINS, registerMuTerrainBuffer } from '../src/engine/muMapData.js';
import { createAuthHandlers } from './handlers/auth.js';
import { createWorldHandlers } from './handlers/world.js';
import { createSocialHandlers } from './handlers/social.js';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');

let terrainsLoaded = false;
function loadAllMuTerrains() {
  if (terrainsLoaded) return;
  terrainsLoaded = true;
  for (const zoneId of Object.keys(MU_MAP_ORIGINS)) {
    const fp = path.join(ROOT_DIR, 'assets', 'maps', zoneId, 'terrain.bin');
    if (fs.existsSync(fp)) {
      const buf = fs.readFileSync(fp);
      registerMuTerrainBuffer(zoneId, new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength));
    }
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js':   'application/javascript; charset=utf-8',
  '.mjs':  'application/javascript; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg':  'image/svg+xml',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.glb':  'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin':  'application/octet-stream',
  '.hdr':  'application/octet-stream',
  '.wasm': 'application/wasm',
  '.ico':  'image/x-icon'
};

const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.glb', '.gltf', '.bin']);

export function createGameServer({
  port = Number(process.env.PORT || 4173),
  host = process.env.HOST || '0.0.0.0',
  dataDir = path.resolve(import.meta.dirname, 'data'),
  dbFileName = 'realm.sqlite',
  allowSourceFallback = process.env.NODE_ENV !== 'production_strict',
  adminAccounts = [],
  maxConnectionsPerIp = Number(process.env.MAX_CONNECTIONS_PER_IP) || 12
} = {}) {
  loadAllMuTerrains();

  const db = new RealmDB({ dataDir, dbFileName, adminAccounts });
  const authLimiter = new AuthRateLimiter({ maxAttempts: 8, windowMs: 10 * 60 * 1000, lockMs: 10 * 60 * 1000 });
  // Successful sign-ups per IP (each one costs an scrypt hash): 5 per hour.
  const registerLimiter = new AuthRateLimiter({ maxAttempts: 5, windowMs: 60 * 60 * 1000, lockMs: 60 * 60 * 1000 });
  const MAX_CONNECTIONS_PER_IP = Math.max(1, Number(maxConnectionsPerIp) || 12);
  const connectionsByIp = new Map(); // ip -> open socket count
  const onlinePlayers = new Map(); // clientId -> session
  const parties = new Map();       // partyId -> { id, leaderId, memberIds: Set, readyCheck?: object }
  const lfgListings = new Map();   // listingId -> { id, leaderId, partyId, activity, note, minLv, createdAt }
  const guildInvites = new Map();  // `${guildId}:${targetId}` -> { guildId, guildName, guildTag, fromName, createdAt }
  const eventCooldowns = { devilSquareAt: 0, chaosCastleAt: 0, illusionTempleAt: 0, doppelgangerAt: 0, imperialGuardianAt: 0 };
  let partySeq = 1;
  let lfgSeq = 1;

  const metrics = {
    startedAt: Date.now(),
    totalConnections: 0,
    rateLimitedMsgs: 0,
    schemaRejections: 0,
    antiCheatAlerts: 0,
    recentAlerts: []
  };

  function recordAntiCheat(session, kind, detail) {
    metrics.antiCheatAlerts++;
    const line = `[${new Date().toISOString().slice(11, 19)}] ${session.name}(${session.accountKey || 'guest'}) ${kind}: ${detail}`;
    metrics.recentAlerts.unshift(line);
    if (metrics.recentAlerts.length > 40) metrics.recentAlerts.pop();
  }

  function getPlayersInZone(zoneId) {
    const arr = [];
    for (const p of onlinePlayers.values()) {
      if (p.authenticated && p.zoneId === zoneId) arr.push(p);
    }
    return arr;
  }

  function getPlayerById(id) {
    return onlinePlayers.get(id) || null;
  }

  function findOnlineByNameOrAccount(needleRaw) {
    const needle = String(needleRaw || '').trim().toLowerCase();
    if (!needle) return null;
    for (const p of onlinePlayers.values()) {
      if (!p.authenticated) continue;
      if (p.name.toLowerCase() === needle || (p.accountKey && p.accountKey.toLowerCase() === needle)) return p;
    }
    return null;
  }

  function getPartyMemberIds(playerId) {
    const p = onlinePlayers.get(playerId);
    if (!p || !p.partyId) return [];
    const party = parties.get(p.partyId);
    return party ? [...party.memberIds] : [];
  }

  function broadcastZone(zoneId, payload, excludeId = null) {
    const raw = JSON.stringify(payload);
    for (const p of onlinePlayers.values()) {
      if (p.authenticated && p.zoneId === zoneId && p.id !== excludeId) {
        p.ws.send(raw);
      }
    }
  }

  function broadcastAll(payload, excludeId = null) {
    const raw = JSON.stringify(payload);
    for (const p of onlinePlayers.values()) {
      if (p.authenticated && p.id !== excludeId) p.ws.send(raw);
    }
  }

  function broadcastGuild(guildId, payload) {
    if (!guildId) return;
    const raw = JSON.stringify(payload);
    for (const p of onlinePlayers.values()) {
      if (p.authenticated && p.guildId === guildId) p.ws.send(raw);
    }
  }

  function sendToPlayer(id, payload) {
    const p = onlinePlayers.get(id);
    if (p) p.ws.send(payload);
  }

  function buildLfgSnapshot() {
    const list = [];
    for (const [id, entry] of [...lfgListings.entries()]) {
      const leader = onlinePlayers.get(entry.leaderId);
      if (!leader || !leader.authenticated) {
        lfgListings.delete(id);
        continue;
      }
      const party = entry.partyId ? parties.get(entry.partyId) : null;
      const memberIds = party ? [...party.memberIds] : [leader.id];
      const members = [];
      const classSet = new Set();
      for (const mid of memberIds) {
        const mp = onlinePlayers.get(mid);
        if (!mp || !mp.authenticated) continue;
        members.push({ id: mp.id, name: mp.name, classId: mp.classId, level: mp.level });
        classSet.add(mp.classId);
      }
      if (!members.length) {
        lfgListings.delete(id);
        continue;
      }
      list.push({
        id: entry.id,
        leaderId: leader.id,
        leaderName: leader.name,
        leaderClass: leader.classId,
        leaderLevel: leader.level,
        partyId: entry.partyId || null,
        activity: entry.activity,
        note: entry.note || '',
        minLv: entry.minLv || 1,
        members,
        distinctClasses: classSet.size,
        setPartyReady: classSet.size >= 3,
        createdAt: entry.createdAt
      });
    }
    return list;
  }

  function broadcastLfg() {
    broadcastAll({ t: 'lfg_sync', listings: buildLfgSnapshot() });
  }

  function removeLfgByLeader(playerId) {
    let removed = false;
    for (const [id, entry] of [...lfgListings.entries()]) {
      if (entry.leaderId === playerId) {
        lfgListings.delete(id);
        removed = true;
      }
    }
    if (removed) broadcastLfg();
  }

  function syncGuildForAllMembers(guildId) {
    if (!guildId) return;
    const snap = db.getGuildSnapshot(guildId);
    const onlineSet = new Set();
    for (const p of onlinePlayers.values()) {
      if (p.authenticated && p.accountKey && p.guildId === guildId) onlineSet.add(p.accountKey);
    }
    if (snap) {
      snap.members = snap.members.map(m => ({ ...m, online: onlineSet.has(m.account) }));
    }
    for (const p of onlinePlayers.values()) {
      if (p.authenticated && p.guildId === guildId) {
        p.guildTag = snap ? snap.tag : '';
        p.ws.send({ t: 'guild_sync', guild: snap });
      }
    }
  }

  function syncParty(partyId) {
    const party = parties.get(partyId);
    if (!party) return;
    const members = [];
    for (const mid of [...party.memberIds]) {
      const mp = onlinePlayers.get(mid);
      if (!mp || !mp.authenticated) {
        party.memberIds.delete(mid);
        continue;
      }
      members.push({
        id: mp.id,
        name: mp.name,
        heroTitle: mp.heroTitle || '',
        classId: mp.classId,
        level: mp.level,
        hp: Math.round(mp.hp || 0),
        maxHp: Math.round(mp.maxHp || 100),
        mp: Math.round(mp.mp || 0),
        maxMp: Math.round(mp.maxMp || 100),
        sd: Math.round(mp.sd || 0),
        maxSd: Math.round(mp.maxSd || 100),
        dps: world ? world.getPlayerDps(mp) : 0,
        zoneId: mp.zoneId,
        isLeader: mp.id === party.leaderId
      });
    }
    if (!members.length) {
      parties.delete(partyId);
      return;
    }
    if (!party.memberIds.has(party.leaderId)) {
      party.leaderId = members[0].id;
      members[0].isLeader = true;
    }
    const payload = { t: 'party_sync', party: { id: party.id, leaderId: party.leaderId, members } };
    for (const m of members) sendToPlayer(m.id, payload);
  }

  function removeFromParty(session) {
    if (!session.partyId) return;
    const pid = session.partyId;
    session.partyId = null;
    const party = parties.get(pid);
    if (party) {
      party.memberIds.delete(session.id);
      for (const mid of party.memberIds) {
        sendToPlayer(mid, { t: 'chat', channel: 'system', text: `[Grupo] ${session.name} salió del grupo.` });
      }
      syncParty(pid);
    }
    removeLfgByLeader(session.id);
    if (onlinePlayers.has(session.id)) {
      session.ws.send({ t: 'party_sync', party: null });
    }
  }

  function makeUniqueGuestName(desired) {
    let base = String(desired || 'Héroe').trim().replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑ _-]/g, '').slice(0, 14) || 'Héroe';
    const compact = base.toLowerCase().replace(/[\s_-]+/g, '');
    if (isReservedAccountName(base) || isReservedAccountName(compact)) {
      base = 'Viajero';
    }
    const isTaken = candidate => {
      const low = candidate.toLowerCase();
      if (db.isNameTakenByAccount(low)) return true;
      for (const p of onlinePlayers.values()) {
        if (p.authenticated && p.name.toLowerCase() === low) return true;
      }
      return false;
    };
    if (!isTaken(base)) return base;
    for (let n = 2; n < 999; n++) {
      const cand = `${base}#${n}`.slice(0, 18);
      if (!isTaken(cand)) return cand;
    }
    return `Viajero#${Math.floor(100 + Math.random() * 900)}`;
  }

  function getRosterSummary() {
    const list = [];
    for (const p of onlinePlayers.values()) {
      if (!p.authenticated) continue;
      list.push({
        id: p.id, name: p.name, guildTag: p.guildTag || '', heroTitle: p.heroTitle || '',
        classId: p.classId, factionId: p.factionId,
        level: p.level, masterLevel: p.masterLevel, zoneId: p.zoneId, partyId: p.partyId || null
      });
    }
    return list;
  }

  function broadcastRoster() {
    broadcastAll({ t: 'roster', players: getRosterSummary() });
  }

  function buildAdminMetrics() {
    const byZone = {};
    for (const p of onlinePlayers.values()) {
      if (p.authenticated) byZone[p.zoneId] = (byZone[p.zoneId] || 0) + 1;
    }
    const mem = process.memoryUsage();
    return {
      ok: true,
      uptimeSec: Math.round(process.uptime()),
      online: [...onlinePlayers.values()].filter(p => p.authenticated).length,
      byZone,
      db: db.getDbStats(),
      security: {
        totalConnections: metrics.totalConnections,
        rateLimitedMsgs: metrics.rateLimitedMsgs,
        schemaRejections: metrics.schemaRejections,
        antiCheatAlerts: metrics.antiCheatAlerts,
        recentAlerts: metrics.recentAlerts.slice(0, 12)
      },
      memoryMB: {
        rss: Math.round(mem.rss / 1048576),
        heapUsed: Math.round(mem.heapUsed / 1048576)
      }
    };
  }

  let world = null;
  world = new WorldSim({
    broadcastZone,
    broadcastAll,
    sendToPlayer,
    getPlayersInZone,
    getPlayerById,
    getPartyMemberIds,
    onAntiCheat: recordAntiCheat,
    onMobKillReward: (player, mob, zoneDef, partyBonus, opts) => {
      const res = applyServerMobReward(player, mob, zoneDef, partyBonus, db, Math.random, opts);
      if (res?.sealGrant?.granted > 0) {
        const sDef = SEAL_TIERS[res.sealGrant.tierKey];
        if (sDef) {
          sendToPlayer(player.id, {
            t: 'chat',
            channel: 'loot',
            text: `🛡 [${sDef.name}] +${res.sealGrant.granted} obtenido (${res.sealGrant.earned}/${res.sealGrant.cap} tope acumulativo). Úsalo en Forja [G] → Sellos Seguros.`
          });
        }
      }
      if (res?.bossPityInfo) {
        if (res.bossPityInfo.dropped && res.bossPityInfo.pityTriggered) {
          sendToPlayer(player.id, {
            t: 'chat',
            channel: 'loot',
            text: `✦ [Protección de Mala Suerte] ¡Tras ${res.bossPityInfo.hadMisses} intentos, ${mob.name} soltó su Reliquia garantizada!`
          });
        } else if (!res.bossPityInfo.dropped && res.bossPityInfo.misses >= 1) {
          sendToPlayer(player.id, {
            t: 'chat',
            channel: 'loot',
            text: `✦ [Protección de Jefe] +10% acumulativo para la Reliquia de ${mob.name} (próximo intento: ${res.bossPityInfo.nextChancePct}%).`
          });
        }
      }
      if (res?.tokenDropInfo) {
        if (res.tokenDropInfo.dropped) {
          sendToPlayer(player.id, {
            t: 'chat',
            channel: 'loot',
            text: `🎖 [Ficha de Set] ¡${mob.name} soltó [${res.tokenDropInfo.name}]! Recógela y canjéala en tu Mochila [B] (o compártela en Baúl/Grupo).`
          });
        } else if (res.tokenDropInfo.misses >= 1) {
          sendToPlayer(player.id, {
            t: 'chat',
            channel: 'loot',
            text: `🎖 [Protección de Ficha] +12% acumulativo para la Ficha de Set de ${mob.name} (próximo intento: ${res.tokenDropInfo.nextChancePct}%).`
          });
        }
      }
      if (res?.bossLockoutInfo?.locked) {
        sendToPlayer(player.id, {
          t: 'chat',
          channel: 'system',
          text: `🔒 [Bloqueo Diario] Ya reclamaste el botín personal de ${res.bossLockoutInfo.bossName} hoy (recibiste XP, Zen y progreso; el botín reinicia a las 00:00 UTC).`
        });
      }
      if (res?.legacyUpdate) {
        const lu = res.legacyUpdate;
        sendToPlayer(player.id, {
          t: 'chat',
          channel: 'system',
          text: `🕰 [${lu.eventName}] Completado ${lu.runs}/4 esta semana → ¡Bono activo +${lu.xpPct}% XP! (Constancia: ${lu.weeksCompleted}/${LEGACY_RETURN_COSMETIC.weeksRequired} semanas)`
        });
        if (lu.runs >= 4) {
          sendToPlayer(player.id, {
            t: 'banner',
            title: lu.cosmeticUnlocked ? '🕰 ¡COSMÉTICO DE ECOS DESBLOQUEADO!' : '🕰 ¡ECOS DEL PASADO 4/4 (+30% XP)!',
            sub: lu.cosmeticUnlocked
              ? LEGACY_RETURN_COSMETIC.label
              : `+30% XP fijo toda la semana + 25 Cupones · Constancia ${lu.weeksCompleted}/${LEGACY_RETURN_COSMETIC.weeksRequired} semanas`,
            color: '#facc15'
          });
        }
      }
      if (res?.triggerPreyAmbush) {
        world.spawnPreyAmbush(player, res.triggerPreyAmbush);
      }
      if (res?.preyCompleted) {
        sendToPlayer(player.id, {
          t: 'banner',
          title: '🎯 ¡CONTRATO DE PRESA COMPLETADO!',
          sub: `${res.preyCompleted.itemName} + ${res.preyCompleted.traderCoins} Cupones del Viajero`,
          color: '#4ade80'
        });
        sendToPlayer(player.id, {
          t: 'chat',
          channel: 'loot',
          text: `🎯 [${res.preyCompleted.contractName}] ¡Victoria! Recibiste [${res.preyCompleted.itemName}], +${res.preyCompleted.bonusZen.toLocaleString()} Zen y +${res.preyCompleted.traderCoins} Cupones del Viajero.`
        });
      }
      return res;
    },
    onPvpKillReward: (attacker) => applyServerPvpReward(attacker, 'kill', db),
    onPvpVictoryReward: (player) => applyServerPvpReward(player, 'victory', db),
    onInterruptCredit: (player) => onServerInterruptCredit(player, db),
    onCrywolfReward: (player, { victory, intactAltars }) => {
      if (victory) {
        const zenBonus = 1500 + intactAltars * 500;
        const box = createKundunBox(intactAltars >= 2 ? 3 : 2);
        box.uid = 'srv_cry_' + makeItemUid();
        const res = grantEventReward(player, {
          source: 'Defensa de Crywolf',
          zen: zenBonus,
          traderCoins: 25,
          repId: 'lorencia',
          rep: 320,
          jewels: { bless: 2, chaos: 1, harmony: 1 },
          items: [box],
          vaultTrack: 'events',
          vaultAmount: 1
        }, db);
        if (!res) return;
        sendToPlayer(player.id, { t: 'char_sync', character: res.character });
        sendToPlayer(player.id, {
          t: 'chat', channel: 'loot',
          text: `🐺 [Crywolf] ¡Recompensa de Victoria: +${zenBonus.toLocaleString()} Zen, +25 Cupones, +2 Bless, +1 Chaos, +1 Harmony y Box of Kundun +${intactAltars >= 2 ? 3 : 2}!`
        });
      } else {
        const res = grantEventReward(player, { source: 'Defensa de Crywolf', zen: 450, traderCoins: 10, repId: 'lorencia', rep: 80 }, db);
        if (!res) return;
        sendToPlayer(player.id, { t: 'char_sync', character: res.character });
        sendToPlayer(player.id, { t: 'chat', channel: 'loot', text: '🐺 [Crywolf] Recibiste +450 Zen, +10 Cupones y reputación por defender los Altares del Lobo.' });
      }
    },
    onDevilSquareReward: (player, { victory, rank, score }) => {
      const spEl = SEED_SPHERE_KEYS[Math.floor(Math.random() * SEED_SPHERE_KEYS.length)];
      const zen = rank === 'S' ? 2800 : rank === 'A' ? 2000 : rank === 'B' ? 1100 : 500;
      const xp = rank === 'S' ? 3600 : rank === 'A' ? 2500 : rank === 'B' ? 1200 : 500;
      const jewels = rank === 'S' ? { bless: 2, soul: 2, chaos: 2 } : rank === 'A' ? { bless: 2, soul: 1, chaos: 1 } : { bless: 1 };
      const seedSpheres = victory ? { [spEl]: rank === 'S' ? 2 : 1 } : {};
      const items = victory ? [createKundunBox(rank === 'S' ? 3 : 2)] : [];
      const res = grantEventReward(player, {
        source: `Devil Square (Rango ${rank})`,
        xp, zen, traderCoins: victory ? 25 : 10, repId: 'archangel', rep: victory ? 320 : 120,
        jewels, seedSpheres, items,
        vaultTrack: 'events', vaultAmount: 1
      }, db);
      if (!res) return;
      sendToPlayer(player.id, { t: 'char_sync', character: res.character });
      sendToPlayer(player.id, {
        t: 'chat', channel: 'loot',
        text: `😈 [Devil Square Rango ${rank}] +${xp.toLocaleString()} XP, +${zen.toLocaleString()} Zen, +${victory ? 25 : 10} Cupones${victory ? `, +${rank === 'S' ? 2 : 1}x Seed Sphere y Box of Kundun` : ''} (${score.toLocaleString()} pts)!`
      });
    },
    onChaosCastleReward: (player, { victory }) => {
      const char = loadLiveChar(player, db);
      if (!char) return;
      const spEl = SEED_SPHERE_KEYS[Math.floor(Math.random() * SEED_SPHERE_KEYS.length)];
      const items = [];
      if (victory) {
        const armorSlots = ['helm', 'armor', 'pants', 'gloves', 'boots'];
        const slot = armorSlots[Math.floor(Math.random() * armorSlots.length)];
        const anc = generateItem({ level: Math.max(26, char.level + 4), classId: char.classId, slot, rarity: 'epic', plus: 6, bind: 'BoE' });
        if (!anc.ancientSet) anc.ancientSet = 'Hyon';
        anc.uid = 'srv_cc_' + makeItemUid();
        items.push(anc);
      }
      const res = grantEventReward(player, {
        source: 'Chaos Castle',
        xp: victory ? 3400 : 750,
        zen: victory ? 2400 : 600,
        traderCoins: victory ? 30 : 10,
        repId: 'archangel',
        rep: victory ? 380 : 100,
        jewels: victory ? { chaos: 2, harmony: 1 } : { chaos: 1 },
        seedSpheres: victory ? { [spEl]: 1 } : {},
        items,
        vaultTrack: 'events',
        vaultAmount: 1
      }, db);
      if (!res) return;
      sendToPlayer(player.id, { t: 'char_sync', character: res.character });
      sendToPlayer(player.id, {
        t: 'chat', channel: 'loot',
        text: victory
          ? `🏰 [Chaos Castle] ¡Victoria! Recibiste [${getItemDisplayName(items[0])}] (Ancient), +30 Cupones, +1 Seed Sphere y +1 Harmony.`
          : '🏰 [Chaos Castle] Recompensa de participación recibida (+600 Zen, +10 Cupones, +1 Chaos).'
      });
    },
    onIllusionTempleReward: (player, { victory, score, relicsSecured }) => {
      const char = loadLiveChar(player, db);
      if (!char) return;
      const spEl = SEED_SPHERE_KEYS[Math.floor(Math.random() * SEED_SPHERE_KEYS.length)];
      const items = [];
      if (victory) {
        items.push(createKundunBox(4));
      }
      const res = grantEventReward(player, {
        source: 'Illusion Temple',
        xp: victory ? 4200 : 900,
        zen: victory ? 3000 : 750,
        traderCoins: victory ? 30 : 12,
        repId: 'elbeland',
        rep: victory ? 400 : 120,
        jewels: victory ? { chaos: 2, bless: 2, soul: 2, harmony: 1 } : { chaos: 1, bless: 1 },
        seedSpheres: victory ? { [spEl]: 1 } : {},
        items,
        vaultTrack: 'events',
        vaultAmount: 1
      }, db);
      if (!res) return;
      sendToPlayer(player.id, { t: 'char_sync', character: res.character });
      sendToPlayer(player.id, {
        t: 'chat', channel: 'loot',
        text: victory
          ? `🔮 [Illusion Temple] ¡Victoria (${relicsSecured}/3 Reliquias · ${score.toLocaleString()} pts)! Recibiste Box of Kundun +4, +30 Cupones, +1 Seed Sphere, +2 Bless, +2 Soul, +2 Chaos y +1 Harmony.`
          : '🔮 [Illusion Temple] Recompensa de participación recibida (+750 Zen, +12 Cupones, +1 Bless, +1 Chaos).'
      });
    },
    onDoppelgangerReward: (player, { victory, wave, score }) => {
      const char = loadLiveChar(player, db);
      if (!char) return;
      const items = victory ? [createKundunBox(4)] : [];
      const res = grantEventReward(player, {
        source: 'Doppelganger',
        xp: victory ? 4800 : 1000,
        zen: victory ? 3400 : 850,
        traderCoins: victory ? 35 : 14,
        repId: 'archangel',
        rep: victory ? 420 : 130,
        jewels: victory ? { creation: 2, guardian: 2, bless: 2, soul: 2 } : { creation: 1, bless: 1 },
        items,
        vaultTrack: 'events',
        vaultAmount: 1
      }, db);
      if (!res) return;
      sendToPlayer(player.id, { t: 'char_sync', character: res.character });
      sendToPlayer(player.id, {
        t: 'chat', channel: 'loot',
        text: victory
          ? `🪞 [Doppelganger] ¡Victoria (${wave}/3 Oleadas · ${score.toLocaleString()} pts)! Recibiste Box of Kundun +4, +35 Cupones, +2 Creation, +2 Guardian, +2 Bless y +2 Soul.`
          : '🪞 [Doppelganger] Recompensa de participación recibida (+850 Zen, +14 Cupones, +1 Creation, +1 Bless).'
      });
    },
    onImperialGuardianReward: (player, { victory, stage, score }) => {
      const char = loadLiveChar(player, db);
      if (!char) return;
      const spEl = SEED_SPHERE_KEYS[Math.floor(Math.random() * SEED_SPHERE_KEYS.length)];
      const items = victory ? [createKundunBox(5)] : [];
      const res = grantEventReward(player, {
        source: 'Fortaleza Imperial (Gaion)',
        xp: victory ? 5600 : 1200,
        zen: victory ? 4200 : 950,
        traderCoins: victory ? 40 : 16,
        repId: 'archangel',
        rep: victory ? 480 : 150,
        jewels: victory ? { creation: 2, guardian: 2, harmony: 2, chaos: 2 } : { guardian: 1, chaos: 1 },
        seedSpheres: victory ? { [spEl]: 1 } : {},
        items,
        vaultTrack: 'events',
        vaultAmount: 2
      }, db);
      if (!res) return;
      sendToPlayer(player.id, { t: 'char_sync', character: res.character });
      sendToPlayer(player.id, {
        t: 'chat', channel: 'loot',
        text: victory
          ? `👑 [Imperial Guardian] ¡Victoria (${stage}/3 Sectores · ${score.toLocaleString()} pts)! Recibiste Box of Kundun +5, +1 Seed Sphere, +40 Cupones, +2 Creation, +2 Guardian, +2 Harmony y +2 Chaos.`
          : '👑 [Imperial Guardian] Recompensa de participación recibida (+950 Zen, +16 Cupones, +1 Guardian, +1 Chaos).'
      });
    },
    onMythicComplete: (player, { zoneId, level, timed, remainSec }) => {
      const char = loadLiveChar(player, db);
      if (!char) return;
      // Prestige keys (+11..+20) award higher Mythic Rating & glory, while item power caps at +10!
      const lootLv = Math.min(MAX_MYTHIC_LOOT_LEVEL, Math.max(2, level));
      const spEl = SEED_SPHERE_KEYS[Math.floor(Math.random() * SEED_SPHERE_KEYS.length)];
      const gearSlots = ['weapon', 'armor', 'helm', 'pants', 'gloves', 'boots', 'trinket'];
      const slot = gearSlots[Math.floor(Math.random() * gearSlots.length)];
      const gear = generateItem({
        level: Math.min(60, Math.max(char.level + 4, 48 + lootLv)),
        classId: char.classId,
        slot,
        rarity: lootLv >= 6 ? 'legendary' : 'epic',
        plus: Math.min(11, 6 + Math.floor(lootLv / 2)),
        bind: 'BoP',
        origin: 'mythic'
      });
      gear.uid = 'srv_mplus_' + makeItemUid();
      const coins = 20 + lootLv * 2 + (level > MAX_MYTHIC_LOOT_LEVEL ? (level - MAX_MYTHIC_LOOT_LEVEL) : 0);
      const res = grantEventReward(player, {
        source: `Mítica +${level} (${ZONES[zoneId]?.name || zoneId})`,
        xp: 2200 + lootLv * 650,
        zen: 1500 + lootLv * 480,
        traderCoins: coins,
        repId: 'archangel',
        rep: 250 + lootLv * 60,
        jewels: { chaos: 2, harmony: lootLv >= 4 ? 2 : 1 },
        seedSpheres: { [spEl]: lootLv >= 5 ? 2 : 1 },
        seals: { mythic: 2 },
        items: [gear],
        vaultTrack: 'boss',
        vaultAmount: 2,
        vaultDifficultyLv: Math.min(60, 40 + lootLv * 2),
        mythicZoneId: zoneId,
        mythicClearedLevel: level,
        remainSec,
        timed
      }, db);
      if (!res) return;
      sendToPlayer(player.id, {
        t: 'char_sync',
        character: res.character,
        ...(res.wardrobe ? { wardrobe: res.wardrobe } : {})
      });
      const portalTxt = res.portalUnlocked ? ` • ⚡ ¡PORTAL MÍTICO A ${(ZONES[zoneId]?.name || zoneId).toUpperCase()} DESBLOQUEADO!` : '';
      const msTxt = res.milestonesUnlocked?.length
        ? ` • 🏆 ¡Hito M+ alcanzado: ${res.milestonesUnlocked.map(m => m.rewardLabel).join(' / ')}!`
        : '';
      const prestigeTxt = level > MAX_MYTHIC_LOOT_LEVEL ? ' (Prestigio +11..+20: botín tope +10)' : '';
      sendToPlayer(player.id, {
        t: 'chat', channel: 'loot',
        text: `🔑 [Mítica +${level} • Puntuación ${res.character.keystone?.rating || 0}] ¡Completada ${timed ? `en tiempo (${remainSec}s rest.) — Piedra Angular +${res.character.keystone.level}` : '(fuera de tiempo)'}! [${getItemDisplayName(gear)}] + ${coins} Cupones + 2 Sellos Míticos${prestigeTxt}${portalTxt}${msTxt}`
      });
    },
    onSiegeMeritReward: (player, meritRow) => {
      const res = grantEventReward(player, {
        source: 'Mérito de Rol Loren',
        zen: 450,
        honor: 110,
        traderCoins: 15,
        repId: 'pvp',
        rep: 120,
        vaultTrack: 'events',
        vaultAmount: 1
      }, db);
      if (!res) return;
      sendToPlayer(player.id, { t: 'char_sync', character: res.character });
      sendToPlayer(player.id, {
        t: 'chat', channel: 'loot',
        text: `⚔ [Mérito de Rol Loren] ¡Desempeño destacado (${meritRow.score} pts)! +450 Zen, +110 Honor, +15 Cupones y progreso en la Bóveda del Reino.`
      });
    },
    onAbyssComplete: (player, tier) => {
      const res = grantAbyssClearReward(player, tier, db);
      if (!res) return;
      sendToPlayer(player.id, { t: 'char_sync', character: res.character });
      if (res.dailyLocked) {
        sendToPlayer(player.id, {
          t: 'banner',
          title: `🌀 ¡ABISMO NIVEL ${res.tier} COMPLETADO!`,
          sub: `Botín diario ya reclamado (reinicia 00:00 UTC) · Nivel ${res.unlockedNextTier} desbloqueado`,
          color: '#94a3b8'
        });
        sendToPlayer(player.id, {
          t: 'chat', channel: 'system',
          text: `🌀 [Abismo Nivel ${res.tier}] Victoria completada. ${res.dailyReason === 'daily_cap' ? 'Ya alcanzaste el tope diario de recompensas de Abismos' : 'Ya reclamaste el botín diario de este Nivel'} (reinicio 00:00 UTC); tu desbloqueo de Nivel ${res.unlockedNextTier} sí fue registrado.`
        });
        return;
      }
      sendToPlayer(player.id, {
        t: 'banner',
        title: `🌀 ¡ABISMO NIVEL ${res.tier} COMPLETADO!`,
        sub: `[${res.itemName}] + ${res.sealsGranted} Sello(s) de Mazmorra + ${res.traderCoins} Cupones · Nivel ${res.unlockedNextTier} desbloqueado`,
        color: '#c084fc'
      });
      sendToPlayer(player.id, {
        t: 'chat', channel: 'loot',
        text: `🌀 [Abismo Nivel ${res.tier}] ¡Victoria junto a tu Compañero IA! Recibiste [${res.itemName}] (tope +9, ${res.dest === 'gremory' ? 'Gremory Case' : 'Mochila'}), +${res.zen.toLocaleString()} Zen, +${res.traderCoins} Cupones y +${res.sealsGranted} Sello(s) de Mazmorra.`
      });
    }
  });

  const trades = new TradeManager({ db, getPlayerById, sendToPlayer });

  // ==================== HTTP SERVER (Whitelisted Static + Gzip/Brotli + ETag + API) ====================
  const server = http.createServer((req, res) => {
    const reqUrl = (req.url || '/').split('?')[0];

    if (reqUrl === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({
        ok: true,
        engine: 'Three.js r187 + MU Season 6 GLB + A* Nav',
        db: db.engine,
        online: [...onlinePlayers.values()].filter(p => p.authenticated).length,
        uptimeSec: Math.round(process.uptime())
      }));
      return;
    }

    if (reqUrl === '/api/status') {
      const roster = getRosterSummary().map(p => ({
        name: p.name, guildTag: p.guildTag, heroTitle: p.heroTitle,
        classId: p.classId, factionId: p.factionId, level: p.level, zoneId: p.zoneId
      }));
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({
        ok: true,
        engine: 'Three.js r187 + MU Season 6 GLB + A* Nav',
        realm: 'MU: Crónicas de Lorencia (Season 6)',
        online: roster.length,
        players: roster
      }));
      return;
    }

    if (reqUrl === '/api/leaderboard') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=15' });
      res.end(JSON.stringify({ ok: true, top: db.getLeaderboard(20) }));
      return;
    }

    if (reqUrl === '/api/admin/metrics') {
      const token = String(req.headers['x-admin-token'] || '');
      const auth = db.loginWithToken(token);
      if (!auth.ok || !auth.account?.isAdmin) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Requiere permisos de administrador.' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(buildAdminMetrics()));
      return;
    }

    if (reqUrl === '/api/save' && req.method === 'POST') {
      let rawBody = '';
      let aborted = false;
      req.on('data', chunk => {
        rawBody += chunk;
        if (rawBody.length > 131072) {
          aborted = true;
          res.writeHead(413, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: 'Payload too large' }));
          req.destroy();
        }
      });
      req.on('end', () => {
        if (aborted) return;
        try {
          const body = JSON.parse(rawBody || '{}');
          const auth = db.loginWithToken(body.token);
          if (!auth.ok || !body.character || typeof body.character !== 'object') {
            res.writeHead(401, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false }));
            return;
          }
          // Guard against stale pagehide beacon overwriting a different character slot after switching
          if (body.charId && auth.account.activeCharId && body.charId !== auth.account.activeCharId) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, skipped: true }));
            return;
          }
          // Strictly non-economic preferences/position save; if live online, lock coordinates to server-validated position!
          const safePatch = { ...body.character };
          // Offline beacons keep the last server-validated position (no teleporting by editing the payload).
          delete safePatch.px;
          delete safePatch.pz;
          delete safePatch.pyaw;
          for (const p of onlinePlayers.values()) {
            if (p.authenticated && p.accountKey === auth.account.username) {
              safePatch.zoneId = p.zoneId;
              safePatch.px = p.x;
              safePatch.pz = p.z;
              safePatch.pyaw = p.yaw;
              break;
            }
          }
          db.saveCharacter(auth.account.username, safePatch);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true }));
        } catch {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false }));
        }
      });
      return;
    }

    // Strict Whitelisted Static File Resolution (Blocks .git/, server/, scripts/, deploy/, tests/, dotfiles!)
    const resolved = resolveSafeStaticPath(ROOT_DIR, req.url || '/', { allowSourceFallback });
    if (!resolved) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      res.end('Forbidden');
      return;
    }

    fs.stat(resolved.fullPath, (err, st) => {
      if (err || !st.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not found');
        return;
      }

      const etag = `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
      if (req.headers['if-none-match'] === etag) {
        res.writeHead(304, { ETag: etag });
        res.end();
        return;
      }

      const ext = path.extname(resolved.fullPath).toLowerCase();
      const cacheControl = resolved.immutable
        ? 'public, max-age=31536000, immutable'
        : resolved.cacheableAsset
          ? 'public, max-age=86400, must-revalidate'
          : (resolved.isHtml || resolved.isManifest || reqUrl === '/sw.js' ? 'no-cache' : 'public, max-age=300');
      const headers = {
        ...SECURITY_HEADERS,
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'ETag': etag,
        'Vary': 'Accept-Encoding',
        'Cache-Control': cacheControl
      };

      const acceptEnc = String(req.headers['accept-encoding'] || '');
      const canCompress = COMPRESSIBLE.has(ext) && st.size >= 1024;
      const stream = fs.createReadStream(resolved.fullPath);

      if (canCompress && acceptEnc.includes('br')) {
        headers['Content-Encoding'] = 'br';
        res.writeHead(200, headers);
        stream.pipe(zlib.createBrotliCompress({ params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } })).pipe(res);
      } else if (canCompress && acceptEnc.includes('gzip')) {
        headers['Content-Encoding'] = 'gzip';
        res.writeHead(200, headers);
        stream.pipe(zlib.createGzip({ level: 6 })).pipe(res);
      } else {
        headers['Content-Length'] = st.size;
        res.writeHead(200, headers);
        stream.pipe(res);
      }
    });
  });

  // ==================== WEBSOCKET GATEWAY & MODULAR MESSAGE ROUTER ====================
  const handlerCtx = {
    db,
    world,
    trades,
    onlinePlayers,
    parties,
    lfgListings,
    guildInvites,
    eventCooldowns,
    authLimiter,
    registerLimiter,
    nextPartyId: () => 'party_' + (++partySeq),
    nextLfgId: () => 'lfg_' + (++lfgSeq),
    makeUniqueGuestName,
    getPlayerById,
    findOnlineByNameOrAccount,
    getPlayersInZone,
    sendToPlayer,
    broadcastZone,
    broadcastAll,
    broadcastGuild,
    broadcastRoster,
    broadcastLfg,
    buildLfgSnapshot,
    removeLfgByLeader,
    syncParty,
    removeFromParty,
    syncGuildForAllMembers,
    recordAntiCheat,
    buildAdminMetrics
  };
  const preAuthHandlers = createAuthHandlers(handlerCtx);
  const authedHandlers = new Map([
    ...createWorldHandlers(handlerCtx),
    ...createSocialHandlers(handlerCtx)
  ]);

  const wss = attachWebSocketServer(server, '/ws');

  wss.on('connection', (ws, req) => {
    metrics.totalConnections++;
    const clientIp = authLimiter.getClientIp(req);
    const openFromIp = connectionsByIp.get(clientIp) || 0;
    if (openFromIp >= MAX_CONNECTIONS_PER_IP) {
      ws.send({ t: 'auth_err', error: 'Demasiadas conexiones abiertas desde tu red.' });
      ws.close();
      return;
    }
    connectionsByIp.set(clientIp, openFromIp + 1);
    const wsLimiter = new WsRateLimiter({ maxPerSecond: 60, burst: 95 });

    const session = {
      id: ws.id,
      ws,
      ip: clientIp,
      authenticated: false,
      accountKey: null,
      sessionToken: null,
      charId: null,
      isAdmin: false,
      isGuest: false,
      guestZen: 950,
      guildId: null,
      guildTag: '',
      guildRank: 'member',
      authChar: null,
      authBudget: { xpEarned: 0, zenEarned: 0, honorEarned: 0, pvpKillsEarned: 0, questSlack: 12000 },
      name: 'Viajero',
      heroTitle: '',
      classId: 'dk',
      factionId: 'alliance',
      partyId: null,
      level: 1,
      masterLevel: 0,
      hp: 220, maxHp: 220,
      mp: 100, maxMp: 100,
      sd: 120, maxSd: 120,
      zoneId: 'lorencia',
      x: 0, y: 0, z: 12, yaw: Math.PI,
      lastMoveAt: Date.now(),
      isMoving: false,
      sprinting: false,
      attackAnim: 0,
      attackStyle: 'slash',
      wingsTier: 0,
      wingColor: null,
      vis: null,
      _deltaCache: null
    };
    onlinePlayers.set(ws.id, session);

    const sendAccountRoster = account => {
      if (!account) return;
      ws.send({
        t: 'account_roster',
        accountKey: account.username,
        isAdmin: !!account.isAdmin,
        sessionToken: account.sessionToken,
        maxSlots: MAX_ACCOUNT_SLOTS,
        activeCharId: account.activeCharId,
        characters: db.getCharacterSummaries(account),
        warbandMentors: db.getWarbandMentorInfo(account),
        seasonalEvent: getActiveSeasonalEvent(),
        stash: account.stash
      });
    };

    const finishEnterWorld = ({ account, character, sessionToken, resumeLive = false, fallbackName = '', fallbackClassId = 'dk', fallbackFactionId = 'alliance' }) => {
      session.authenticated = true;
      session.charId = character?.charId || account?.activeCharId || null;
      session.isAdmin = !!account?.isAdmin;
      session.guildId = account?.guildId || null;
      session.guildRank = account?.guildRank || 'member';
      const guildSnap = session.guildId ? db.getGuildSnapshot(session.guildId) : null;
      session.guildTag = guildSnap ? guildSnap.tag : '';
      session.pendingDrops = new Map();

      if (session.isGuest) {
        session.name = cleanPlayerText(String(character.playerName || ''), 18) || 'Invitado';
        session.guestZen = character.zen;
      } else {
        session.name = cleanPlayerText(String(character?.playerName || fallbackName || account?.username || 'Héroe'), 18) || 'Héroe';
      }
      const cid = character?.classId || fallbackClassId;
      const fid = character?.factionId || fallbackFactionId;
      session.classId = CLASS_DATA[cid] ? cid : 'dk';
      session.factionId = FACTION_DATA[fid] ? fid : 'alliance';
      syncSessionFromChar(session, character);
      session.hp = session.maxHp;
      session.mp = session.maxMp;
      session.sd = session.maxSd;

      session.zoneId = ZONES[character?.zoneId] ? character.zoneId : 'lorencia';
      const zDef = ZONES[session.zoneId];
      session.x = Number.isFinite(character?.px) ? character.px : zDef.spawn.x;
      session.z = Number.isFinite(character?.pz) ? character.pz : zDef.spawn.z;
      session.lastMoveAt = Date.now();

      const claimed = session.accountKey ? db.claimPendingSales(session.accountKey) : { zen: 0, logs: [] };
      let finalAccount = account;
      if (claimed.zen > 0 && session.accountKey) {
        const refreshed = db.getAccount(session.accountKey);
        if (refreshed?.character) {
          finalAccount = refreshed;
          character = refreshed.character;
          syncSessionFromChar(session, character);
        }
      }

      // Fase 6: Ritual Diario — refresh daily board + accrue offline Rested XP (authoritative)
      let dailyWelcome = { restedGain: 0 };
      if (character) {
        dailyWelcome = prepareDailyOnEnter(character);
        if (session.accountKey && !session.isGuest) {
          try { db.setCharacterTrusted(session.accountKey, character); } catch {}
        }
        syncSessionFromChar(session, character);
      }

      const mentorInfo = finalAccount ? db.getWarbandMentorInfo(finalAccount) : { count: 0, xpBonus: 0, freeMode: false };
      session.altFreeMode = !!mentorInfo.freeMode;

      ws.send({
        t: 'auth_ok',
        dailyWelcome,
        id: session.id,
        accountKey: session.accountKey,
        isAdmin: session.isAdmin,
        assignedName: session.name,
        sessionToken,
        resumeLive,
        activeCharId: finalAccount?.activeCharId || character?.charId || null,
        maxSlots: MAX_ACCOUNT_SLOTS,
        characters: finalAccount ? db.getCharacterSummaries(finalAccount) : [],
        warbandMentors: mentorInfo,
        seasonalEvent: getActiveSeasonalEvent(),
        stash: finalAccount?.stash || null,
        character,
        guild: guildSnap,
        pendingZen: claimed.zen,
        salesLog: claimed.logs,
        auctions: db.getAuctions(),
        auctionHistory: db.getAuctionHistory(30),
        roster: getRosterSummary(),
        goldenEvent: world.getGoldenState(),
        crywolfEvent: world.getCrywolfState(),
        devilSquareEvent: world.getDevilSquareState(),
        chaosCastleEvent: world.getChaosCastleState(),
        illusionTempleEvent: world.getIllusionTempleState(),
        doppelgangerEvent: world.getDoppelgangerState(),
        imperialGuardianEvent: world.getImperialGuardianState(),
        mythicState: world.getMythicState(),
        lfgListings: buildLfgSnapshot()
      });

      ws.send(world.getZoneSnapshot(session.zoneId, session));
      if (session.guildId) syncGuildForAllMembers(session.guildId);
      if (!resumeLive) {
        const gPrefix = session.guildTag ? `[${session.guildTag}] ` : '';
        broadcastAll({
          t: 'chat',
          channel: 'system',
          text: `✦ ${gPrefix}${session.name} (${CLASS_DATA[session.classId].name} Niv.${session.level}) se ha conectado al reino.`
        }, session.id);
      }
      broadcastRoster();
    };

    ws.send({ t: 'hello', id: ws.id, online: [...onlinePlayers.values()].filter(p => p.authenticated).length });

    const handleMessage = async raw => {
      if (!wsLimiter.consume()) {
        metrics.rateLimitedMsgs++;
        if (wsLimiter.violations > 25) {
          recordAntiCheat(session, 'ws_flood', `violations=${wsLimiter.violations}`);
          ws.close();
        }
        return;
      }

      let parsed;
      try { parsed = JSON.parse(raw); } catch { return; }
      const checked = validateClientMessage(parsed);
      if (!checked.ok) {
        metrics.schemaRejections++;
        return;
      }
      const msg = checked.msg;

      const connApi = { sendAccountRoster, finishEnterWorld };
      const preHandler = preAuthHandlers.get(msg.t);
      if (preHandler) {
        await preHandler(session, msg, ws, connApi);
        return;
      }
      if (!session.authenticated) return;
      const handler = authedHandlers.get(msg.t);
      if (handler) {
        await handler(session, msg, ws, connApi);
      }
    };

    ws.on('message', raw => {
      handleMessage(raw).catch(err => {
        metrics.handlerErrors = (metrics.handlerErrors || 0) + 1;
        console.error(`[MU-S6-WoW] Error procesando mensaje de ${session.accountKey || session.name}:`, err?.stack || err);
      });
    });

    ws.on('close', () => {
      const left = (connectionsByIp.get(clientIp) || 1) - 1;
      if (left > 0) connectionsByIp.set(clientIp, left);
      else connectionsByIp.delete(clientIp);
      const wasAuth = session.authenticated;
      const oldGuild = session.guildId;
      world.leaveAbyssRun(session.id, true);
      trades.cancelTradeForPlayer(session.id, `${session.name} se desconectó.`);
      removeLfgByLeader(session.id);
      removeFromParty(session);
      db.flush();
      onlinePlayers.delete(ws.id);
      if (wasAuth) {
        if (oldGuild) syncGuildForAllMembers(oldGuild);
        broadcastAll({ t: 'chat', channel: 'system', text: `${session.name} abandonó el reino.` });
        broadcastRoster();
      }
    });
  });

  // Authoritative 10 Hz Simulation + Bandwidth-Optimized AOI Delta Snapshots
  const TICK_MS = 100;
  let tickCounter = 0;
  const simTimer = setInterval(() => {
    tickCounter++;
    world.step(TICK_MS / 1000);
    const fullResync = (tickCounter % 60 === 0); // Periodic full snapshot every 6s for drift immunity

    for (const p of onlinePlayers.values()) {
      if (!p.authenticated) continue;
      if (fullResync) {
        const snap = world.getZoneSnapshot(p.zoneId, p);
        if (snap) p.ws.send(snap);
      } else {
        const delta = world.getZoneDeltaForViewer(p.zoneId, p);
        if (delta) p.ws.send(delta);
      }
    }

    if (tickCounter % 4 === 0 && parties.size > 0) {
      for (const pid of [...parties.keys()]) syncParty(pid);
    }
  }, TICK_MS);
  simTimer.unref?.();

  async function start() {
    await new Promise(resolve => server.listen(port, host, resolve));
    const addr = server.address();
    return { port: addr.port, host: addr.address };
  }

  async function stop() {
    clearInterval(simTimer);
    for (const p of onlinePlayers.values()) {
      try { p.ws.close(); } catch {}
    }
    db.close();
    await new Promise(resolve => server.close(() => resolve()));
  }

  return { server, db, world, onlinePlayers, start, stop, buildAdminMetrics };
}
