#!/usr/bin/env node
// Safe Atomic SQLite Backup Utility (uses SQLite VACUUM INTO so WAL transactions remain 100% consistent)
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const dataDir = path.resolve(process.env.DATA_DIR || path.join(import.meta.dirname, '..', 'server', 'data'));
const dbFile = path.join(dataDir, process.env.DB_FILE || 'realm.sqlite');
const backupDir = path.resolve(process.env.BACKUP_DIR || path.join(dataDir, 'backups'));

if (!fs.existsSync(dbFile)) {
  console.log(`[db:backup] No SQLite file found at ${dbFile} — nothing to back up.`);
  process.exit(0);
}

fs.mkdirSync(backupDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outPath = path.join(backupDir, `realm-${stamp}.sqlite`);
const escaped = outPath.replace(/'/g, "''");

const sql = new DatabaseSync(dbFile);
sql.exec(`VACUUM INTO '${escaped}'`);
sql.close();

// Keep most recent 14 backups
const files = fs.readdirSync(backupDir)
  .filter(f => f.startsWith('realm-') && f.endsWith('.sqlite'))
  .sort();
while (files.length > 14) {
  const old = files.shift();
  fs.rmSync(path.join(backupDir, old), { force: true });
}

const sizeKb = (fs.statSync(outPath).size / 1024).toFixed(1);
console.log(`[db:backup] ✓ Atomic SQLite backup saved -> ${outPath} (${sizeKb} KB)`);
