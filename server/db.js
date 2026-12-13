// Persistent Authoritative Realm Database (SQLite WAL via built-in node:sqlite + Async scrypt + Atomic Auctions + Guilds + Admin Logs)
// Automatically migrates existing realm_db.json accounts/auctions into SQLite on first launch.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import {
  JEWEL_INFO,
  createDefaultWardrobe,
  extractWardrobeFromItems,
  mergeWardrobe,
  generateAuctionListings,
  getItemDisplayName,
  getEquipmentVisuals
} from '../src/data/items.js';
import {
  MAX_ACCOUNT_SLOTS,
  MAX_STASH_SLOTS,
  MAX_INVENTORY_SLOTS,
  createDefaultStash,
  createAuthoritativeStarterCharacter,
  sanitizeCharacterSave
} from '../shared/rules.js';
import { isEnvAdmin, isReservedAccountName } from './security.js';
import { cleanPlayerText } from '../shared/escape.js';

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

function generateCharId() {
  return 'chr_' + crypto.randomBytes(4).toString('hex');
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

function collectWardrobeFromChars(chars = [], stashItems = []) {
  let w = createDefaultWardrobe();
  for (const c of chars) {
    if (!c || typeof c !== 'object') continue;
    const eqItems = Object.values(c.equipment || {}).filter(Boolean);
    const invItems = Array.isArray(c.inventory) ? c.inventory.filter(Boolean) : [];
    w = mergeWardrobe(w, extractWardrobeFromItems([...eqItems, ...invItems], c.classId || 'dk'));
  }
  if (Array.isArray(stashItems) && stashItems.length) {
    w = mergeWardrobe(w, extractWardrobeFromItems(stashItems, 'dk'));
  }
  return w;
}

function wardrobeCount(w) {
  if (!w) return 0;
  return (w.sets?.length || 0) + (w.weapons?.length || 0) + (w.offhands?.length || 0) + (w.wings?.length || 0);
}

function normalizeStash(raw, fallbackChars = null) {
  const base = createDefaultStash();
  if (!raw || typeof raw !== 'object') {
    if (Array.isArray(fallbackChars) && fallbackChars.length) {
      base.wardrobe = collectWardrobeFromChars(fallbackChars, []);
    }
    return base;
  }
  const j = raw.jewels && typeof raw.jewels === 'object' ? raw.jewels : {};
  const items = Array.isArray(raw.items) ? raw.items.filter(Boolean).slice(0, MAX_STASH_SLOTS) : [];
  let wardrobe = mergeWardrobe(createDefaultWardrobe(), raw.wardrobe);
  if (Array.isArray(fallbackChars) && fallbackChars.length && wardrobeCount(wardrobe) === 0) {
    wardrobe = mergeWardrobe(wardrobe, collectWardrobeFromChars(fallbackChars, items));
  }
  return {
    zen: Math.max(0, Math.floor(Number(raw.zen) || 0)),
    jewels: {
      bless: Math.max(0, Math.floor(Number(j.bless) || 0)),
      soul: Math.max(0, Math.floor(Number(j.soul) || 0)),
      chaos: Math.max(0, Math.floor(Number(j.chaos) || 0)),
      life: Math.max(0, Math.floor(Number(j.life) || 0)),
      harmony: Math.max(0, Math.floor(Number(j.harmony) || 0))
    },
    items,
    wardrobe
  };
}

function computeCharItemLevel(c) {
  if (!c || !c.equipment || typeof c.equipment !== 'object') return 1;
  let sum = 0;
  let count = 0;
  for (const itm of Object.values(c.equipment)) {
    if (!itm) continue;
    sum += Number(itm.iLvl) || 1;
    count++;
  }
  return count ? Math.round(sum / Math.max(4, count)) : 1;
}

function summarizeCharacter(c) {
  return {
    charId: c.charId,
    slot: Number.isInteger(c.slot) ? c.slot : 0,
    playerName: c.playerName || 'Héroe',
    heroTitle: c.heroTitle || '',
    classId: c.classId || 'dk',
    factionId: c.factionId || 'alliance',
    level: Math.max(1, Number(c.level) || 1),
    masterLevel: Math.max(0, Number(c.masterLevel) || 0),
    zoneId: c.zoneId || 'lorencia',
    iLvl: computeCharItemLevel(c),
    wingsTier: Number(c.equipment?.wings?.wingsTier) || 0,
    vis: getEquipmentVisuals(c.equipment, c.classId || 'dk', c.transmog),
    zen: Math.max(0, Math.floor(Number(c.zen) || 0)),
    updatedAt: Number(c.savedAt) || Date.now()
  };
}

function normalizeAccountCharacters(rawChars, legacyChar, activeCharId) {
  let list = Array.isArray(rawChars) ? rawChars.filter(c => c && typeof c === 'object') : [];
  if (!list.length && legacyChar && typeof legacyChar === 'object') {
    list = [{ ...legacyChar }];
  }
  const usedIds = new Set();
  const usedSlots = new Set();
  const normalized = [];
  for (let i = 0; i < list.length && normalized.length < MAX_ACCOUNT_SLOTS; i++) {
    const c = { ...list[i] };
    let cid = typeof c.charId === 'string' && c.charId.trim() ? c.charId.trim().slice(0, 32) : (i === 0 ? 'chr_1' : generateCharId());
    while (usedIds.has(cid)) cid = generateCharId();
    usedIds.add(cid);
    let slot = Number.isInteger(c.slot) && c.slot >= 0 && c.slot < MAX_ACCOUNT_SLOTS && !usedSlots.has(c.slot)
      ? c.slot
      : -1;
    if (slot < 0) {
      for (let s = 0; s < MAX_ACCOUNT_SLOTS; s++) {
        if (!usedSlots.has(s)) { slot = s; break; }
      }
    }
    usedSlots.add(slot);
    c.charId = cid;
    c.slot = slot;
    normalized.push(c);
  }
  normalized.sort((a, b) => a.slot - b.slot);
  let active = normalized.find(c => c.charId === activeCharId) || normalized[0] || null;
  // If legacyChar exists and is newer/populated for a single-slot pre-migration record, keep it authoritative
  if (active && legacyChar && typeof legacyChar === 'object' && (!rawChars || !rawChars.length)) {
    active = { ...legacyChar, charId: active.charId, slot: active.slot };
    normalized[0] = active;
  }
  return {
    characters: normalized,
    activeCharId: active ? active.charId : null,
    character: active
  };
}

export function formatAuctionLabel(listing) {
  if (!listing) return 'Objeto';
  if (listing.type === 'item' && listing.item) return getItemDisplayName(listing.item);
  const qty = Math.max(1, Number(listing.qty) || 1);
  const jName = listing.name || JEWEL_INFO[listing.jewel]?.name || listing.jewel || 'Joya';
  return qty > 1 ? `${qty}x ${jName}` : jName;
}

export class RealmDB {
  constructor({ dataDir = DEFAULT_DATA_DIR, dbFileName = 'realm.sqlite', legacyJsonName = 'realm_db.json', adminAccounts = [] } = {}) {
    this.dataDir = dataDir;
    // Fase 5: admin role comes ONLY from explicit config (ADMIN_ACCOUNTS env or adminAccounts option).
    // Stale is_admin flags written by the old 'admin,cousher' fallback are ignored (demoted).
    this.adminSet = new Set((Array.isArray(adminAccounts) ? adminAccounts : String(adminAccounts || '').split(','))
      .map(a => String(a || '').trim().toLowerCase()).filter(Boolean));
    fs.mkdirSync(this.dataDir, { recursive: true });
    this.sqlitePath = path.join(this.dataDir, dbFileName);
    this.legacyJsonPath = path.join(this.dataDir, legacyJsonName);
    this.engine = SQLiteMod?.DatabaseSync ? 'sqlite' : 'json';

    this._stmtCache = new Map();
    this._accountCache = new Map();
    this._accountCacheMax = 256;

    if (this.engine === 'sqlite') {
      const rawSql = new SQLiteMod.DatabaseSync(this.sqlitePath);
      const stmtCache = this._stmtCache;
      const accountCache = this._accountCache;
      const origPrepare = rawSql.prepare.bind(rawSql);
      rawSql.prepare = sqlText => {
        let st = stmtCache.get(sqlText);
        if (!st) {
          const compiled = origPrepare(sqlText);
          if (/\b(UPDATE|INSERT|DELETE)\b[\s\S]*\baccounts\b/i.test(sqlText)) {
            const origRun = compiled.run.bind(compiled);
            compiled.run = (...args) => {
              const res = origRun(...args);
              // Clear affected account cache entries immediately after any SQLite accounts mutation
              accountCache.clear();
              return res;
            };
          }
          st = compiled;
          stmtCache.set(sqlText, st);
        }
        return st;
      };
      this.sql = rawSql;
      this.initSqliteSchema();
      this.migrateFromLegacyJson();
      this.migrateLegacySingleCharacters();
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
        token_issued_at INTEGER NOT NULL DEFAULT 0,
        is_admin INTEGER NOT NULL DEFAULT 0,
        banned_reason TEXT,
        guild_id TEXT,
        guild_rank TEXT DEFAULT 'member',
        pending_zen INTEGER NOT NULL DEFAULT 0,
        sales_log_json TEXT NOT NULL DEFAULT '[]',
        character_json TEXT,
        characters_json TEXT NOT NULL DEFAULT '[]',
        active_char_id TEXT,
        stash_json TEXT NOT NULL DEFAULT '{}',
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

    // Idempotent schema upgrade for existing VPS SQLite databases
    const cols = new Set(this.sql.prepare('PRAGMA table_info(accounts)').all().map(c => c.name));
    if (!cols.has('characters_json')) {
      this.sql.exec("ALTER TABLE accounts ADD COLUMN characters_json TEXT NOT NULL DEFAULT '[]'");
    }
    if (!cols.has('active_char_id')) {
      this.sql.exec('ALTER TABLE accounts ADD COLUMN active_char_id TEXT');
    }
    if (!cols.has('stash_json')) {
      this.sql.exec("ALTER TABLE accounts ADD COLUMN stash_json TEXT NOT NULL DEFAULT '{}'");
    }
    if (!cols.has('token_issued_at')) {
      this.sql.exec('ALTER TABLE accounts ADD COLUMN token_issued_at INTEGER NOT NULL DEFAULT 0');
    }
  }

  migrateLegacySingleCharacters() {
    if (this.engine !== 'sqlite') return;
    const rows = this.sql.prepare(
      "SELECT username, character_json, characters_json, active_char_id, stash_json FROM accounts WHERE character_json IS NOT NULL AND (characters_json IS NULL OR characters_json = '[]' OR active_char_id IS NULL)"
    ).all();
    if (!rows.length) return;
    const upd = this.sql.prepare(
      'UPDATE accounts SET character_json = ?, characters_json = ?, active_char_id = ?, stash_json = ? WHERE username = ?'
    );
    this.sql.exec('BEGIN IMMEDIATE');
    try {
      for (const r of rows) {
        const legacy = safeJsonParse(r.character_json, null);
        const rawChars = safeJsonParse(r.characters_json, []);
        const norm = normalizeAccountCharacters(rawChars, legacy, r.active_char_id);
        const stash = normalizeStash(safeJsonParse(r.stash_json, null));
        upd.run(
          norm.character ? JSON.stringify(norm.character) : null,
          JSON.stringify(norm.characters),
          norm.activeCharId,
          JSON.stringify(stash),
          r.username
        );
      }
      this.sql.exec('COMMIT');
      console.log(`[RealmDB] Migrated ${rows.length} legacy single-character account(s) -> 7-slot multi-character + shared stash.`);
    } catch (err) {
      this.sql.exec('ROLLBACK');
      console.error('[RealmDB] Multi-character migration warning:', err.message);
    }
  }

  migrateFromLegacyJson() {
    const done = this.sql.prepare('SELECT v FROM meta WHERE k = ?').get('migrated_legacy_json');
    if (done || !fs.existsSync(this.legacyJsonPath)) return;
    try {
      const parsed = JSON.parse(fs.readFileSync(this.legacyJsonPath, 'utf8'));
      const insAcc = this.sql.prepare(`
        INSERT OR IGNORE INTO accounts
        (username, pass_hash, session_token, is_admin, pending_zen, sales_log_json, character_json, characters_json, active_char_id, stash_json, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const acc of Object.values(parsed.accounts || {})) {
        if (!acc || !acc.username || !acc.passHash) continue;
        const norm = normalizeAccountCharacters(acc.characters, acc.character, acc.activeCharId);
        const stash = normalizeStash(acc.stash);
        insAcc.run(
          acc.username,
          acc.passHash,
          acc.sessionToken || generateToken(),
          isEnvAdmin(acc.username, this.adminSet) ? 1 : 0,
          Number(acc.pendingZen) || 0,
          JSON.stringify(acc.salesLog || []),
          norm.character ? JSON.stringify(norm.character) : null,
          JSON.stringify(norm.characters),
          norm.activeCharId,
          JSON.stringify(stash),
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
    this._accountCache?.clear();
    this._stmtCache?.clear();
    if (this.sql) {
      try { this.sql.close(); } catch {}
    }
  }

  _cacheSetAccount(key, acc) {
    if (!key || !acc || !this._accountCache) return;
    if (this._accountCache.has(key)) this._accountCache.delete(key);
    else if (this._accountCache.size >= this._accountCacheMax) {
      const oldest = this._accountCache.keys().next().value;
      if (oldest !== undefined) this._accountCache.delete(oldest);
    }
    this._accountCache.set(key, structuredClone(acc));
  }

  cleanUsername(u) {
    return String(u || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 18);
  }

  rowToAccount(r) {
    if (!r) return null;
    const legacy = safeJsonParse(r.character_json, null);
    const rawChars = safeJsonParse(r.characters_json, []);
    const norm = normalizeAccountCharacters(rawChars, legacy, r.active_char_id);
    const stash = normalizeStash(safeJsonParse(r.stash_json, null), norm.characters);
    return {
      username: r.username,
      passHash: r.pass_hash,
      sessionToken: r.session_token,
      tokenIssuedAt: Number(r.token_issued_at) || Number(r.updated_at) || Number(r.created_at) || 0,
      isAdmin: isEnvAdmin(r.username, this.adminSet),
      bannedReason: r.banned_reason || null,
      guildId: r.guild_id || null,
      guildRank: r.guild_rank || 'member',
      pendingZen: r.pending_zen || 0,
      salesLog: safeJsonParse(r.sales_log_json, []),
      character: norm.character,
      characters: norm.characters,
      activeCharId: norm.activeCharId,
      stash,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    };
  }

  getAccount(usernameKey) {
    const key = this.cleanUsername(usernameKey);
    if (!key) return null;
    if (this.engine === 'sqlite') {
      const cached = this._accountCache?.get(key);
      if (cached) {
        const clone = structuredClone(cached);
        clone.isAdmin = isEnvAdmin(clone.username, this.adminSet);
        return clone;
      }
      const r = this.sql.prepare('SELECT * FROM accounts WHERE username = ?').get(key);
      const acc = this.rowToAccount(r);
      if (acc) this._cacheSetAccount(key, acc);
      return acc;
    }
    const a = this.mem.accounts[key];
    if (!a) return null;
    const norm = normalizeAccountCharacters(a.characters, a.character, a.activeCharId);
    return {
      ...a,
      isAdmin: isEnvAdmin(a.username, this.adminSet),
      character: norm.character,
      characters: norm.characters,
      activeCharId: norm.activeCharId,
      stash: normalizeStash(a.stash, norm.characters)
    };
  }

  getAccountWardrobe(usernameKey) {
    const acc = this.getAccount(usernameKey);
    if (!acc) return createDefaultWardrobe();
    return mergeWardrobe(acc.stash?.wardrobe, collectWardrobeFromChars(acc.characters || [], acc.stash?.items || []));
  }

  getWarbandMentorInfo(accountOrKey) {
    const acc = typeof accountOrKey === 'string' ? this.getAccount(accountOrKey) : accountOrKey;
    if (!acc || !Array.isArray(acc.characters)) return { count: 0, xpBonus: 0, freeMode: false };
    const count = acc.characters.filter(c => c && (Number(c.level) || 1) >= 60).length;
    return {
      count,
      xpBonus: Math.min(0.30, +(count * 0.10).toFixed(2)),
      freeMode: count > 0
    };
  }

  unlockAccountWardrobe(usernameKey, extraWardrobe) {
    const acc = this.getAccount(usernameKey);
    if (!acc || !extraWardrobe || typeof extraWardrobe !== 'object') return createDefaultWardrobe();
    const prevStash = normalizeStash(acc.stash, acc.characters);
    const nextWardrobe = mergeWardrobe(prevStash.wardrobe, extraWardrobe);
    const nextStash = { ...prevStash, wardrobe: nextWardrobe };
    const now = Date.now();
    if (this.engine === 'sqlite') {
      this.sql.prepare('UPDATE accounts SET stash_json = ?, updated_at = ? WHERE username = ?')
        .run(JSON.stringify(nextStash), now, acc.username);
    } else if (this.mem.accounts[acc.username]) {
      this.mem.accounts[acc.username].stash = nextStash;
      this.mem.accounts[acc.username].updatedAt = now;
      this.dirty = true;
    }
    return this.getAccountWardrobe(acc.username);
  }

  /**
   * Merges a mutated active character into the account's characters[] array so
   * `character_json`, `characters_json`, and `active_char_id` never drift apart.
   */
  buildActiveCharWrite(acc, nextChar) {
    if (!nextChar || typeof nextChar !== 'object') {
      return { character: null, characters: acc?.characters || [], activeCharId: acc?.activeCharId || null };
    }
    const baseChars = Array.isArray(acc?.characters) ? acc.characters.map(c => ({ ...c })) : [];
    const targetId = nextChar.charId || acc?.activeCharId || acc?.character?.charId || 'chr_1';
    const existingIdx = baseChars.findIndex(c => c && c.charId === targetId);
    let slot = Number.isInteger(nextChar.slot) ? nextChar.slot : (existingIdx >= 0 ? baseChars[existingIdx].slot : (acc?.character?.slot ?? 0));
    if (!Number.isInteger(slot) || slot < 0 || slot >= MAX_ACCOUNT_SLOTS) slot = 0;
    const merged = { ...nextChar, charId: targetId, slot };
    if (existingIdx >= 0) {
      baseChars[existingIdx] = merged;
    } else if (baseChars.length < MAX_ACCOUNT_SLOTS) {
      baseChars.push(merged);
    }
    baseChars.sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0));
    return {
      character: merged,
      characters: baseChars,
      activeCharId: merged.charId
    };
  }

  getCharacterSummaries(accountOrKey) {
    const acc = typeof accountOrKey === 'string' ? this.getAccount(accountOrKey) : accountOrKey;
    if (!acc || !Array.isArray(acc.characters)) return [];
    return [...acc.characters].sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0)).map(summarizeCharacter);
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
    if (String(password || '').length < 6) return { ok: false, error: 'La contraseña debe tener al menos 6 caracteres.' };
    if (isReservedAccountName(key, this.adminSet)) {
      return { ok: false, error: 'Ese nombre de cuenta está reservado por la administración del reino.' };
    }
    if (this.getAccount(key)) return { ok: false, error: 'Ese nombre de cuenta ya existe. Usa Iniciar Sesión.' };
    // Two sign-ups for the same name can overlap while scrypt runs: reserve the name first.
    this.pendingRegistrations = this.pendingRegistrations || new Set();
    if (this.pendingRegistrations.has(key)) return { ok: false, error: 'Ese nombre de cuenta ya existe. Usa Iniciar Sesión.' };
    this.pendingRegistrations.add(key);
    try {
      return await this.registerReserved(key, password, characterInit);
    } finally {
      this.pendingRegistrations.delete(key);
    }
  }

  async registerReserved(key, password, characterInit) {
    const passHash = await hashPassword(password);
    if (this.getAccount(key)) return { ok: false, error: 'Ese nombre de cuenta ya existe. Usa Iniciar Sesión.' };
    const token = generateToken();
    const now = Date.now();
    const rawSafe = characterInit ? sanitizeCharacterSave(null, characterInit) : null;
    const safeChar = rawSafe ? { ...rawSafe, charId: 'chr_1', slot: 0 } : null;
    const chars = safeChar ? [safeChar] : [];
    const activeCharId = safeChar ? safeChar.charId : null;
    const stash = createDefaultStash();
    stash.wardrobe = collectWardrobeFromChars(chars, []);
    // Admin rights come solely from ADMIN_ACCOUNTS / adminSet at runtime, never stored at sign-up.
    const isAdmin = 0;

    if (this.engine === 'sqlite') {
      try {
      this.sql.prepare(`
        INSERT INTO accounts
        (username, pass_hash, session_token, token_issued_at, is_admin, pending_zen, sales_log_json, character_json, characters_json, active_char_id, stash_json, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 0, '[]', ?, ?, ?, ?, ?, ?)
      `).run(
        key,
        passHash,
        token,
        now,
        isAdmin,
        safeChar ? JSON.stringify(safeChar) : null,
        JSON.stringify(chars),
        activeCharId,
        JSON.stringify(stash),
        now,
        now
      );
      } catch (err) {
        if (String(err?.message || '').includes('UNIQUE')) {
          return { ok: false, error: 'Ese nombre de cuenta ya existe. Usa Iniciar Sesión.' };
        }
        throw err;
      }
    } else {
      this.mem.accounts[key] = {
        username: key, passHash, sessionToken: token, tokenIssuedAt: now, isAdmin: !!isAdmin,
        bannedReason: null, guildId: null, guildRank: 'member',
        pendingZen: 0, salesLog: [],
        character: safeChar,
        characters: chars,
        activeCharId,
        stash,
        createdAt: now, updatedAt: now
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
    // A password login issues a fresh session token with a 30-day TTL, so old or leaked tokens stop working.
    const token = generateToken();
    const issuedAt = Date.now();
    if (this.engine === 'sqlite') {
      this.sql.prepare('UPDATE accounts SET session_token = ?, token_issued_at = ? WHERE username = ?').run(token, issuedAt, acc.username);
    } else if (this.mem.accounts[acc.username]) {
      this.mem.accounts[acc.username].sessionToken = token;
      this.mem.accounts[acc.username].tokenIssuedAt = issuedAt;
      this.dirty = true;
    }
    return { ok: true, account: { ...acc, sessionToken: token, tokenIssuedAt: issuedAt } };
  }

  loginWithToken(token, nowMs = Date.now()) {
    const SESSION_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
    const t = String(token || '').trim();
    if (t.length < 16) return { ok: false, error: 'Sesión expirada. Inicia sesión nuevamente.' };
    if (this.engine === 'sqlite') {
      const r = this.sql.prepare('SELECT * FROM accounts WHERE session_token = ?').get(t);
      if (!r || !timingSafeStrEqual(t, r.session_token)) {
        return { ok: false, error: 'Sesión expirada. Inicia sesión nuevamente.' };
      }
      const acc = this.rowToAccount(r);
      if (acc.tokenIssuedAt > 0 && (nowMs - acc.tokenIssuedAt) > SESSION_TOKEN_TTL_MS) {
        return { ok: false, error: 'Tu sesión caducó tras 30 días de inactividad. Inicia sesión nuevamente.', tokenInvalid: true };
      }
      if (acc.bannedReason) return { ok: false, error: `Cuenta suspendida: ${acc.bannedReason}`, tokenInvalid: true };
      return { ok: true, account: acc };
    }
    for (const rawAcc of Object.values(this.mem.accounts)) {
      if (rawAcc && rawAcc.sessionToken && timingSafeStrEqual(t, rawAcc.sessionToken)) {
        const acc = this.getAccount(rawAcc.username);
        const issued = Number(rawAcc.tokenIssuedAt) || Number(rawAcc.updatedAt) || Number(rawAcc.createdAt) || 0;
        if (issued > 0 && (nowMs - issued) > SESSION_TOKEN_TTL_MS) {
          return { ok: false, error: 'Tu sesión caducó tras 30 días de inactividad. Inicia sesión nuevamente.', tokenInvalid: true };
        }
        if (acc.bannedReason) return { ok: false, error: `Cuenta suspendida: ${acc.bannedReason}`, tokenInvalid: true };
        return { ok: true, account: acc };
      }
    }
    return { ok: false, error: 'Sesión expirada. Inicia sesión nuevamente.' };
  }

  saveCharacter(usernameKey, charData, budget = null) {
    const acc = this.getAccount(usernameKey);
    if (!acc || !charData || typeof charData !== 'object') return { ok: false, character: null };
    const sanitized = sanitizeCharacterSave(acc.character, charData, budget);
    const write = this.buildActiveCharWrite(acc, sanitized);
    const now = Date.now();
    if (this.engine === 'sqlite') {
      this.sql.prepare('UPDATE accounts SET character_json = ?, characters_json = ?, active_char_id = ?, updated_at = ? WHERE username = ?')
        .run(JSON.stringify(write.character), JSON.stringify(write.characters), write.activeCharId, now, acc.username);
    } else {
      this.mem.accounts[acc.username].character = write.character;
      this.mem.accounts[acc.username].characters = write.characters;
      this.mem.accounts[acc.username].activeCharId = write.activeCharId;
      this.mem.accounts[acc.username].updatedAt = now;
      this.dirty = true;
    }
    return { ok: true, character: write.character };
  }

  // Internal trusted server mutation (for authoritative AH, Trade, Guild Bank, Combat & Economy)
  setCharacterTrusted(usernameKey, charData) {
    const acc = this.getAccount(usernameKey);
    if (!acc || !charData) return false;
    const write = this.buildActiveCharWrite(acc, charData);
    const prevStash = normalizeStash(acc.stash, write.characters);
    const eqItems = Object.values(write.character?.equipment || {}).filter(Boolean);
    const invItems = Array.isArray(write.character?.inventory) ? write.character.inventory.filter(Boolean) : [];
    const nextWardrobe = mergeWardrobe(
      prevStash.wardrobe,
      extractWardrobeFromItems([...eqItems, ...invItems], write.character?.classId || 'dk')
    );
    const wardrobeChanged = wardrobeCount(nextWardrobe) !== wardrobeCount(prevStash.wardrobe);
    const nextStash = wardrobeChanged ? { ...prevStash, wardrobe: nextWardrobe } : prevStash;
    const now = Date.now();
    if (this.engine === 'sqlite') {
      if (wardrobeChanged) {
        this.sql.prepare('UPDATE accounts SET character_json = ?, characters_json = ?, active_char_id = ?, stash_json = ?, updated_at = ? WHERE username = ?')
          .run(JSON.stringify(write.character), JSON.stringify(write.characters), write.activeCharId, JSON.stringify(nextStash), now, acc.username);
      } else {
        this.sql.prepare('UPDATE accounts SET character_json = ?, characters_json = ?, active_char_id = ?, updated_at = ? WHERE username = ?')
          .run(JSON.stringify(write.character), JSON.stringify(write.characters), write.activeCharId, now, acc.username);
      }
      return true;
    }
    if (!this.mem.accounts[acc.username]) return false;
    this.mem.accounts[acc.username].character = write.character;
    this.mem.accounts[acc.username].characters = write.characters;
    this.mem.accounts[acc.username].activeCharId = write.activeCharId;
    if (wardrobeChanged) this.mem.accounts[acc.username].stash = nextStash;
    this.mem.accounts[acc.username].updatedAt = now;
    this.dirty = true;
    return true;
  }

  // ==================== MULTI-CHARACTER SLOTS (UP TO 7 PER ACCOUNT) ====================
  createAccountCharacter(usernameKey, { playerName, classId, factionId }) {
    const acc = this.getAccount(usernameKey);
    if (!acc) return { ok: false, error: 'Cuenta no encontrada.' };
    const chars = Array.isArray(acc.characters) ? [...acc.characters] : [];
    if (chars.length >= MAX_ACCOUNT_SLOTS) {
      return { ok: false, error: `Límite alcanzado: cada cuenta puede tener hasta ${MAX_ACCOUNT_SLOTS} personajes.` };
    }
    const cleanName = String(playerName || '').trim().replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑ _-]/g, '').slice(0, 18);
    if (cleanName.length < 2) {
      return { ok: false, error: 'El nombre del héroe debe tener al menos 2 caracteres.' };
    }
    const normalizedStaffCheck = cleanName.toLowerCase().replace(/[\s_-]+/g, '');
    if (!acc.isAdmin && (isReservedAccountName(cleanName, this.adminSet) || isReservedAccountName(normalizedStaffCheck, this.adminSet))) {
      return { ok: false, error: 'Ese nombre de héroe está reservado por la administración del reino.' };
    }
    if (chars.some(c => String(c.playerName || '').trim().toLowerCase() === cleanName.toLowerCase())) {
      return { ok: false, error: `Ya tienes un personaje llamado "${cleanName}" en esta cuenta.` };
    }

    const usedSlots = new Set(chars.map(c => c.slot));
    let freeSlot = 0;
    while (usedSlots.has(freeSlot) && freeSlot < MAX_ACCOUNT_SLOTS) freeSlot++;
    const usedIds = new Set(chars.map(c => c.charId));
    let charId = generateCharId();
    while (usedIds.has(charId)) charId = generateCharId();

    const starter = createAuthoritativeStarterCharacter({
      playerName: cleanName,
      classId,
      factionId
    });
    const mentorInfo = this.getWarbandMentorInfo(acc);
    if (mentorInfo.freeMode) {
      starter.tutorial = { step: 5, done: true };
    }
    const newChar = { ...starter, charId, slot: freeSlot };
    chars.push(newChar);
    chars.sort((a, b) => a.slot - b.slot);
    const nextStash = normalizeStash(acc.stash, chars);
    nextStash.wardrobe = mergeWardrobe(nextStash.wardrobe, collectWardrobeFromChars([newChar], []));
    const now = Date.now();

    if (this.engine === 'sqlite') {
      this.sql.prepare(
        'UPDATE accounts SET character_json = ?, characters_json = ?, active_char_id = ?, stash_json = ?, updated_at = ? WHERE username = ?'
      ).run(JSON.stringify(newChar), JSON.stringify(chars), charId, JSON.stringify(nextStash), now, acc.username);
    } else {
      this.mem.accounts[acc.username].character = newChar;
      this.mem.accounts[acc.username].characters = chars;
      this.mem.accounts[acc.username].activeCharId = charId;
      this.mem.accounts[acc.username].stash = nextStash;
      this.mem.accounts[acc.username].updatedAt = now;
      this.dirty = true;
    }

    const refreshed = this.getAccount(acc.username);
    return {
      ok: true,
      account: refreshed,
      character: refreshed.character,
      characters: this.getCharacterSummaries(refreshed)
    };
  }

  selectCharacter(usernameKey, charId) {
    const acc = this.getAccount(usernameKey);
    if (!acc) return { ok: false, error: 'Cuenta no encontrada.' };
    const target = (acc.characters || []).find(c => c && c.charId === charId);
    if (!target) return { ok: false, error: 'Personaje no encontrado en tu cuenta.' };
    const now = Date.now();
    if (this.engine === 'sqlite') {
      this.sql.prepare(
        'UPDATE accounts SET character_json = ?, active_char_id = ?, updated_at = ? WHERE username = ?'
      ).run(JSON.stringify(target), target.charId, now, acc.username);
    } else {
      this.mem.accounts[acc.username].character = target;
      this.mem.accounts[acc.username].activeCharId = target.charId;
      this.mem.accounts[acc.username].updatedAt = now;
      this.dirty = true;
    }
    const refreshed = this.getAccount(acc.username);
    return {
      ok: true,
      account: refreshed,
      character: refreshed.character,
      characters: this.getCharacterSummaries(refreshed)
    };
  }

  deleteAccountCharacter(usernameKey, charId) {
    const acc = this.getAccount(usernameKey);
    if (!acc) return { ok: false, error: 'Cuenta no encontrada.' };
    const chars = Array.isArray(acc.characters) ? [...acc.characters] : [];
    const idx = chars.findIndex(c => c && c.charId === charId);
    if (idx < 0) return { ok: false, error: 'Personaje no encontrado en tu cuenta.' };
    const [removed] = chars.splice(idx, 1);
    const nextActive = acc.activeCharId === charId ? (chars[0] || null) : (chars.find(c => c.charId === acc.activeCharId) || chars[0] || null);
    const now = Date.now();

    if (this.engine === 'sqlite') {
      this.sql.prepare(
        'UPDATE accounts SET character_json = ?, characters_json = ?, active_char_id = ?, updated_at = ? WHERE username = ?'
      ).run(nextActive ? JSON.stringify(nextActive) : null, JSON.stringify(chars), nextActive ? nextActive.charId : null, now, acc.username);
    } else {
      this.mem.accounts[acc.username].character = nextActive;
      this.mem.accounts[acc.username].characters = chars;
      this.mem.accounts[acc.username].activeCharId = nextActive ? nextActive.charId : null;
      this.mem.accounts[acc.username].updatedAt = now;
      this.dirty = true;
    }

    const refreshed = this.getAccount(acc.username);
    return {
      ok: true,
      removedName: removed.playerName || 'Héroe',
      account: refreshed,
      characters: this.getCharacterSummaries(refreshed)
    };
  }

  // ==================== ATOMIC SHARED ACCOUNT STASH (WARBAND / BAÚL COMPARTIDO) ====================
  stashTransact(usernameKey, { action, itemUid = '', jewelKey = '', qty = 1, amount = 0 }) {
    const key = this.cleanUsername(usernameKey);
    if (!key) return { ok: false, error: 'Inicia sesión con una cuenta registrada para usar el Baúl Compartido.' };

    const applyMutation = acc => {
      if (!acc || !acc.character) {
        return { ok: false, error: 'No tienes un personaje activo.' };
      }
      const char = {
        ...acc.character,
        inventory: Array.isArray(acc.character.inventory) ? [...acc.character.inventory] : [],
        jewels: { bless: 0, soul: 0, chaos: 0, life: 0, harmony: 0, ...(acc.character.jewels || {}) }
      };
      const stash = normalizeStash(acc.stash);
      stash.items = [...stash.items];
      stash.jewels = { ...stash.jewels };
      let msg = '';

      if (action === 'deposit_item') {
        const idx = char.inventory.findIndex(it => it && it.uid === itemUid);
        if (idx < 0) return { ok: false, error: 'El objeto no existe en tu mochila.' };
        const itm = char.inventory[idx];
        if (!itm.isBox && itm.slot !== 'box' && (itm.bind === 'BoP' || itm.bound)) {
          return { ok: false, error: 'Los objetos Ligados al Recoger (BoP) no pueden guardarse en el Baúl Compartido.' };
        }
        if (stash.items.length >= MAX_STASH_SLOTS) {
          return { ok: false, error: `El Baúl Compartido está lleno (${MAX_STASH_SLOTS}/${MAX_STASH_SLOTS}).` };
        }
        char.inventory.splice(idx, 1);
        stash.items.push(itm);
        msg = `Guardaste [${getItemDisplayName(itm)}] en el Baúl Compartido.`;
      } else if (action === 'withdraw_item') {
        const idx = stash.items.findIndex(it => it && it.uid === itemUid);
        if (idx < 0) return { ok: false, error: 'El objeto ya no está en el Baúl Compartido.' };
        if (char.inventory.length >= MAX_INVENTORY_SLOTS) {
          return { ok: false, error: `Tu mochila está llena (${MAX_INVENTORY_SLOTS}/${MAX_INVENTORY_SLOTS}). Libera espacio para retirar.` };
        }
        const [itm] = stash.items.splice(idx, 1);
        char.inventory.push(itm);
        msg = `Retiraste [${getItemDisplayName(itm)}] del Baúl Compartido.`;
      } else if (action === 'deposit_zen') {
        const amt = Math.max(0, Math.floor(Number(amount) || 0));
        if (amt < 1) return { ok: false, error: 'Ingresa una cantidad válida de Zen.' };
        const have = Math.max(0, Math.floor(Number(char.zen) || 0));
        if (have < amt) return { ok: false, error: `No tienes suficiente Zen (${have.toLocaleString()} disponibles).` };
        char.zen = have - amt;
        stash.zen += amt;
        msg = `Depositaste ${amt.toLocaleString()} Zen en el Baúl Compartido.`;
      } else if (action === 'withdraw_zen') {
        const amt = Math.max(0, Math.floor(Number(amount) || 0));
        if (amt < 1) return { ok: false, error: 'Ingresa una cantidad válida de Zen.' };
        if (stash.zen < amt) return { ok: false, error: `Zen insuficiente en el Baúl Compartido (${stash.zen.toLocaleString()} disponibles).` };
        stash.zen -= amt;
        char.zen = Math.max(0, Math.floor(Number(char.zen) || 0)) + amt;
        msg = `Retiraste ${amt.toLocaleString()} Zen del Baúl Compartido.`;
      } else if (action === 'deposit_jewel') {
        const jInfo = JEWEL_INFO[jewelKey];
        if (!jInfo) return { ok: false, error: 'Joya inválida.' };
        const q = Math.max(1, Math.min(999, Math.floor(Number(qty) || 1)));
        const have = Math.max(0, Math.floor(Number(char.jewels[jewelKey]) || 0));
        if (have < q) return { ok: false, error: `No tienes suficientes ${jInfo.name} (${have}/${q}).` };
        char.jewels[jewelKey] = have - q;
        stash.jewels[jewelKey] = (stash.jewels[jewelKey] || 0) + q;
        msg = `Depositaste ${q}x ${jInfo.name} en el Baúl Compartido.`;
      } else if (action === 'withdraw_jewel') {
        const jInfo = JEWEL_INFO[jewelKey];
        if (!jInfo) return { ok: false, error: 'Joya inválida.' };
        const q = Math.max(1, Math.min(999, Math.floor(Number(qty) || 1)));
        const have = Math.max(0, Math.floor(Number(stash.jewels[jewelKey]) || 0));
        if (have < q) return { ok: false, error: `No hay suficientes ${jInfo.name} en el Baúl (${have}/${q}).` };
        stash.jewels[jewelKey] = have - q;
        char.jewels[jewelKey] = (char.jewels[jewelKey] || 0) + q;
        msg = `Retiraste ${q}x ${jInfo.name} del Baúl Compartido.`;
      } else {
        return { ok: false, error: 'Acción de baúl inválida.' };
      }

      const write = this.buildActiveCharWrite(acc, char);
      return { ok: true, msg, write, stash };
    };

    const now = Date.now();
    if (this.engine === 'sqlite') {
      this.sql.exec('BEGIN IMMEDIATE');
      try {
        const row = this.sql.prepare('SELECT * FROM accounts WHERE username = ?').get(key);
        const acc = this.rowToAccount(row);
        const res = applyMutation(acc);
        if (!res.ok) {
          this.sql.exec('ROLLBACK');
          return res;
        }
        this.sql.prepare(
          'UPDATE accounts SET character_json = ?, characters_json = ?, active_char_id = ?, stash_json = ?, updated_at = ? WHERE username = ?'
        ).run(
          JSON.stringify(res.write.character),
          JSON.stringify(res.write.characters),
          res.write.activeCharId,
          JSON.stringify(res.stash),
          now,
          acc.username
        );
        this.sql.exec('COMMIT');
        return { ok: true, msg: res.msg, character: res.write.character, stash: res.stash };
      } catch {
        this.sql.exec('ROLLBACK');
        return { ok: false, error: 'Error al operar con el Baúl Compartido.' };
      }
    }

    const acc = this.getAccount(key);
    const res = applyMutation(acc);
    if (!res.ok) return res;
    this.mem.accounts[acc.username].character = res.write.character;
    this.mem.accounts[acc.username].characters = res.write.characters;
    this.mem.accounts[acc.username].activeCharId = res.write.activeCharId;
    this.mem.accounts[acc.username].stash = res.stash;
    this.mem.accounts[acc.username].updatedAt = now;
    this.dirty = true;
    return { ok: true, msg: res.msg, character: res.write.character, stash: res.stash };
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
      rows = this.sql.prepare(
        'SELECT username, character_json, characters_json, guild_id FROM accounts WHERE (character_json IS NOT NULL OR characters_json != ?) AND banned_reason IS NULL'
      ).all('[]');
    } else {
      rows = Object.values(this.mem.accounts)
        .filter(a => a && (a.character || a.characters?.length) && !a.bannedReason)
        .map(a => ({
          username: a.username,
          character_json: a.character ? JSON.stringify(a.character) : null,
          characters_json: JSON.stringify(a.characters || []),
          guild_id: a.guildId
        }));
    }
    return rows
      .map(r => {
        const list = safeJsonParse(r.characters_json, []);
        const fallback = safeJsonParse(r.character_json, null);
        const candidates = Array.isArray(list) && list.length ? list : (fallback ? [fallback] : []);
        if (!candidates.length) return null;
        // Pick each account's strongest hero so one account cannot fill multiple leaderboard slots
        const best = [...candidates].sort((a, b) =>
          ((b.level || 1) + (b.masterLevel || 0) * 2) - ((a.level || 1) + (a.masterLevel || 0) * 2) ||
          (b.pvpKills || 0) - (a.pvpKills || 0)
        )[0];
        if (!best) return null;
        return {
          name: best.playerName || best.name || r.username,
          classId: best.classId || 'dk',
          factionId: best.factionId || 'alliance',
          level: best.level || 1,
          masterLevel: best.masterLevel || 0,
          pvpKills: best.pvpKills || 0,
          zen: best.zen || 0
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
      const write = this.buildActiveCharWrite(acc, acc.character);
      this.sql.exec('BEGIN IMMEDIATE');
      try {
        this.sql.prepare('UPDATE accounts SET character_json = ?, characters_json = ?, active_char_id = ?, updated_at = ? WHERE username = ?')
          .run(JSON.stringify(write.character), JSON.stringify(write.characters), write.activeCharId, now, acc.username);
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
      const write = this.buildActiveCharWrite(acc, acc.character);
      this.sql.exec('BEGIN IMMEDIATE');
      try {
        const del = this.sql.prepare('DELETE FROM auctions WHERE id = ? AND seller_account = ?').run(listingId, cleanKey);
        if (!del.changes) {
          this.sql.exec('ROLLBACK');
          return { ok: false, error: 'La subasta ya fue vendida o cancelada.' };
        }
        this.sql.prepare('UPDATE accounts SET character_json = ?, characters_json = ?, active_char_id = ?, updated_at = ? WHERE username = ?')
          .run(JSON.stringify(write.character), JSON.stringify(write.characters), write.activeCharId, now, acc.username);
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
  buyAuctionAuthoritative({ listingId, buyerAccountKey, buyerName = '', guestZen: _guestZen = null }) {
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
        const write = this.buildActiveCharWrite(buyer, buyer.character);
        this.sql.exec('BEGIN IMMEDIATE');
        try {
          const del = this.sql.prepare('DELETE FROM auctions WHERE id = ?').run(listingId);
          if (!del.changes) {
            this.sql.exec('ROLLBACK');
            return { ok: false, error: 'Subasta ya comprada por otro jugador.' };
          }
          this.sql.prepare('UPDATE accounts SET character_json = ?, characters_json = ?, active_char_id = ?, updated_at = ? WHERE username = ?')
            .run(JSON.stringify(write.character), JSON.stringify(write.characters), write.activeCharId, soldAt, buyer.username);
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
      const writeA = this.buildActiveCharWrite(accA, cA);
      const writeB = this.buildActiveCharWrite(accB, cB);
      this.sql.exec('BEGIN IMMEDIATE');
      try {
        this.sql.prepare('UPDATE accounts SET character_json = ?, characters_json = ?, active_char_id = ?, updated_at = ? WHERE username = ?')
          .run(JSON.stringify(writeA.character), JSON.stringify(writeA.characters), writeA.activeCharId, now, accA.username);
        this.sql.prepare('UPDATE accounts SET character_json = ?, characters_json = ?, active_char_id = ?, updated_at = ? WHERE username = ?')
          .run(JSON.stringify(writeB.character), JSON.stringify(writeB.characters), writeB.activeCharId, now, accB.username);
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
    const cleanName = cleanPlayerText(String(name || ''), 26);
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
      const write = acc.character ? this.buildActiveCharWrite(acc, acc.character) : null;
      this.sql.exec('BEGIN IMMEDIATE');
      try {
        this.sql.prepare('INSERT INTO guilds (id, name, tag, leader_account, bank_zen, notice, log_json, created_at) VALUES (?, ?, ?, ?, 0, ?, ?, ?)')
          .run(id, cleanName, cleanTag, acc.username, '¡Bienvenidos al Gremio!', JSON.stringify(initLog), now);
        if (write) {
          this.sql.prepare('UPDATE accounts SET guild_id = ?, guild_rank = ?, character_json = ?, characters_json = ?, active_char_id = ?, updated_at = ? WHERE username = ?')
            .run(id, 'leader', JSON.stringify(write.character), JSON.stringify(write.characters), write.activeCharId, now, acc.username);
        } else {
          this.sql.prepare('UPDATE accounts SET guild_id = ?, guild_rank = ?, updated_at = ? WHERE username = ?')
            .run(id, 'leader', now, acc.username);
        }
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
      const write = this.buildActiveCharWrite(acc, acc.character);
      this.sql.exec('BEGIN IMMEDIATE');
      try {
        this.sql.prepare('UPDATE guilds SET bank_zen = ?, log_json = ? WHERE id = ?').run(nextBank, JSON.stringify(nextLog), g.id);
        this.sql.prepare('UPDATE accounts SET character_json = ?, characters_json = ?, active_char_id = ?, updated_at = ? WHERE username = ?')
          .run(JSON.stringify(write.character), JSON.stringify(write.characters), write.activeCharId, Date.now(), acc.username);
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
