'use strict';
// SplitCount server: zero-dependency Node 22 (node:http + node:sqlite).
// Serves the single-page app from ./public and a JSON API under /api.

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { spawn, spawnSync } = require('node:child_process');
const { parseReceipt } = require('./lib/receipt');

const PORT = Number(process.env.PORT || 8097);
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const PUBLIC_DIR = path.join(__dirname, 'public');
const TRUST_PROXY = process.env.TRUST_PROXY !== '0';
const COOKIE_SECURE = process.env.COOKIE_SECURE; // "1" force, "0" never, otherwise auto (cf-visitor / x-forwarded-proto)
const SESSION_DAYS = 60;
const COOKIE = 'sc_session';

fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, 'splitcount.db'));
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  pass_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS groups (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  emoji TEXT NOT NULL DEFAULT '✈️',
  currency TEXT NOT NULL DEFAULT 'USD',
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  invite_code TEXT NOT NULL UNIQUE,
  version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  color INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  UNIQUE (group_id, user_id)
);
CREATE INDEX IF NOT EXISTS members_group ON members(group_id);
CREATE INDEX IF NOT EXISTS members_user ON members(user_id);
CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  amount INTEGER NOT NULL,
  orig_amount INTEGER NOT NULL,
  orig_currency TEXT NOT NULL,
  rate REAL NOT NULL DEFAULT 1,
  payer_id TEXT NOT NULL REFERENCES members(id),
  date TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other',
  notes TEXT NOT NULL DEFAULT '',
  split_mode TEXT NOT NULL,
  split_input TEXT NOT NULL,
  shares TEXT NOT NULL,
  created_by TEXT,
  created_at INTEGER NOT NULL,
  updated_by TEXT,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS expenses_group ON expenses(group_id, date);
CREATE TABLE IF NOT EXISTS activity (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id TEXT,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS activity_group ON activity(group_id, id);
`);

// Migrations: optional sales tax on expenses (added after the first release).
{
  const cols = new Set(db.prepare('PRAGMA table_info(expenses)').all().map((c) => c.name));
  if (!cols.has('tax_region')) db.exec("ALTER TABLE expenses ADD COLUMN tax_region TEXT NOT NULL DEFAULT ''");
  if (!cols.has('tax_rate')) db.exec('ALTER TABLE expenses ADD COLUMN tax_rate REAL NOT NULL DEFAULT 0');
  if (!cols.has('subtotal')) db.exec('ALTER TABLE expenses ADD COLUMN subtotal INTEGER');
  const ucols = new Set(db.prepare('PRAGMA table_info(users)').all().map((c) => c.name));
  if (!ucols.has('disabled')) db.exec('ALTER TABLE users ADD COLUMN disabled INTEGER NOT NULL DEFAULT 0');
  if (!ucols.has('last_seen')) db.exec('ALTER TABLE users ADD COLUMN last_seen INTEGER');
  const mcols = new Set(db.prepare('PRAGMA table_info(members)').all().map((c) => c.name));
  if (!mcols.has('partner_id')) db.exec('ALTER TABLE members ADD COLUMN partner_id TEXT');
  if (!mcols.has('archived')) db.exec('ALTER TABLE members ADD COLUMN archived INTEGER NOT NULL DEFAULT 0');
  const ecols2 = new Set(db.prepare('PRAGMA table_info(expenses)').all().map((c) => c.name));
  if (!ecols2.has('client_key')) db.exec("ALTER TABLE expenses ADD COLUMN client_key TEXT");
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS expenses_client_key ON expenses(group_id, client_key) WHERE client_key IS NOT NULL');
  db.exec(`CREATE TABLE IF NOT EXISTS comments (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    expense_id TEXT NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
    member_id TEXT,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    author TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`);
  db.exec('CREATE INDEX IF NOT EXISTS comments_expense ON comments(expense_id, created_at)');
  if (!cols.has('receipt')) db.exec("ALTER TABLE expenses ADD COLUMN receipt TEXT NOT NULL DEFAULT ''");
  if (!cols.has('tip_kind')) db.exec("ALTER TABLE expenses ADD COLUMN tip_kind TEXT NOT NULL DEFAULT ''");
  if (!cols.has('tip_value')) db.exec('ALTER TABLE expenses ADD COLUMN tip_value REAL NOT NULL DEFAULT 0');
  if (!cols.has('tip_after_tax')) db.exec('ALTER TABLE expenses ADD COLUMN tip_after_tax INTEGER NOT NULL DEFAULT 0');
  if (!cols.has('tip_amount')) db.exec('ALTER TABLE expenses ADD COLUMN tip_amount INTEGER NOT NULL DEFAULT 0');
}

// Canadian sales tax by province/territory (2026). Components are rounded separately, like on a receipt.
const TAX_REGIONS = {
  QC: [0.05, 0.09975], ON: [0.13], BC: [0.05, 0.07], AB: [0.05], MB: [0.05, 0.07], SK: [0.05, 0.06],
  NS: [0.14], NB: [0.15], NL: [0.15], PE: [0.15], YT: [0.05], NT: [0.05], NU: [0.05],
};
function taxOn(subtotal, parts) { return parts.reduce((t, r) => t + Math.round(subtotal * r), 0); }

// ───────────────────────── receipts ─────────────────────────
// Photos live in DATA_DIR/receipts/<groupId>/<key>.<ext>. Keys are random, so files can be cached forever.
const RECEIPT_DIR = path.join(DATA_DIR, 'receipts');
const RECEIPT_MAX = 6 * 1024 * 1024;
const RECEIPT_KEY = /^[A-Za-z0-9_-]{10,40}$/;
const IMAGE_TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
fs.mkdirSync(RECEIPT_DIR, { recursive: true });
function sniffImage(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.length > 12 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}
function receiptFile(groupId, key) {
  if (!RECEIPT_KEY.test(key) || !/^[A-Za-z0-9_-]+$/.test(groupId)) return null;
  for (const ext of Object.keys(IMAGE_TYPES)) {
    const f = path.join(RECEIPT_DIR, groupId, `${key}.${ext}`);
    if (fs.existsSync(f)) return { file: f, type: IMAGE_TYPES[ext] };
  }
  return null;
}
function removeReceipt(groupId, key) { const r = key && receiptFile(groupId, key); if (r) fs.rmSync(r.file, { force: true }); }
// Deleted expenses keep their photo for a day so "Undo" can restore it; then unreferenced files are removed.
function sweepReceipts() {
  try {
    const used = new Set(db.prepare("SELECT group_id || '/' || receipt AS k FROM expenses WHERE receipt != ''").all().map((r) => r.k));
    const groups = new Set(db.prepare('SELECT id FROM groups').all().map((r) => r.id));
    for (const gid of fs.readdirSync(RECEIPT_DIR)) {
      const dir = path.join(RECEIPT_DIR, gid);
      if (!groups.has(gid)) { fs.rmSync(dir, { recursive: true, force: true }); continue; }
      for (const f of fs.readdirSync(dir)) {
        const key = f.replace(/\.[a-z]+$/, '');
        if (!used.has(`${gid}/${key}`) && Date.now() - fs.statSync(path.join(dir, f)).mtimeMs > 24 * 3600e3) fs.rmSync(path.join(dir, f), { force: true });
      }
    }
  } catch (e) { console.error('receipt sweep failed', e); }
}
setTimeout(sweepReceipts, 10e3).unref();
setInterval(sweepReceipts, 6 * 3600e3).unref();

// ───────────────────────── backups ─────────────────────────
// A consistent copy of the database every 24 hours (SQLite VACUUM INTO), the newest BACKUP_KEEP kept,
// plus a mirror of receipt photos. BACKUP_DIR should be outside the data volume (see docker-compose.yml).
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
setTimeout(backupIfDue, 30e3).unref();
setInterval(backupIfDue, 3600e3).unref();

// ───────────────────────── receipt scanning (OCR) ─────────────────────────
// Uses the local Tesseract binary (installed in the Docker image). Nothing leaves the server.
const OCR_LANGS = process.env.OCR_LANGS || 'eng+fra';
const OCR_AVAILABLE = (() => { try { return spawnSync('tesseract', ['--version'], { timeout: 5000 }).status === 0; } catch { return false; } })();
let ocrRunning = 0;
function runOcr(buf, psm) {
  return new Promise((resolve, reject) => {
    const p = spawn('tesseract', ['stdin', 'stdout', '-l', OCR_LANGS, '--psm', String(psm), '-c', 'preserve_interword_spaces=1'], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, OMP_THREAD_LIMIT: '1' } });
    let out = ''; let err = '';
    const timer = setTimeout(() => { p.kill('SIGKILL'); reject(new HttpError(504, 'Reading the receipt took too long. Please try a clearer photo.')); }, 30e3);
    p.stdout.on('data', (c) => { out += c; if (out.length > 200_000) p.kill('SIGKILL'); });
    p.stderr.on('data', (c) => { err += c; });
    p.on('error', (e) => { clearTimeout(timer); reject(e); });
    p.on('close', (code) => { clearTimeout(timer); if (code === 0) resolve(out); else reject(new Error(`tesseract exited ${code}: ${err.slice(0, 300)}`)); });
    p.stdin.on('error', () => {});
    p.stdin.end(buf);
  });
}

// ───────────────────────── helpers ─────────────────────────
const now = () => Date.now();
const uid = () => crypto.randomBytes(12).toString('base64url');
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const INVITE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
function inviteCode() {
  const bytes = crypto.randomBytes(14);
  let s = '';
  for (const b of bytes) s += INVITE_ALPHABET[b % INVITE_ALPHABET.length];
  return s;
}

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const bad = (msg) => new HttpError(400, msg);

function str(v, { max = 100, min = 1, field = 'Value' } = {}) {
  if (typeof v !== 'string') throw bad(`${field} is required`);
  const s = v.trim().replace(/\s+/g, ' ');
  if (s.length < min) throw bad(`${field} is required`);
  if (s.length > max) throw bad(`${field} is too long (max ${max})`);
  return s;
}

function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}

const CURRENCIES = new Set(['USD','EUR','GBP','CAD','AUD','NZD','JPY','CNY','HKD','SGD','INR','KRW','CHF','SEK','NOK','DKK','PLN','CZK','HUF','MXN','BRL','ARS','CLP','COP','PEN','ZAR','TRY','AED','SAR','ILS','THB','VND','IDR','MYR','PHP','TWD','ISK','EGP','MAD','NGN','KES']);
const digitsCache = {};
function currencyDigits(code) {
  if (!(code in digitsCache)) {
    digitsCache[code] = new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits;
  }
  return digitsCache[code];
}
function fmtMoney(minor, code) {
  const d = currencyDigits(code);
  return new Intl.NumberFormat('en', { style: 'currency', currency: code }).format(minor / 10 ** d);
}
function toMinor(v, code, field = 'Amount') {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'));
  if (!Number.isFinite(n)) throw bad(`${field} is invalid`);
  return Math.round(n * 10 ** currencyDigits(code));
}
function currency(v) {
  const c = String(v || '').toUpperCase();
  if (!CURRENCIES.has(c)) throw bad('Unsupported currency');
  return c;
}

function cleanEmoji(v) {
  if (typeof v !== 'string' || !v.trim()) return '';
  const first = new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(v.trim())[Symbol.iterator]().next().value;
  return first && first.segment.length <= 16 ? first.segment : '';
}

const CATEGORIES = new Set(['food','groceries','drinks','transport','fuel','lodging','housing','utilities','entertainment','shopping','travel','health','gifts','fees','other']);

// Largest-remainder allocation: split `total` minor units by `weights`, exactly.
function allocate(total, weights) {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) throw bad('Select at least one member to split with');
  const sign = total < 0 ? -1 : 1;
  const abs = Math.abs(total);
  const raw = weights.map((w) => (abs * w) / sum);
  const out = raw.map(Math.floor);
  let rest = abs - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; rest > 0; k = (k + 1) % order.length, rest--) out[order[k][1]]++;
  return out.map((x) => x * sign);
}

// ───────────────────────── auth ─────────────────────────
function scrypt(password, salt) {
  return new Promise((res, rej) => crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? rej(e) : res(k))));
}
async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(pw, salt);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}
async function verifyPassword(pw, stored) {
  const [, salt, key] = String(stored).split('$');
  if (!salt || !key) return false;
  const k = await scrypt(pw, Buffer.from(salt, 'base64'));
  const want = Buffer.from(key, 'base64');
  return want.length === k.length && crypto.timingSafeEqual(want, k);
}
const DUMMY_HASH = 'scrypt$AAAAAAAAAAAAAAAAAAAAAA==$' + Buffer.alloc(64).toString('base64');

function parseCookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function isSecure(req) {
  if (COOKIE_SECURE === '1') return true;
  if (COOKIE_SECURE === '0') return false;
  if (!TRUST_PROXY) return false;
  if (String(req.headers['cf-visitor'] || '').includes('"https"')) return true; // Cloudflare edge
  return String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
}
function setSessionCookie(req, res, token, maxAge) {
  const parts = [`${COOKIE}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAge}`];
  if (isSecure(req)) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}
function createSession(req, res, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const t = now();
  db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?,?,?,?)')
    .run(sha256(token), userId, t, t + SESSION_DAYS * 864e5);
  setSessionCookie(req, res, token, SESSION_DAYS * 86400);
}
// Admins are configured by email (ADMIN_EMAILS, comma-separated) so no address lives in the code.
const ADMIN_EMAILS = new Set(String(process.env.ADMIN_EMAILS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean));
const isAdminEmail = (email) => ADMIN_EMAILS.has(String(email || '').toLowerCase());
const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name, isAdmin: isAdminEmail(u.email) });

function currentUser(req) {
  const token = parseCookies(req)[COOKIE];
  if (!token) return null;
  const row = db.prepare(`SELECT u.id, u.email, u.name, u.disabled, u.last_seen, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`).get(sha256(token));
  if (!row || row.expires_at < now() || row.disabled) return null;
  if (!row.last_seen || now() - row.last_seen > 5 * 60e3) db.prepare('UPDATE users SET last_seen = ? WHERE id = ?').run(now(), row.id);
  return { id: row.id, email: row.email, name: row.name, isAdmin: isAdminEmail(row.email), tokenHash: sha256(token) };
}

// simple in-memory rate limiter
const buckets = new Map();
function rateLimit(key, limit, windowMs) {
  const t = now();
  const b = buckets.get(key);
  if (!b || b.reset < t) { buckets.set(key, { n: 1, reset: t + windowMs }); return; }
  if (++b.n > limit) throw new HttpError(429, 'Too many attempts. Please wait a few minutes and try again.');
}
setInterval(() => {
  const t = now();
  for (const [k, b] of buckets) if (b.reset < t) buckets.delete(k);
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(t);
}, 10 * 60e3).unref();

function clientIp(req) {
  if (TRUST_PROXY) {
    const cf = req.headers['cf-connecting-ip'];
    if (cf) return String(cf);
    const xf = req.headers['x-forwarded-for'];
    if (xf) return String(xf).split(',')[0].trim();
  }
  return req.socket.remoteAddress || '';
}

// ───────────────────────── live updates (SSE) ─────────────────────────
const listeners = new Map(); // groupId -> Set<res>
function subscribe(groupId, res) {
  if (!listeners.has(groupId)) listeners.set(groupId, new Set());
  listeners.get(groupId).add(res);
  return () => {
    const set = listeners.get(groupId);
    if (set) { set.delete(res); if (!set.size) listeners.delete(groupId); }
  };
}
function broadcast(groupId, payload) {
  const set = listeners.get(groupId);
  if (!set) return;
  const msg = `event: change\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of set) res.write(msg);
}
setInterval(() => {
  for (const set of listeners.values()) for (const res of set) res.write(': ping\n\n');
}, 25e3).unref();

