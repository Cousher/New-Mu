// Crash-Safe Persistent Realm Database (Accounts, Characters, Shared Auction House & Offline Zen Payouts)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { generateAuctionListings } from '../src/data/items.js';

const DATA_DIR = path.resolve(import.meta.dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'realm_db.json');

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password), salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, origHex] = String(stored || '').split(':');
  if (!salt || !origHex) return false;
  const hash = crypto.scryptSync(String(password), salt, 32);
  const orig = Buffer.from(origHex, 'hex');
  return hash.length === orig.length && crypto.timingSafeEqual(hash, orig);
}

export class RealmDB {
  constructor() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    this.data = {
      accounts: {},     // usernameLower -> { username, passHash, createdAt, character, pendingZen, salesLog }
      auctions: [],     // shared live auction listings (NPC + real players!)
      nextAuctionId: 100
    };
    this.dirty = false;
    this.load();
    if (!this.data.auctions.length) {
      this.seedNpcAuctions();
    }
    this.flushTimer = setInterval(() => this.flush(), 4000);
    this.flushTimer.unref?.();
  }

  load() {
    const bakFile = DB_FILE.replace('.json', '.bak.json');
    for (const file of [DB_FILE, bakFile]) {
      try {
        if (!fs.existsSync(file)) continue;
        const raw = fs.readFileSync(file, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          this.data.accounts = parsed.accounts || {};
          this.data.auctions = Array.isArray(parsed.auctions) ? parsed.auctions : [];
          this.data.nextAuctionId = parsed.nextAuctionId || 100;
          return;
        }
      } catch (err) {
        console.error(`[RealmDB] Load error on ${path.basename(file)}:`, err.message);
      }
    }
  }

  flush() {
    if (!this.dirty) return;
    this.dirty = false;
    try {
      const tmp = DB_FILE + '.tmp';
      const bak = DB_FILE.replace('.json', '.bak.json');
      if (fs.existsSync(DB_FILE)) {
        try { fs.copyFileSync(DB_FILE, bak); } catch {}
      }
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
      fs.renameSync(tmp, DB_FILE);
    } catch (err) {
      console.error('[RealmDB] Flush error:', err.message);
    }
  }

  getLeaderboard(limit = 20) {
    return Object.values(this.data.accounts)
      .filter(a => a && a.character)
      .map(a => ({
        name: a.character.name || a.username,
        classId: a.character.classId || 'dk',
        factionId: a.character.factionId || 'alliance',
        level: a.character.level || 1,
        masterLevel: a.character.masterLevel || 0,
        pvpKills: a.character.pvpKills || 0,
        zen: a.character.zen || 0
      }))
      .sort((a, b) => (b.level + b.masterLevel * 2) - (a.level + a.masterLevel * 2) || b.pvpKills - a.pvpKills)
      .slice(0, limit);
  }

  seedNpcAuctions() {
    const npc = generateAuctionListings(12, 'dk').map(a => ({ ...a, sellerAccount: null, isNpc: true }));
    this.data.auctions.push(...npc);
    this.dirty = true;
  }

  cleanUsername(u) {
    return String(u || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 18);
  }

  register(usernameRaw, password, characterInit) {
    const key = this.cleanUsername(usernameRaw);
    if (key.length < 3) return { ok: false, error: 'El usuario debe tener al menos 3 caracteres (letras/números).' };
    if (String(password || '').length < 4) return { ok: false, error: 'La contraseña debe tener al menos 4 caracteres.' };
    if (this.data.accounts[key]) return { ok: false, error: 'Ese nombre de cuenta ya existe. Usa Iniciar Sesión.' };

    this.data.accounts[key] = {
      username: key,
      passHash: hashPassword(password),
      createdAt: Date.now(),
      character: characterInit,
      pendingZen: 0,
      salesLog: []
    };
    this.dirty = true;
    this.flush();
    return { ok: true, account: this.data.accounts[key] };
  }

  login(usernameRaw, password) {
    const key = this.cleanUsername(usernameRaw);
    const acc = this.data.accounts[key];
    if (!acc) return { ok: false, error: 'Cuenta no encontrada. Puedes crear una cuenta nueva.' };
    if (!verifyPassword(password, acc.passHash)) return { ok: false, error: 'Contraseña incorrecta.' };
    return { ok: true, account: acc };
  }

  saveCharacter(usernameKey, charData) {
    const acc = this.data.accounts[usernameKey];
    if (!acc) return;
    acc.character = charData;
    this.dirty = true;
  }

  claimPendingSales(usernameKey) {
    const acc = this.data.accounts[usernameKey];
    if (!acc) return { zen: 0, logs: [] };
    const zen = acc.pendingZen || 0;
    const logs = acc.salesLog || [];
    if (zen > 0 || logs.length) {
      acc.pendingZen = 0;
      acc.salesLog = [];
      this.dirty = true;
    }
    return { zen, logs };
  }

  getAuctions() {
    if (this.data.auctions.length < 8) this.seedNpcAuctions();
    return this.data.auctions;
  }

  postAuction({ item, sellerName, sellerAccount, buyout }) {
    const listing = {
      id: 'srv_ah_' + (++this.data.nextAuctionId),
      type: 'item',
      item,
      seller: sellerName,
      sellerAccount: sellerAccount || null,
      isNpc: false,
      buyout: Math.max(50, Math.round(Number(buyout) || 100)),
      createdAt: Date.now()
    };
    this.data.auctions.unshift(listing);
    if (this.data.auctions.length > 60) this.data.auctions.pop();
    this.dirty = true;
    return listing;
  }

  buyAuction(listingId) {
    const idx = this.data.auctions.findIndex(a => a.id === listingId);
    if (idx < 0) return { ok: false, error: 'Subasta ya comprada por otro jugador.' };
    const listing = this.data.auctions.splice(idx, 1)[0];
    this.dirty = true;
    return { ok: true, listing };
  }

  creditOfflineSale(sellerAccount, zen, message) {
    const acc = this.data.accounts[sellerAccount];
    if (!acc) return;
    acc.pendingZen = (acc.pendingZen || 0) + zen;
    acc.salesLog = acc.salesLog || [];
    acc.salesLog.push(message);
    this.dirty = true;
  }
}
