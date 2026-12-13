// Server Security Utilities: Auth Brute-Force Limiter, Per-Socket WS Rate Limiter, Whitelisted Static Paths & Admin Roles
import path from 'node:path';
import fs from 'node:fs';

// 1. Admin Account Set (STRICT: NO default admin accounts when ADMIN_ACCOUNTS is unset!)
// Evaluated dynamically from process.env.ADMIN_ACCOUNTS (cached by raw value) so runtime/test overrides take effect immediately.
export function parseAdminAccounts(raw) {
  return new Set(
    String(raw || '')
      .split(',')
      .map(s => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

let cachedAdminsRaw = null;
let cachedAdmins = new Set();

export const RESERVED_ACCOUNT_NAMES = new Set([
  'admin', 'administrador', 'administrator', 'gm', 'gamemaster',
  'mod', 'moderator', 'moderador', 'system', 'sistema', 'root',
  'server', 'servidor', 'support', 'soporte', 'staff', 'webzen', 'blizzard'
]);

export function isEnvAdmin(username, extraSet = null) {
  if (!username) return false;
  const key = String(username).trim().toLowerCase();
  if (extraSet && extraSet.has(key)) return true;
  const raw = String(process.env.ADMIN_ACCOUNTS || '');
  if (raw !== cachedAdminsRaw) {
    cachedAdminsRaw = raw;
    cachedAdmins = parseAdminAccounts(raw);
  }
  return cachedAdmins.has(key);
}

export function isReservedAccountName(username, extraSet = null) {
  if (!username) return false;
  const key = String(username).trim().toLowerCase();
  if (isEnvAdmin(key, extraSet)) return false;
  return RESERVED_ACCOUNT_NAMES.has(key);
}

export const SECURITY_HEADERS = Object.freeze({
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self' ws: wss: blob: data:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'same-origin'
});

// 2. IP-Based Auth Rate Limiter (prevents password brute-force; trusts LAST X-Forwarded-For hop only from loopback reverse proxy)
export class AuthRateLimiter {
  constructor({ maxAttempts = 8, windowMs = 10 * 60 * 1000, lockMs = 10 * 60 * 1000 } = {}) {
    this.maxAttempts = maxAttempts;
    this.windowMs = windowMs;
    this.lockMs = lockMs;
    this.records = new Map(); // ip -> { count, firstAt, lockedUntil }
  }

  getClientIp(req) {
    const remote = String(req?.socket?.remoteAddress || 'unknown').slice(0, 64);
    const isLoopbackProxy = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1' || process.env.TRUST_PROXY === '1';
    const fwd = req?.headers?.['x-forwarded-for'];
    if (isLoopbackProxy && typeof fwd === 'string' && fwd.trim()) {
      const hops = fwd.split(',').map(s => s.trim()).filter(Boolean);
      if (hops.length > 0) {
        return hops[hops.length - 1].slice(0, 64);
      }
    }
    return remote;
  }

  check(ip) {
    const now = Date.now();
    const rec = this.records.get(ip);
    if (!rec) return { allowed: true };
    if (rec.lockedUntil && now < rec.lockedUntil) {
      const remainSec = Math.ceil((rec.lockedUntil - now) / 1000);
      return { allowed: false, remainSec };
    }
    if (now - rec.firstAt > this.windowMs) {
      this.records.delete(ip);
      return { allowed: true };
    }
    return { allowed: true };
  }

  recordFailure(ip) {
    const now = Date.now();
    let rec = this.records.get(ip);
    if (!rec || now - rec.firstAt > this.windowMs) {
      rec = { count: 1, firstAt: now, lockedUntil: 0 };
      this.records.set(ip, rec);
    } else {
      rec.count++;
    }
    if (rec.count >= this.maxAttempts) {
      rec.lockedUntil = now + this.lockMs;
    }
    // Prune map if huge
    if (this.records.size > 5000) {
      for (const [k, v] of this.records) {
        if (now - v.firstAt > this.windowMs && (!v.lockedUntil || now >= v.lockedUntil)) {
          this.records.delete(k);
        }
      }
    }
  }

  clear(ip) {
    this.records.delete(ip);
  }
}

// 3. Per-Socket Sliding Window WebSocket Rate Limiter
export class WsRateLimiter {
  constructor({ maxPerSecond = 55, burst = 90 } = {}) {
    this.maxPerSecond = maxPerSecond;
    this.burst = burst;
    this.tokens = burst;
    this.lastRefill = Date.now();
    this.violations = 0;
  }

  consume() {
    const now = Date.now();
    const elapsedSec = (now - this.lastRefill) / 1000;
    if (elapsedSec > 0) {
      this.tokens = Math.min(this.burst, this.tokens + elapsedSec * this.maxPerSecond);
      this.lastRefill = now;
    }
    if (this.tokens >= 1) {
      this.tokens -= 1;
      return true;
    }
    this.violations++;
    return false;
  }
}

// 4. Strict Static File Whitelist (NEVER serves .git/, server/, scripts/, deploy/, tests/, node_modules/, Dockerfile, package.json!)
const ALLOWED_ROOT_FILES = new Set([
  '/index.html',
  '/sw.js',
  '/app.bundle.js',
  '/styles.bundle.css'
]);

const ALLOWED_PREFIXES = [
  '/assets/',
  '/vendor/',
  '/public/',
  '/styles/',
  '/src/',
  '/shared/'
];

export function resolveSafeStaticPath(rootDir, reqUrl, { allowSourceFallback = true } = {}) {
  const [rawPath, rawQuery = ''] = String(reqUrl || '/').split('?');
  let relPath = rawPath;
  try { relPath = decodeURIComponent(relPath); } catch { return null; }

  // Block null bytes, backslashes, dotfiles/dotdirs (like /.git/HEAD, /.env)
  if (!relPath.startsWith('/') || relPath.includes('\0') || relPath.includes('\\')) return null;
  const segments = relPath.split('/').filter(Boolean);
  for (const seg of segments) {
    if (seg === '.' || seg === '..' || seg.startsWith('.')) return null;
  }

  // Root '/' -> prefer built public/index.html, fallback to root index.html
  if (relPath === '/' || relPath === '/index.html') {
    const pubIdx = path.join(rootDir, 'public', 'index.html');
    if (fs.existsSync(pubIdx)) return { fullPath: pubIdx, immutable: false, cacheableAsset: false, isManifest: false, isHtml: true };
    const rootIdx = path.join(rootDir, 'index.html');
    if (allowSourceFallback && fs.existsSync(rootIdx)) return { fullPath: rootIdx, immutable: false, cacheableAsset: false, isManifest: false, isHtml: true };
    return null;
  }

  // Bundle files served directly from public/
  if (relPath === '/app.bundle.js' || relPath === '/styles.bundle.css') {
    const pubFile = path.join(rootDir, 'public', relPath.slice(1));
    if (fs.existsSync(pubFile)) return { fullPath: pubFile, immutable: false, cacheableAsset: false, isManifest: false, isHtml: false };
    return null;
  }

  // Check strict whitelist
  const isAllowedRoot = ALLOWED_ROOT_FILES.has(relPath);
  const isAllowedPrefix = ALLOWED_PREFIXES.some(p => relPath.startsWith(p));
  if (!isAllowedRoot && !isAllowedPrefix) return null;

  // In production when public/ exists, hide raw /src/ and /shared/ if allowSourceFallback is false
  if (!allowSourceFallback && (relPath.startsWith('/src/') || relPath.startsWith('/shared/'))) {
    return null;
  }

  const normalized = path.posix.normalize(relPath);
  if (normalized.includes('..')) return null;
  const fullPath = path.resolve(rootDir, '.' + normalized);
  if (!fullPath.startsWith(path.resolve(rootDir) + path.sep)) return null;

  const isManifest = normalized.endsWith('.json');
  const cacheableAsset = !isManifest && (normalized.startsWith('/assets/') || normalized.startsWith('/vendor/'));
  const hasVersionToken = /(?:^|&)v=[a-zA-Z0-9._-]{2,32}(?:&|$)/.test(rawQuery) || /\.[a-f0-9]{8,}\.[a-z0-9]+$/i.test(normalized);
  const immutable = cacheableAsset && hasVersionToken;
  return { fullPath, immutable, cacheableAsset, isManifest, isHtml: normalized.endsWith('.html') };
}
