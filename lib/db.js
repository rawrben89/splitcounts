'use strict';
// SQLite database: schema, migrations and small shared helpers.

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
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

// Migrations, in the order features were added. Each one is safe to run again.
{
  const colsOf = (t) => new Set(db.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name));
  const ecols = colsOf('expenses');
  const addE = (name, def) => { if (!ecols.has(name)) db.exec(`ALTER TABLE expenses ADD COLUMN ${name} ${def}`); };
  addE('tax_region', "TEXT NOT NULL DEFAULT ''");
  addE('tax_rate', 'REAL NOT NULL DEFAULT 0');
  addE('subtotal', 'INTEGER');
  const ucols = colsOf('users');
  if (!ucols.has('disabled')) db.exec('ALTER TABLE users ADD COLUMN disabled INTEGER NOT NULL DEFAULT 0');
  if (!ucols.has('last_seen')) db.exec('ALTER TABLE users ADD COLUMN last_seen INTEGER');
  const mcols = colsOf('members');
  if (!mcols.has('partner_id')) db.exec('ALTER TABLE members ADD COLUMN partner_id TEXT');
  if (!mcols.has('archived')) db.exec('ALTER TABLE members ADD COLUMN archived INTEGER NOT NULL DEFAULT 0');
  addE('client_key', 'TEXT');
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
  addE('receipt', "TEXT NOT NULL DEFAULT ''");
  addE('tip_kind', "TEXT NOT NULL DEFAULT ''");
  addE('tip_value', 'REAL NOT NULL DEFAULT 0');
  addE('tip_after_tax', 'INTEGER NOT NULL DEFAULT 0');
  addE('tip_amount', 'INTEGER NOT NULL DEFAULT 0');

  // Delta sync: each expense remembers the group version that last changed it; deletions leave a tombstone.
  // Clients that last synced before delta_base (deletions older than that are not recorded) get everything.
  addE('rev', 'INTEGER NOT NULL DEFAULT 0');
  db.exec(`CREATE TABLE IF NOT EXISTS tombstones (
    group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    expense_id TEXT NOT NULL,
    rev INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (group_id, expense_id)
  )`);
  db.exec('CREATE INDEX IF NOT EXISTS tombstones_rev ON tombstones(group_id, rev)');
  if (!colsOf('groups').has('delta_base')) {
    db.exec('ALTER TABLE groups ADD COLUMN delta_base INTEGER NOT NULL DEFAULT 0');
    db.exec('UPDATE groups SET delta_base = version');
  }

  // Rate limits survive restarts.
  db.exec('CREATE TABLE IF NOT EXISTS rate_limits (key TEXT PRIMARY KEY, n INTEGER NOT NULL, reset INTEGER NOT NULL)');

  // Notifications: when each user last opened the bell, and when each member was claimed by an account.
  if (!ucols.has('notif_seen_at')) db.exec('ALTER TABLE users ADD COLUMN notif_seen_at INTEGER');
  if (!mcols.has('joined_at')) {
    db.exec('ALTER TABLE members ADD COLUMN joined_at INTEGER');
    db.exec('UPDATE members SET joined_at = created_at WHERE user_id IS NOT NULL');
  }
  db.exec('CREATE INDEX IF NOT EXISTS activity_created ON activity(group_id, created_at)');

  // Activity is stored as a translatable template plus its values; summary keeps the English text.
  const acols = colsOf('activity');
  if (!acols.has('tpl')) db.exec('ALTER TABLE activity ADD COLUMN tpl TEXT');
  if (!acols.has('vars')) db.exec('ALTER TABLE activity ADD COLUMN vars TEXT');
}

const now = () => Date.now();
const uid = () => crypto.randomBytes(12).toString('base64url');
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}

module.exports = { db, DATA_DIR, now, uid, sha256, tx };
