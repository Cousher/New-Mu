// MU: Crónicas de Lorencia — Multiplayer Authoritative Server (HTTP Static + WebSocket + Accounts + Shared World + Shared AH)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { attachWebSocketServer } from './ws.js';
import { RealmDB } from './db.js';
import { WorldSim } from './worldSim.js';
import { ZONES } from '../src/data/world.js';
import { CLASS_DATA, FACTION_DATA } from '../src/data/classes.js';
import { getItemDisplayName } from '../src/data/items.js';
import { MU_MAP_ORIGINS, registerMuTerrainBuffer } from '../src/engine/muMapData.js';

const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '0.0.0.0';
const ROOT_DIR = path.resolve(import.meta.dirname, '..');

for (const zoneId of Object.keys(MU_MAP_ORIGINS)) {
  const fp = path.join(ROOT_DIR, 'assets', 'maps', zoneId, 'terrain.bin');
  if (fs.existsSync(fp)) {
    const buf = fs.readFileSync(fp);
    registerMuTerrainBuffer(zoneId, new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength));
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
  '.glb':  'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin':  'application/octet-stream',
  '.hdr':  'application/octet-stream',
  '.wasm': 'application/wasm',
  '.ico':  'image/x-icon'
};

const db = new RealmDB();
const onlinePlayers = new Map(); // clientId -> player session
const parties = new Map();       // partyId -> { id, leaderId, memberIds: Set }
let partySeq = 1;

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

function getPartyMemberIds(playerId) {
  const p = onlinePlayers.get(playerId);
  if (!p || !p.partyId) return [];
  const party = parties.get(p.partyId);
  return party ? [...party.memberIds] : [];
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
  if (onlinePlayers.has(session.id)) {
    session.ws.send({ t: 'party_sync', party: null });
  }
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

function sendToPlayer(id, payload) {
  const p = onlinePlayers.get(id);
  if (p) p.ws.send(payload);
}

const world = new WorldSim({
  broadcastZone,
  broadcastAll,
  sendToPlayer,
  getPlayersInZone,
  getPlayerById,
  getPartyMemberIds
});

// HTTP Server (serves frontend static assets + /health + /api/status)
const server = http.createServer((req, res) => {
  const reqUrl = (req.url || '/').split('?')[0];

  if (reqUrl === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, engine: 'Three.js r187 + MU Season 6 GLB + A* Nav', online: onlinePlayers.size, uptimeSec: Math.round(process.uptime()) }));
    return;
  }

  if (reqUrl === '/api/status') {
    const roster = [];
    for (const p of onlinePlayers.values()) {
      if (p.authenticated) roster.push({ name: p.name, heroTitle: p.heroTitle || '', classId: p.classId, factionId: p.factionId, level: p.level, zoneId: p.zoneId });
    }
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify({ ok: true, engine: 'Three.js r187 + MU Season 6 GLB + A* Nav', realm: 'MU: Crónicas de Lorencia (S6 × Warcraft)', online: roster.length, players: roster }));
    return;
  }

  if (reqUrl === '/api/leaderboard') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify({ ok: true, top: db.getLeaderboard(20) }));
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
        db.saveCharacter(auth.account.username, body.character, true);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false }));
      }
    });
    return;
  }

  // Safe static file resolution
  let relPath = reqUrl === '/' ? '/index.html' : reqUrl;
  try { relPath = decodeURIComponent(relPath); } catch {}
  const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(ROOT_DIR, safePath);

  // Never serve server/ private data over HTTP!
  if (!fullPath.startsWith(ROOT_DIR) || safePath.startsWith('/server') || safePath.startsWith('server')) {
    res.writeHead(403); res.end('Forbidden'); return;
  }

  fs.stat(fullPath, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404); res.end('Not found'); return;
    }
    const ext = path.extname(fullPath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(fullPath).pipe(res);
  });
});

// WebSocket Gateway
const wss = attachWebSocketServer(server, '/ws');

