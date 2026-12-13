'use strict';
// Administrators: user management and backups.

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { db, now, uid, tx } = require('../lib/db');
const { HttpError, bad, str, email: emailOf, route } = require('../lib/http');
const { hashPassword, isAdminEmail, requireAdmin, rateLimit } = require('../lib/auth');
const { removeGroupReceipts } = require('../lib/receipts');
const { BACKUP_DIR, BACKUP_KEEP, BACKUP_RE, listBackups, runBackup } = require('../lib/backup');
const { afterChange, groupUserIds } = require('../lib/groups');
const { SECURITY_HEADERS } = require('../lib/static');

const tempPassword = () => crypto.randomBytes(9).toString('base64url').replace(/[-_]/g, 'x');
function adminUserRow(u) {
  const groups = db.prepare('SELECT COUNT(*) AS n FROM members WHERE user_id = ?').get(u.id).n;
  const owned = db.prepare('SELECT COUNT(*) AS n FROM groups WHERE owner_id = ?').get(u.id).n;
  const sessions = db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ? AND expires_at > ?').get(u.id, now()).n;
  return { id: u.id, name: u.name, email: u.email, createdAt: u.created_at, lastSeen: u.last_seen || null, disabled: !!u.disabled, isAdmin: isAdminEmail(u.email), groups, owned, sessions };
}
const userRow = (id) => adminUserRow(db.prepare('SELECT * FROM users WHERE id = ?').get(id));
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
  const email = emailOf(body.email);
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) throw new HttpError(409, 'An account with this email address already exists');
  const password = tempPassword();
  const id = uid();
  db.prepare('INSERT INTO users (id, email, name, pass_hash, created_at) VALUES (?,?,?,?,?)').run(id, email, name, await hashPassword(password), now());
  return { user: userRow(id), password };
});

route('PATCH', '/api/admin/users/:uid', ({ user, params, body }) => {
  requireAdmin(user);
  const u = adminTarget(user, params.uid);
  if (body.name !== undefined) db.prepare('UPDATE users SET name = ? WHERE id = ?').run(str(body.name, { max: 40, field: 'Name' }), u.id);
  if (body.email !== undefined) {
    const email = emailOf(body.email);
    if (db.prepare('SELECT 1 FROM users WHERE email = ? AND id != ?').get(email, u.id)) throw new HttpError(409, 'Another account already uses this email address');
    if (u.id === user.id && !isAdminEmail(email)) throw bad('Changing your own email would remove your administrator access');
    db.prepare('UPDATE users SET email = ? WHERE id = ?').run(email, u.id);
  }
  if (body.disabled !== undefined) {
    adminTarget(user, params.uid, { notSelf: true, notAdmin: true });
    db.prepare('UPDATE users SET disabled = ? WHERE id = ?').run(body.disabled ? 1 : 0, u.id);
    if (body.disabled) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
  }
  return { user: userRow(u.id) };
});

route('POST', '/api/admin/users/:uid/reset-password', async ({ user, params }) => {
  requireAdmin(user);
  const u = adminTarget(user, params.uid, { notSelf: true });
  const password = tempPassword();
  db.prepare('UPDATE users SET pass_hash = ? WHERE id = ?').run(await hashPassword(password), u.id);
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
  return { user: userRow(u.id), password };
});

route('POST', '/api/admin/users/:uid/sign-out', ({ user, params }) => {
  requireAdmin(user);
  const u = adminTarget(user, params.uid, { notSelf: true });
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
  return { user: userRow(u.id) };
});

route('DELETE', '/api/admin/users/:uid', ({ user, params }) => {
  requireAdmin(user);
  const u = adminTarget(user, params.uid, { notSelf: true, notAdmin: true });
  const affected = [];
  const gone = [];
  tx(() => {
    // Groups they own pass to another member who has joined; groups with nobody else are deleted.
    for (const g of db.prepare('SELECT id FROM groups WHERE owner_id = ?').all(u.id)) {
      const next = db.prepare('SELECT user_id FROM members WHERE group_id = ? AND user_id IS NOT NULL AND user_id != ? ORDER BY created_at').get(g.id, u.id);
      if (next) db.prepare('UPDATE groups SET owner_id = ? WHERE id = ?').run(next.user_id, g.id);
      else { db.prepare('DELETE FROM groups WHERE id = ?').run(g.id); gone.push(g.id); }
    }
    for (const m of db.prepare('SELECT group_id FROM members WHERE user_id = ?').all(u.id)) affected.push(m.group_id);
    db.prepare('DELETE FROM users WHERE id = ?').run(u.id); // members are kept (unclaimed) so balances stay intact
  });
  for (const gid of gone) removeGroupReceipts(gid);
  for (const gid of affected) afterChange(gid, user.id, gone.includes(gid) ? [] : groupUserIds(gid));
  return { ok: true };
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