// ───────────────────────── group data ─────────────────────────
function membership(groupId, user) {
  const g = db.prepare('SELECT * FROM groups WHERE id = ?').get(groupId);
  if (!g) throw new HttpError(404, 'Group not found');
  const me = db.prepare('SELECT * FROM members WHERE group_id = ? AND user_id = ?').get(groupId, user.id);
  if (!me) throw new HttpError(403, "You're not a member of this group");
  return { group: g, me };
}

function touch(groupId, user, me, action, summary) {
  const t = now();
  db.prepare('UPDATE groups SET version = version + 1, updated_at = ? WHERE id = ?').run(t, groupId);
  if (summary) {
    db.prepare('INSERT INTO activity (group_id, user_id, actor, action, summary, created_at) VALUES (?,?,?,?,?,?)')
      .run(groupId, user ? user.id : null, me ? me.name : (user ? user.name : 'Someone'), action, summary, t);
  }
}
function afterChange(groupId) {
  const g = db.prepare('SELECT version FROM groups WHERE id = ?').get(groupId);
  broadcast(groupId, { version: g ? g.version : 0, deleted: !g });
}

function expenseRow(e) {
  return {
    id: e.id, kind: e.kind, title: e.title, amount: e.amount,
    origAmount: e.orig_amount, origCurrency: e.orig_currency, rate: e.rate,
    payerId: e.payer_id, date: e.date, category: e.category, notes: e.notes,
    splitMode: e.split_mode, splitInput: JSON.parse(e.split_input), shares: JSON.parse(e.shares),
    subtotal: e.subtotal,
    tax: e.tax_region ? { region: e.tax_region, rate: e.tax_rate, subtotal: e.subtotal, amount: e.orig_amount - e.subtotal - (e.tip_amount || 0) } : null,
    receipt: e.receipt || null,
    comments: e.comment_count || 0,
    tip: e.tip_kind ? { kind: e.tip_kind, value: e.tip_value, afterTax: !!e.tip_after_tax, amount: e.tip_amount } : null,
    createdBy: e.created_by, createdAt: e.created_at, updatedBy: e.updated_by, updatedAt: e.updated_at,
  };
}

