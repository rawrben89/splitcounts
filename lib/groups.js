'use strict';
// Group membership, the activity log, change notification and the group payload sent to the app.

const crypto = require('node:crypto');
const { db, now, uid } = require('./db');
const { HttpError, bad } = require('./http');
const { translate } = require('./i18n');
const { expenseRow } = require('./expense');
const { allocate, currencyDigits } = require('./money');
const live = require('./live');

const INVITE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
function inviteCode() {
  let s = '';
  for (const b of crypto.randomBytes(14)) s += INVITE_ALPHABET[b % INVITE_ALPHABET.length];
  return s;
}

function membership(groupId, user) {
  const g = db.prepare('SELECT * FROM groups WHERE id = ?').get(groupId);
  if (!g) throw new HttpError(404, 'Group not found');
  const me = db.prepare('SELECT * FROM members WHERE group_id = ? AND user_id = ?').get(groupId, user.id);
  if (!me) throw new HttpError(403, "You're not a member of this group");
  return { group: g, me };
}

function logActivity(groupId, user, actorName, action, tpl, vars, t = now()) {
  db.prepare('INSERT INTO activity (group_id, user_id, actor, action, summary, tpl, vars, created_at) VALUES (?,?,?,?,?,?,?,?)')
    .run(groupId, user ? user.id : null, actorName, action, translate('en', tpl, vars), tpl, vars ? JSON.stringify(vars) : null, t);
}
// Record a change: bump the group version (returned), and log it when there is a message.
function touch(groupId, user, me, action, tpl, vars) {
  const t = now();
  db.prepare('UPDATE groups SET version = version + 1, updated_at = ? WHERE id = ?').run(t, groupId);
  if (tpl) logActivity(groupId, user, me ? me.name : (user ? user.name : 'Someone'), action, tpl, vars, t);
  return db.prepare('SELECT version FROM groups WHERE id = ?').get(groupId).version;
}
// Mark an expense as changed in the current version, for delta sync.
function bumpExpense(groupId, expenseId) {
  db.prepare('UPDATE expenses SET rev = (SELECT version FROM groups WHERE id = ?) WHERE id = ?').run(groupId, expenseId);
}
function tombstone(groupId, expenseId) {
  db.prepare('INSERT INTO tombstones (group_id, expense_id, rev, created_at) VALUES (?, ?, (SELECT version FROM groups WHERE id = ?), ?) ON CONFLICT(group_id, expense_id) DO UPDATE SET rev = excluded.rev, created_at = excluded.created_at')
    .run(groupId, expenseId, groupId, now());
}
// After a committed change: tell open group pages and the members' bells. `memberUserIds` is
// passed when the group is gone (deleted), since its members can no longer be looked up.
function afterChange(groupId, actorId = null, memberUserIds = null) {
  const g = db.prepare('SELECT version FROM groups WHERE id = ?').get(groupId);
  const payload = { groupId, version: g ? g.version : 0, deleted: !g };
  live.broadcast(groupId, payload);
  const users = memberUserIds || db.prepare('SELECT user_id FROM members WHERE group_id = ? AND user_id IS NOT NULL').all(groupId).map((r) => r.user_id);
  live.toUsers(users, 'change', payload);
  live.toUsers(users.filter((u) => u !== actorId), 'notify', { groupId });
}
const groupUserIds = (groupId) => db.prepare('SELECT user_id FROM members WHERE group_id = ? AND user_id IS NOT NULL').all(groupId).map((r) => r.user_id);

// The whole group, or (with `since`, a version the app already has) only what changed after it.
function groupPayload(groupId, user, since = 0) {
  const { group, me } = membership(groupId, user);
  const members = db.prepare('SELECT m.id, m.name, m.user_id, m.color, m.partner_id FROM members m WHERE m.group_id = ? ORDER BY m.created_at, m.rowid').all(groupId);
  const delta = since > 0 && since >= group.delta_base && since <= group.version;
  const sel = 'SELECT e.*, (SELECT COUNT(*) FROM comments c WHERE c.expense_id = e.id) AS comment_count FROM expenses e WHERE e.group_id = ?';
  const expenses = delta
    ? db.prepare(`${sel} AND e.rev > ? ORDER BY e.date DESC, e.created_at DESC`).all(groupId, since)
    : db.prepare(`${sel} ORDER BY e.date DESC, e.created_at DESC`).all(groupId);
  const out = {
    group: {
      id: group.id, name: group.name, emoji: group.emoji, currency: group.currency,
      inviteCode: group.invite_code, version: group.version, isOwner: group.owner_id === user.id, archived: !!me.archived,
      createdAt: group.created_at, updatedAt: group.updated_at,
    },
    meId: me.id,
    members: members.map((m) => ({ id: m.id, name: m.name, color: m.color, partnerId: m.partner_id || null, claimed: !!m.user_id, isOwner: m.user_id && m.user_id === group.owner_id, isMe: m.user_id === user.id })),
    expenses: expenses.map(expenseRow),
  };
  if (delta) {
    out.delta = since;
    out.deleted = db.prepare('SELECT expense_id FROM tombstones WHERE group_id = ? AND rev > ?').all(groupId, since).map((r) => r.expense_id);
  }
  return out;
}

// Tombstones older than 90 days are dropped; clients that synced before that get everything again.
function pruneTombstones() {
  const cutoff = now() - 90 * 864e5;
  for (const r of db.prepare('SELECT group_id, MAX(rev) AS rev FROM tombstones WHERE created_at < ? GROUP BY group_id').all(cutoff)) {
    db.prepare('UPDATE groups SET delta_base = MAX(delta_base, ?) WHERE id = ?').run(r.rev, r.group_id);
    db.prepare('DELETE FROM tombstones WHERE group_id = ? AND rev <= ?').run(r.group_id, r.rev);
  }
}

function nextColor(groupId) {
  return db.prepare('SELECT COUNT(*) AS n FROM members WHERE group_id = ?').get(groupId).n % 12;
}
function addMember(groupId, name, userId = null) {
  if (db.prepare('SELECT 1 FROM members WHERE group_id = ? AND name = ? COLLATE NOCASE').get(groupId, name)) throw bad('"{name}" is already in this group', { name });
  const id = uid();
  const t = now();
  db.prepare('INSERT INTO members (id, group_id, name, user_id, color, created_at, joined_at) VALUES (?,?,?,?,?,?,?)')
    .run(id, groupId, name, userId, nextColor(groupId), t, userId ? t : null);
  return id;
}

// Import from the old single-file version of the app (data saved in the browser).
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
    db.prepare('INSERT INTO members (id, group_id, name, user_id, color, created_at, joined_at) VALUES (?,?,?,?,?,?,?)')
      .run(id, gid, p, i === meIdx ? user.id : null, i % 12, t + i, i === meIdx ? t : null);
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
  logActivity(gid, user, people[meIdx], 'import', 'imported this group from a saved copy', null, t);
  return gid;
}

module.exports = {
  inviteCode, membership, logActivity, touch, bumpExpense, tombstone, afterChange, groupUserIds,
  groupPayload, pruneTombstones, addMember, importLegacy,
};
