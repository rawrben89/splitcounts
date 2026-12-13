'use strict';
// Sign up, log in, log out, the current user, and receipt scanning.

const { db, now, uid } = require('../lib/db');
const { HttpError, bad, str, email: emailOf, route, clientIp } = require('../lib/http');
const { hashPassword, verifyPassword, DUMMY_HASH, setSessionCookie, createSession, publicUser, rateLimit } = require('../lib/auth');
const { sniffImage } = require('../lib/receipts');
const { OCR_AVAILABLE, scanReceipt } = require('../lib/ocr');

route('POST', '/api/auth/signup', async ({ req, res, body }) => {
  rateLimit('signup:' + clientIp(req), 10, 60 * 60e3);
  const name = str(body.name, { max: 40, field: 'Name' });
  const email = emailOf(body.email);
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
    if (pw.length > 200) throw bad('Password is too long');
    db.prepare('UPDATE users SET pass_hash = ? WHERE id = ?').run(await hashPassword(pw), user.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
    createSession(req, res, user.id);
  }
  return { user: publicUser(db.prepare('SELECT id, email, name FROM users WHERE id = ?').get(user.id)) };
});

route('POST', '/api/scan-receipt', async ({ user, body }) => {
  if (!OCR_AVAILABLE) throw new HttpError(503, 'Receipt scanning is not available on this server');
  rateLimit('scan:' + user.id, 20, 60 * 60e3);
  if (!Buffer.isBuffer(body) || !body.length) throw bad('No photo was received');
  if (!sniffImage(body)) throw bad('Only JPEG, PNG or WebP photos are supported');
  return scanReceipt(body);
}, { raw: true });