function balancesFor(groupId) {
  const bal = {};
  for (const m of db.prepare('SELECT id FROM members WHERE group_id = ?').all(groupId)) bal[m.id] = 0;
  for (const e of db.prepare('SELECT kind, amount, payer_id, shares FROM expenses WHERE group_id = ?').all(groupId)) {
    const sign = e.kind === 'income' ? -1 : 1;
    bal[e.payer_id] = (bal[e.payer_id] || 0) + sign * e.amount;
    for (const s of JSON.parse(e.shares)) bal[s.m] = (bal[s.m] || 0) - sign * s.c;
  }
  return bal;
}

function groupPayload(groupId, user) {
  const { group, me } = membership(groupId, user);
  const members = db.prepare(`SELECT m.id, m.name, m.user_id, m.color, m.partner_id, u.name AS user_name FROM members m LEFT JOIN users u ON u.id = m.user_id WHERE m.group_id = ? ORDER BY m.created_at, m.rowid`).all(groupId);
  const expenses = db.prepare('SELECT e.*, (SELECT COUNT(*) FROM comments c WHERE c.expense_id = e.id) AS comment_count FROM expenses e WHERE e.group_id = ? ORDER BY e.date DESC, e.created_at DESC').all(groupId);
  return {
    group: {
      id: group.id, name: group.name, emoji: group.emoji, currency: group.currency,
      inviteCode: group.invite_code, version: group.version, isOwner: group.owner_id === user.id, archived: !!me.archived,
      createdAt: group.created_at, updatedAt: group.updated_at,
    },
    meId: me.id,
    members: members.map((m) => ({ id: m.id, name: m.name, color: m.color, partnerId: m.partner_id || null, claimed: !!m.user_id, isOwner: m.user_id && m.user_id === group.owner_id, isMe: m.user_id === user.id })),
    expenses: expenses.map(expenseRow),
  };
}

function nextColor(groupId) {
  const r = db.prepare('SELECT COUNT(*) AS n FROM members WHERE group_id = ?').get(groupId);
  return r.n % 12;
}

function addMember(groupId, name, userId = null) {
  const exists = db.prepare('SELECT 1 FROM members WHERE group_id = ? AND name = ? COLLATE NOCASE').get(groupId, name);
  if (exists) throw bad(`"${name}" is already in this group`);
  const id = uid();
  db.prepare('INSERT INTO members (id, group_id, name, user_id, color, created_at) VALUES (?,?,?,?,?,?)')
    .run(id, groupId, name, userId, nextColor(groupId), now());
  return id;
}

// Validate & compute an expense from client input.
function buildExpense(groupId, group, body) {
  const kind = ['expense', 'income', 'transfer'].includes(body.kind) ? body.kind : 'expense';
  const memberIds = new Set(db.prepare('SELECT id FROM members WHERE group_id = ?').all(groupId).map((m) => m.id));
  const title = kind === 'transfer' && !String(body.title || '').trim() ? 'Payment' : str(body.title, { max: 80, field: 'Title' });
  const origCurrency = body.currency ? currency(body.currency) : group.currency;
  const entered = toMinor(body.amount, origCurrency);
  if (entered <= 0) throw bad('Amount must be greater than zero');
  if (entered > 1e13) throw bad('Amount is too large');
  // Optional sales tax: the entered amount is the pre-tax subtotal.
  let taxRegion = ''; let taxRate = 0; let subtotal = null; let origAmount = entered;
  const t = body.tax;
  if (t && t.region && kind !== 'transfer') {
    let parts;
    if (t.region === 'custom') {
      const pct = Number(t.rate);
      if (!Number.isFinite(pct) || pct <= 0 || pct > 30) throw bad('Enter a tax rate between 0 and 30%');
      parts = [Math.round(pct * 1000) / 100000];
    } else {
      parts = TAX_REGIONS[t.region];
      if (!parts) throw bad('Unknown tax region');
    }
    taxRegion = t.region; taxRate = parts.reduce((a, b) => a + b, 0); subtotal = entered;
    origAmount = entered + taxOn(entered, parts);
  }
  // Optional tip: a percentage (of the subtotal, or of the total after tax) or a fixed amount.
  let tipKind = ''; let tipValue = 0; let tipAfterTax = 0; let tipAmount = 0;
  const tp = body.tip;
  if (tp && tp.kind && kind !== 'transfer') {
    if (tp.kind === 'pct') {
      const pct = Number(tp.value);
      if (!Number.isFinite(pct) || pct <= 0 || pct > 100) throw bad('Enter a tip between 0 and 100%');
      tipAfterTax = tp.afterTax && taxRegion ? 1 : 0;
      tipAmount = Math.round(((tipAfterTax ? origAmount : entered) * pct) / 100);
      tipValue = pct;
    } else if (tp.kind === 'fixed') {
      tipAmount = toMinor(tp.value, origCurrency, 'Tip');
      if (tipAmount <= 0) throw bad('Enter a tip amount greater than zero');
      if (tipAmount > entered * 10) throw bad('The tip amount exceeds the allowed limit');
      tipValue = tipAmount;
    } else throw bad('Unknown tip type');
    tipKind = tp.kind; subtotal = entered;
    origAmount += tipAmount;
  }
  let rate = 1;
  if (origCurrency !== group.currency) {
    rate = Number(body.rate);
    if (!Number.isFinite(rate) || rate <= 0 || rate > 1e7) throw bad('Enter a valid exchange rate');
  }
  const amount = Math.round((origAmount / 10 ** currencyDigits(origCurrency)) * rate * 10 ** currencyDigits(group.currency));
  if (amount <= 0) throw bad('Converted amount is zero');

  const payerId = String(body.payerId || '');
  if (!memberIds.has(payerId)) throw bad('Select who paid');
  const date = String(body.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(Date.parse(date))) throw bad('Enter a valid date');
  const category = kind === 'transfer' ? 'transfer' : (CATEGORIES.has(body.category) ? body.category : 'other');
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) : '';

  let mode = ['equal', 'amount', 'percent', 'shares'].includes(body.splitMode) ? body.splitMode : 'equal';
  let input = Array.isArray(body.splits) ? body.splits : [];
  input = input.filter((s) => s && memberIds.has(String(s.memberId)));
  const seen = new Set();
  input = input.filter((s) => !seen.has(s.memberId) && seen.add(s.memberId));
  if (kind === 'transfer') {
    mode = 'equal';
    if (input.length !== 1) throw bad('Select who received the payment');
    if (input[0].memberId === payerId) throw bad("Sender and recipient can't be the same person");
  }
  if (!input.length) throw bad('Select at least one member to split with');

  let weights; let stored;
  if (mode === 'equal') {
    weights = input.map(() => 1);
    stored = input.map((s) => ({ m: s.memberId }));
  } else if (mode === 'shares') {
    weights = input.map((s) => { const n = Number(s.value); if (!Number.isFinite(n) || n < 0 || n > 1e6) throw bad('Invalid shares'); return n; });
    stored = input.map((s, i) => ({ m: s.memberId, v: weights[i] }));
  } else if (mode === 'percent') {
    weights = input.map((s) => { const n = Number(s.value); if (!Number.isFinite(n) || n < 0 || n > 100) throw bad('Invalid percentage'); return Math.round(n * 1000); });
    const sum = weights.reduce((a, b) => a + b, 0);
    if (sum !== 100000) throw bad(`Percentages add up to ${(sum / 1000).toFixed(2).replace(/\.?0+$/, '')}%, not 100%`);
    stored = input.map((s, i) => ({ m: s.memberId, v: weights[i] / 1000 }));
  } else {
    weights = input.map((s) => { const n = toMinor(s.value || 0, origCurrency, 'Split amount'); if (n < 0) throw bad('Split amounts cannot be negative'); return n; });
    const sum = weights.reduce((a, b) => a + b, 0);
    const target = subtotal ?? origAmount; // with tax, items are entered before tax and tax is shared proportionally
    if (sum !== target) throw bad(`Split amounts add up to ${fmtMoney(sum, origCurrency)}, not ${fmtMoney(target, origCurrency)}${subtotal != null ? ' (before tax and tip)' : ''}`);
    stored = input.map((s, i) => ({ m: s.memberId, v: weights[i] / 10 ** currencyDigits(origCurrency) }));
  }
  const alloc = allocate(amount, weights);
  const shares = input.map((s, i) => ({ m: s.memberId, c: alloc[i] })).filter((s) => s.c !== 0);
  if (!shares.length) throw bad('Select at least one member to split with');
  return { kind, title, amount, origAmount, origCurrency, rate, payerId, date, category, notes, mode, stored, shares, taxRegion, taxRate, subtotal, tipKind, tipValue, tipAfterTax, tipAmount };
}

