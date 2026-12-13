// WebSocket Social, Party, LFG, Guild, Direct Trade, Stash, Auction House & Admin Handlers
import { formatAuctionLabel } from '../db.js';
import { evaluateChatSpam } from '../../shared/escape.js';
import { syncSessionFromChar } from '../economy.js';
import { CLASS_DATA } from '../../src/data/classes.js';

export function createSocialHandlers(ctx) {
  const {
    db,
    trades,
    onlinePlayers,
    parties,
    lfgListings,
    guildInvites,
    nextPartyId,
    nextLfgId,
    getPlayerById,
    findOnlineByNameOrAccount,
    sendToPlayer,
    broadcastAll,
    broadcastGuild,
    broadcastRoster,
    broadcastLfg,
    buildLfgSnapshot,
    removeLfgByLeader,
    syncParty,
    removeFromParty,
    syncGuildForAllMembers,
    buildAdminMetrics
  } = ctx;

  const handleGuildBank = (session, msg, ws) => {
    if (!session.accountKey || !session.guildId) return;
    const mode = msg.t === 'guild_bank_deposit' ? 'deposit' : 'withdraw';
    const res = db.guildBankTransfer(session.accountKey, msg.amount, mode);
    if (!res.ok) { ws.send({ t: 'guild_err', error: res.error }); return; }
    if (session.authChar) session.authChar.zen = res.newZen;
    if (mode === 'withdraw') session.authBudget.zenEarned += msg.amount;
    ws.send({ t: 'zen_sync', zen: res.newZen });
    syncGuildForAllMembers(session.guildId);
  };

  const handleAhList = (_session, _msg, ws) => {
    ws.send({ t: 'ah_sync', auctions: db.getAuctions(), history: db.getAuctionHistory(30) });
  };

  return new Map([
    ['admin_cmd', (session, msg, ws) => {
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
    }],

    ['party_create', (session, _msg, ws) => {
      if (session.partyId && parties.has(session.partyId)) { syncParty(session.partyId); return; }
      const pid = nextPartyId();
      parties.set(pid, { id: pid, leaderId: session.id, memberIds: new Set([session.id]) });
      session.partyId = pid;
      ws.send({ t: 'chat', channel: 'system', text: '[Grupo] Creaste un Grupo de Banda (+25% XP Co-op y +10% Set Party con 3+ clases distintas).' });
      syncParty(pid);
      broadcastRoster();
    }],

    ['party_invite', (session, msg, ws) => {
      const target = msg.targetId ? getPlayerById(msg.targetId) : findOnlineByNameOrAccount(msg.targetName);
      if (!target || !target.authenticated || target.id === session.id) {
        ws.send({ t: 'chat', channel: 'system', text: '[Grupo] Jugador no encontrado en línea.' });
        return;
      }
      if (!session.partyId || !parties.has(session.partyId)) {
        const pid = nextPartyId();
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
    }],

    ['party_accept', (session, msg, ws) => {
      const party = parties.get(msg.partyId);
      const inviteExp = party?.invites?.get(session.id) || 0;
      if (!party || party.memberIds.size >= 5 || inviteExp < Date.now()) {
        ws.send({ t: 'chat', channel: 'system', text: '[Grupo] La invitación expiró o el grupo está lleno.' });
        return;
      }
      party.invites.delete(session.id);
      if (session.partyId && session.partyId !== party.id) removeFromParty(session);
      party.memberIds.add(session.id);
      session.partyId = party.id;
      for (const mid of party.memberIds) sendToPlayer(mid, { t: 'chat', channel: 'system', text: `✦ [Grupo] ${session.name} se unió al grupo (+25% XP Co-op).` });
      syncParty(party.id);
      broadcastRoster();
      broadcastLfg();
    }],

    ['party_leave', session => {
      removeFromParty(session);
      broadcastRoster();
      broadcastLfg();
    }],

    ['party_kick', (session, msg) => {
      if (!session.partyId) return;
      const party = parties.get(session.partyId);
      if (!party || party.leaderId !== session.id) return;
      const target = getPlayerById(msg.targetId);
      if (target && target.id !== session.id && target.partyId === party.id) {
        removeFromParty(target);
        target.ws.send({ t: 'chat', channel: 'system', text: '[Grupo] Fuiste expulsado del grupo.' });
        broadcastRoster();
        broadcastLfg();
      }
    }],

    ['ready_check', (session, msg, ws) => {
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
    }],

    ['ready_reply', (session, msg) => {
      if (!session.partyId) return;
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
    }],

    ['lfg_list', (_session, _msg, ws) => {
      ws.send({ t: 'lfg_sync', listings: buildLfgSnapshot() });
    }],

    ['lfg_post', (session, msg, ws) => {
      if (!session.partyId || !parties.has(session.partyId)) {
        const pid = nextPartyId();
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
      const lid = nextLfgId();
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
    }],

    ['lfg_join', (session, msg, ws) => {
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
    }],

    ['lfg_leave', (session, _msg, ws) => {
      removeLfgByLeader(session.id);
      ws.send({ t: 'chat', channel: 'system', text: '[Buscador LFG] Retiraste tu anuncio del buscador.' });
    }],

    ['guild_info', (session, _msg, ws) => {
      const snap = session.guildId ? db.getGuildSnapshot(session.guildId) : null;
      ws.send({ t: 'guild_sync', guild: snap });
    }],

    ['guild_create', (session, msg, ws) => {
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
    }],

    ['guild_invite', (session, msg, ws) => {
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
    }],

    ['guild_accept', (session, msg, ws) => {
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
    }],

    ['guild_leave', (session, _msg, ws) => {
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
    }],

    ['guild_rank', (session, msg, ws) => {
      if (!session.accountKey || !session.guildId) return;
      const res = db.setGuildRank(session.accountKey, msg.targetAccount, msg.rank);
      if (!res.ok) { ws.send({ t: 'guild_err', error: res.error }); return; }
      for (const p of onlinePlayers.values()) {
        if (p.accountKey === db.cleanUsername(msg.targetAccount)) p.guildRank = msg.rank === 'officer' ? 'officer' : 'member';
      }
      syncGuildForAllMembers(session.guildId);
    }],

    ['guild_kick', (session, msg, ws) => {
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
    }],

    ['guild_chat', (session, msg, ws) => {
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
    }],

    ['guild_bank_deposit', handleGuildBank],
    ['guild_bank_withdraw', handleGuildBank],

    ['trade_request', (session, msg, ws) => {
      const target = msg.targetId ? getPlayerById(msg.targetId) : findOnlineByNameOrAccount(msg.targetName);
      if (!target || !target.authenticated) {
        ws.send({ t: 'chat', channel: 'system', text: '[Comercio] Jugador no encontrado en línea.' });
        return;
      }
      trades.requestTrade(session, target);
    }],

    ['trade_accept', (session, msg) => { trades.acceptTrade(session, msg.tradeId); }],
    ['trade_update', (session, msg) => { trades.updateOffer(session, msg); }],
    ['trade_lock', session => { trades.lockOffer(session); }],
    ['trade_confirm', session => {
      const res = trades.confirmTrade(session);
      if (res.completed) {
        for (const pid of [res.aId, res.bId]) {
          const p = pid ? onlinePlayers.get(pid) : null;
          if (p?.accountKey) {
            const acc = db.getAccount(p.accountKey);
            if (acc?.character) p.authChar = acc.character;
          }
        }
      }
    }],
    ['trade_cancel', session => {
      trades.cancelTradeForPlayer(session.id, `${session.name} canceló el intercambio.`);
    }],

    ['stash_action', (session, msg, ws) => {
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
    }],

    ['ah_list', handleAhList],
    ['ah_history', handleAhList],

    ['ah_post', (session, msg, ws) => {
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
    }],

    ['ah_cancel', (session, msg, ws) => {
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
    }],

    ['ah_buy', (session, msg, ws) => {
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
    }]
  ]);
}
