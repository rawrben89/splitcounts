'use strict';
// HTTP plumbing: errors (translatable), input checks, routing, bodies, JSON replies, request origin checks.

const zlib = require('node:zlib');
const { translate } = require('./i18n');

const TRUST_PROXY = process.env.TRUST_PROXY !== '0';
const COOKIE_SECURE = process.env.COOKIE_SECURE; // "1" force, "0" never, otherwise auto (cf-visitor / x-forwarded-proto)

// Error messages are English templates with {placeholders}; they are translated when the reply is sent.
class HttpError extends Error {
  constructor(status, tpl, vars) { super(translate('en', tpl, vars)); this.status = status; this.tpl = tpl; this.vars = vars; }
}
const bad = (tpl, vars) => new HttpError(400, tpl, vars);

function str(v, { max = 100, min = 1, field = 'Value' } = {}) {
  if (typeof v !== 'string') throw bad('{field} is required', { field });
  const s = v.trim().replace(/\s+/g, ' ');
  if (s.length < min) throw bad('{field} is required', { field });
  if (s.length > max) throw bad('{field} is too long (max {max})', { field, max });
  return s;
}
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function email(v) {
  const e = str(v, { max: 200, field: 'Email' }).toLowerCase();
  if (!EMAIL_RE.test(e)) throw bad('Enter a valid email address');
  return e;
}

// ── routing
const routes = [];
function route(method, pattern, handler, opts = {}) {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  routes.push({ method, re, keys, handler, auth: opts.auth !== false, raw: !!opts.raw });
}
function match(method, pathname) {
  const r = routes.find((x) => x.method === method && x.re.test(pathname));
  if (!r) return null;
  const m = pathname.match(r.re);
  return { r, params: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) };
}

const RECEIPT_MAX = 6 * 1024 * 1024;
function readBody(req, raw = false) {
  return new Promise((resolve, reject) => {
    const limit = raw ? RECEIPT_MAX : 2_000_000;
    let size = 0; const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new HttpError(413, raw ? 'The photo is too large (maximum 6 MB)' : 'Request too large')); req.destroy(); } else chunks.push(c);
    });
    req.on('end', () => {
      if (raw) return resolve(Buffer.concat(chunks));
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(bad('Invalid JSON')); }
    });
    req.on('error', reject);
  });
}

// JSON replies; larger ones are gzipped when the client accepts it.
function sendJson(req, res, status, obj) {
  let body = Buffer.from(JSON.stringify(obj));
  const headers = { 'Content-Type': 'application/json; charset=utf-8', Vary: 'Accept-Encoding' };
  if (body.length > 1400 && /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''))) {
    body = zlib.gzipSync(body, { level: 6 });
    headers['Content-Encoding'] = 'gzip';
  }
  headers['Content-Length'] = body.length;
  res.writeHead(status, headers);
  res.end(body);
}

function isSecure(req) {
  if (COOKIE_SECURE === '1') return true;
  if (COOKIE_SECURE === '0') return false;
  if (!TRUST_PROXY) return false;
  if (String(req.headers['cf-visitor'] || '').includes('"https"')) return true; // Cloudflare edge
  return String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
}
function clientIp(req) {
  if (TRUST_PROXY) {
    const cf = req.headers['cf-connecting-ip'];
    if (cf) return String(cf);
    const xf = req.headers['x-forwarded-for'];
    if (xf) return String(xf).split(',')[0].trim();
  }
  return req.socket.remoteAddress || '';
}

// Cross-site request guard for anything that changes data. Three layers:
// 1. Our custom header, which a page on another site cannot send without a CORS preflight we never allow.
// 2. Sec-Fetch-Site, set by the browser itself: only same-origin (or a direct visit, "none") is accepted.
//    "same-site" is refused too, so another app on a sibling subdomain cannot act on SplitCount.
// 3. For older browsers without Sec-Fetch-Site: the Origin header, when present, must match the host.
function checkOrigin(req) {
  if (req.headers['x-splitcount'] !== '1') throw new HttpError(403, 'Missing request header');
  const site = req.headers['sec-fetch-site'];
  if (site) {
    if (site !== 'same-origin' && site !== 'none') throw new HttpError(403, 'Cross-site requests are not allowed');
    return;
  }
  const origin = req.headers.origin;
  if (!origin || origin === 'null') return;
  let host;
  try { host = new URL(origin).host; } catch { throw new HttpError(403, 'Cross-site requests are not allowed'); }
  const allowed = [req.headers.host, TRUST_PROXY && req.headers['x-forwarded-host']].filter(Boolean).map((h) => String(h).split(',')[0].trim().toLowerCase());
  if (!allowed.includes(host.toLowerCase())) throw new HttpError(403, 'Cross-site requests are not allowed');
}

// Which version the client already has, for replies that only carry what changed (see groupPayload).
function sinceOf(url) { const v = Number(url.searchParams.get('since')); return Number.isInteger(v) && v > 0 ? v : 0; }

module.exports = { HttpError, bad, str, email, route, match, readBody, sendJson, isSecure, clientIp, checkOrigin, sinceOf, RECEIPT_MAX, TRUST_PROXY };
