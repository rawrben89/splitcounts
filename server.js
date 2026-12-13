'use strict';
// SplitCount server: zero-dependency Node 22 (node:http + node:sqlite).
// Serves the single-page app from ./public and a JSON API under /api.
// The pieces live in lib/ (database, auth, money, groups…) and routes/ (the API endpoints).

const http = require('node:http');
const { db } = require('./lib/db');
const { HttpError, match, readBody, sendJson, checkOrigin, sinceOf } = require('./lib/http');
const { translate, langOf } = require('./lib/i18n');
const { currentUser, cleanupAuth } = require('./lib/auth');
const { serveStatic } = require('./lib/static');
const { sweepReceipts } = require('./lib/receipts');
const { backupIfDue } = require('./lib/backup');
const { pruneTombstones } = require('./lib/groups');
const live = require('./lib/live');

require('./routes/auth');
require('./routes/admin');
require('./routes/groups');
require('./routes/expenses');
require('./routes/notifications');

async function handle(req, res) {
  let url;
  try { url = new URL(req.url, 'http://x'); } catch { res.writeHead(400); return res.end(); }
  const pathname = url.pathname;
  if (!pathname.startsWith('/api/')) {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    return serveStatic(req, res, pathname, url.search);
  }
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const lang = langOf(req);
  try {
    const m = match(req.method, pathname);
    if (!m) throw new HttpError(404, 'The requested resource was not found');
    if (req.method !== 'GET') checkOrigin(req);
    const user = currentUser(req);
    if (m.r.auth && !user) throw new HttpError(401, 'Please log in to continue');
    const body = req.method === 'GET' ? {} : await readBody(req, m.r.raw);
    const out = await m.r.handler({ req, res, url, params: m.params, user, body, lang, since: sinceOf(url) });
    if (out !== undefined && !res.headersSent) sendJson(req, res, 200, out);
  } catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error(e);
    if (!res.headersSent) {
      const msg = status === 500 ? translate(lang, 'Something went wrong. Please try again.') : e.tpl ? translate(lang, e.tpl, e.vars) : e.message;
      sendJson(req, res, status, { error: msg });
    } else res.end();
  }
}

const server = http.createServer(handle);

// Background jobs run only in the real server, not when tests load this file.
function start({ port = Number(process.env.PORT || 8097), host = process.env.HOST || '0.0.0.0' } = {}) {
  setTimeout(sweepReceipts, 10e3).unref();
  setInterval(sweepReceipts, 6 * 3600e3).unref();
  setTimeout(backupIfDue, 30e3).unref();
  setInterval(backupIfDue, 3600e3).unref();
  setInterval(() => { cleanupAuth(); pruneTombstones(); }, 10 * 60e3).unref();
  live.startPings();
  server.listen(port, host, () => console.log(`SplitCount listening on http://${host}:${port}`));
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { server.close(); db.close(); process.exit(0); });
}

if (require.main === module) start();

module.exports = { server, handle, start };