function memberName(id) {
  const r = db.prepare('SELECT name FROM members WHERE id = ?').get(id);
  return r ? r.name : 'someone';
}
function describeExpense(x, groupCurrency) {
  const amt = fmtMoney(x.amount, groupCurrency);
  if (x.kind === 'transfer') return `${memberName(x.payerId)} paid ${memberName(x.shares[0].m)} ${amt}`;
  if (x.kind === 'income') return `“${x.title}” (${amt} received)`;
  return `“${x.title}” (${amt})`;
}

// ───────────────────────── legacy import ─────────────────────────
const LEGACY_SYMBOLS = { '$': 'USD', '€': 'EUR', '£': 'GBP', '¥': 'JPY', '₹': 'INR', 'A$': 'AUD', 'C$': 'CAD', 'Fr': 'CHF', 'kr': 'SEK' };
const LEGACY_CATS = ['food', 'transport', 'housing', 'entertainment', 'shopping', 'travel', 'entertainment', 'health', 'other', 'other'];
function importLegacy(user, g) {
  if (!g || !Array.isArray(g.people) || !Array.isArray(g.expenses)) throw bad('Invalid group data');
  const cur = LEGACY_SYMBOLS[String(g.currency || '$').split(' ')[0]] || 'USD';
  const people = [...new Set(g.people.map((p) => String(p).trim().slice(0, 40)).filter(Boolean))].slice(0, 100);
  if (!people.length) people.push(user.name);
  const gid = uid();
  const t = now();
  db.prepare('INSERT INTO groups (id, name, emoji, currency, owner_id, invite_code, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)')
    .run(gid, String(g.groupName || 'Imported group').trim().slice(0, 60) || 'Imported group', '📦', cur, user.id, inviteCode(), t, t);
  const meIdx = Math.max(0, people.findIndex((p) => p.toLowerCase() === user.name.toLowerCase()));
  const ids = {};
  people.forEach((p, i) => {
    const id = uid();
    ids[p] = id;
    db.prepare('INSERT INTO members (id, group_id, name, user_id, color, created_at) VALUES (?,?,?,?,?,?)')
      .run(id, gid, p, i === meIdx ? user.id : null, i % 12, t + i);
  });
  const d = currencyDigits(cur);
  for (const e of g.expenses.slice(0, 5000)) {
    if (!e || !ids[e.paidBy] || !e.splits) continue;
    const entries = Object.entries(e.splits).filter(([p]) => ids[p]);
    if (!entries.length) continue;
    const weights = entries.map(([, v]) => Math.max(0, Math.round(Number(v) * 10 ** d) || 0));
    const amount = Math.round(Number(e.amount) * 10 ** d);
    if (!(amount > 0) || weights.reduce((a, b) => a + b, 0) <= 0) continue;
    const alloc = allocate(amount, weights);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(e.date) ? e.date : new Date().toISOString().slice(0, 10);
    db.prepare(`INSERT INTO expenses (id, group_id, kind, title, amount, orig_amount, orig_currency, rate, payer_id, date, category, notes, split_mode, split_input, shares, created_by, created_at, updated_by, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      uid(), gid, 'expense', String(e.description || 'Expense').slice(0, 80), amount, amount, cur, 1, ids[e.paidBy], date,
      LEGACY_CATS[e.category] || 'other', '', 'amount',
      JSON.stringify(entries.map(([p], i) => ({ m: ids[p], v: weights[i] / 10 ** d }))),
      JSON.stringify(entries.map(([p], i) => ({ m: ids[p], c: alloc[i] })).filter((s) => s.c)),
      user.id, t, user.id, t);
  }
  db.prepare('INSERT INTO activity (group_id, user_id, actor, action, summary, created_at) VALUES (?,?,?,?,?,?)')
    .run(gid, user.id, people[meIdx], 'import', 'imported this group from a saved copy', t);
  return gid;
}

// ───────────────────────── routing ─────────────────────────
const routes = [];
const route = (method, pattern, handler, opts = {}) => {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  routes.push({ method, re, keys, handler, auth: opts.auth !== false, raw: !!opts.raw });
};

// auth
route('POST', '/api/auth/signup', async ({ req, res, body }) => {
  rateLimit('signup:' + clientIp(req), 10, 60 * 60e3);
  const name = str(body.name, { max: 40, field: 'Name' });
  const email = str(body.email, { max: 200, field: 'Email' }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('Enter a valid email address');
  const password = String(body.password || '');
  if (password.length < 8) throw bad('Password must be at least 8 characters');
  if (password.length > 200) throw bad('Password is too long');
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) throw new HttpError(409, 'An account with this email address already exists. Please log in.');
  const id = uid();
  db.prepare('INSERT INTO users (id, email, name, pass_hash, created_at) VALUES (?,?,?,?,?)').run(id, email, name, await hashPassword(password), now());
  createSession(req, res, id);
  return { user: publicUser({ id, email, name }) };
}, { auth: false });

route('POST', '/api/auth/login', async ({ req, res, body }) => {
  const email = String(body.email || '').trim().toLowerCase();
  rateLimit('login:' + clientIp(req), 20, 15 * 60e3);
  rateLimit('login-email:' + email, 10, 15 * 60e3);
  const u = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  const ok = await verifyPassword(String(body.password || ''), u ? u.pass_hash : DUMMY_HASH);
  if (!u || !ok) throw new HttpError(401, 'Incorrect email or password');
  if (u.disabled) throw new HttpError(403, 'This account has been disabled. Please contact the administrator.');
  createSession(req, res, u.id);
  db.prepare('UPDATE users SET last_seen = ? WHERE id = ?').run(now(), u.id);
  return { user: publicUser(u) };
}, { auth: false });

route('POST', '/api/auth/logout', ({ req, res, user }) => {
  if (user) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(user.tokenHash);
  setSessionCookie(req, res, '', 0);
  return { ok: true };
}, { auth: false });

route('GET', '/api/me', ({ user }) => ({ user: user ? publicUser(user) : null, features: { scan: OCR_AVAILABLE } }), { auth: false });

route('POST', '/api/scan-receipt', async ({ user, body }) => {
  if (!OCR_AVAILABLE) throw new HttpError(503, 'Receipt scanning is not available on this server');
  rateLimit('scan:' + user.id, 60, 60 * 60e3);
  if (!Buffer.isBuffer(body) || !body.length) throw bad('No photo was received');
  if (!sniffImage(body)) throw bad('Only JPEG, PNG or WebP photos are supported');
  if (ocrRunning >= 2) throw new HttpError(503, 'The scanner is busy. Please try again in a moment.');
  ocrRunning++;
  try {
    // Mode 6 keeps each label and its price on one line; mode 4 is a fallback for unusual layouts.
    let best = null;
    for (const psm of [6, 4]) {
      const r = parseReceipt(await runOcr(body, psm));
      if (!best || (r.total && (!best.total || (best.confidence === 'low' && r.confidence !== 'low')))) best = r;
      if (best.total && best.confidence !== 'low') break;
    }
    return best;
  } finally { ocrRunning--; }
}, { raw: true });

route('PATCH', '/api/me', async ({ req, res, user, body }) => {
  if (body.name !== undefined) {
    const name = str(body.name, { max: 40, field: 'Name' });
    db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, user.id);
  }
  if (body.newPassword !== undefined) {
    rateLimit('pw:' + user.id, 10, 15 * 60e3);
    const u = db.prepare('SELECT pass_hash FROM users WHERE id = ?').get(user.id);
    if (!(await verifyPassword(String(body.currentPassword || ''), u.pass_hash))) throw bad('Current password is incorrect');
    const pw = String(body.newPassword);
    if (pw.length < 8) throw bad('New password must be at least 8 characters');
    db.prepare('UPDATE users SET pass_hash = ? WHERE id = ?').run(await hashPassword(pw), user.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
    createSession(req, res, user.id);
  }
  const u = db.prepare('SELECT id, email, name FROM users WHERE id = ?').get(user.id);
  return { user: publicUser(u) };
});

// ───────────────────────── admin: user management ─────────────────────────
function requireAdmin(user) { if (!user || !user.isAdmin) throw new HttpError(403, 'Administrator access is required'); }
const tempPassword = () => crypto.randomBytes(9).toString('base64url').replace(/[-_]/g, 'x');
function adminUserRow(u) {
  const groups = db.prepare('SELECT COUNT(*) AS n FROM members WHERE user_id = ?').get(u.id).n;
  const owned = db.prepare('SELECT COUNT(*) AS n FROM groups WHERE owner_id = ?').get(u.id).n;
  const sessions = db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ? AND expires_at > ?').get(u.id, now()).n;
  return { id: u.id, name: u.name, email: u.email, createdAt: u.created_at, lastSeen: u.last_seen || null, disabled: !!u.disabled, isAdmin: isAdminEmail(u.email), groups, owned, sessions };
}
function adminTarget(user, id, { notSelf = false, notAdmin = false } = {}) {
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!u) throw new HttpError(404, 'User not found');
  if (notSelf && u.id === user.id) throw bad('You cannot do this to your own account');
  if (notAdmin && isAdminEmail(u.email)) throw bad('Administrator accounts cannot be changed here');
  return u;
}

route('GET', '/api/admin/users', ({ user, url }) => {
  requireAdmin(user);
  const q = String(url.searchParams.get('q') || '').trim().toLowerCase().slice(0, 100);
  const rows = q
    ? db.prepare('SELECT * FROM users WHERE lower(name) LIKE ? OR lower(email) LIKE ? ORDER BY created_at DESC LIMIT 500').all(`%${q}%`, `%${q}%`)
    : db.prepare('SELECT * FROM users ORDER BY created_at DESC LIMIT 500').all();
  const week = now() - 7 * 864e5;
  return {
    users: rows.map(adminUserRow),
    stats: {
      users: db.prepare('SELECT COUNT(*) AS n FROM users').get().n,
      active: db.prepare('SELECT COUNT(*) AS n FROM users WHERE last_seen > ?').get(week).n,
      disabled: db.prepare('SELECT COUNT(*) AS n FROM users WHERE disabled = 1').get().n,
      groups: db.prepare('SELECT COUNT(*) AS n FROM groups').get().n,
      expenses: db.prepare("SELECT COUNT(*) AS n FROM expenses WHERE kind != 'transfer'").get().n,
    },
  };
});

route('POST', '/api/admin/users', async ({ user, body }) => {
  requireAdmin(user);
  const name = str(body.name, { max: 40, field: 'Name' });
  const email = str(body.email, { max: 200, field: 'Email' }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('Enter a valid email address');
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) throw new HttpError(409, 'An account with this email address already exists');
  const password = tempPassword();
  const id = uid();
  db.prepare('INSERT INTO users (id, email, name, pass_hash, created_at) VALUES (?,?,?,?,?)').run(id, email, name, await hashPassword(password), now());
  return { user: adminUserRow(db.prepare('SELECT * FROM users WHERE id = ?').get(id)), password };
});

route('PATCH', '/api/admin/users/:uid', ({ user, params, body }) => {
  requireAdmin(user);
  const u = adminTarget(user, params.uid);
  if (body.name !== undefined) db.prepare('UPDATE users SET name = ? WHERE id = ?').run(str(body.name, { max: 40, field: 'Name' }), u.id);
  if (body.email !== undefined) {
    const email = str(body.email, { max: 200, field: 'Email' }).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('Enter a valid email address');
    if (db.prepare('SELECT 1 FROM users WHERE email = ? AND id != ?').get(email, u.id)) throw new HttpError(409, 'Another account already uses this email address');
    if (u.id === user.id && !isAdminEmail(email)) throw bad('Changing your own email would remove your administrator access');
    db.prepare('UPDATE users SET email = ? WHERE id = ?').run(email, u.id);
  }
  if (body.disabled !== undefined) {
    adminTarget(user, params.uid, { notSelf: true, notAdmin: true });
    db.prepare('UPDATE users SET disabled = ? WHERE id = ?').run(body.disabled ? 1 : 0, u.id);
    if (body.disabled) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
  }
  return { user: adminUserRow(db.prepare('SELECT * FROM users WHERE id = ?').get(u.id)) };
});

route('POST', '/api/admin/users/:uid/reset-password', async ({ user, params }) => {
  requireAdmin(user);
  const u = adminTarget(user, params.uid, { notSelf: true });
  const password = tempPassword();
  db.prepare('UPDATE users SET pass_hash = ? WHERE id = ?').run(await hashPassword(password), u.id);
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
  return { user: adminUserRow(db.prepare('SELECT * FROM users WHERE id = ?').get(u.id)), password };
});

route('POST', '/api/admin/users/:uid/sign-out', ({ user, params }) => {
  requireAdmin(user);
  const u = adminTarget(user, params.uid, { notSelf: true });
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
  return { user: adminUserRow(db.prepare('SELECT * FROM users WHERE id = ?').get(u.id)) };
});

route('GET', '/api/admin/backups', ({ user }) => {
  requireAdmin(user);
  return { backups: listBackups(), keep: BACKUP_KEEP, external: !!process.env.BACKUP_DIR };
});
route('POST', '/api/admin/backups', ({ user }) => {
  requireAdmin(user);
  rateLimit('backup:' + user.id, 20, 3600e3);
  const r = runBackup();
  return { ...r, backups: listBackups(), keep: BACKUP_KEEP, external: !!process.env.BACKUP_DIR };
});
route('GET', '/api/admin/backups/:name', ({ user, params, res }) => {
  requireAdmin(user);
  if (!BACKUP_RE.test(params.name)) throw new HttpError(404, 'Backup not found');
  const file = path.join(BACKUP_DIR, params.name);
  if (!fs.existsSync(file)) throw new HttpError(404, 'Backup not found');
  res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': 'application/vnd.sqlite3', 'Content-Disposition': `attachment; filename="${params.name}"`, 'Cache-Control': 'no-store', 'Content-Length': fs.statSync(file).size });
  fs.createReadStream(file).pipe(res);
  return undefined;
});

route('DELETE', '/api/admin/users/:uid', ({ user, params }) => {
  requireAdmin(user);
  const u = adminTarget(user, params.uid, { notSelf: true, notAdmin: true });
  const affected = [];
  tx(() => {
    // Groups they own pass to another member who has joined; groups with nobody else are deleted.
    for (const g of db.prepare('SELECT id FROM groups WHERE owner_id = ?').all(u.id)) {
      const next = db.prepare('SELECT user_id FROM members WHERE group_id = ? AND user_id IS NOT NULL AND user_id != ? ORDER BY created_at').get(g.id, u.id);
      if (next) db.prepare('UPDATE groups SET owner_id = ? WHERE id = ?').run(next.user_id, g.id);
      else { db.prepare('DELETE FROM groups WHERE id = ?').run(g.id); fs.rmSync(path.join(RECEIPT_DIR, g.id), { recursive: true, force: true }); }
    }
    for (const m of db.prepare('SELECT group_id FROM members WHERE user_id = ?').all(u.id)) affected.push(m.group_id);
    db.prepare('DELETE FROM users WHERE id = ?').run(u.id); // members are kept (unclaimed) so balances stay intact
  });
  for (const gid of affected) afterChange(gid);
  return { ok: true };
});

// groups
route('GET', '/api/groups', ({ user }) => {
  const rows = db.prepare(`SELECT g.*, m.id AS me_id, m.archived AS archived FROM groups g JOIN members m ON m.group_id = g.id AND m.user_id = ? ORDER BY g.updated_at DESC`).all(user.id);
  return {
    groups: rows.map((g) => {
      const bal = balancesFor(g.id);
      const members = db.prepare('SELECT id, name, color, user_id FROM members WHERE group_id = ? ORDER BY created_at, rowid').all(g.id);
      const total = db.prepare(`SELECT COALESCE(SUM(amount),0) AS t, COUNT(*) AS n FROM expenses WHERE group_id = ? AND kind = 'expense'`).get(g.id);
      return {
        id: g.id, name: g.name, emoji: g.emoji, currency: g.currency, updatedAt: g.updated_at,
        myBalance: bal[g.me_id] || 0, total: total.t, expenseCount: total.n, archived: !!g.archived,
        members: members.map((m) => ({ id: m.id, name: m.name, color: m.color, claimed: !!m.user_id })),
      };
    }),
  };
});

route('POST', '/api/groups', ({ user, body }) => {
  const name = str(body.name, { max: 60, field: 'Group name' });
  const emoji = cleanEmoji(body.emoji) || '✈️';
  const cur = body.currency ? currency(body.currency) : 'USD';
  const myName = body.myName ? str(body.myName, { max: 40, field: 'Your name' }) : user.name;
  const others = Array.isArray(body.members) ? body.members.map((n) => String(n).trim().replace(/\s+/g, ' ').slice(0, 40)).filter(Boolean) : [];
  const id = uid();
  tx(() => {
    const t = now();
    db.prepare('INSERT INTO groups (id, name, emoji, currency, owner_id, invite_code, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)')
      .run(id, name, emoji, cur, user.id, inviteCode(), t, t);
    addMember(id, myName, user.id);
    const seen = new Set([myName.toLowerCase()]);
    for (const n of others.slice(0, 50)) {
      if (seen.has(n.toLowerCase())) continue;
      seen.add(n.toLowerCase());
      addMember(id, n);
    }
    db.prepare('INSERT INTO activity (group_id, user_id, actor, action, summary, created_at) VALUES (?,?,?,?,?,?)')
      .run(id, user.id, myName, 'create', `created the group “${name}”`, t);
  });
  return { id };
});

route('GET', '/api/groups/:id', ({ user, params }) => groupPayload(params.id, user));

route('PATCH', '/api/groups/:id', ({ user, params, body }) => {
  const { group, me } = membership(params.id, user);
  const name = body.name !== undefined ? str(body.name, { max: 60, field: 'Group name' }) : group.name;
  const emoji = cleanEmoji(body.emoji) || group.emoji;
  const cur = body.currency !== undefined ? currency(body.currency) : group.currency;
  if (cur !== group.currency) {
    const n = db.prepare('SELECT COUNT(*) AS n FROM expenses WHERE group_id = ?').get(params.id).n;
    if (n) throw bad("The group currency can't be changed once expenses exist. Use a different currency on individual expenses instead.");
  }
  tx(() => {
    db.prepare('UPDATE groups SET name = ?, emoji = ?, currency = ? WHERE id = ?').run(name, emoji, cur, params.id);
    const changes = [];
    if (name !== group.name) changes.push(`renamed the group to “${name}”`);
    if (emoji !== group.emoji) changes.push(`changed the group icon to ${emoji}`);
    if (cur !== group.currency) changes.push(`set the currency to ${cur}`);
    touch(params.id, user, me, 'group', changes.join(', '));
  });
  afterChange(params.id);
  return groupPayload(params.id, user);
});

route('DELETE', '/api/groups/:id', ({ user, params }) => {
  const { group } = membership(params.id, user);
  if (group.owner_id !== user.id) throw new HttpError(403, 'Only the group owner can delete this group');
  db.prepare('DELETE FROM groups WHERE id = ?').run(params.id);
  fs.rmSync(path.join(RECEIPT_DIR, params.id), { recursive: true, force: true });
  afterChange(params.id);
  return { ok: true };
});

route('POST', '/api/groups/:id/leave', ({ user, params }) => {
  const { group, me } = membership(params.id, user);
  let deleted = false;
  tx(() => {
    db.prepare('UPDATE members SET user_id = NULL WHERE id = ?').run(me.id);
    const others = db.prepare('SELECT user_id FROM members WHERE group_id = ? AND user_id IS NOT NULL ORDER BY created_at').all(params.id);
    if (!others.length) {
      db.prepare('DELETE FROM groups WHERE id = ?').run(params.id);
      deleted = true;
      return;
    }
    if (group.owner_id === user.id) db.prepare('UPDATE groups SET owner_id = ? WHERE id = ?').run(others[0].user_id, params.id);
    touch(params.id, user, me, 'leave', 'left the group');
  });
  afterChange(params.id);
  return { ok: true, deleted };
});

// Archiving is personal: it hides the group from your home screen only.
route('POST', '/api/groups/:id/archive', ({ user, params, body }) => {
  const { me } = membership(params.id, user);
  db.prepare('UPDATE members SET archived = ? WHERE id = ?').run(body.archived ? 1 : 0, me.id);
  return { ok: true, archived: !!body.archived };
});

function commentsFor(groupId, expenseId, user) {
  return db.prepare('SELECT * FROM comments WHERE group_id = ? AND expense_id = ? ORDER BY created_at, rowid').all(groupId, expenseId)
    .map((c) => ({ id: c.id, author: c.author, memberId: c.member_id, body: c.body, at: c.created_at, mine: !!user && c.user_id === user.id }));
}
function expenseIn(groupId, eid) {
  const e = db.prepare('SELECT id, title FROM expenses WHERE id = ? AND group_id = ?').get(eid, groupId);
  if (!e) throw new HttpError(404, 'This entry no longer exists');
  return e;
}
route('GET', '/api/groups/:id/expenses/:eid/comments', ({ user, params }) => {
  membership(params.id, user); expenseIn(params.id, params.eid);
  return { comments: commentsFor(params.id, params.eid, user) };
});
route('POST', '/api/groups/:id/expenses/:eid/comments', ({ user, params, body }) => {
  const { me } = membership(params.id, user);
  const e = expenseIn(params.id, params.eid);
  rateLimit('comment:' + user.id, 120, 3600e3);
  const text = String(body.body || '').replace(/\r\n?/g, '\n').trim();
  if (!text) throw bad('Write a comment first');
  if (text.length > 1000) throw bad('Comments are limited to 1000 characters');
  tx(() => {
    db.prepare('INSERT INTO comments (id, group_id, expense_id, member_id, user_id, author, body, created_at) VALUES (?,?,?,?,?,?,?,?)')
      .run(uid(), params.id, e.id, me.id, user.id, me.name, text, now());
    touch(params.id, user, me, 'comment', `commented on “${e.title}”: ${text.length > 80 ? text.slice(0, 77) + '…' : text}`);
  });
  afterChange(params.id);
  return { comments: commentsFor(params.id, e.id, user) };
});
route('DELETE', '/api/groups/:id/comments/:cid', ({ user, params }) => {
  const { group, me } = membership(params.id, user);
  const c = db.prepare('SELECT * FROM comments WHERE id = ? AND group_id = ?').get(params.cid, params.id);
  if (!c) throw new HttpError(404, 'This comment no longer exists');
  if (c.user_id !== user.id && group.owner_id !== user.id) throw new HttpError(403, 'You can only delete your own comments');
  tx(() => { db.prepare('DELETE FROM comments WHERE id = ?').run(c.id); touch(params.id, user, me, 'comment', ''); });
  afterChange(params.id);
  return { comments: commentsFor(params.id, c.expense_id, user) };
});

route('POST', '/api/groups/:id/invite/reset', ({ user, params }) => {
  const { group, me } = membership(params.id, user);
  if (group.owner_id !== user.id) throw new HttpError(403, 'Only the group owner can reset the invite link');
  tx(() => {
    db.prepare('UPDATE groups SET invite_code = ? WHERE id = ?').run(inviteCode(), params.id);
    touch(params.id, user, me, 'invite', 'reset the invite link');
  });
  afterChange(params.id);
  return groupPayload(params.id, user);
});

// members
route('POST', '/api/groups/:id/members', ({ user, params, body }) => {
  const { me } = membership(params.id, user);
  const name = str(body.name, { max: 40, field: 'Name' });
  tx(() => {
    if (db.prepare('SELECT COUNT(*) AS n FROM members WHERE group_id = ?').get(params.id).n >= 100) throw bad('A group can have at most 100 members');
    addMember(params.id, name);
    touch(params.id, user, me, 'member', `added ${name}`);
  });
  afterChange(params.id);
  return groupPayload(params.id, user);
});

route('PATCH', '/api/groups/:id/members/:mid', ({ user, params, body }) => {
  const { me } = membership(params.id, user);
  const m = db.prepare('SELECT * FROM members WHERE id = ? AND group_id = ?').get(params.mid, params.id);
  if (!m) throw new HttpError(404, 'Member not found');
  // Couples: pair two people so balances can be combined. partnerId null unpairs.
  if ('partnerId' in body) {
    const pid = body.partnerId;
    if (pid == null || pid === '') {
      if (m.partner_id) tx(() => {
        const p = db.prepare('SELECT name FROM members WHERE id = ?').get(m.partner_id);
        db.prepare('UPDATE members SET partner_id = NULL WHERE group_id = ? AND (id = ? OR id = ?)').run(params.id, m.id, m.partner_id);
        touch(params.id, user, me, 'member', `unpaired ${m.name} and ${p ? p.name : 'their partner'}`);
      });
    } else {
      const p = db.prepare('SELECT * FROM members WHERE id = ? AND group_id = ?').get(pid, params.id);
      if (!p) throw bad('That member is not in this group');
      if (p.id === m.id) throw bad('A member cannot be paired with themselves');
      if (m.partner_id && m.partner_id !== p.id) throw bad(`${m.name} is already in a couple`);
      if (p.partner_id && p.partner_id !== m.id) throw bad(`${p.name} is already in a couple`);
      tx(() => {
        db.prepare('UPDATE members SET partner_id = ? WHERE id = ?').run(p.id, m.id);
        db.prepare('UPDATE members SET partner_id = ? WHERE id = ?').run(m.id, p.id);
        touch(params.id, user, me, 'member', `paired ${m.name} and ${p.name} as a couple`);
      });
    }
    if (body.name === undefined) { afterChange(params.id); return groupPayload(params.id, user); }
  }
  const name = str(body.name, { max: 40, field: 'Name' });
  if (db.prepare('SELECT 1 FROM members WHERE group_id = ? AND name = ? COLLATE NOCASE AND id != ?').get(params.id, name, m.id)) throw bad(`"${name}" is already in this group`);
  tx(() => {
    db.prepare('UPDATE members SET name = ? WHERE id = ?').run(name, m.id);
    if (name !== m.name) touch(params.id, user, me.id === m.id ? { name } : me, 'member', `renamed ${m.name} to ${name}`);
  });
  afterChange(params.id);
  return groupPayload(params.id, user);
});

route('DELETE', '/api/groups/:id/members/:mid', ({ user, params }) => {
  const { group, me } = membership(params.id, user);
  const m = db.prepare('SELECT * FROM members WHERE id = ? AND group_id = ?').get(params.mid, params.id);
  if (!m) throw new HttpError(404, 'Member not found');
  if (m.id === me.id) throw bad('Use “Leave group” to remove yourself');
  if (m.user_id && group.owner_id !== user.id) throw new HttpError(403, 'Only the group owner can remove a member who has joined');
  const used = db.prepare(`SELECT COUNT(*) AS n FROM expenses WHERE group_id = ? AND (payer_id = ? OR shares LIKE ? OR split_input LIKE ?)`)
    .get(params.id, m.id, `%"${m.id}"%`, `%"${m.id}"%`).n;
  if (used) throw bad(`${m.name} is part of ${used} expense${used === 1 ? '' : 's'}. Remove them from those first.`);
  tx(() => {
    db.prepare('UPDATE members SET partner_id = NULL WHERE partner_id = ?').run(m.id);
    db.prepare('DELETE FROM members WHERE id = ?').run(m.id);
    touch(params.id, user, me, 'member', `removed ${m.name}`);
  });
  afterChange(params.id);
  return groupPayload(params.id, user);
});

// expenses
route('POST', '/api/groups/:id/expenses', ({ user, params, body }) => {
  const { group, me } = membership(params.id, user);
  // Offline saves are retried with the same clientKey; a repeat returns the entry already created.
  const clientKey = typeof body.clientKey === 'string' && /^[\w-]{8,64}$/.test(body.clientKey) ? body.clientKey : null;
  if (clientKey) {
    const dup = db.prepare('SELECT id FROM expenses WHERE group_id = ? AND client_key = ?').get(params.id, clientKey);
    if (dup) return { ...groupPayload(params.id, user), createdId: dup.id, duplicate: true };
  }
  const x = buildExpense(params.id, group, body);
  const t = now();
  const newId = uid();
  tx(() => {
    if (db.prepare('SELECT COUNT(*) AS n FROM expenses WHERE group_id = ?').get(params.id).n >= 10000) throw bad('This group has reached the maximum number of entries');
    // Undo of a delete may bring back the photo, if it still exists and no other entry uses it.
    const rk = typeof body.receipt === 'string' && receiptFile(params.id, body.receipt)
      && !db.prepare('SELECT 1 FROM expenses WHERE group_id = ? AND receipt = ?').get(params.id, body.receipt) ? body.receipt : '';
    db.prepare(`INSERT INTO expenses (id, group_id, kind, title, amount, orig_amount, orig_currency, rate, payer_id, date, category, notes, split_mode, split_input, shares, created_by, created_at, updated_by, updated_at, tax_region, tax_rate, subtotal, tip_kind, tip_value, tip_after_tax, tip_amount, receipt)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      newId, params.id, x.kind, x.title, x.amount, x.origAmount, x.origCurrency, x.rate, x.payerId, x.date, x.category, x.notes,
      x.mode, JSON.stringify(x.stored), JSON.stringify(x.shares), me.name, t, me.name, t, x.taxRegion, x.taxRate, x.subtotal, x.tipKind, x.tipValue, x.tipAfterTax, x.tipAmount, rk);
    if (clientKey) db.prepare('UPDATE expenses SET client_key = ? WHERE id = ?').run(clientKey, newId);
    touch(params.id, user, me, x.kind, x.kind === 'transfer' ? `recorded a payment: ${describeExpense(x, group.currency)}` : `added ${describeExpense(x, group.currency)}`);
  });
  afterChange(params.id);
  return { ...groupPayload(params.id, user), createdId: newId };
});

