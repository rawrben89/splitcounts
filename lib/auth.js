'use strict';
// Passwords, sessions, the signed-in user, admins and rate limits.

const crypto = require('node:crypto');
const { db, now, sha256 } = require('./db');
const { HttpError, isSecure } = require('./http');

const SESSION_DAYS = 60;
const COOKIE = 'sc_session';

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
    if (i > 0) {
      try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } catch {}
    }
  }
  return out;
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
  const row = db.prepare('SELECT u.id, u.email, u.name, u.disabled, u.last_seen, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?').get(sha256(token));
  if (!row || row.expires_at < now() || row.disabled) return null;
  if (!row.last_seen || now() - row.last_seen > 5 * 60e3) db.prepare('UPDATE users SET last_seen = ? WHERE id = ?').run(now(), row.id);
  return { id: row.id, email: row.email, name: row.name, isAdmin: isAdminEmail(row.email), tokenHash: sha256(token) };
}
function requireAdmin(user) { if (!user || !user.isAdmin) throw new HttpError(403, 'Administrator access is required'); }

// Fixed-window rate limits, kept in SQLite so a restart doesn't reset them.
function rateLimit(key, limit, windowMs) {
  const t = now();
  const b = db.prepare('SELECT n, reset FROM rate_limits WHERE key = ?').get(key);
  if (!b || b.reset < t) {
    db.prepare('INSERT INTO rate_limits (key, n, reset) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET n = 1, reset = excluded.reset').run(key, t + windowMs);
    return;
  }
  if (b.n >= limit) throw new HttpError(429, 'Too many attempts. Please wait a few minutes and try again.');
  db.prepare('UPDATE rate_limits SET n = n + 1 WHERE key = ?').run(key);
}
function cleanupAuth() {
  const t = now();
  db.prepare('DELETE FROM rate_limits WHERE reset < ?').run(t);
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(t);
}

module.exports = {
  hashPassword, verifyPassword, DUMMY_HASH, setSessionCookie, createSession,
  isAdminEmail, publicUser, currentUser, requireAdmin, rateLimit, cleanupAuth,
};
