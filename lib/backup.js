'use strict';
// A consistent copy of the database every 24 hours (SQLite VACUUM INTO), the newest BACKUP_KEEP kept,
// plus a mirror of receipt photos. BACKUP_DIR should be outside the data volume (see docker-compose.yml).

const fs = require('node:fs');
const path = require('node:path');
const { db, DATA_DIR } = require('./db');
const { RECEIPT_DIR } = require('./receipts');

const BACKUP_DIR = process.env.BACKUP_DIR || path.join(DATA_DIR, 'backups');
const BACKUP_KEEP = Math.max(1, Number(process.env.BACKUP_KEEP) || 30);
const BACKUP_RE = /^splitcount-\d{4}-\d{2}-\d{2}-\d{4}\.db$/;

function listBackups() {
  try {
    return fs.readdirSync(BACKUP_DIR).filter((f) => BACKUP_RE.test(f)).sort().reverse()
      .map((f) => { const st = fs.statSync(path.join(BACKUP_DIR, f)); return { name: f, size: st.size, createdAt: st.mtimeMs }; });
  } catch { return []; }
}
function mirrorReceipts() {
  let copied = 0;
  const dst = path.join(BACKUP_DIR, 'receipts');
  if (!fs.existsSync(RECEIPT_DIR)) return 0;
  for (const gid of fs.readdirSync(RECEIPT_DIR)) {
    const from = path.join(RECEIPT_DIR, gid);
    if (!fs.statSync(from).isDirectory()) continue;
    fs.mkdirSync(path.join(dst, gid), { recursive: true });
    for (const f of fs.readdirSync(from)) {
      const to = path.join(dst, gid, f);
      if (!fs.existsSync(to)) { fs.copyFileSync(path.join(from, f), to); copied++; }
    }
  }
  return copied;
}
function runBackup() {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const name = `splitcount-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.db`;
  const out = path.join(BACKUP_DIR, name);
  const tmp = path.join(BACKUP_DIR, `.partial-${process.pid}.db`);
  fs.rmSync(tmp, { force: true });
  db.exec(`VACUUM INTO '${tmp.replace(/'/g, "''")}'`);
  fs.renameSync(tmp, out);
  const receipts = mirrorReceipts();
  for (const old of listBackups().slice(BACKUP_KEEP)) fs.rmSync(path.join(BACKUP_DIR, old.name), { force: true });
  console.log(`backup written: ${name} (${receipts} new receipt photo(s) copied)`);
  return { name, receipts };
}
function backupIfDue() {
  try {
    const last = listBackups()[0];
    if (!last || Date.now() - last.createdAt > 23.5 * 3600e3) runBackup();
  } catch (e) { console.error('backup failed', e); }
}

module.exports = { BACKUP_DIR, BACKUP_KEEP, BACKUP_RE, listBackups, runBackup, backupIfDue };