route('PUT', '/api/groups/:id/expenses/:eid', ({ user, params, body }) => {
  const { group, me } = membership(params.id, user);
  const old = db.prepare('SELECT * FROM expenses WHERE id = ? AND group_id = ?').get(params.eid, params.id);
  if (!old) throw new HttpError(404, 'This entry was deleted by someone else');
  const x = buildExpense(params.id, group, body);
  tx(() => {
    db.prepare(`UPDATE expenses SET kind=?, title=?, amount=?, orig_amount=?, orig_currency=?, rate=?, payer_id=?, date=?, category=?, notes=?, split_mode=?, split_input=?, shares=?, updated_by=?, updated_at=?, tax_region=?, tax_rate=?, subtotal=?, tip_kind=?, tip_value=?, tip_after_tax=?, tip_amount=? WHERE id = ?`).run(
      x.kind, x.title, x.amount, x.origAmount, x.origCurrency, x.rate, x.payerId, x.date, x.category, x.notes,
      x.mode, JSON.stringify(x.stored), JSON.stringify(x.shares), me.name, now(), x.taxRegion, x.taxRate, x.subtotal, x.tipKind, x.tipValue, x.tipAfterTax, x.tipAmount, old.id);
    touch(params.id, user, me, 'edit', `edited ${describeExpense(x, group.currency)}`);
  });
  afterChange(params.id);
  return groupPayload(params.id, user);
});