wss.on('connection', ws => {
  const session = {
    id: ws.id,
    ws,
    authenticated: false,
    accountKey: null,
    isGuest: false,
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
    isMoving: false,
    attackAnim: 0,
    wingsTier: 0,
    wingColor: null
  };
  onlinePlayers.set(ws.id, session);

  // Send immediate welcome & online player count for start screen badge
  ws.send({ t: 'hello', id: ws.id, online: [...onlinePlayers.values()].filter(p => p.authenticated).length });

  ws.on('message', raw => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg || typeof msg.t !== 'string') return;

    // 1. Authentication (Register / Login / Session Token / Guest Quick-Join)
    if (msg.t === 'auth_register' || msg.t === 'auth_login' || msg.t === 'auth_token' || msg.t === 'auth_guest') {
      let character = null;
      let sessionToken = null;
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
        const res = db.register(msg.username, msg.password, msg.character || null);
        if (!res.ok) { ws.send({ t: 'auth_err', error: res.error }); return; }
        session.accountKey = res.account.username;
        sessionToken = res.account.sessionToken;
        character = res.account.character;
      } else if (msg.t === 'auth_login') {
        const res = db.login(msg.username, msg.password);
        if (!res.ok) { ws.send({ t: 'auth_err', error: res.error }); return; }
        kickDuplicates(res.account.username);
        session.accountKey = res.account.username;
        sessionToken = res.account.sessionToken;
        character = res.account.character;
      } else if (msg.t === 'auth_token') {
        const res = db.loginWithToken(msg.token);
        if (!res.ok) { ws.send({ t: 'auth_err', error: res.error, tokenInvalid: true }); return; }
        kickDuplicates(res.account.username);
        session.accountKey = res.account.username;
        sessionToken = res.account.sessionToken;
        if (resumeLive && msg.character && typeof msg.character === 'object') {
          db.saveCharacter(res.account.username, msg.character, true);
          character = msg.character;
        } else {
          character = res.account.character;
        }
      } else {
        session.isGuest = true;
        session.accountKey = null;
        character = msg.character || null;
      }

      session.authenticated = true;
      session.name = String(character?.playerName || msg.name || 'Héroe').trim().slice(0, 18) || 'Héroe';
      session.heroTitle = String(character?.heroTitle || '').trim().slice(0, 28);
      const cid = character?.classId || msg.classId;
      const fid = character?.factionId || msg.factionId;
      session.classId = CLASS_DATA[cid] ? cid : 'dk';
      session.factionId = FACTION_DATA[fid] ? fid : 'alliance';
      session.level = character?.level || 1;
      session.masterLevel = character?.masterLevel || 0;
      session.zoneId = ZONES[character?.zoneId] ? character.zoneId : 'lorencia';
      if (Number.isFinite(character?.px)) session.x = character.px;
      if (Number.isFinite(character?.pz)) session.z = character.pz;
      session.wingsTier = character?.equipment?.wings?.wingsTier || 0;
      session.wingColor = character?.equipment?.wings?.wingColor || null;

      const claimed = session.accountKey ? db.claimPendingSales(session.accountKey) : { zen: 0, logs: [] };

      ws.send({
        t: 'auth_ok',
        id: session.id,
        accountKey: session.accountKey,
        sessionToken,
        resumeLive,
        character,
        pendingZen: claimed.zen,
        salesLog: claimed.logs,
        auctions: db.getAuctions(),
        roster: getRosterSummary(),
        goldenEvent: world.getGoldenState()
      });

      ws.send(world.getZoneSnapshot(session.zoneId));
      if (!resumeLive) {
        broadcastAll({
          t: 'chat',
          channel: 'system',
          text: `✦ ${session.name} (${CLASS_DATA[session.classId].name} Niv.${session.level}) se ha conectado al reino.`
        }, session.id);
      }
      broadcastRoster();
      return;
    }

    if (!session.authenticated) return;

    // 2. Real-time Player Transform & Visual State Sync
    if (msg.t === 'move') {
      if (ZONES[msg.zoneId] && msg.zoneId !== session.zoneId) {
        session.zoneId = msg.zoneId;
        ws.send(world.getZoneSnapshot(session.zoneId));
        broadcastRoster();
      }
      session.x = Number(msg.x) || 0;
      session.y = Number(msg.y) || 0;
      session.z = Number(msg.z) || 0;
      session.yaw = Number(msg.yaw) || 0;
      session.isMoving = !!msg.isMoving;
      session.sprinting = !!msg.sprinting;
      session.attackAnim = Number(msg.attackAnim) || 0;
      if (msg.attackStyle) session.attackStyle = String(msg.attackStyle).slice(0, 16);
      session.hp = Number(msg.hp) || session.hp;
      session.maxHp = Number(msg.maxHp) || session.maxHp;
      if (Number.isFinite(Number(msg.mp))) session.mp = Number(msg.mp);
      if (Number.isFinite(Number(msg.maxMp))) session.maxMp = Number(msg.maxMp);
      if (Number.isFinite(Number(msg.sd))) session.sd = Number(msg.sd);
      if (Number.isFinite(Number(msg.maxSd))) session.maxSd = Number(msg.maxSd);
      if (typeof msg.heroTitle === 'string') session.heroTitle = msg.heroTitle.trim().slice(0, 28);
      session.level = Number(msg.level) || session.level;
      session.masterLevel = Number(msg.masterLevel) || 0;
      session.wingsTier = Number(msg.wingsTier) || 0;
      session.wingColor = msg.wingColor || null;
      if (msg.vis && typeof msg.vis === 'object') session.vis = msg.vis;
      return;
    }

    // 2b. Golden Invasion Trigger (/invasion)
    if (msg.t === 'trigger_invasion') {
      const zId = ZONES[msg.zoneId] ? msg.zoneId : session.zoneId;
      const res = world.triggerGoldenInvasion(zId, { x: session.x, z: session.z });
      if (res.ok) {
        const snap = world.getZoneSnapshot(res.event.zoneId);
        if (snap) broadcastZone(res.event.zoneId, snap);
      } else if (res.active) {
        ws.send({ t: 'chat', channel: 'world', text: `★ [INVASIÓN DORADA] Ya está activa: ${res.event.mobName} en ${res.event.label}.` });
      }
      return;
    }

    // 2c. WoW Party / Raid Group System
    if (msg.t === 'party_create') {
      if (session.partyId && parties.has(session.partyId)) {
        syncParty(session.partyId);
        return;
      }
      const pid = 'party_' + (++partySeq);
      parties.set(pid, { id: pid, leaderId: session.id, memberIds: new Set([session.id]) });
      session.partyId = pid;
      ws.send({ t: 'chat', channel: 'system', text: '[Grupo] Creaste un Grupo de Banda (+25% XP Co-op y botín/misiones compartidas).' });
      syncParty(pid);
      broadcastRoster();
      return;
    }

    if (msg.t === 'party_invite') {
      let target = msg.targetId ? getPlayerById(msg.targetId) : null;
      if (!target && msg.targetName) {
        const needle = String(msg.targetName).trim().toLowerCase();
        for (const p of onlinePlayers.values()) {
          if (p.authenticated && p.id !== session.id && p.name.toLowerCase() === needle) { target = p; break; }
        }
      }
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
      if (party.memberIds.size >= 5) {
        ws.send({ t: 'chat', channel: 'system', text: '[Grupo] El grupo está lleno (5/5).' });
        return;
      }
      if (party.memberIds.has(target.id)) {
        ws.send({ t: 'chat', channel: 'system', text: `[Grupo] ${target.name} ya está en tu grupo.` });
        return;
      }
      sendToPlayer(target.id, {
        t: 'party_invite',
        partyId: party.id,
        fromId: session.id,
        fromName: session.name,
        fromClass: session.classId,
        fromLevel: session.level
      });
      ws.send({ t: 'chat', channel: 'system', text: `[Grupo] Invitación enviada a ${target.name}.` });
      return;
    }

    if (msg.t === 'party_accept') {
      const party = parties.get(msg.partyId);
      if (!party || party.memberIds.size >= 5) {
        ws.send({ t: 'chat', channel: 'system', text: '[Grupo] La invitación expiró o el grupo está lleno.' });
        return;
      }
      if (session.partyId && session.partyId !== party.id) removeFromParty(session);
      party.memberIds.add(session.id);
      session.partyId = party.id;
      for (const mid of party.memberIds) {
        sendToPlayer(mid, { t: 'chat', channel: 'system', text: `✦ [Grupo] ${session.name} se unió al grupo (+25% XP Co-op).` });
      }
      syncParty(party.id);
      broadcastRoster();
      return;
    }

    if (msg.t === 'party_leave') {
      removeFromParty(session);
      broadcastRoster();
      return;
    }

    if (msg.t === 'party_kick' && session.partyId) {
      const party = parties.get(session.partyId);
      if (!party || party.leaderId !== session.id) return;
      const target = getPlayerById(msg.targetId);
      if (target && target.id !== session.id && target.partyId === party.id) {
        removeFromParty(target);
        target.ws.send({ t: 'chat', channel: 'system', text: '[Grupo] Fuiste expulsado del grupo.' });
        broadcastRoster();
      }
      return;
    }

    // 3. Shared Spell VFX broadcast
    if (msg.t === 'cast_vfx') {
      broadcastZone(session.zoneId, {
        t: 'vfx',
        kind: msg.kind,
        x: Number(msg.x) || session.x,
        y: Number(msg.y) || session.y,
        z: Number(msg.z) || session.z,
        color: msg.color || '#facc15',
        radius: Number(msg.radius) || 5,
        scale: Number(msg.scale) || 0.8,
        life: Number(msg.life) || 0.5
      }, session.id);
      return;
    }

    // 4. Shared Combat against World Mobs & Raid Bosses
    if (msg.t === 'mob_hit') {
      world.handleMobDamage(session, msg);
      return;
    }

    // 5. Real PvP Hit in Valle de Loren
    if (msg.t === 'pvp_hit') {
      world.handlePvpHit(session, msg);
      return;
    }

    if (msg.t === 'pvp_killed') {
      const killer = getPlayerById(msg.killerId);
      if (killer && killer.zoneId === 'loren_pvp') {
        const z = world.zones.loren_pvp;
        if (killer.factionId === 'alliance') z.pvpScore.alliance = Math.min(1000, z.pvpScore.alliance + 150);
        else z.pvpScore.legion = Math.min(1000, z.pvpScore.legion + 150);
        sendToPlayer(killer.id, { t: 'pvp_kill_credit', victimName: session.name, honor: 120 });
        broadcastZone('loren_pvp', {
          t: 'chat', channel: 'combat',
          text: `⚔ [PvP] ¡${killer.name} derrotó a ${session.name} en el Valle de Loren! (+150 pts de Facción)`
        });
      }
      return;
    }

    // 6. Co-op Ally Heal & Buffs
    if (msg.t === 'ally_support') {
      world.handleAllySupport(session, msg);
      return;
    }

    // 7. Global & Zone Real Chat + Realm Announcements
    if (msg.t === 'chat') {
      const text = String(msg.text || '').trim().slice(0, 180);
      if (!text) return;
      const fac = FACTION_DATA[session.factionId]?.short || 'Reino';
      const titleTag = session.heroTitle ? ` <${session.heroTitle}>` : '';
      broadcastAll({
        t: 'chat',
        channel: 'world',
        text: `[${fac}] ${session.name}${titleTag}: ${text}`
      });
      return;
    }

    if (msg.t === 'announce') {
      const text = String(msg.text || '').trim().slice(0, 180);
      if (text) broadcastAll({ t: 'chat', channel: 'system', text });
      return;
    }

    // 8. Save Character Snapshot to Server DB
    if (msg.t === 'save_char' && session.accountKey && msg.character) {
      if (msg.character.level) session.level = msg.character.level;
      if (msg.character.masterLevel !== undefined) session.masterLevel = msg.character.masterLevel;
      if (typeof msg.character.heroTitle === 'string') session.heroTitle = msg.character.heroTitle.trim().slice(0, 28);
      if (ZONES[msg.character.zoneId]) session.zoneId = msg.character.zoneId;
      db.saveCharacter(session.accountKey, msg.character, !!msg.force);
      if (msg.force) ws.send({ t: 'save_ack', ts: Date.now() });
      return;
    }

    // 9. Real Player-to-Player Shared Auction House!
    if (msg.t === 'ah_list') {
      ws.send({ t: 'ah_sync', auctions: db.getAuctions() });
      return;
    }

    if (msg.t === 'ah_post' && msg.item) {
      const listing = db.postAuction({
        item: msg.item,
        sellerName: session.name,
        sellerAccount: session.accountKey,
        buyout: msg.buyout
      });
      broadcastAll({ t: 'ah_sync', auctions: db.getAuctions() });
      broadcastAll({
        t: 'chat', channel: 'loot',
        text: `[Subasta] ${session.name} publicó [${getItemDisplayName(listing.item)}] por ${listing.buyout} Zen.`
      });
      return;
    }

    if (msg.t === 'ah_buy') {
      const res = db.buyAuction(msg.id);
      if (!res.ok) {
        ws.send({ t: 'ah_buy_res', ok: false, error: res.error, auctions: db.getAuctions() });
        return;
      }
      const l = res.listing;
      ws.send({ t: 'ah_buy_res', ok: true, listing: l, auctions: db.getAuctions() });
      broadcastAll({ t: 'ah_sync', auctions: db.getAuctions() }, session.id);

      // Pay real seller (live if online, or queued in RealmDB if offline!)
      if (!l.isNpc) {
        const msgTxt = `[Subasta] ¡${session.name} compró tu [${getItemDisplayName(l.item)}] por ${l.buyout} Zen!`;
        const onlineSeller = [...onlinePlayers.values()].find(p =>
          (l.sellerAccount && p.accountKey === l.sellerAccount) || (!l.sellerAccount && p.name === l.seller)
        );
        if (onlineSeller) {
          onlineSeller.ws.send({ t: 'ah_sale_paid', zen: l.buyout, text: msgTxt });
        } else if (l.sellerAccount) {
          db.creditOfflineSale(l.sellerAccount, l.buyout, msgTxt);
        }
      }
      return;
    }
  });

  ws.on('close', () => {
    const wasAuth = session.authenticated;
    removeFromParty(session);
    if (session.accountKey) db.flush();
    onlinePlayers.delete(ws.id);
    if (wasAuth) {
      broadcastAll({ t: 'chat', channel: 'system', text: `${session.name} abandonó el reino.` });
      broadcastRoster();
    }
  });
});

