// Persistent Authoritative Realm Database (SQLite WAL via built-in node:sqlite + Async scrypt + Atomic Auctions + Guilds + Admin Logs)
// Automatically migrates existing realm_db.json accounts/auctions into SQLite on first launch.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { JEWEL_INFO, generateAuctionListings, getItemDisplayName } from '../src/data/items.js';
import { sanitizeCharacterSave } from '../shared/rules.js';
import { isEnvAdmin } from './security.js';

const scryptAsync = promisify(crypto.scrypt);
const DEFAULT_DATA_DIR = path.resolve(import.meta.dirname, 'data');

let SQLiteMod = null;
try {
  SQLiteMod = await import('node:sqlite');
} catch {
  SQLiteMod = null;
}

async function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const buf = await scryptAsync(String(password), salt, 32);
  return `${salt}:${buf.toString('hex')}`;
}

async function verifyPassword(password, stored) {
  const [salt, origHex] = String(stored || '').split(':');
  if (!salt || !origHex) return false;
  const hash = await scryptAsync(String(password), salt, 32);
  const orig = Buffer.from(origHex, 'hex');
  return hash.length === orig.length && crypto.timingSafeEqual(hash, orig);
}

function generateToken() {
  return crypto.randomBytes(24).toString('hex');
}

function timingSafeStrEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  return bufA.length > 0 && bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

function safeJsonParse(raw, fallback) {
  if (!raw) return fallback;
  try { return JSON.parse(raw); } catch { return fallback; }
}

export function formatAuctionLabel(listing) {
  if (!listing) return 'Objeto';
  if (listing.type === 'item' && listing.item) return getItemDisplayName(listing.item);
  const qty = Math.max(1, Number(listing.qty) || 1);
  const jName = listing.name || JEWEL_INFO[listing.jewel]?.name || listing.jewel || 'Joya';
  return qty > 1 ? `${qty}x ${jName}` : jName;
}

export class RealmDB {
  constructor({ dataDir = DEFAULT_DATA_DIR, dbFileName = 'realm.sqlite', legacyJsonName = 'realm_db.json' } = {}) {
    this.dataDir = dataDir;
    fs.mkdirSync(this.dataDir, { recursive: true });
    this.sqlitePath = path.join(this.dataDir, dbFileName);
    this.legacyJsonPath = path.join(this.dataDir, legacyJsonName);
    this.engine = SQLiteMod?.DatabaseSync ? 'sqlite' : 'json';

    if (this.engine === 'sqlite') {
      this.sql = new SQLiteMod.DatabaseSync(this.sqlitePath);
      this.initSqliteSchema();
      this.migrateFromLegacyJson();
      if (this.countAuctions() === 0) this.seedNpcAuctions();
    } else {
      // Graceful fallback for older Node runtimes without node:sqlite (compact JSON, no indentation!)
      this.mem = { accounts: {}, auctions: [], auctionHistory: [], guilds: {}, adminLogs: [], nextAuctionId: 100 };
      this.dirty = false;
      this.loadLegacyJsonIntoMem();
      if (!this.mem.auctions.length) this.seedNpcAuctions();
      this.flushTimer = setInterval(() => this.flush(), 2000);
      this.flushTimer.unref?.();
    }
  }