// receipts
route('POST', '/api/groups/:id/expenses/:eid/receipt', ({ user, params, body, req }) => {
  const { group, me } = membership(params.id, user);
  rateLimit('receipt:' + user.id, 120, 60 * 60e3);
  const e = db.prepare('SELECT * FROM expenses WHERE id = ? AND group_id = ?').get(params.eid, params.id);
  if (!e) throw new HttpError(404, 'This entry has been deleted');
  if (!Buffer.isBuffer(body) || !body.length) throw bad('No photo was received');
  const ext = sniffImage(body);
  if (!ext) throw bad('Only JPEG, PNG or WebP photos are supported');
  if (db.prepare("SELECT COUNT(*) AS n FROM expenses WHERE group_id = ? AND receipt != ''").get(params.id).n >= 5000) throw bad('This group has reached the maximum number of receipts');
  const key = uid() + uid();
  fs.mkdirSync(path.join(RECEIPT_DIR, params.id), { recursive: true });
  fs.writeFileSync(path.join(RECEIPT_DIR, params.id, `${key}.${ext}`), body);
  tx(() => {
    db.prepare('UPDATE expenses SET receipt = ?, updated_by = ?, updated_at = ? WHERE id = ?').run(key, me.name, now(), e.id);
    touch(params.id, user, me, 'edit', `${e.receipt ? 'replaced the receipt on' : 'attached a receipt to'} ${describeExpense(expenseRow(e), group.currency)}`);
  });
  removeReceipt(params.id, e.receipt);
  afterChange(params.id);
  return groupPayload(params.id, user);
}, { raw: true });