function getRosterSummary() {
  const list = [];
  for (const p of onlinePlayers.values()) {
    if (!p.authenticated) continue;
    list.push({
      id: p.id, name: p.name, heroTitle: p.heroTitle || '', classId: p.classId, factionId: p.factionId,
      level: p.level, masterLevel: p.masterLevel, zoneId: p.zoneId, partyId: p.partyId || null
    });
  }
  return list;
}

function broadcastRoster() {
  broadcastAll({ t: 'roster', players: getRosterSummary() });
}

// Authoritative Simulation & Snapshot Tick (10 Hz)
const TICK_MS = 100;
let tickCounter = 0;
setInterval(() => {
  tickCounter++;
  world.step(TICK_MS / 1000);
  // Broadcast compact snapshots only to active zones
  const activeZones = new Set();
  for (const p of onlinePlayers.values()) {
    if (p.authenticated) activeZones.add(p.zoneId);
  }
  for (const zId of activeZones) {
    const snap = world.getZoneSnapshot(zId);
    if (snap) broadcastZone(zId, snap);
  }
  // Sync Party HP/MP/SD/Zone frames at 2.5 Hz
  if (tickCounter % 4 === 0 && parties.size > 0) {
    for (const pid of [...parties.keys()]) syncParty(pid);
  }
}, TICK_MS);

function gracefulShutdown(signal) {
  console.log(`[MU-S6-WoW] Received ${signal}, flushing RealmDB to disk...`);
  db.flush();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref?.();
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('beforeExit', () => db.flush());

server.listen(PORT, HOST, () => {
  console.log(`[MU-S6-WoW] Multiplayer Server listening on http://${HOST}:${PORT} (WebSocket /ws)`);
});
