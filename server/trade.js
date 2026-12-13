// Authoritative MU-Style Direct Player-to-Player Trade Manager (Double-Confirmation + Atomic Swap)
import crypto from 'node:crypto';

export class TradeManager {
  constructor({ db, getPlayerById, sendToPlayer }) {
    this.db = db;
    this.getPlayerById = getPlayerById;
    this.sendToPlayer = sendToPlayer;
    this.pendingInvites = new Map(); // tradeId -> { id, fromId, toId, createdAt }
    this.activeTrades = new Map();   // tradeId -> trade state
    this.playerTrade = new Map();    // playerId -> tradeId
  }

  getTradeForPlayer(playerId) {
    const tid = this.playerTrade.get(playerId);
    return tid ? this.activeTrades.get(tid) || null : null;
  }

  requestTrade(fromSession, targetSession) {
    if (!fromSession.accountKey || !targetSession.accountKey) {
      this.sendToPlayer(fromSession.id, { t: 'chat', channel: 'system', text: '[Comercio] Ambos jugadores deben usar cuenta registrada para comerciar.' });
      return { ok: false };
    }
    if (fromSession.id === targetSession.id) return { ok: false };
    if (fromSession.zoneId !== targetSession.zoneId) {
      this.sendToPlayer(fromSession.id, { t: 'chat', channel: 'system', text: `[Comercio] ${targetSession.name} debe estar en la misma zona para comerciar.` });
      return { ok: false };
    }
    if (this.playerTrade.has(fromSession.id) || this.playerTrade.has(targetSession.id)) {
      this.sendToPlayer(fromSession.id, { t: 'chat', channel: 'system', text: '[Comercio] Uno de los jugadores ya está en un intercambio.' });
      return { ok: false };
    }

    const tradeId = 'tr_' + crypto.randomBytes(4).toString('hex');
    this.pendingInvites.set(tradeId, { id: tradeId, fromId: fromSession.id, toId: targetSession.id, createdAt: Date.now() });
    this.sendToPlayer(targetSession.id, {
      t: 'trade_invite',
      tradeId,
      fromId: fromSession.id,
      fromName: fromSession.name,
      fromLevel: fromSession.level
    });
    this.sendToPlayer(fromSession.id, { t: 'chat', channel: 'system', text: `[Comercio] Solicitud de intercambio enviada a ${targetSession.name}.` });
    return { ok: true, tradeId };
  }

  acceptTrade(accepterSession, tradeId) {
    const inv = this.pendingInvites.get(tradeId);
    if (!inv || inv.toId !== accepterSession.id) {
      this.sendToPlayer(accepterSession.id, { t: 'chat', channel: 'system', text: '[Comercio] La solicitud de intercambio expiró.' });
      return { ok: false };
    }
    this.pendingInvites.delete(tradeId);

    const from = this.getPlayerById(inv.fromId);
    if (!from || from.zoneId !== accepterSession.zoneId || !from.accountKey || !accepterSession.accountKey) {
      this.sendToPlayer(accepterSession.id, { t: 'chat', channel: 'system', text: '[Comercio] El otro jugador ya no está disponible en esta zona.' });
      return { ok: false };
    }
    if (this.playerTrade.has(from.id) || this.playerTrade.has(accepterSession.id)) {
      return { ok: false };
    }

    const trade = {
      id: tradeId,
      a: { id: from.id, accountKey: from.accountKey, name: from.name, zen: 0, itemUids: [], locked: false, confirmed: false },
      b: { id: accepterSession.id, accountKey: accepterSession.accountKey, name: accepterSession.name, zen: 0, itemUids: [], locked: false, confirmed: false }
    };
    this.activeTrades.set(tradeId, trade);
    this.playerTrade.set(from.id, tradeId);
    this.playerTrade.set(accepterSession.id, tradeId);
    this.broadcastTradeState(trade);
    return { ok: true, trade };
  }

  updateOffer(session, { zen, itemUids }) {
    const trade = this.getTradeForPlayer(session.id);
    if (!trade) return { ok: false };
    const side = trade.a.id === session.id ? trade.a : trade.b;
    const other = side === trade.a ? trade.b : trade.a;

    // Validate against server account snapshot!
    const acc = this.db.getAccount(side.accountKey);
    const maxZen = Math.max(0, Math.floor(Number(acc?.character?.zen) || 0));
    const inv = Array.isArray(acc?.character?.inventory) ? acc.character.inventory : [];
    const validUids = [];
    for (const uid of new Set(itemUids || [])) {
      const it = inv.find(x => x && x.uid === uid && x.bind !== 'BoP' && !x.bound);
      if (it && validUids.length < 6) validUids.push(uid);
    }

    side.zen = Math.max(0, Math.min(maxZen, Math.floor(Number(zen) || 0)));
    side.itemUids = validUids;
    // Security rule (MU style): any offer change resets BOTH players' lock & confirmation!
    side.locked = false;
    side.confirmed = false;
    other.locked = false;
    other.confirmed = false;

    this.broadcastTradeState(trade);
    return { ok: true };
  }