route('DELETE', '/api/groups/:id/expenses/:eid/receipt', ({ user, params }) => {
  const { group, me } = membership(params.id, user);
  const e = db.prepare('SELECT * FROM expenses WHERE id = ? AND group_id = ?').get(params.eid, params.id);
  if (!e) throw new HttpError(404, 'This entry has been deleted');
  if (e.receipt) {
    tx(() => {
      db.prepare("UPDATE expenses SET receipt = '', updated_by = ?, updated_at = ? WHERE id = ?").run(me.name, now(), e.id);
      touch(params.id, user, me, 'edit', `removed the receipt from ${describeExpense(expenseRow(e), group.currency)}`);
    });
    removeReceipt(params.id, e.receipt);
    afterChange(params.id);
  }
  return groupPayload(params.id, user);
});

route('GET', '/api/groups/:id/receipts/:key', ({ user, params, res }) => {
  membership(params.id, user);
  const r = receiptFile(params.id, params.key);
  if (!r) throw new HttpError(404, 'Receipt not found');
  res.writeHead(200, {
    'Content-Type': r.type, 'Content-Length': fs.statSync(r.file).size,
    'Cache-Control': 'private, max-age=31536000, immutable', 'Content-Disposition': 'inline',
  });
  fs.createReadStream(r.file).pipe(res);
});

route('DELETE', '/api/groups/:id/expenses/:eid', ({ user, params }) => {
  const { group, me } = membership(params.id, user);
  const old = db.prepare('SELECT * FROM expenses WHERE id = ? AND group_id = ?').get(params.eid, params.id);
  if (!old) throw new HttpError(404, 'This entry has already been deleted');
  const x = expenseRow(old);
  tx(() => {
    db.prepare('DELETE FROM expenses WHERE id = ?').run(old.id);
    touch(params.id, user, me, 'delete', `deleted ${describeExpense(x, group.currency)}`);
  });
  afterChange(params.id);
  return groupPayload(params.id, user);
});

route('GET', '/api/groups/:id/activity', ({ user, params, url }) => {
  membership(params.id, user);
  const before = Number(url.searchParams.get('before')) || Number.MAX_SAFE_INTEGER;
  const items = db.prepare('SELECT id, actor, action, summary, created_at FROM activity WHERE group_id = ? AND id < ? ORDER BY id DESC LIMIT 50').all(params.id, before);
  return { items: items.map((a) => ({ id: a.id, actor: a.actor, action: a.action, summary: a.summary, at: a.created_at })) };
});