  initSqliteSchema() {
    this.sql.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS accounts (
        username TEXT PRIMARY KEY,
        pass_hash TEXT NOT NULL,
        session_token TEXT NOT NULL,
        is_admin INTEGER NOT NULL DEFAULT 0,
        banned_reason TEXT,
        guild_id TEXT,
        guild_rank TEXT DEFAULT 'member',
        pending_zen INTEGER NOT NULL DEFAULT 0,
        sales_log_json TEXT NOT NULL DEFAULT '[]',
        character_json TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_accounts_token ON accounts(session_token);
      CREATE INDEX IF NOT EXISTS idx_accounts_guild ON accounts(guild_id);

      CREATE TABLE IF NOT EXISTS auctions (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        item_json TEXT,
        jewel TEXT,
        qty INTEGER DEFAULT 1,
        name TEXT,
        seller_name TEXT NOT NULL,
        seller_account TEXT,
        is_npc INTEGER NOT NULL DEFAULT 0,
        buyout INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS auction_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        listing_id TEXT NOT NULL,
        type TEXT NOT NULL,
        label TEXT NOT NULL,
        jewel TEXT,
        qty INTEGER NOT NULL DEFAULT 1,
        rarity TEXT,
        seller_name TEXT NOT NULL,
        buyer_name TEXT NOT NULL,
        buyout INTEGER NOT NULL,
        sold_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_auction_history_sold_at ON auction_history(sold_at DESC);

      CREATE TABLE IF NOT EXISTS guilds (
        id TEXT PRIMARY KEY,
        name TEXT UNIQUE NOT NULL,
        tag TEXT UNIQUE NOT NULL,
        leader_account TEXT NOT NULL,
        bank_zen INTEGER NOT NULL DEFAULT 0,
        notice TEXT NOT NULL DEFAULT '',
        log_json TEXT NOT NULL DEFAULT '[]',
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS admin_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        actor TEXT NOT NULL,
        action TEXT NOT NULL,
        target TEXT NOT NULL,
        detail TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS meta (
        k TEXT PRIMARY KEY,
        v TEXT NOT NULL
      );
    `);
  }

  migrateFromLegacyJson() {
    const done = this.sql.prepare('SELECT v FROM meta WHERE k = ?').get('migrated_legacy_json');
    if (done || !fs.existsSync(this.legacyJsonPath)) return;
    try {
      const parsed = JSON.parse(fs.readFileSync(this.legacyJsonPath, 'utf8'));
      const insAcc = this.sql.prepare(`
        INSERT OR IGNORE INTO accounts
        (username, pass_hash, session_token, is_admin, pending_zen, sales_log_json, character_json, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const acc of Object.values(parsed.accounts || {})) {
        if (!acc || !acc.username || !acc.passHash) continue;
        insAcc.run(
          acc.username,
          acc.passHash,
          acc.sessionToken || generateToken(),
          isEnvAdmin(acc.username) ? 1 : 0,
          Number(acc.pendingZen) || 0,
          JSON.stringify(acc.salesLog || []),
          acc.character ? JSON.stringify(acc.character) : null,
          acc.createdAt || Date.now(),
          acc.updatedAt || Date.now()
        );
      }
      const insAh = this.sql.prepare(`
        INSERT OR IGNORE INTO auctions
        (id, type, item_json, jewel, qty, name, seller_name, seller_account, is_npc, buyout, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const a of (parsed.auctions || [])) {
        if (!a || !a.id) continue;
        insAh.run(
          String(a.id),
          a.type || 'item',
          a.item ? JSON.stringify(a.item) : null,
          a.jewel || null,
          Number(a.qty) || 1,
          a.name || null,
          a.seller || 'Mercader',
          a.sellerAccount || null,
          a.isNpc ? 1 : 0,
          Math.max(50, Math.round(Number(a.buyout) || 100)),
          a.createdAt || Date.now()
        );
      }
      this.sql.prepare('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)').run('migrated_legacy_json', String(Date.now()));
      console.log(`[RealmDB] Migrated legacy realm_db.json -> SQLite WAL (${this.sqlitePath})`);
    } catch (err) {
      console.error('[RealmDB] Legacy JSON migration warning:', err.message);
    }
  }

  loadLegacyJsonIntoMem() {
    if (!fs.existsSync(this.legacyJsonPath)) return;
    try {
      const p = JSON.parse(fs.readFileSync(this.legacyJsonPath, 'utf8'));
      this.mem.accounts = p.accounts || {};
      this.mem.auctions = Array.isArray(p.auctions) ? p.auctions : [];
      this.mem.auctionHistory = Array.isArray(p.auctionHistory) ? p.auctionHistory : [];
      this.mem.guilds = p.guilds || {};
      this.mem.adminLogs = Array.isArray(p.adminLogs) ? p.adminLogs : [];
      this.mem.nextAuctionId = p.nextAuctionId || 100;
    } catch {}
  }

  flush() {
    if (this.engine === 'sqlite') return; // SQLite WAL persists immediately per row!
    if (!this.dirty) return;
    this.dirty = false;
    try {
      const tmp = this.legacyJsonPath + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(this.mem), 'utf8');
      fs.renameSync(tmp, this.legacyJsonPath);
    } catch (err) {
      this.dirty = true;
      console.error('[RealmDB] Flush error:', err.message);
    }
  }

  close() {
    this.flush();
    if (this.sql) {
      try { this.sql.close(); } catch {}
    }
  }

  cleanUsername(u) {
    return String(u || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 18);
  }

  rowToAccount(r) {
    if (!r) return null;
    return {
      username: r.username,
      passHash: r.pass_hash,
      sessionToken: r.session_token,
      isAdmin: !!(r.is_admin || isEnvAdmin(r.username)),
      bannedReason: r.banned_reason || null,
      guildId: r.guild_id || null,
      guildRank: r.guild_rank || 'member',
      pendingZen: r.pending_zen || 0,
      salesLog: safeJsonParse(r.sales_log_json, []),
      character: safeJsonParse(r.character_json, null),
      createdAt: r.created_at,
      updatedAt: r.updated_at
    };
  }

  getAccount(usernameKey) {
    const key = this.cleanUsername(usernameKey);
    if (!key) return null;
    if (this.engine === 'sqlite') {
      const r = this.sql.prepare('SELECT * FROM accounts WHERE username = ?').get(key);
      return this.rowToAccount(r);
    }
    const a = this.mem.accounts[key];
    return a ? { ...a, isAdmin: !!(a.isAdmin || isEnvAdmin(a.username)) } : null;
  }

  isNameTakenByAccount(nameRaw) {
    const target = String(nameRaw || '').trim().toLowerCase();
    if (!target) return false;
    if (this.engine === 'sqlite') {
      const r = this.sql.prepare('SELECT username FROM accounts WHERE username = ?').get(target);
      return !!r;
    }
    return !!this.mem.accounts[target];
  }

  async register(usernameRaw, password, characterInit) {
    const key = this.cleanUsername(usernameRaw);
    if (key.length < 3) return { ok: false, error: 'El usuario debe tener al menos 3 caracteres (letras/números).' };
    if (String(password || '').length < 4) return { ok: false, error: 'La contraseña debe tener al menos 4 caracteres.' };
    if (this.getAccount(key)) return { ok: false, error: 'Ese nombre de cuenta ya existe. Usa Iniciar Sesión.' };

    const passHash = await hashPassword(password);
    const token = generateToken();
    const now = Date.now();
    const safeChar = characterInit ? sanitizeCharacterSave(null, characterInit) : null;
    const isAdmin = isEnvAdmin(key) ? 1 : 0;

    if (this.engine === 'sqlite') {
      this.sql.prepare(`
        INSERT INTO accounts
        (username, pass_hash, session_token, is_admin, pending_zen, sales_log_json, character_json, created_at, updated_at)
        VALUES (?, ?, ?, ?, 0, '[]', ?, ?, ?)
      `).run(key, passHash, token, isAdmin, safeChar ? JSON.stringify(safeChar) : null, now, now);
    } else {
      this.mem.accounts[key] = {
        username: key, passHash, sessionToken: token, isAdmin: !!isAdmin,
        bannedReason: null, guildId: null, guildRank: 'member',
        pendingZen: 0, salesLog: [], character: safeChar, createdAt: now, updatedAt: now
      };
      this.dirty = true;
      this.flush();
    }
    return { ok: true, account: this.getAccount(key) };
  }

  async login(usernameRaw, password) {
    const key = this.cleanUsername(usernameRaw);
    const acc = this.getAccount(key);
    if (!acc) return { ok: false, error: 'Cuenta no encontrada. Puedes crear una cuenta nueva.' };
    if (acc.bannedReason) return { ok: false, error: `Cuenta suspendida: ${acc.bannedReason}` };
    const valid = await verifyPassword(password, acc.passHash);
    if (!valid) return { ok: false, error: 'Contraseña incorrecta.' };
    return { ok: true, account: acc };
  }

  loginWithToken(token) {
    const t = String(token || '').trim();
    if (t.length < 16) return { ok: false, error: 'Sesión expirada. Inicia sesión nuevamente.' };
    if (this.engine === 'sqlite') {
      const r = this.sql.prepare('SELECT * FROM accounts WHERE session_token = ?').get(t);
      if (!r || !timingSafeStrEqual(t, r.session_token)) {
        return { ok: false, error: 'Sesión expirada. Inicia sesión nuevamente.' };
      }
      const acc = this.rowToAccount(r);
      if (acc.bannedReason) return { ok: false, error: `Cuenta suspendida: ${acc.bannedReason}`, tokenInvalid: true };
      return { ok: true, account: acc };
    }
    for (const acc of Object.values(this.mem.accounts)) {
      if (acc && acc.sessionToken && timingSafeStrEqual(t, acc.sessionToken)) {
        if (acc.bannedReason) return { ok: false, error: `Cuenta suspendida: ${acc.bannedReason}`, tokenInvalid: true };
        return { ok: true, account: { ...acc, isAdmin: !!(acc.isAdmin || isEnvAdmin(acc.username)) } };
      }
    }
    return { ok: false, error: 'Sesión expirada. Inicia sesión nuevamente.' };
  }

  saveCharacter(usernameKey, charData, budget = null) {
    const acc = this.getAccount(usernameKey);
    if (!acc || !charData || typeof charData !== 'object') return { ok: false, character: null };
    const sanitized = sanitizeCharacterSave(acc.character, charData, budget);
    const now = Date.now();
    if (this.engine === 'sqlite') {
      this.sql.prepare('UPDATE accounts SET character_json = ?, updated_at = ? WHERE username = ?')
        .run(JSON.stringify(sanitized), now, acc.username);
    } else {
      this.mem.accounts[acc.username].character = sanitized;
      this.mem.accounts[acc.username].updatedAt = now;
      this.dirty = true;
    }
    return { ok: true, character: sanitized };
  }

  // Internal trusted server mutation (for authoritative AH, Trade, Guild Bank)
  setCharacterTrusted(usernameKey, charData) {
    const key = this.cleanUsername(usernameKey);
    if (!key || !charData) return false;
    const now = Date.now();
    if (this.engine === 'sqlite') {
      this.sql.prepare('UPDATE accounts SET character_json = ?, updated_at = ? WHERE username = ?')
        .run(JSON.stringify(charData), now, key);
      return true;
    }
    if (!this.mem.accounts[key]) return false;
    this.mem.accounts[key].character = charData;
    this.mem.accounts[key].updatedAt = now;
    this.dirty = true;
    return true;
  }

  claimPendingSales(usernameKey) {
    const acc = this.getAccount(usernameKey);
    if (!acc) return { zen: 0, logs: [] };
    const zen = acc.pendingZen || 0;
    const logs = acc.salesLog || [];
    if (zen > 0 || logs.length) {
      if (this.engine === 'sqlite') {
        this.sql.prepare('UPDATE accounts SET pending_zen = 0, sales_log_json = ? WHERE username = ?')
          .run('[]', acc.username);
      } else {
        this.mem.accounts[acc.username].pendingZen = 0;
        this.mem.accounts[acc.username].salesLog = [];
        this.dirty = true;
      }
      if (acc.character && zen > 0) {
        acc.character.zen = (acc.character.zen || 0) + zen;
        this.setCharacterTrusted(acc.username, acc.character);
      }
    }
    return { zen, logs };
  }

  getLeaderboard(limit = 20) {
    let rows = [];
    if (this.engine === 'sqlite') {
      rows = this.sql.prepare('SELECT username, character_json, guild_id FROM accounts WHERE character_json IS NOT NULL AND banned_reason IS NULL').all();
    } else {
      rows = Object.values(this.mem.accounts)
        .filter(a => a && a.character && !a.bannedReason)
        .map(a => ({ username: a.username, character_json: JSON.stringify(a.character), guild_id: a.guildId }));
    }
    return rows
      .map(r => {
        const c = safeJsonParse(r.character_json, null);
        if (!c) return null;
        return {
          name: c.playerName || c.name || r.username,
          classId: c.classId || 'dk',
          factionId: c.factionId || 'alliance',
          level: c.level || 1,
          masterLevel: c.masterLevel || 0,
          pvpKills: c.pvpKills || 0,
          zen: c.zen || 0
        };
      })
      .filter(Boolean)
      .sort((a, b) => (b.level + b.masterLevel * 2) - (a.level + a.masterLevel * 2) || b.pvpKills - a.pvpKills)
      .slice(0, limit);
  }

  // ==================== AUTHORITATIVE AUCTION HOUSE ====================
  countAuctions() {
    if (this.engine === 'sqlite') {
      return this.sql.prepare('SELECT COUNT(*) AS c FROM auctions').get().c;
    }
    return this.mem.auctions.length;
  }

  rowToAuction(r) {
    return {
      id: r.id,
      type: r.type,
      item: safeJsonParse(r.item_json, null),
      jewel: r.jewel || undefined,
      qty: r.qty || 1,
      name: r.name || undefined,
      seller: r.seller_name,
      sellerAccount: r.seller_account || null,
      isNpc: !!r.is_npc,
      buyout: r.buyout,
      createdAt: r.created_at
    };
  }

  seedNpcAuctions() {
    const npc = generateAuctionListings(12, 'dk');
    if (this.engine === 'sqlite') {
      const ins = this.sql.prepare(`
        INSERT OR IGNORE INTO auctions
        (id, type, item_json, jewel, qty, name, seller_name, seller_account, is_npc, buyout, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 1, ?, ?)
      `);
      for (const a of npc) {
        ins.run(a.id, a.type || 'item', a.item ? JSON.stringify(a.item) : null, a.jewel || null, a.qty || 1, a.name || null, a.seller || 'Mercader', a.buyout, Date.now());
      }
    } else {
      this.mem.auctions.push(...npc.map(a => ({ ...a, sellerAccount: null, isNpc: true, createdAt: Date.now() })));
      this.dirty = true;
    }
  }

  getAuctions() {
    if (this.countAuctions() < 8) this.seedNpcAuctions();
    if (this.engine === 'sqlite') {
      return this.sql.prepare('SELECT * FROM auctions ORDER BY created_at DESC LIMIT 80').all().map(r => this.rowToAuction(r));
    }
    return this.mem.auctions.slice(0, 80);
  }

  getAuctionHistory(limit = 30) {
    const lim = Math.max(1, Math.min(80, Math.floor(Number(limit) || 30)));
    if (this.engine === 'sqlite') {
      return this.sql.prepare('SELECT * FROM auction_history ORDER BY sold_at DESC LIMIT ?').all(lim).map(r => ({
        id: r.id,
        listingId: r.listing_id,
        type: r.type,
        label: r.label,
        jewel: r.jewel || undefined,
        qty: r.qty || 1,
        rarity: r.rarity || 'rare',
        seller: r.seller_name,
        buyer: r.buyer_name,
        buyout: r.buyout,
        soldAt: r.sold_at
      }));
    }
    return (this.mem.auctionHistory || []).slice(0, lim);
  }

  /**
   * Authoritative Auction Post: supports both BoE equipment items AND player Jewel stacks (1..20).
   */
  postAuctionAuthoritative({ accountKey, type = 'item', itemUid, jewelKey, qty = 1, sellerName, buyout }) {
    if (!accountKey) {
      return { ok: false, error: 'Inicia sesión con una cuenta registrada para publicar en la Casa de Subastas.' };
    }
    const acc = this.getAccount(accountKey);
    if (!acc || !acc.character) {
      return { ok: false, error: 'Guarda tu personaje antes de publicar en la subasta.' };
    }
    const price = Math.max(50, Math.min(5000000, Math.round(Number(buyout) || 100)));
    const listingId = 'srv_ah_' + Date.now().toString(36) + '_' + crypto.randomBytes(3).toString('hex');
    const now = Date.now();
    const postType = type === 'jewel' ? 'jewel' : 'item';

    let listing = null;
    if (postType === 'jewel') {
      const jk = String(jewelKey || '');
      const jInfo = JEWEL_INFO[jk];
      if (!jInfo) return { ok: false, error: 'Joya inválida para subastar.' };
      const q = Math.max(1, Math.min(20, Math.round(Number(qty) || 1)));
      acc.character.jewels = acc.character.jewels || { bless: 0, soul: 0, chaos: 0, life: 0, harmony: 0 };
      const have = Math.max(0, Math.floor(Number(acc.character.jewels[jk]) || 0));
      if (have < q) {
        return { ok: false, error: `No tienes suficientes ${jInfo.name} (${have}/${q}).` };
      }
      acc.character.jewels[jk] = have - q;
      listing = {
        id: listingId,
        type: 'jewel',
        item: null,
        jewel: jk,
        qty: q,
        name: jInfo.name,
        seller: sellerName,
        sellerAccount: acc.username,
        isNpc: false,
        buyout: price,
        createdAt: now
      };
    } else {
      if (!Array.isArray(acc.character.inventory)) {
        return { ok: false, error: 'Guarda tu personaje antes de publicar en la subasta.' };
      }
      const idx = acc.character.inventory.findIndex(it => it && it.uid === itemUid);
      if (idx < 0) {
        return { ok: false, error: 'El objeto no existe en tu inventario verificado del servidor.' };
      }
      const realItem = acc.character.inventory[idx];
      if (realItem.bind === 'BoP' || realItem.bound) {
        return { ok: false, error: 'Los objetos Ligados al Recoger (BoP) no se pueden subastar.' };
      }
      acc.character.inventory.splice(idx, 1);
      listing = {
        id: listingId,
        type: 'item',
        item: realItem,
        jewel: undefined,
        qty: 1,
        name: undefined,
        seller: sellerName,
        sellerAccount: acc.username,
        isNpc: false,
        buyout: price,
        createdAt: now
      };
    }

    if (this.engine === 'sqlite') {
      this.sql.exec('BEGIN IMMEDIATE');
      try {
        this.sql.prepare('UPDATE accounts SET character_json = ?, updated_at = ? WHERE username = ?')
          .run(JSON.stringify(acc.character), now, acc.username);
        this.sql.prepare(`
          INSERT INTO auctions (id, type, item_json, jewel, qty, name, seller_name, seller_account, is_npc, buyout, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
        `).run(
          listing.id,
          listing.type,
          listing.item ? JSON.stringify(listing.item) : null,
          listing.jewel || null,
          listing.qty || 1,
          listing.name || null,
          listing.seller,
          acc.username,
          price,
          now
        );
        this.sql.exec('COMMIT');
      } catch {
        this.sql.exec('ROLLBACK');
        return { ok: false, error: 'Error al registrar subasta.' };
      }
    } else {
      this.setCharacterTrusted(acc.username, acc.character);
      this.mem.auctions.unshift(listing);
      this.dirty = true;
    }

    return {
      ok: true,
      listing,
      updatedInventory: acc.character.inventory,
      updatedJewels: acc.character.jewels,
      character: acc.character
    };
  }

  /**
   * Authoritative Cancel Own Listing: removes seller's listing and restores item/jewels atomically.
   */
  cancelAuctionAuthoritative({ listingId, accountKey }) {
    if (!accountKey) {
      return { ok: false, error: 'Debes iniciar sesión para cancelar tus subastas.' };
    }
    const cleanKey = this.cleanUsername(accountKey);
    let listing = null;
    if (this.engine === 'sqlite') {
      const r = this.sql.prepare('SELECT * FROM auctions WHERE id = ?').get(listingId);
      if (r) listing = this.rowToAuction(r);
    } else {
      listing = this.mem.auctions.find(a => a.id === listingId) || null;
    }
    if (!listing) return { ok: false, error: 'La subasta ya no existe o fue vendida.' };
    if (listing.isNpc || !listing.sellerAccount || listing.sellerAccount !== cleanKey) {
      return { ok: false, error: 'Solo el vendedor puede cancelar su propia oferta.' };
    }

    const acc = this.getAccount(cleanKey);
    if (!acc || !acc.character) return { ok: false, error: 'Cuenta inválida.' };
    if (listing.type === 'item' && listing.item) {
      acc.character.inventory = acc.character.inventory || [];
      if (acc.character.inventory.length >= 64) {
        return { ok: false, error: 'Tu mochila está llena (máx. 64 espacios). Libera espacio para cancelar.' };
      }
      acc.character.inventory.push(listing.item);
    } else if (listing.jewel) {
      acc.character.jewels = acc.character.jewels || { bless: 0, soul: 0, chaos: 0, life: 0, harmony: 0 };
      acc.character.jewels[listing.jewel] = (acc.character.jewels[listing.jewel] || 0) + (listing.qty || 1);
    }

    const now = Date.now();
    if (this.engine === 'sqlite') {
      this.sql.exec('BEGIN IMMEDIATE');
      try {
        const del = this.sql.prepare('DELETE FROM auctions WHERE id = ? AND seller_account = ?').run(listingId, cleanKey);
        if (!del.changes) {
          this.sql.exec('ROLLBACK');
          return { ok: false, error: 'La subasta ya fue vendida o cancelada.' };
        }
        this.sql.prepare('UPDATE accounts SET character_json = ?, updated_at = ? WHERE username = ?')
          .run(JSON.stringify(acc.character), now, acc.username);
        this.sql.exec('COMMIT');
      } catch {
        this.sql.exec('ROLLBACK');
        return { ok: false, error: 'Error al cancelar la subasta.' };
      }
    } else {
      const idx = this.mem.auctions.findIndex(a => a.id === listingId && a.sellerAccount === cleanKey);
      if (idx < 0) return { ok: false, error: 'La subasta ya fue vendida o cancelada.' };
      this.mem.auctions.splice(idx, 1);
      this.setCharacterTrusted(acc.username, acc.character);
    }

    return { ok: true, listing, character: acc.character };
  }

  /**
   * Authoritative Atomic Auction Purchase: checks buyer Zen on server, deducts Zen, grants item/jewel, removes listing & logs history!
   */
  buyAuctionAuthoritative({ listingId, buyerAccountKey, buyerName = '', guestZen = null }) {
    let listing = null;
    if (this.engine === 'sqlite') {
      const r = this.sql.prepare('SELECT * FROM auctions WHERE id = ?').get(listingId);
      if (r) listing = this.rowToAuction(r);
    } else {
      listing = this.mem.auctions.find(a => a.id === listingId) || null;
    }
    if (!listing) return { ok: false, error: 'Subasta ya comprada por otro jugador.' };
    if (buyerAccountKey && listing.sellerAccount && listing.sellerAccount === this.cleanUsername(buyerAccountKey)) {
      return { ok: false, error: 'No puedes comprar tu propia subasta.' };
    }

    if (buyerAccountKey) {
      const buyer = this.getAccount(buyerAccountKey);
      if (!buyer || !buyer.character) return { ok: false, error: 'Cuenta de comprador inválida.' };
      const curZen = Math.max(0, Math.floor(Number(buyer.character.zen) || 0));
      if (curZen < listing.buyout) {
        return { ok: false, error: `No tienes suficiente Zen en tu cuenta (${curZen.toLocaleString()} / ${listing.buyout.toLocaleString()} Zen).` };
      }
      if (listing.type === 'item' && (buyer.character.inventory || []).length >= 64) {
        return { ok: false, error: 'Tu mochila está llena (máx. 64 espacios).' };
      }

      buyer.character.zen = curZen - listing.buyout;
      if (listing.type === 'item' && listing.item) {
        buyer.character.inventory = buyer.character.inventory || [];
        buyer.character.inventory.push(listing.item);
      } else if (listing.jewel) {
        buyer.character.jewels = buyer.character.jewels || {};
        buyer.character.jewels[listing.jewel] = (buyer.character.jewels[listing.jewel] || 0) + (listing.qty || 1);
      }

      const soldAt = Date.now();
      const histLabel = formatAuctionLabel(listing);
      const histRarity = listing.item?.rarity || 'rare';
      const safeBuyerName = String(buyerName || buyer.character.playerName || buyer.username).slice(0, 24);

      if (this.engine === 'sqlite') {
        this.sql.exec('BEGIN IMMEDIATE');
        try {
          const del = this.sql.prepare('DELETE FROM auctions WHERE id = ?').run(listingId);
          if (!del.changes) {
            this.sql.exec('ROLLBACK');
            return { ok: false, error: 'Subasta ya comprada por otro jugador.' };
          }
          this.sql.prepare('UPDATE accounts SET character_json = ?, updated_at = ? WHERE username = ?')
            .run(JSON.stringify(buyer.character), soldAt, buyer.username);
          this.sql.prepare(`
            INSERT INTO auction_history (listing_id, type, label, jewel, qty, rarity, seller_name, buyer_name, buyout, sold_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            listing.id,
            listing.type || 'item',
            histLabel,
            listing.jewel || null,
            listing.qty || 1,
            histRarity,
            listing.seller || 'Mercader',
            safeBuyerName,
            listing.buyout,
            soldAt
          );
          this.sql.exec('COMMIT');
        } catch {
          this.sql.exec('ROLLBACK');
          return { ok: false, error: 'Error al completar compra.' };
        }
      } else {
        const idx = this.mem.auctions.findIndex(a => a.id === listingId);
        if (idx < 0) return { ok: false, error: 'Subasta ya comprada por otro jugador.' };
        this.mem.auctions.splice(idx, 1);
        this.mem.auctionHistory = this.mem.auctionHistory || [];
        this.mem.auctionHistory.unshift({
          id: soldAt,
          listingId: listing.id,
          type: listing.type || 'item',
          label: histLabel,
          jewel: listing.jewel || undefined,
          qty: listing.qty || 1,
          rarity: histRarity,
          seller: listing.seller || 'Mercader',
          buyer: safeBuyerName,
          buyout: listing.buyout,
          soldAt
        });
        if (this.mem.auctionHistory.length > 100) this.mem.auctionHistory.length = 100;
        this.setCharacterTrusted(buyer.username, buyer.character);
      }
      return { ok: true, listing, buyerZen: buyer.character.zen, character: buyer.character };
    }

    // Guests cannot participate in realm Auction House economy
    return { ok: false, error: 'Inicia sesión con una cuenta registrada para comprar en la Casa de Subastas.' };
  }

  creditOfflineSale(sellerAccount, zen, message) {
    const acc = this.getAccount(sellerAccount);
    if (!acc) return;
    const nextLogs = [...(acc.salesLog || []), message].slice(-20);
    const nextZen = (acc.pendingZen || 0) + Math.max(0, Math.round(zen));
    if (this.engine === 'sqlite') {
      this.sql.prepare('UPDATE accounts SET pending_zen = ?, sales_log_json = ? WHERE username = ?')
        .run(nextZen, JSON.stringify(nextLogs), acc.username);
    } else {
      this.mem.accounts[acc.username].pendingZen = nextZen;
      this.mem.accounts[acc.username].salesLog = nextLogs;
      this.dirty = true;
    }
  }

  // ==================== AUTHORITATIVE DIRECT PLAYER TRADE ====================
  executeAtomicTrade({ accKeyA, offerZenA, offerUidsA, accKeyB, offerZenB, offerUidsB }) {
    const accA = this.getAccount(accKeyA);
    const accB = this.getAccount(accKeyB);
    if (!accA?.character || !accB?.character) {
      return { ok: false, error: 'Ambos jugadores deben tener cuentas registradas y guardadas para comerciar.' };
    }
    const cA = accA.character;
    const cB = accB.character;
    const zA = Math.max(0, Math.floor(Number(offerZenA) || 0));
    const zB = Math.max(0, Math.floor(Number(offerZenB) || 0));
    if ((cA.zen || 0) < zA) return { ok: false, error: `${cA.playerName} no tiene suficiente Zen.` };
    if ((cB.zen || 0) < zB) return { ok: false, error: `${cB.playerName} no tiene suficiente Zen.` };

    const invA = Array.isArray(cA.inventory) ? [...cA.inventory] : [];
    const invB = Array.isArray(cB.inventory) ? [...cB.inventory] : [];
    const itemsA = [];
    const itemsB = [];

    for (const uid of new Set(offerUidsA || [])) {
      const idx = invA.findIndex(it => it && it.uid === uid);
      if (idx < 0) return { ok: false, error: `Objeto no encontrado en el inventario de ${cA.playerName}.` };
      if (invA[idx].bind === 'BoP' || invA[idx].bound) return { ok: false, error: 'No se pueden comerciar objetos BoP.' };
      itemsA.push(invA.splice(idx, 1)[0]);
    }
    for (const uid of new Set(offerUidsB || [])) {
      const idx = invB.findIndex(it => it && it.uid === uid);
      if (idx < 0) return { ok: false, error: `Objeto no encontrado en el inventario de ${cB.playerName}.` };
      if (invB[idx].bind === 'BoP' || invB[idx].bound) return { ok: false, error: 'No se pueden comerciar objetos BoP.' };
      itemsB.push(invB.splice(idx, 1)[0]);
    }
    if (invA.length + itemsB.length > 64 || invB.length + itemsA.length > 64) {
      return { ok: false, error: 'Uno de los jugadores no tiene suficiente espacio en la mochila.' };
    }

    cA.zen = (cA.zen || 0) - zA + zB;
    cB.zen = (cB.zen || 0) - zB + zA;
    cA.inventory = [...invA, ...itemsB];
    cB.inventory = [...invB, ...itemsA];
    const now = Date.now();

    if (this.engine === 'sqlite') {
      this.sql.exec('BEGIN IMMEDIATE');
      try {
        this.sql.prepare('UPDATE accounts SET character_json = ?, updated_at = ? WHERE username = ?').run(JSON.stringify(cA), now, accA.username);
        this.sql.prepare('UPDATE accounts SET character_json = ?, updated_at = ? WHERE username = ?').run(JSON.stringify(cB), now, accB.username);
        this.sql.exec('COMMIT');
      } catch {
        this.sql.exec('ROLLBACK');
        return { ok: false, error: 'Error de base de datos al ejecutar el intercambio.' };
      }
    } else {
      this.setCharacterTrusted(accA.username, cA);
      this.setCharacterTrusted(accB.username, cB);
    }
    return {
      ok: true,
      charA: cA,
      charB: cB,
      summaryA: { zenGiven: zA, zenGot: zB, itemsGiven: itemsA.map(getItemDisplayName), itemsGot: itemsB.map(getItemDisplayName) },
      summaryB: { zenGiven: zB, zenGot: zA, itemsGiven: itemsB.map(getItemDisplayName), itemsGot: itemsA.map(getItemDisplayName) }
    };
  }

  // ==================== AUTHORITATIVE GUILDS (CHAT, RANKS, SHARED BANK) ====================
  createGuild({ leaderAccount, name, tag }) {
    const acc = this.getAccount(leaderAccount);
    if (!acc) return { ok: false, error: 'Debes iniciar sesión con una cuenta registrada para fundar un Gremio.' };
    if (acc.guildId) return { ok: false, error: 'Ya perteneces a un gremio. Sal primero si quieres fundar otro.' };
    const cleanName = String(name || '').trim().slice(0, 26);
    const cleanTag = String(tag || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
    if (cleanName.length < 3) return { ok: false, error: 'El nombre del gremio debe tener al menos 3 caracteres.' };
    if (cleanTag.length < 2) return { ok: false, error: 'La etiqueta [TAG] debe tener entre 2 y 5 letras/números.' };

    const cost = 500;
    if (acc.character && (acc.character.zen || 0) < cost) {
      return { ok: false, error: `Se requieren ${cost} Zen para fundar un Gremio.` };
    }
    if (acc.character) acc.character.zen = Math.max(0, (acc.character.zen || 0) - cost);

    const id = 'g_' + Date.now().toString(36) + '_' + crypto.randomBytes(2).toString('hex');
    const now = Date.now();
    const initLog = [`✦ Gremio [${cleanTag}] ${cleanName} fundado por ${acc.character?.playerName || acc.username}.`];

    if (this.engine === 'sqlite') {
      const dup = this.sql.prepare('SELECT id FROM guilds WHERE LOWER(name) = LOWER(?) OR UPPER(tag) = UPPER(?)').get(cleanName, cleanTag);
      if (dup) return { ok: false, error: 'Ya existe un gremio con ese nombre o etiqueta [TAG].' };
      this.sql.exec('BEGIN IMMEDIATE');
      try {
        this.sql.prepare('INSERT INTO guilds (id, name, tag, leader_account, bank_zen, notice, log_json, created_at) VALUES (?, ?, ?, ?, 0, ?, ?, ?)')
          .run(id, cleanName, cleanTag, acc.username, '¡Bienvenidos al Gremio!', JSON.stringify(initLog), now);
        this.sql.prepare('UPDATE accounts SET guild_id = ?, guild_rank = ?, character_json = ?, updated_at = ? WHERE username = ?')
          .run(id, 'leader', acc.character ? JSON.stringify(acc.character) : null, now, acc.username);
        this.sql.exec('COMMIT');
      } catch {
        this.sql.exec('ROLLBACK');
        return { ok: false, error: 'No se pudo crear el gremio.' };
      }
    } else {
      for (const g of Object.values(this.mem.guilds)) {
        if (g.name.toLowerCase() === cleanName.toLowerCase() || g.tag.toUpperCase() === cleanTag) {
          return { ok: false, error: 'Ya existe un gremio con ese nombre o etiqueta [TAG].' };
        }
      }
      this.mem.guilds[id] = { id, name: cleanName, tag: cleanTag, leaderAccount: acc.username, bankZen: 0, notice: '¡Bienvenidos al Gremio!', log: initLog, createdAt: now };
      this.mem.accounts[acc.username].guildId = id;
      this.mem.accounts[acc.username].guildRank = 'leader';
      this.setCharacterTrusted(acc.username, acc.character);
    }

    return { ok: true, guild: this.getGuildSnapshot(id), newZen: acc.character?.zen ?? 0 };
  }

  getGuildSnapshot(guildId) {
    if (!guildId) return null;
    let g = null;
    let members = [];
    if (this.engine === 'sqlite') {
      const r = this.sql.prepare('SELECT * FROM guilds WHERE id = ?').get(guildId);
      if (!r) return null;
      g = {
        id: r.id, name: r.name, tag: r.tag, leaderAccount: r.leader_account,
        bankZen: r.bank_zen || 0, notice: r.notice || '',
        log: safeJsonParse(r.log_json, []), createdAt: r.created_at
      };
      const rows = this.sql.prepare('SELECT username, guild_rank, character_json FROM accounts WHERE guild_id = ?').all(guildId);
      members = rows.map(m => {
        const c = safeJsonParse(m.character_json, {});
        return {
          account: m.username,
          name: c?.playerName || m.username,
          classId: c?.classId || 'dk',
          level: c?.level || 1,
          rank: m.guild_rank || 'member'
        };
      });
    } else {
      g = this.mem.guilds[guildId];
      if (!g) return null;
      members = Object.values(this.mem.accounts)
        .filter(a => a.guildId === guildId)
        .map(a => ({
          account: a.username,
          name: a.character?.playerName || a.username,
          classId: a.character?.classId || 'dk',
          level: a.character?.level || 1,
          rank: a.guildRank || 'member'
        }));
    }
    const order = { leader: 0, officer: 1, member: 2 };
    members.sort((a, b) => (order[a.rank] ?? 9) - (order[b.rank] ?? 9) || b.level - a.level);
    return { ...g, members };
  }

  joinGuild(accountKey, guildId) {
    const acc = this.getAccount(accountKey);
    const g = this.getGuildSnapshot(guildId);
    if (!acc) return { ok: false, error: 'Cuenta inválida.' };
    if (!g) return { ok: false, error: 'El gremio ya no existe.' };
    if (acc.guildId) return { ok: false, error: 'Ya perteneces a un gremio.' };
    if (g.members.length >= 30) return { ok: false, error: 'El gremio está lleno (30/30).' };

    const entry = `✦ ${acc.character?.playerName || acc.username} se unió al gremio.`;
    const nextLog = [...(g.log || []), entry].slice(-25);

    if (this.engine === 'sqlite') {
      this.sql.prepare('UPDATE accounts SET guild_id = ?, guild_rank = ? WHERE username = ?').run(guildId, 'member', acc.username);
      this.sql.prepare('UPDATE guilds SET log_json = ? WHERE id = ?').run(JSON.stringify(nextLog), guildId);
    } else {
      this.mem.accounts[acc.username].guildId = guildId;
      this.mem.accounts[acc.username].guildRank = 'member';
      this.mem.guilds[guildId].log = nextLog;
      this.dirty = true;
    }
    return { ok: true, guild: this.getGuildSnapshot(guildId) };
  }

  leaveGuild(accountKey) {
    const acc = this.getAccount(accountKey);
    if (!acc || !acc.guildId) return { ok: false, error: 'No perteneces a ningún gremio.' };
    const guildId = acc.guildId;
    const g = this.getGuildSnapshot(guildId);
    if (!g) return { ok: false, error: 'Gremio no encontrado.' };

    const remaining = g.members.filter(m => m.account !== acc.username);
    if (this.engine === 'sqlite') {
      this.sql.prepare('UPDATE accounts SET guild_id = NULL, guild_rank = ? WHERE username = ?').run('member', acc.username);
      if (remaining.length === 0) {
        this.sql.prepare('DELETE FROM guilds WHERE id = ?').run(guildId);
        return { ok: true, disbanded: true, guildId };
      }
      if (g.leaderAccount === acc.username) {
        const nextLeader = remaining[0];
        this.sql.prepare('UPDATE guilds SET leader_account = ? WHERE id = ?').run(nextLeader.account, guildId);
        this.sql.prepare('UPDATE accounts SET guild_rank = ? WHERE username = ?').run('leader', nextLeader.account);
      }
    } else {
      this.mem.accounts[acc.username].guildId = null;
      this.mem.accounts[acc.username].guildRank = 'member';
      if (remaining.length === 0) {
        delete this.mem.guilds[guildId];
        this.dirty = true;
        return { ok: true, disbanded: true, guildId };
      }
      if (g.leaderAccount === acc.username) {
        this.mem.guilds[guildId].leaderAccount = remaining[0].account;
        this.mem.accounts[remaining[0].account].guildRank = 'leader';
      }
      this.dirty = true;
    }
    return { ok: true, disbanded: false, guildId, guild: this.getGuildSnapshot(guildId) };
  }

  setGuildRank(actorAccount, targetAccount, newRank) {
    const actor = this.getAccount(actorAccount);
    const target = this.getAccount(targetAccount);
    if (!actor || !target || !actor.guildId || actor.guildId !== target.guildId) {
      return { ok: false, error: 'Jugador no pertenece a tu gremio.' };
    }
    if (actor.guildRank !== 'leader') return { ok: false, error: 'Solo el Maestro del Gremio puede cambiar rangos.' };
    if (target.username === actor.username) return { ok: false, error: 'No puedes cambiar tu propio rango.' };
    const rank = newRank === 'officer' ? 'officer' : 'member';
    if (this.engine === 'sqlite') {
      this.sql.prepare('UPDATE accounts SET guild_rank = ? WHERE username = ?').run(rank, target.username);
    } else {
      this.mem.accounts[target.username].guildRank = rank;
      this.dirty = true;
    }
    return { ok: true, guild: this.getGuildSnapshot(actor.guildId) };
  }

  kickGuildMember(actorAccount, targetAccount) {
    const actor = this.getAccount(actorAccount);
    const target = this.getAccount(targetAccount);
    if (!actor || !target || !actor.guildId || actor.guildId !== target.guildId) {
      return { ok: false, error: 'Miembro no encontrado en tu gremio.' };
    }
    if (actor.guildRank !== 'leader' && !(actor.guildRank === 'officer' && target.guildRank === 'member')) {
      return { ok: false, error: 'No tienes rango suficiente para expulsar a este miembro.' };
    }
    if (target.guildRank === 'leader') return { ok: false, error: 'No se puede expulsar al Maestro del Gremio.' };
    if (this.engine === 'sqlite') {
      this.sql.prepare('UPDATE accounts SET guild_id = NULL, guild_rank = ? WHERE username = ?').run('member', target.username);
    } else {
      this.mem.accounts[target.username].guildId = null;
      this.mem.accounts[target.username].guildRank = 'member';
      this.dirty = true;
    }
    return { ok: true, guildId: actor.guildId, guild: this.getGuildSnapshot(actor.guildId) };
  }

  guildBankTransfer(accountKey, amountRaw, mode = 'deposit') {
    const acc = this.getAccount(accountKey);
    if (!acc || !acc.guildId || !acc.character) return { ok: false, error: 'Debes pertenecer a un gremio.' };
    const amount = Math.max(1, Math.min(5000000, Math.round(Number(amountRaw) || 0)));
    const g = this.getGuildSnapshot(acc.guildId);
    if (!g) return { ok: false, error: 'Gremio no encontrado.' };

    const actorName = acc.character.playerName || acc.username;
    let nextBank = g.bankZen;
    let nextCharZen = Math.max(0, Math.floor(Number(acc.character.zen) || 0));

    if (mode === 'deposit') {
      if (nextCharZen < amount) return { ok: false, error: 'No tienes suficiente Zen para depositar.' };
      nextCharZen -= amount;
      nextBank += amount;
    } else {
      if (acc.guildRank !== 'leader' && acc.guildRank !== 'officer') {
        return { ok: false, error: 'Solo el Maestro u Oficiales pueden retirar del Banco del Gremio.' };
      }
      if (nextBank < amount) return { ok: false, error: 'Fondos insuficientes en el Banco del Gremio.' };
      nextBank -= amount;
      nextCharZen += amount;
    }

    const logLine = mode === 'deposit'
      ? `+${amount.toLocaleString()} Zen depositados por ${actorName}`
      : `-${amount.toLocaleString()} Zen retirados por ${actorName}`;
    const nextLog = [...(g.log || []), logLine].slice(-25);
    acc.character.zen = nextCharZen;

    if (this.engine === 'sqlite') {
      this.sql.exec('BEGIN IMMEDIATE');
      try {
        this.sql.prepare('UPDATE guilds SET bank_zen = ?, log_json = ? WHERE id = ?').run(nextBank, JSON.stringify(nextLog), g.id);
        this.sql.prepare('UPDATE accounts SET character_json = ?, updated_at = ? WHERE username = ?').run(JSON.stringify(acc.character), Date.now(), acc.username);
        this.sql.exec('COMMIT');
      } catch {
        this.sql.exec('ROLLBACK');
        return { ok: false, error: 'Error al actualizar el Banco del Gremio.' };
      }
    } else {
      this.mem.guilds[g.id].bankZen = nextBank;
      this.mem.guilds[g.id].log = nextLog;
      this.setCharacterTrusted(acc.username, acc.character);
    }

    return { ok: true, guild: this.getGuildSnapshot(g.id), newZen: nextCharZen };
  }

  // ==================== ADMIN MODERATION & AUDIT LOGS ====================
  banAccount(actor, targetUsername, reason = 'Violación de reglas') {
    const key = this.cleanUsername(targetUsername);
    const acc = this.getAccount(key);
    if (!acc) return { ok: false, error: `Cuenta "${key}" no encontrada.` };
    const cleanReason = String(reason || 'Violación de reglas').slice(0, 120);
    if (this.engine === 'sqlite') {
      this.sql.prepare('UPDATE accounts SET banned_reason = ? WHERE username = ?').run(cleanReason, key);
    } else {
      this.mem.accounts[key].bannedReason = cleanReason;
      this.dirty = true;
    }
    this.logAdminAction(actor, 'ban', key, cleanReason);
    return { ok: true, username: key, reason: cleanReason };
  }

  unbanAccount(actor, targetUsername) {
    const key = this.cleanUsername(targetUsername);
    const acc = this.getAccount(key);
    if (!acc) return { ok: false, error: `Cuenta "${key}" no encontrada.` };
    if (this.engine === 'sqlite') {
      this.sql.prepare('UPDATE accounts SET banned_reason = NULL WHERE username = ?').run(key);
    } else {
      this.mem.accounts[key].bannedReason = null;
      this.dirty = true;
    }
    this.logAdminAction(actor, 'unban', key, '');
    return { ok: true, username: key };
  }

  logAdminAction(actor, action, target, detail = '') {
    const now = Date.now();
    if (this.engine === 'sqlite') {
      this.sql.prepare('INSERT INTO admin_logs (actor, action, target, detail, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(String(actor || 'system'), String(action), String(target || ''), String(detail || '').slice(0, 200), now);
    } else {
      this.mem.adminLogs.unshift({ actor, action, target, detail, createdAt: now });
      if (this.mem.adminLogs.length > 200) this.mem.adminLogs.pop();
      this.dirty = true;
    }
  }

  getDbStats() {
    if (this.engine === 'sqlite') {
      const accounts = this.sql.prepare('SELECT COUNT(*) AS c FROM accounts').get().c;
      const banned = this.sql.prepare('SELECT COUNT(*) AS c FROM accounts WHERE banned_reason IS NOT NULL').get().c;
      const guilds = this.sql.prepare('SELECT COUNT(*) AS c FROM guilds').get().c;
      const auctions = this.sql.prepare('SELECT COUNT(*) AS c FROM auctions').get().c;
      return { engine: 'sqlite-wal', accounts, banned, guilds, auctions };
    }
    return {
      engine: 'json-fallback',
      accounts: Object.keys(this.mem.accounts).length,
      banned: Object.values(this.mem.accounts).filter(a => a.bannedReason).length,
      guilds: Object.keys(this.mem.guilds).length,
      auctions: this.mem.auctions.length
    };
  }
}