  lockOffer(session) {
    const trade = this.getTradeForPlayer(session.id);
    if (!trade) return { ok: false };
    const side = trade.a.id === session.id ? trade.a : trade.b;
    side.locked = true;
    this.broadcastTradeState(trade);
    return { ok: true };
  }

  confirmTrade(session) {
    const trade = this.getTradeForPlayer(session.id);
    if (!trade) return { ok: false };
    if (!trade.a.locked || !trade.b.locked) {
      this.sendToPlayer(session.id, { t: 'chat', channel: 'system', text: '[Comercio] Ambos jugadores deben Bloquear su oferta antes de Confirmar.' });
      return { ok: false };
    }
    const side = trade.a.id === session.id ? trade.a : trade.b;
    side.confirmed = true;

    if (trade.a.confirmed && trade.b.confirmed) {
      // Execute atomic database swap!
      const res = this.db.executeAtomicTrade({
        accKeyA: trade.a.accountKey,
        offerZenA: trade.a.zen,
        offerUidsA: trade.a.itemUids,
        accKeyB: trade.b.accountKey,
        offerZenB: trade.b.zen,
        offerUidsB: trade.b.itemUids
      });
      this.cleanupTrade(trade.id);
      if (!res.ok) {
        this.sendToPlayer(trade.a.id, { t: 'trade_cancel', reason: res.error });
        this.sendToPlayer(trade.b.id, { t: 'trade_cancel', reason: res.error });
        return { ok: false, error: res.error };
      }
      this.sendToPlayer(trade.a.id, { t: 'trade_complete', partner: trade.b.name, zen: res.charA.zen, inventory: res.charA.inventory, summary: res.summaryA });
      this.sendToPlayer(trade.b.id, { t: 'trade_complete', partner: trade.a.name, zen: res.charB.zen, inventory: res.charB.inventory, summary: res.summaryB });
      return { ok: true, completed: true, aId: trade.a.id, bId: trade.b.id };
    }

    this.broadcastTradeState(trade);
    return { ok: true, completed: false };
  }

  cancelTradeForPlayer(playerId, reason = 'Intercambio cancelado.') {
    // Also clean pending invites involving player
    for (const [tid, inv] of this.pendingInvites) {
      if (inv.fromId === playerId || inv.toId === playerId) this.pendingInvites.delete(tid);
    }
    const trade = this.getTradeForPlayer(playerId);
    if (!trade) return;
    this.cleanupTrade(trade.id);
    this.sendToPlayer(trade.a.id, { t: 'trade_cancel', reason });
    this.sendToPlayer(trade.b.id, { t: 'trade_cancel', reason });
  }

  cleanupTrade(tradeId) {
    const trade = this.activeTrades.get(tradeId);
    if (!trade) return;
    this.activeTrades.delete(tradeId);
    this.playerTrade.delete(trade.a.id);
    this.playerTrade.delete(trade.b.id);
  }

  broadcastTradeState(trade) {
    const accA = this.db.getAccount(trade.a.accountKey);
    const accB = this.db.getAccount(trade.b.accountKey);
    const resolveItems = (acc, uids) => {
      const inv = acc?.character?.inventory || [];
      return uids.map(u => inv.find(x => x && x.uid === u)).filter(Boolean);
    };
    const itemsA = resolveItems(accA, trade.a.itemUids);
    const itemsB = resolveItems(accB, trade.b.itemUids);

    this.sendToPlayer(trade.a.id, {
      t: 'trade_state',
      tradeId: trade.id,
      partnerName: trade.b.name,
      mine: { zen: trade.a.zen, items: itemsA, locked: trade.a.locked, confirmed: trade.a.confirmed },
      theirs: { zen: trade.b.zen, items: itemsB, locked: trade.b.locked, confirmed: trade.b.confirmed }
    });
    this.sendToPlayer(trade.b.id, {
      t: 'trade_state',
      tradeId: trade.id,
      partnerName: trade.a.name,
      mine: { zen: trade.b.zen, items: itemsB, locked: trade.b.locked, confirmed: trade.b.confirmed },
      theirs: { zen: trade.a.zen, items: itemsA, locked: trade.a.locked, confirmed: trade.a.confirmed }
    });
  }
}