route('GET', '/api/groups/:id/export.csv', ({ user, params, res }) => {
  const data = groupPayload(params.id, user);
  const names = Object.fromEntries(data.members.map((m) => [m.id, m.name]));
  const d = currencyDigits(data.group.currency);
  const money = (c) => (c / 10 ** d).toFixed(d);
  const q = (v) => { const s = String(v ?? ''); return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? `"${s.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : s; };
  const header = ['Date', 'Type', 'Title', 'Category', `Amount (${data.group.currency})`, 'Original amount', 'Original currency', 'Tax included', 'Tax region', 'Tip included', 'Paid by', ...data.members.map((m) => `${m.name} share`), 'Notes'];
  const rows = [...data.expenses].reverse().map((e) => {
    const shares = Object.fromEntries(e.shares.map((s) => [s.m, s.c]));
    return [e.date, e.kind, e.title, e.category, money(e.amount), (e.origAmount / 10 ** currencyDigits(e.origCurrency)).toFixed(currencyDigits(e.origCurrency)), e.origCurrency,
      e.tax ? (e.tax.amount / 10 ** currencyDigits(e.origCurrency)).toFixed(currencyDigits(e.origCurrency)) : '', e.tax ? e.tax.region : '',
      e.tip ? (e.tip.amount / 10 ** currencyDigits(e.origCurrency)).toFixed(currencyDigits(e.origCurrency)) : '', names[e.payerId] || '',
      ...data.members.map((m) => (shares[m.id] ? money(shares[m.id]) : '')), e.notes];
  });
  const csv = '﻿' + [header, ...rows].map((r) => r.map(q).join(',')).join('\r\n');
  const fname = data.group.name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'group';
  res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="splitcount-${fname}.csv"`, 'Cache-Control': 'no-store' });
  res.end(csv);
  return undefined;
});

route('GET', '/api/groups/:id/events', ({ user, params, req, res }) => {
  const { group } = membership(params.id, user);
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write(`retry: 5000\nevent: hello\ndata: ${JSON.stringify({ version: group.version })}\n\n`);
  const off = subscribe(params.id, res);
  req.on('close', off);
  return undefined;
});

// invites
route('GET', '/api/invite/:code', ({ user, params }) => {
  const g = db.prepare('SELECT * FROM groups WHERE invite_code = ?').get(params.code);
  if (!g) throw new HttpError(404, 'This invitation link is invalid or has been reset. Please request a new link.');
  const count = db.prepare('SELECT COUNT(*) AS n FROM members WHERE group_id = ?').get(g.id).n;
  const base = { group: { name: g.name, emoji: g.emoji, memberCount: count } };
  if (!user) return base;
  const mine = db.prepare('SELECT id FROM members WHERE group_id = ? AND user_id = ?').get(g.id, user.id);
  const members = db.prepare('SELECT id, name, color, user_id FROM members WHERE group_id = ? ORDER BY created_at, rowid').all(g.id);
  return { ...base, groupId: g.id, alreadyMember: !!mine, members: members.map((m) => ({ id: m.id, name: m.name, color: m.color, claimed: !!m.user_id })) };
}, { auth: false });

route('POST', '/api/invite/:code/join', ({ user, params, body }) => {
  const g = db.prepare('SELECT * FROM groups WHERE invite_code = ?').get(params.code);
  if (!g) throw new HttpError(404, 'This invitation link is invalid or has been reset. Please request a new link.');
  if (db.prepare('SELECT 1 FROM members WHERE group_id = ? AND user_id = ?').get(g.id, user.id)) return { id: g.id };
  tx(() => {
    let name;
    if (body.memberId) {
      const m = db.prepare('SELECT * FROM members WHERE id = ? AND group_id = ?').get(String(body.memberId), g.id);
      if (!m) throw bad('That member is no longer in the group');
      if (m.user_id) throw new HttpError(409, `${m.name} is already linked to another account`);
      db.prepare('UPDATE members SET user_id = ? WHERE id = ?').run(user.id, m.id);
      name = m.name;
    } else {
      if (db.prepare('SELECT COUNT(*) AS n FROM members WHERE group_id = ?').get(g.id).n >= 100) throw bad('This group is full');
      name = str(body.name || user.name, { max: 40, field: 'Name' });
      addMember(g.id, name, user.id);
    }
    touch(g.id, user, { name }, 'join', 'joined the group');
  });
  afterChange(g.id);
  return { id: g.id };
});

route('POST', '/api/import', ({ user, body }) => {
  const list = Array.isArray(body.groups) ? body.groups.slice(0, 50) : [];
  if (!list.length) throw bad('Nothing to import');
  const ids = tx(() => list.map((g) => importLegacy(user, g)));
  return { ids };
});

route('GET', '/api/health', () => ({ ok: true }), { auth: false });

// ───────────────────────── static files ─────────────────────────
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' };
const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https://cloudflareinsights.com; font-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};
// Invite links get a tailored link preview (WhatsApp, iMessage, Slack…): "Join <group> on SplitCount".
// Asset fingerprints: pages reference /app.js?v=<hash>, so every deploy busts browser and CDN caches
// (Cloudflare can override Cache-Control with its own browser TTL), and versioned files can be cached forever.
const ASSET_VERSIONS = {};
for (const f of ['app.js', 'styles.css', 'theme.js']) {
  try { ASSET_VERSIONS[f] = crypto.createHash('sha256').update(fs.readFileSync(path.join(PUBLIC_DIR, f))).digest('hex').slice(0, 12); } catch {}
}
function versionAssets(html) {
  return html.replace(/(src|href)="\/(app\.js|styles\.css|theme\.js)"/g, (m, attr, f) => (ASSET_VERSIONS[f] ? `${attr}="/${f}?v=${ASSET_VERSIONS[f]}"` : m));
}

function serveInvitePage(req, res, code) {
  fs.readFile(path.join(PUBLIC_DIR, 'index.html'), 'utf8', (err, html) => {
    if (err) { res.writeHead(500); return res.end(); }
    html = versionAssets(html);
    const g = code ? db.prepare('SELECT name, emoji, (SELECT COUNT(*) FROM members m WHERE m.group_id = groups.id) AS n FROM groups WHERE invite_code = ?').get(code) : null;
    const proto = isSecure(req) ? 'https' : 'http';
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').replace(/[^\w.:-]/g, '');
    const attr = (v) => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    if (g) {
      const title = `Join “${g.name}” on SplitCount`;
      const desc = `You have been invited to join ${g.name} on SplitCount (${g.n} ${g.n === 1 ? 'member' : 'members'}). Create an account or log in to join.`;
      html = html
        .replace('<title>SplitCount</title>', `<title>${attr(title)}</title>`)
        .replace(/(<meta property="og:title" content=")[^"]*/, `$1${attr(title)}`)
        .replace(/(<meta property="og:description" content=")[^"]*/, `$1${attr(desc)}`);
    }
    html = html.replace('content="/og.png"', `content="${proto}://${host}/og.png"`);
    res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : html);
  });
}

function serveStatic(req, res, pathname, search = '') {
  const invite = pathname.match(/^\/join\/([\w-]{4,64})\/?$/);
  if (invite) return serveInvitePage(req, res, invite[1]);
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '/index.html' || !path.extname(rel)) return serveInvitePage(req, res, null); // SPA shell
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(403); return res.end(); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('The requested resource was not found'); }
    const etag = `"${st.size.toString(36)}-${st.mtimeMs.toString(36)}"`;
    const base = path.basename(file);
    const versioned = ASSET_VERSIONS[base] && new URLSearchParams(search).get('v') === ASSET_VERSIONS[base];
    const headers = { ...SECURITY_HEADERS, 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', ETag: etag, 'Cache-Control': versioned ? 'public, max-age=31536000, immutable' : 'no-cache' };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }
    res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

function readBody(req, raw = false) {
  return new Promise((resolve, reject) => {
    const limit = raw ? RECEIPT_MAX : 2_000_000;
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new HttpError(413, raw ? 'The photo is too large (maximum 6 MB)' : 'Request too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      if (raw) return resolve(Buffer.concat(chunks));
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(bad('Invalid JSON')); }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const pathname = url.pathname;
  if (!pathname.startsWith('/api/')) {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    return serveStatic(req, res, pathname, url.search);
  }
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    const r = routes.find((x) => x.method === req.method && x.re.test(pathname));
    if (!r) throw new HttpError(404, 'The requested resource was not found');
    // CSRF guard: state-changing requests must carry a custom header (not settable cross-site without CORS).
    if (req.method !== 'GET' && req.headers['x-splitcount'] !== '1') throw new HttpError(403, 'Missing request header');
    const m = pathname.match(r.re);
    const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
    const user = currentUser(req);
    if (r.auth && !user) throw new HttpError(401, 'Please log in to continue');
    const body = req.method === 'GET' ? {} : await readBody(req, r.raw);
    const out = await r.handler({ req, res, url, params, user, body });
    if (out !== undefined && !res.headersSent) {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(out));
    }
  } catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error(e);
    if (!res.headersSent) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: status === 500 ? 'Something went wrong. Please try again.' : e.message }));
    } else res.end();
  }
});

server.listen(PORT, HOST, () => console.log(`SplitCount listening on http://${HOST}:${PORT}`));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { server.close(); db.close(); process.exit(0); });
