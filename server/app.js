// MU: Crónicas de Lorencia — Hardened Authoritative Multiplayer Server
// Features: Whitelisted Static + Gzip/Brotli + Immutable Cache, SQLite WAL, Async scrypt, Auth/WS Rate Limits,
// Authoritative PvE/PvP Combat, Speed-Hack Guard, AOI Delta Snapshots, Atomic Auctions, Direct Trade, Guilds & Admin Tools
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { attachWebSocketServer } from './ws.js';
import { RealmDB, formatAuctionLabel } from './db.js';
import { WorldSim } from './worldSim.js';
import { TradeManager } from './trade.js';
import { AuthRateLimiter, WsRateLimiter, SECURITY_HEADERS, resolveSafeStaticPath } from './security.js';
import { validateClientMessage } from '../shared/protocol.js';
import { evaluateChatSpam, cleanPlayerText } from '../shared/escape.js';
import {
  validateMoveStep,
  createAuthoritativeStarterCharacter,
  MAX_ACCOUNT_SLOTS,
  MAX_MYTHIC_LEVEL,
  MAX_MYTHIC_LOOT_LEVEL,
  SEAL_TIERS
} from '../shared/rules.js';
import {
  applyServerMobReward,
  applyServerPvpReward,
  creditVaultProgress,
  executeEconomyAction,
  grantEventReward,
  loadLiveChar,
  onServerZoneVisited,
  prepareDailyOnEnter,
  onServerInterruptCredit,
  persistChar,
  syncSessionFromChar,
  grantAbyssClearReward,
  setAbyssCompanionRole
} from './economy.js';
import {
  ZONES,
  MYTHIC_ZONES,
  getActiveSeasonalEvent,
  LEGACY_RETURN_COSMETIC,
  ABYSS_MAX_TIER,
  ABYSS_TIERS,
  COMPANION_ROLES
} from '../src/data/world.js';
import { CLASS_DATA, FACTION_DATA } from '../src/data/classes.js';
import { createKundunBox, generateItem, getItemDisplayName, makeItemUid, SEED_SPHERE_KEYS } from '../src/data/items.js';
import { MU_MAP_ORIGINS, registerMuTerrainBuffer } from '../src/engine/muMapData.js';
import { terrainHeight } from '../src/engine/math.js';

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
  adminAccounts = []
} = {}) {
  loadAllMuTerrains();

  const db = new RealmDB({ dataDir, dbFileName, adminAccounts });
  const authLimiter = new AuthRateLimiter({ maxAttempts: 8, windowMs: 10 * 60 * 1000, lockMs: 10 * 60 * 1000 });
  // Successful sign-ups per IP (each one costs an scrypt hash): 5 per hour.
  const registerLimiter = new AuthRateLimiter({ maxAttempts: 5, windowMs: 60 * 60 * 1000, lockMs: 60 * 60 * 1000 });
  const MAX_CONNECTIONS_PER_IP = Math.max(1, Number(process.env.MAX_CONNECTIONS_PER_IP) || 12);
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

  // ==================== WEBSOCKET GATEWAY ====================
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

      // 1. ASYNC AUTHENTICATION WITH IP BRUTE-FORCE RATE LIMITING
      if (msg.t === 'auth_register' || msg.t === 'auth_login' || msg.t === 'auth_token' || msg.t === 'auth_guest') {
        if (msg.t !== 'auth_guest') {
          const lim = authLimiter.check(session.ip);
          if (!lim.allowed) {
            ws.send({ t: 'auth_err', error: `Demasiados intentos fallidos. Espera ${lim.remainSec}s antes de reintentar.` });
            return;
          }
        }

        let character = null;
        let sessionToken = null;
        let account = null;
        const resumeLive = !!msg.resumeLive;

        const kickDuplicates = accountKey => {
          for (const other of onlinePlayers.values()) {
            if (other.id !== session.id && other.accountKey === accountKey) {
              other.ws.send({ t: 'chat', channel: 'system', text: 'Se inició sesión con esta cuenta desde otro lugar.' });
              other.ws.close();
            }
          }
        };

        if (msg.t === 'auth_register') {
          const regLim = registerLimiter.check(session.ip);
          if (!regLim.allowed) {
            ws.send({ t: 'auth_err', error: `Demasiadas cuentas nuevas desde tu red. Espera ${regLim.remainSec}s.` });
            return;
          }
          const res = await db.register(msg.username, msg.password, msg.character || null);
          if (!res.ok) { authLimiter.recordFailure(session.ip); ws.send({ t: 'auth_err', error: res.error }); return; }
          authLimiter.clear(session.ip);
          registerLimiter.recordFailure(session.ip);
          account = res.account;
          session.accountKey = account.username;
          session.sessionToken = account.sessionToken;
          session.isAdmin = !!account.isAdmin;
          sessionToken = account.sessionToken;
          character = account.character;
        } else if (msg.t === 'auth_login') {
          const res = await db.login(msg.username, msg.password);
          if (!res.ok) { authLimiter.recordFailure(session.ip); ws.send({ t: 'auth_err', error: res.error }); return; }
          authLimiter.clear(session.ip);
          account = res.account;
          kickDuplicates(account.username);
          session.accountKey = account.username;
          session.sessionToken = account.sessionToken;
          session.isAdmin = !!account.isAdmin;
          sessionToken = account.sessionToken;
          if (msg.chooseChar || !account.character) {
            sendAccountRoster(account);
            return;
          }
          if (msg.charId) {
            const sel = db.selectCharacter(account.username, msg.charId);
            if (sel.ok) account = sel.account;
          }
          character = account.character;
        } else if (msg.t === 'auth_token') {
          const res = db.loginWithToken(msg.token);
          if (!res.ok) { authLimiter.recordFailure(session.ip); ws.send({ t: 'auth_err', error: res.error, tokenInvalid: true }); return; }
          authLimiter.clear(session.ip);
          account = res.account;
          kickDuplicates(account.username);
          session.accountKey = account.username;
          session.sessionToken = account.sessionToken;
          session.isAdmin = !!account.isAdmin;
          sessionToken = account.sessionToken;
          if (msg.chooseChar && !resumeLive) {
            sendAccountRoster(account);
            return;
          }
          if (msg.charId && msg.charId !== account.activeCharId) {
            const sel = db.selectCharacter(account.username, msg.charId);
            if (sel.ok) account = sel.account;
          }
          if (!account.character) {
            sendAccountRoster(account);
            return;
          }
          if (resumeLive && msg.character) {
            // Position comes from the last server-validated save, never from the reconnecting client.
            const { px: _px, pz: _pz, pyaw: _pyaw, ...prefsOnly } = msg.character;
            const saved = db.saveCharacter(account.username, prefsOnly);
            character = saved.character || account.character;
          } else {
            character = account.character;
          }
        } else {
          session.isGuest = true;
          session.accountKey = null;
          session.sessionToken = null;
          // Fixed authoritative Lv.1 starter character for guests (client stats/level/items are NEVER accepted!)
          const guestName = makeUniqueGuestName(msg.name || 'Viajero');
          character = createAuthoritativeStarterCharacter({
            playerName: guestName,
            classId: msg.classId,
            factionId: msg.factionId
          });
        }

        finishEnterWorld({
          account,
          character,
          sessionToken,
          resumeLive,
          fallbackName: msg.name,
          fallbackClassId: msg.classId,
          fallbackFactionId: msg.factionId
        });
        return;
      }

      // 1B. MULTI-CHARACTER LOBBY ACTIONS (Requires authenticated account in lobby)
      if (msg.t === 'char_select' || msg.t === 'char_create' || msg.t === 'char_delete') {
        if (!session.accountKey) {
          ws.send({ t: 'auth_err', error: 'Debes iniciar sesión con tu cuenta primero.' });
          return;
        }
        if (session.authenticated) {
          ws.send({ t: 'auth_err', error: 'Sal al selector de personajes para administrar tus héroes.' });
          return;
        }
        if (msg.t === 'char_select') {
          const res = db.selectCharacter(session.accountKey, msg.charId);
          if (!res.ok) { ws.send({ t: 'auth_err', error: res.error }); return; }
          finishEnterWorld({
            account: res.account,
            character: res.character,
            sessionToken: res.account.sessionToken,
            resumeLive: false
          });
          return;
        }
        if (msg.t === 'char_create') {
          const res = db.createAccountCharacter(session.accountKey, {
            playerName: msg.name,
            classId: msg.classId,
            factionId: msg.factionId
          });
          if (!res.ok) { ws.send({ t: 'auth_err', error: res.error }); return; }
          if (msg.enter) {
            finishEnterWorld({
              account: res.account,
              character: res.character,
              sessionToken: res.account.sessionToken,
              resumeLive: false
            });
          } else {
            sendAccountRoster(res.account);
          }
          return;
        }
        if (msg.t === 'char_delete') {
          const res = db.deleteAccountCharacter(session.accountKey, msg.charId);
          if (!res.ok) { ws.send({ t: 'auth_err', error: res.error }); return; }
          sendAccountRoster(res.account);
          return;
        }
      }

      if (!session.authenticated) return;

      // 2. AUTHORITATIVE ZONE TRAVEL & MOVEMENT WITH SERVER-OWNED VITALS & TELEPORT GRANTS
      const executeValidatedZoneTransition = (targetZoneId, via = 'portal') => {
        const zDef = ZONES[targetZoneId];
        if (!zDef) return false;
        const nowMs = Date.now();
        const curDef = ZONES[session.zoneId];
        const nearPortal = (curDef?.portals || []).some(pt => pt.to === targetZoneId && Math.hypot(pt.x - session.x, pt.z - session.z) <= 18);
        const minAllowedLv = Math.max(1, (zDef.reqLv ?? zDef.minLv ?? 1) - 5);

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
          // Direct move packet without zone_travel must be near an actual portal in current zone
          if (via === 'move_raw' && !nearPortal && !(session.allowTeleportUntil && nowMs < session.allowTeleportUntil)) {
            recordAntiCheat(session, 'unauth_zone_jump', `from=${session.zoneId} to=${targetZoneId}`);
            ws.send({ t: 'pos_correct', zoneId: session.zoneId, x: session.x, y: session.y, z: session.z });
            return false;
          }
        }

        const oldZone = session.zoneId;
        if (oldZone !== targetZoneId) {
          trades.cancelTradeForPlayer(session.id, 'Intercambio cancelado al cambiar de zona.');
        }
        session.zoneId = targetZoneId;
        session.x = zDef.spawn.x;
        session.z = zDef.spawn.z;
        session.y = terrainHeight(targetZoneId, zDef.spawn.x, zDef.spawn.z);
        session.allowTeleportUntil = nowMs + 4500;
        session.lastMoveAt = nowMs;
        session._deltaCache = null;
        const updatedChar = onServerZoneVisited(session, session.zoneId, db);
        if (updatedChar) ws.send({ t: 'char_sync', character: updatedChar });
        ws.send(world.getZoneSnapshot(session.zoneId, session));
        if (session.partyId) syncParty(session.partyId);
        broadcastRoster();
        return true;
      };

      if (msg.t === 'zone_travel') {
        if (!ZONES[msg.zoneId]) return;
        if (msg.zoneId === session.zoneId) return;
        executeValidatedZoneTransition(msg.zoneId, msg.via || 'map');
        return;
      }

      if (msg.t === 'move') {
        const now = Date.now();
        const dtSec = (now - session.lastMoveAt) / 1000;
        session.lastMoveAt = now;

        const changedZone = ZONES[msg.zoneId] && msg.zoneId !== session.zoneId;
        if (changedZone) {
          if (!executeValidatedZoneTransition(msg.zoneId, 'move_raw')) return;
        } else {
          // Server-issued teleport grant (or Lorencia Town Portal back to current zone's safe spawn)
          let hasServerGrant = Boolean(session.allowTeleportUntil && now < session.allowTeleportUntil);
          const curSpawn = ZONES[session.zoneId]?.spawn;
          if (!hasServerGrant && msg.teleportReason === 'portal' && curSpawn && Math.hypot(msg.x - curSpawn.x, msg.z - curSpawn.z) <= 5.0) {
            if (!session._lastTownSnapAt || (now - session._lastTownSnapAt) >= 12000) {
              session._lastTownSnapAt = now;
              hasServerGrant = true;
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
              serverTeleportGrant: hasServerGrant
            }
          );
          if (!spdCheck.ok) {
            const alertKind = msg.teleportReason && msg.teleportReason !== 'blink' ? 'fake_teleport' : 'speed_hack';
            recordAntiCheat(session, alertKind, `dist=${spdCheck.actualDist.toFixed(1)} > max=${spdCheck.maxDist.toFixed(1)} in ${dtSec.toFixed(2)}s`);
            ws.send({ t: 'pos_correct', zoneId: session.zoneId, x: session.x, y: session.y, z: session.z });
            return;
          }
          if (msg.teleportReason === 'blink') session._lastBlinkAt = now;
          if (hasServerGrant && Math.hypot(msg.x - session.x, msg.z - session.z) > 35) {
            session.allowTeleportUntil = 0;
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
        // SECURITY: Client-supplied msg.hp / msg.mp / msg.sd are NEVER trusted (100% owned by WorldSim & Economy!)
        if (msg.vis) session.vis = msg.vis;
        return;
      }

      // 3. GOLDEN INVASION & CRYWOLF DEFENSE TRIGGERS (ADMIN ONLY!)
      if (msg.t === 'trigger_invasion') {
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
        return;
      }

      if (msg.t === 'trigger_crywolf') {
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
        return;
      }

      if (msg.t === 'trigger_devilsquare') {
        const nowMs = Date.now();
        if (!session.isAdmin && eventCooldowns.devilSquareAt && (nowMs - eventCooldowns.devilSquareAt) < 90000 && !world.getDevilSquareState()?.active) {
          const waitSec = Math.ceil((90000 - (nowMs - eventCooldowns.devilSquareAt)) / 1000);
          ws.send({ t: 'chat', channel: 'system', text: `😈 [DEVIL SQUARE] Las puertas se recargarán en ${waitSec}s.` });
          return;
        }
        const res = world.triggerDevilSquare();
        if (res.ok) {
          eventCooldowns.devilSquareAt = nowMs;
          for (const p of getPlayersInZone('devilsquare')) {
            p.ws.send(world.getZoneSnapshot('devilsquare', p));
          }
        } else if (res.active) {
          ws.send({ t: 'chat', channel: 'world', text: `😈 [DEVIL SQUARE] Ya está activo en Devil Square (Oleada ${res.state.wave}/4, ${res.state.remain}s rest.).` });
        }
        return;
      }

      if (msg.t === 'trigger_chaoscastle') {
        const nowMs = Date.now();
        if (!session.isAdmin && eventCooldowns.chaosCastleAt && (nowMs - eventCooldowns.chaosCastleAt) < 90000 && !world.getChaosCastleState()?.active) {
          const waitSec = Math.ceil((90000 - (nowMs - eventCooldowns.chaosCastleAt)) / 1000);
          ws.send({ t: 'chat', channel: 'system', text: `🏰 [CHAOS CASTLE] La fortaleza abrirá nuevamente en ${waitSec}s.` });
          return;
        }
        const res = world.triggerChaosCastle();
        if (res.ok) {
          eventCooldowns.chaosCastleAt = nowMs;
          for (const p of getPlayersInZone('chaoscastle')) {
            p.ws.send(world.getZoneSnapshot('chaoscastle', p));
          }
        } else if (res.active) {
          ws.send({ t: 'chat', channel: 'world', text: `🏰 [CHAOS CASTLE] Ya está activo en Chaos Castle (Fase ${res.state.phase}/3, radio seguro ${res.state.safeRadius}m).` });
        }
        return;
      }

      if (msg.t === 'trigger_illusiontemple') {
        const nowMs = Date.now();
        if (!session.isAdmin && eventCooldowns.illusionTempleAt && (nowMs - eventCooldowns.illusionTempleAt) < 90000 && !world.getIllusionTempleState()?.active) {
          const waitSec = Math.ceil((90000 - (nowMs - eventCooldowns.illusionTempleAt)) / 1000);
          ws.send({ t: 'chat', channel: 'system', text: `🔮 [ILLUSION TEMPLE] El templo reabrirá en ${waitSec}s.` });
          return;
        }
        const res = world.triggerIllusionTemple();
        if (res.ok) {
          eventCooldowns.illusionTempleAt = nowMs;
          for (const p of getPlayersInZone('illusiontemple')) {
            p.ws.send(world.getZoneSnapshot('illusiontemple', p));
          }
        } else if (res.active) {
          ws.send({ t: 'chat', channel: 'world', text: `🔮 [ILLUSION TEMPLE] Ya está activo en Illusion Temple (Fase ${res.state.phase}/3, ${res.state.remain}s rest.).` });
        }
        return;
      }

      if (msg.t === 'trigger_doppelganger') {
        const nowMs = Date.now();
        if (!session.isAdmin && eventCooldowns.doppelgangerAt && (nowMs - eventCooldowns.doppelgangerAt) < 90000 && !world.getDoppelgangerState()?.active) {
          const waitSec = Math.ceil((90000 - (nowMs - eventCooldowns.doppelgangerAt)) / 1000);
          ws.send({ t: 'chat', channel: 'system', text: `🪞 [DOPPELGANGER] La brecha dimensional reabrirá en ${waitSec}s.` });
          return;
        }
        const res = world.triggerDoppelganger();
        if (res.ok) {
          eventCooldowns.doppelgangerAt = nowMs;
          for (const p of getPlayersInZone('doppelganger')) {
            p.ws.send(world.getZoneSnapshot('doppelganger', p));
          }
        } else if (res.active) {
          ws.send({ t: 'chat', channel: 'world', text: `🪞 [DOPPELGANGER] Ya está activo en Doppelganger (Oleada ${res.state.wave}/3, ${res.state.remain}s rest.).` });
        }
        return;
      }

      if (msg.t === 'trigger_imperialguardian') {
        const nowMs = Date.now();
        if (!session.isAdmin && eventCooldowns.imperialGuardianAt && (nowMs - eventCooldowns.imperialGuardianAt) < 90000 && !world.getImperialGuardianState()?.active) {
          const waitSec = Math.ceil((90000 - (nowMs - eventCooldowns.imperialGuardianAt)) / 1000);
          ws.send({ t: 'chat', channel: 'system', text: `👑 [IMPERIAL GUARDIAN] La fortaleza reabrirá en ${waitSec}s.` });
          return;
        }
        const res = world.triggerImperialGuardian();
        if (res.ok) {
          eventCooldowns.imperialGuardianAt = nowMs;
          for (const p of getPlayersInZone('imperialguardian')) {
            p.ws.send(world.getZoneSnapshot('imperialguardian', p));
          }
        } else if (res.active) {
          ws.send({ t: 'chat', channel: 'world', text: `👑 [IMPERIAL GUARDIAN] Ya está activo en Fortaleza Imperial (Sector ${res.state.stage}/3, ${res.state.remain}s rest.).` });
        }
        return;
      }

      if (msg.t === 'start_mythic') {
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
        return;
      }

      // 4. ADMIN COMMANDS (/kick, /ban, /unban, /announce, /metrics)
      if (msg.t === 'admin_cmd') {
        if (!session.isAdmin) {
          ws.send({ t: 'chat', channel: 'system', text: '⛔ Comando restringido a Administradores del Reino.' });
          return;
        }
        const actor = session.accountKey || session.name;
        if (msg.cmd === 'announce') {
          if (!msg.arg) return;
          db.logAdminAction(actor, 'announce', 'all', msg.arg);
          broadcastAll({ t: 'chat', channel: 'system', text: `📢 [ADMIN ${session.name}] ${msg.arg}` });
          broadcastAll({ t: 'banner', title: 'ANUNCIO DEL REINO', sub: msg.arg, color: '#facc15' });
        } else if (msg.cmd === 'kick') {
          const target = findOnlineByNameOrAccount(msg.target);
          if (!target) { ws.send({ t: 'chat', channel: 'system', text: `[Admin] Jugador "${msg.target}" no está en línea.` }); return; }
          db.logAdminAction(actor, 'kick', target.accountKey || target.name, msg.arg || '');
          target.ws.send({ t: 'chat', channel: 'system', text: `⛔ Fuiste expulsado por un Administrador. ${msg.arg || ''}` });
          target.ws.close();
          ws.send({ t: 'chat', channel: 'system', text: `[Admin] ${target.name} fue expulsado.` });
        } else if (msg.cmd === 'ban') {
          const res = db.banAccount(actor, msg.target, msg.arg || 'Suspendido por administrador');
          if (!res.ok) { ws.send({ t: 'chat', channel: 'system', text: `[Admin] ${res.error}` }); return; }
          const online = findOnlineByNameOrAccount(res.username);
          if (online) {
            online.ws.send({ t: 'chat', channel: 'system', text: `⛔ Tu cuenta fue suspendida: ${res.reason}` });
            online.ws.close();
          }
          ws.send({ t: 'chat', channel: 'system', text: `[Admin] Cuenta @${res.username} baneada (${res.reason}).` });
        } else if (msg.cmd === 'unban') {
          const res = db.unbanAccount(actor, msg.target);
          ws.send({ t: 'chat', channel: 'system', text: res.ok ? `[Admin] Cuenta @${res.username} desbaneada.` : `[Admin] ${res.error}` });
        } else if (msg.cmd === 'metrics') {
          const m = buildAdminMetrics();
          ws.send({
            t: 'chat',
            channel: 'system',
            text: `[Métricas] Online: ${m.online} | DB: ${m.db.engine} (${m.db.accounts} cuentas, ${m.db.guilds} gremios) | AntiCheat: ${m.security.antiCheatAlerts} alertas | RAM: ${m.memoryMB.rss}MB | Uptime: ${m.uptimeSec}s`
          });
        }
        return;
      }

      // 5. PARTY SYSTEM + BUSCADOR DE PARTY (LFG)
      if (msg.t === 'party_create') {
        if (session.partyId && parties.has(session.partyId)) { syncParty(session.partyId); return; }
        const pid = 'party_' + (++partySeq);
        parties.set(pid, { id: pid, leaderId: session.id, memberIds: new Set([session.id]) });
        session.partyId = pid;
        ws.send({ t: 'chat', channel: 'system', text: '[Grupo] Creaste un Grupo de Banda (+25% XP Co-op y +10% Set Party con 3+ clases distintas).' });
        syncParty(pid);
        broadcastRoster();
        return;
      }

      if (msg.t === 'party_invite') {
        let target = msg.targetId ? getPlayerById(msg.targetId) : findOnlineByNameOrAccount(msg.targetName);
        if (!target || !target.authenticated || target.id === session.id) {
          ws.send({ t: 'chat', channel: 'system', text: '[Grupo] Jugador no encontrado en línea.' });
          return;
        }
        if (!session.partyId || !parties.has(session.partyId)) {
          const pid = 'party_' + (++partySeq);
          parties.set(pid, { id: pid, leaderId: session.id, memberIds: new Set([session.id]) });
          session.partyId = pid;
          syncParty(pid);
        }
        const party = parties.get(session.partyId);
        if (party.memberIds.size >= 5) { ws.send({ t: 'chat', channel: 'system', text: '[Grupo] El grupo está lleno (5/5).' }); return; }
        if (party.memberIds.has(target.id)) { ws.send({ t: 'chat', channel: 'system', text: `[Grupo] ${target.name} ya está en tu grupo.` }); return; }
        party.invites = party.invites || new Map();
        party.invites.set(target.id, Date.now() + 120000);
        sendToPlayer(target.id, { t: 'party_invite', partyId: party.id, fromId: session.id, fromName: session.name, fromClass: session.classId, fromLevel: session.level });
        ws.send({ t: 'chat', channel: 'system', text: `[Grupo] Invitación enviada a ${target.name}.` });
        return;
      }

      if (msg.t === 'party_accept') {
        const party = parties.get(msg.partyId);
        const inviteExp = party?.invites?.get(session.id) || 0;
        if (!party || party.memberIds.size >= 5 || inviteExp < Date.now()) { ws.send({ t: 'chat', channel: 'system', text: '[Grupo] La invitación expiró o el grupo está lleno.' }); return; }
        party.invites.delete(session.id);
        if (session.partyId && session.partyId !== party.id) removeFromParty(session);
        party.memberIds.add(session.id);
        session.partyId = party.id;
        for (const mid of party.memberIds) sendToPlayer(mid, { t: 'chat', channel: 'system', text: `✦ [Grupo] ${session.name} se unió al grupo (+25% XP Co-op).` });
        syncParty(party.id);
        broadcastRoster();
        broadcastLfg();
        return;
      }

      if (msg.t === 'party_leave') { removeFromParty(session); broadcastRoster(); broadcastLfg(); return; }

      if (msg.t === 'party_kick' && session.partyId) {
        const party = parties.get(session.partyId);
        if (!party || party.leaderId !== session.id) return;
        const target = getPlayerById(msg.targetId);
        if (target && target.id !== session.id && target.partyId === party.id) {
          removeFromParty(target);
          target.ws.send({ t: 'chat', channel: 'system', text: '[Grupo] Fuiste expulsado del grupo.' });
          broadcastRoster();
          broadcastLfg();
        }
        return;
      }

      if (msg.t === 'ping') {
        ws.send({ t: 'pong', c: msg.c, s: Date.now() });
        return;
      }

      if (msg.t === 'ready_check') {
        const party = session.partyId ? parties.get(session.partyId) : null;
        if (!party) {
          ws.send({ t: 'chat', channel: 'system', text: '✓ [Listos] Forma un grupo primero para lanzar una comprobación.' });
          return;
        }
        const nowMs = Date.now();
        if (party.readyCheck && (nowMs - party.readyCheck.startedAt) < 10000 && !party.readyCheck.done) {
          ws.send({ t: 'chat', channel: 'system', text: '✓ [Listos] Ya hay una comprobación en curso.' });
          return;
        }
        const states = {};
        for (const mid of party.memberIds) {
          const mp = onlinePlayers.get(mid);
          if (mp && mp.authenticated) {
            states[mid] = { name: mp.name, status: mid === session.id ? 'ready' : 'pending' };
          }
        }
        party.readyCheck = {
          id: 'rc_' + nowMs,
          initiatorId: session.id,
          initiatorName: session.name,
          label: msg.label || 'Encuentro de Grupo',
          startedAt: nowMs,
          expiresAt: nowMs + 15000,
          states,
          done: Object.values(states).every(x => x.status === 'ready')
        };
        for (const mid of Object.keys(states)) {
          sendToPlayer(mid, { t: 'ready_check_state', rc: party.readyCheck });
        }
        if (party.readyCheck.done) {
          for (const mid of Object.keys(states)) {
            sendToPlayer(mid, {
              t: 'banner',
              title: '⚔ ¡GRUPO LISTO! (3… 2… 1…)',
              sub: `${party.readyCheck.label} — ¡A la carga!`,
              color: '#4ade80'
            });
          }
        }
        return;
      }

      if (msg.t === 'ready_reply' && session.partyId) {
        const party = parties.get(session.partyId);
        const rc = party?.readyCheck;
        if (!rc || rc.done || Date.now() > rc.expiresAt || !rc.states[session.id]) return;
        rc.states[session.id].status = msg.ready ? 'ready' : 'not_ready';
        const vals = Object.values(rc.states);
        const allAnswered = vals.every(x => x.status !== 'pending');
        const allReady = vals.every(x => x.status === 'ready');
        if (allAnswered) rc.done = true;
        for (const mid of Object.keys(rc.states)) {
          sendToPlayer(mid, { t: 'ready_check_state', rc });
          if (allAnswered) {
            sendToPlayer(mid, {
              t: 'banner',
              title: allReady ? '⚔ ¡TODOS LISTOS! (3… 2… 1…)' : '⚠ COMPROBACIÓN INCOMPLETA',
              sub: allReady ? `${rc.label} — ¡Todos confirmaron!` : 'Un miembro del grupo aún no está listo.',
              color: allReady ? '#4ade80' : '#f87171'
            });
          }
        }
        return;
      }

      if (msg.t === 'lfg_list') {
        ws.send({ t: 'lfg_sync', listings: buildLfgSnapshot() });
        return;
      }

      if (msg.t === 'lfg_post') {
        if (!session.partyId || !parties.has(session.partyId)) {
          const pid = 'party_' + (++partySeq);
          parties.set(pid, { id: pid, leaderId: session.id, memberIds: new Set([session.id]) });
          session.partyId = pid;
          syncParty(pid);
          broadcastRoster();
        }
        const party = parties.get(session.partyId);
        if (party.leaderId !== session.id) {
          ws.send({ t: 'chat', channel: 'system', text: '[Buscador LFG] Solo el líder del grupo puede publicar un anuncio.' });
          return;
        }
        for (const [id, entry] of [...lfgListings.entries()]) {
          if (entry.leaderId === session.id) lfgListings.delete(id);
        }
        const lid = 'lfg_' + (++lfgSeq);
        lfgListings.set(lid, {
          id: lid,
          leaderId: session.id,
          partyId: party.id,
          activity: msg.activity || 'bloodcastle',
          note: msg.note || '',
          minLv: msg.minLv || 1,
          createdAt: Date.now()
        });
        ws.send({ t: 'chat', channel: 'system', text: `📣 [Buscador LFG] Publicaste tu grupo para ${msg.activity}.` });
        broadcastLfg();
        return;
      }

      if (msg.t === 'lfg_join') {
        const entry = lfgListings.get(msg.listingId);
        if (!entry) {
          ws.send({ t: 'chat', channel: 'system', text: '[Buscador LFG] Ese anuncio ya no está disponible.' });
          ws.send({ t: 'lfg_sync', listings: buildLfgSnapshot() });
          return;
        }
        const party = entry.partyId ? parties.get(entry.partyId) : null;
        if (!party) {
          lfgListings.delete(entry.id);
          ws.send({ t: 'chat', channel: 'system', text: '[Buscador LFG] El grupo ya se disolvió.' });
          broadcastLfg();
          return;
        }
        if (party.memberIds.has(session.id)) {
          ws.send({ t: 'chat', channel: 'system', text: '[Buscador LFG] Ya formas parte de ese grupo.' });
          return;
        }
        if (party.memberIds.size >= 5) {
          ws.send({ t: 'chat', channel: 'system', text: '[Buscador LFG] Ese grupo ya está completo (5/5).' });
          return;
        }
        if ((session.level || 1) < (entry.minLv || 1)) {
          ws.send({ t: 'chat', channel: 'system', text: `[Buscador LFG] Requiere Nivel ${entry.minLv}+ para unirte.` });
          return;
        }
        if (session.partyId && session.partyId !== party.id) removeFromParty(session);
        party.memberIds.add(session.id);
        session.partyId = party.id;
        for (const mid of party.memberIds) {
          sendToPlayer(mid, { t: 'chat', channel: 'system', text: `✦ [Buscador LFG] ${session.name} (${CLASS_DATA[session.classId]?.name || session.classId} Nv.${session.level}) se unió al grupo.` });
        }
        syncParty(party.id);
        broadcastRoster();
        broadcastLfg();
        return;
      }

      if (msg.t === 'lfg_leave') {
        removeLfgByLeader(session.id);
        ws.send({ t: 'chat', channel: 'system', text: '[Buscador LFG] Retiraste tu anuncio del buscador.' });
        return;
      }

      // 6. AUTHORITATIVE GUILD SYSTEM (SQLite Persisted: Create, Invite, Ranks, Chat, Shared Bank)
      if (msg.t === 'guild_info') {
        const snap = session.guildId ? db.getGuildSnapshot(session.guildId) : null;
        ws.send({ t: 'guild_sync', guild: snap });
        return;
      }

      if (msg.t === 'guild_create') {
        if (!session.accountKey) { ws.send({ t: 'guild_err', error: 'Debes usar una cuenta registrada para fundar un Gremio.' }); return; }
        const res = db.createGuild({ leaderAccount: session.accountKey, name: msg.name, tag: msg.tag });
        if (!res.ok) { ws.send({ t: 'guild_err', error: res.error }); return; }
        session.guildId = res.guild.id;
        session.guildTag = res.guild.tag;
        session.guildRank = 'leader';
        if (session.authChar) session.authChar.zen = res.newZen;
        ws.send({ t: 'zen_sync', zen: res.newZen });
        syncGuildForAllMembers(session.guildId);
        broadcastAll({ t: 'chat', channel: 'system', text: `🏰 ¡Se ha fundado el Gremio [${res.guild.tag}] ${res.guild.name} liderado por ${session.name}!` });
        broadcastRoster();
        return;
      }

      if (msg.t === 'guild_invite') {
        if (!session.guildId || (session.guildRank !== 'leader' && session.guildRank !== 'officer')) {
          ws.send({ t: 'guild_err', error: 'Solo el Maestro u Oficiales pueden invitar al Gremio.' });
          return;
        }
        const target = msg.targetId ? getPlayerById(msg.targetId) : findOnlineByNameOrAccount(msg.targetName);
        if (!target || !target.authenticated || !target.accountKey || target.id === session.id) {
          ws.send({ t: 'guild_err', error: 'Jugador no encontrado o jugando como invitado.' });
          return;
        }
        if (target.guildId) { ws.send({ t: 'guild_err', error: `${target.name} ya pertenece a un Gremio.` }); return; }
        const g = db.getGuildSnapshot(session.guildId);
        if (!g) return;
        guildInvites.set(`${g.id}:${target.id}`, { guildId: g.id, guildName: g.name, guildTag: g.tag, fromName: session.name, createdAt: Date.now() });
        sendToPlayer(target.id, { t: 'guild_invite', guildId: g.id, guildName: g.name, guildTag: g.tag, fromName: session.name });
        ws.send({ t: 'chat', channel: 'system', text: `🏰 [Gremio] Invitación enviada a ${target.name}.` });
        return;
      }

      if (msg.t === 'guild_accept') {
        if (!session.accountKey) return;
        const key = `${msg.guildId}:${session.id}`;
        const inv = guildInvites.get(key);
        if (!inv) { ws.send({ t: 'guild_err', error: 'La invitación al gremio expiró.' }); return; }
        guildInvites.delete(key);
        const res = db.joinGuild(session.accountKey, inv.guildId);
        if (!res.ok) { ws.send({ t: 'guild_err', error: res.error }); return; }
        session.guildId = res.guild.id;
        session.guildTag = res.guild.tag;
        session.guildRank = 'member';
        syncGuildForAllMembers(session.guildId);
        broadcastGuild(session.guildId, { t: 'chat', channel: 'world', text: `🏰 [Gremio] ¡${session.name} se ha unido a [${res.guild.tag}] ${res.guild.name}!` });
        broadcastRoster();
        return;
      }

      if (msg.t === 'guild_leave') {
        if (!session.accountKey || !session.guildId) return;
        const oldGuildId = session.guildId;
        const res = db.leaveGuild(session.accountKey);
        if (!res.ok) { ws.send({ t: 'guild_err', error: res.error }); return; }
        session.guildId = null;
        session.guildTag = '';
        session.guildRank = 'member';
        ws.send({ t: 'guild_sync', guild: null });
        ws.send({ t: 'chat', channel: 'system', text: '🏰 Abandonaste el Gremio.' });
        if (!res.disbanded) {
          broadcastGuild(oldGuildId, { t: 'chat', channel: 'world', text: `🏰 [Gremio] ${session.name} abandonó el gremio.` });
          syncGuildForAllMembers(oldGuildId);
        }
        broadcastRoster();
        return;
      }

      if (msg.t === 'guild_rank') {
        if (!session.accountKey || !session.guildId) return;
        const res = db.setGuildRank(session.accountKey, msg.targetAccount, msg.rank);
        if (!res.ok) { ws.send({ t: 'guild_err', error: res.error }); return; }
        for (const p of onlinePlayers.values()) {
          if (p.accountKey === db.cleanUsername(msg.targetAccount)) p.guildRank = msg.rank === 'officer' ? 'officer' : 'member';
        }
        syncGuildForAllMembers(session.guildId);
        return;
      }

      if (msg.t === 'guild_kick') {
        if (!session.accountKey || !session.guildId) return;
        const res = db.kickGuildMember(session.accountKey, msg.targetAccount);
        if (!res.ok) { ws.send({ t: 'guild_err', error: res.error }); return; }
        for (const p of onlinePlayers.values()) {
          if (p.accountKey === db.cleanUsername(msg.targetAccount)) {
            p.guildId = null; p.guildTag = ''; p.guildRank = 'member';
            p.ws.send({ t: 'guild_sync', guild: null });
            p.ws.send({ t: 'chat', channel: 'system', text: '🏰 Fuiste expulsado del Gremio.' });
          }
        }
        syncGuildForAllMembers(res.guildId);
        broadcastRoster();
        return;
      }

      if (msg.t === 'guild_chat') {
        if (!session.guildId || !msg.text) return;
        session._chatSpam = session._chatSpam || {};
        const spamRes = evaluateChatSpam(session._chatSpam, msg.text, Date.now());
        if (!spamRes.ok) {
          if (spamRes.msg) ws.send({ t: 'chat', channel: 'system', text: spamRes.msg });
          return;
        }
        const rankTag = session.guildRank === 'leader' ? '★' : session.guildRank === 'officer' ? '◆' : '';
        broadcastGuild(session.guildId, {
          t: 'chat', channel: 'guild',
          text: `[Gremio ${session.guildTag}] ${rankTag}${session.name}: ${spamRes.text}`
        });
        return;
      }

      if (msg.t === 'guild_bank_deposit' || msg.t === 'guild_bank_withdraw') {
        if (!session.accountKey || !session.guildId) return;
        const mode = msg.t === 'guild_bank_deposit' ? 'deposit' : 'withdraw';
        const res = db.guildBankTransfer(session.accountKey, msg.amount, mode);
        if (!res.ok) { ws.send({ t: 'guild_err', error: res.error }); return; }
        if (session.authChar) session.authChar.zen = res.newZen;
        if (mode === 'withdraw') session.authBudget.zenEarned += msg.amount;
        ws.send({ t: 'zen_sync', zen: res.newZen });
        syncGuildForAllMembers(session.guildId);
        return;
      }

      // 7. AUTHORITATIVE DIRECT PLAYER TRADE (MU-Style Double Confirmation)
      if (msg.t === 'trade_request') {
        const target = msg.targetId ? getPlayerById(msg.targetId) : findOnlineByNameOrAccount(msg.targetName);
        if (!target || !target.authenticated) {
          ws.send({ t: 'chat', channel: 'system', text: '[Comercio] Jugador no encontrado en línea.' });
          return;
        }
        trades.requestTrade(session, target);
        return;
      }
      if (msg.t === 'trade_accept') { trades.acceptTrade(session, msg.tradeId); return; }
      if (msg.t === 'trade_update') { trades.updateOffer(session, msg); return; }
      if (msg.t === 'trade_lock') { trades.lockOffer(session); return; }
      if (msg.t === 'trade_confirm') {
        const res = trades.confirmTrade(session);
        if (res.completed) {
          // Refresh cached authoritative characters for both traders only
          for (const pid of [res.aId, res.bId]) {
            const p = pid ? onlinePlayers.get(pid) : null;
            if (p?.accountKey) {
              const acc = db.getAccount(p.accountKey);
              if (acc?.character) p.authChar = acc.character;
            }
          }
        }
        return;
      }
      if (msg.t === 'trade_cancel') { trades.cancelTradeForPlayer(session.id, `${session.name} canceló el intercambio.`); return; }

      // 8. SHARED VFX, AUTHORITATIVE COMBAT & ALLY SUPPORT
      if (msg.t === 'cast_vfx') {
        broadcastZone(session.zoneId, {
          t: 'vfx', kind: msg.kind, x: msg.x, y: msg.y, z: msg.z,
          color: msg.color, radius: msg.radius, scale: msg.scale, life: msg.life,
          skillId: msg.skillId || '', vfxTag: msg.vfxTag || '', yaw: msg.yaw || 0
        }, session.id);
        return;
      }

      if (msg.t === 'mob_hit') { world.handleMobDamage(session, msg); return; }
      if (msg.t === 'pvp_hit') { world.handlePvpHit(session, msg); return; }
      if (msg.t === 'ally_support') { world.handleAllySupport(session, msg); return; }
      if (msg.t === 'raid_utility') { world.handleRaidUtility(session, msg); return; }

      if (msg.t === 'trigger_seasonal_boss') {
        const res = world.spawnSeasonalBoss(session, { force: session.isAdmin });
        if (res.ok && res.event) {
          for (const p of getPlayersInZone(res.event.zoneId)) {
            p.ws.send(world.getZoneSnapshot(res.event.zoneId, p));
          }
        } else if (res.cooldownSec) {
          ws.send({ t: 'chat', channel: 'system', text: `⏳ El jefe estacional reaparecerá en ${res.cooldownSec}s.` });
        } else if (res.active && res.event) {
          ws.send({
            t: 'chat',
            channel: 'world',
            text: `${res.event.icon} [${res.event.name}] ¡${res.mob.name} ya está activo en ${ZONES[res.event.zoneId]?.name || res.event.zoneId}!`
          });
        }
        return;
      }

      if (msg.t === 'mythic_teleport') {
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
        session.zoneId = zId;
        session.x = zDef.spawn.x;
        session.z = zDef.spawn.z;
        session.y = terrainHeight(zId, zDef.spawn.x, zDef.spawn.z);
        session.allowTeleportUntil = Date.now() + 4500;
        session.lastMoveAt = Date.now();
        session._deltaCache = null;
        const updatedChar = onServerZoneVisited(session, zId, db);
        ws.send({ t: 'mythic_teleport_ok', zoneId: zId, x: session.x, z: session.z, character: updatedChar });
        ws.send(world.getZoneSnapshot(zId, session));
        if (oldZone !== zId) {
          if (session.partyId) syncParty(session.partyId);
          broadcastRoster();
        }
        return;
      }

      // Punto 11: Abismos de Kalima (Contenido Solo por Niveles 1..11 con Compañero IA)
      if (msg.t === 'start_abyss') {
        const char = loadLiveChar(session, db);
        const maxUnlocked = session.isAdmin ? ABYSS_MAX_TIER : Math.max(1, Math.min(ABYSS_MAX_TIER, Number(char?.abyss?.unlockedTier) || 1));
        const reqTier = Math.max(1, Math.min(ABYSS_MAX_TIER, Math.floor(Number(msg.tier) || 1)));
        if (reqTier > maxUnlocked) {
          ws.send({ t: 'chat', channel: 'system', text: `🌀 [Abismos] Completa el Nivel ${maxUnlocked} primero para desbloquear el Nivel ${reqTier}.` });
          return;
        }
        const role = COMPANION_ROLES[msg.role] ? msg.role : (char?.abyss?.companionRole || 'healer');
        const updatedRoleChar = setAbyssCompanionRole(session, role, db);
        const targetZone = 'kalima';
        const oldZone = session.zoneId;
        if (oldZone !== targetZone && ZONES[targetZone]) {
          const zDef = ZONES[targetZone];
          session.zoneId = targetZone;
          session.x = zDef.spawn.x;
          session.z = zDef.spawn.z;
          session.y = terrainHeight(targetZone, zDef.spawn.x, zDef.spawn.z);
          session.allowTeleportUntil = Date.now() + 4500;
          session.lastMoveAt = Date.now();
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
        return;
      }

      if (msg.t === 'abyss_role') {
        const role = COMPANION_ROLES[msg.role] ? msg.role : 'healer';
        const updatedChar = setAbyssCompanionRole(session, role, db);
        world.setAbyssRole(session.id, role);
        if (updatedChar) ws.send({ t: 'char_sync', character: updatedChar });
        const rDef = COMPANION_ROLES[role];
        ws.send({ t: 'chat', channel: 'system', text: `🌀 [Compañero IA] Rol cambiado a ${rDef.name} (${rDef.roleLabel}).` });
        return;
      }

      if (msg.t === 'abyss_leave') {
        world.leaveAbyssRun(session.id, false);
        return;
      }

      // 9. WORLD CHAT (with NDui Anti-Spam Filter)
      if (msg.t === 'chat') {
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
        return;
      }

      // 10. NON-ECONOMIC PREFERENCES & POSITION SAVE (Economy/Inventory/XP/Stats are 100% Server-Owned!)
      if (msg.t === 'save_char' && session.accountKey && msg.character) {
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
        return;
      }

      // 10B. AUTHORITATIVE SERVER ECONOMY, INVENTORY, CHAOS MACHINE, QUESTS & PROGRESSION ACTIONS
      if (msg.t === 'eco_action') {
        const res = executeEconomyAction(session, msg, db, Math.random, {
          crywolfBlessing: world.isCrywolfBlessingActive()
        });
        ws.send({ t: 'eco_res', ...res });
        return;
      }

      // 10C. AUTHORITATIVE SHARED ACCOUNT STASH (WARBAND / BAÚL COMPARTIDO)
      if (msg.t === 'stash_action') {
        if (session.isGuest || !session.accountKey) {
          ws.send({
            t: 'stash_res',
            ok: false,
            action: msg.action,
            error: 'Inicia sesión con una cuenta registrada para usar el Baúl Compartido entre tus 7 personajes.'
          });
          return;
        }
        const res = db.stashTransact(session.accountKey, msg);
        if (res.ok && res.character) {
          syncSessionFromChar(session, res.character);
        }
        ws.send({
          t: 'stash_res',
          ok: !!res.ok,
          action: msg.action,
          msg: res.msg || '',
          error: res.error || '',
          character: res.character || null,
          stash: res.stash || null
        });
        return;
      }

      // 11. AUTHORITATIVE ATOMIC AUCTION HOUSE 2.0 (Items + Jewels + Cancel + Persistent History)
      if (msg.t === 'ah_list' || msg.t === 'ah_history') {
        ws.send({ t: 'ah_sync', auctions: db.getAuctions(), history: db.getAuctionHistory(30) });
        return;
      }

      if (msg.t === 'ah_post') {
        const res = db.postAuctionAuthoritative({
          accountKey: session.accountKey,
          type: msg.type === 'jewel' ? 'jewel' : 'item',
          itemUid: msg.itemUid,
          jewelKey: msg.jewelKey,
          qty: msg.qty,
          sellerName: session.name,
          buyout: msg.buyout
        });
        if (!res.ok) {
          ws.send({ t: 'ah_buy_res', ok: false, error: res.error, auctions: db.getAuctions(), history: db.getAuctionHistory(30) });
          return;
        }
        const refreshed = db.getAccount(session.accountKey);
        if (refreshed?.character) syncSessionFromChar(session, refreshed.character);
        ws.send({ t: 'char_sync', character: refreshed?.character || res.character });
        ws.send({ t: 'inv_sync', inventory: res.updatedInventory });
        const auctions = db.getAuctions();
        const history = db.getAuctionHistory(30);
        broadcastAll({ t: 'ah_sync', auctions, history });
        broadcastAll({
          t: 'chat', channel: 'loot',
          text: `[Subasta] ${session.name} publicó [${formatAuctionLabel(res.listing)}] por ${res.listing.buyout.toLocaleString()} Zen.`
        });
        return;
      }

      if (msg.t === 'ah_cancel') {
        const res = db.cancelAuctionAuthoritative({
          listingId: msg.id,
          accountKey: session.accountKey
        });
        if (!res.ok) {
          ws.send({ t: 'ah_buy_res', ok: false, error: res.error, auctions: db.getAuctions(), history: db.getAuctionHistory(30) });
          return;
        }
        const refreshed = db.getAccount(session.accountKey);
        if (refreshed?.character) syncSessionFromChar(session, refreshed.character);
        const auctions = db.getAuctions();
        const history = db.getAuctionHistory(30);
        ws.send({
          t: 'ah_cancel_res',
          ok: true,
          listing: res.listing,
          character: refreshed?.character || res.character,
          auctions,
          history
        });
        broadcastAll({ t: 'ah_sync', auctions, history }, session.id);
        return;
      }

      if (msg.t === 'ah_buy') {
        if (session.isGuest || !session.accountKey) {
          ws.send({ t: 'ah_buy_res', ok: false, error: 'Inicia sesión con una cuenta registrada para comprar en la Casa de Subastas.', auctions: db.getAuctions(), history: db.getAuctionHistory(30) });
          return;
        }
        const res = db.buyAuctionAuthoritative({
          listingId: msg.id,
          buyerAccountKey: session.accountKey,
          buyerName: session.name
        });
        if (!res.ok) {
          ws.send({ t: 'ah_buy_res', ok: false, error: res.error, auctions: db.getAuctions(), history: db.getAuctionHistory(30) });
          return;
        }
        const l = res.listing;
        const refreshed = db.getAccount(session.accountKey);
        if (refreshed?.character) syncSessionFromChar(session, refreshed.character);
        const auctions = db.getAuctions();
        const history = db.getAuctionHistory(30);
        ws.send({ t: 'ah_buy_res', ok: true, listing: l, buyerZen: res.buyerZen, character: refreshed?.character || null, auctions, history });
        broadcastAll({ t: 'ah_sync', auctions, history }, session.id);

        if (!l.isNpc) {
          const itemLabel = formatAuctionLabel(l);
          const msgTxt = `[Subasta] ¡${session.name} compró tu [${itemLabel}] por ${l.buyout.toLocaleString()} Zen!`;
          const onlineSeller = [...onlinePlayers.values()].find(p =>
            (l.sellerAccount && p.accountKey === l.sellerAccount) || (!l.sellerAccount && p.name === l.seller)
          );
          if (onlineSeller) {
            onlineSeller.authBudget.zenEarned += l.buyout;
            if (onlineSeller.accountKey) {
              const sAcc = db.getAccount(onlineSeller.accountKey);
              if (sAcc?.character) {
                sAcc.character.zen = (sAcc.character.zen || 0) + l.buyout;
                db.setCharacterTrusted(onlineSeller.accountKey, sAcc.character);
                onlineSeller.authChar = sAcc.character;
              }
            }
            onlineSeller.ws.send({ t: 'ah_sale_paid', zen: l.buyout, text: msgTxt });
          } else if (l.sellerAccount) {
            db.creditOfflineSale(l.sellerAccount, l.buyout, msgTxt);
          }
        }
        return;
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

  return { server, db, world, start, stop, buildAdminMetrics };
}
