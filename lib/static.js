'use strict';
// Static files: the app shell (with link previews for invites), fingerprinted assets and the client modules.
//
// Pages reference /app.js?v=<hash>, so every deploy busts browser and CDN caches, and versioned files can be
// cached forever. The client is split into ES modules (public/js/*.js) loaded from /app.js. They share one
// version: imports between them are rewritten to carry ?v=<hash>, and the page preloads them all (which also
// lets the service worker precache them for offline use).

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { db } = require('./db');
const { isSecure } = require('./http');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' };
const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https://cloudflareinsights.com; font-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

const hash = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12);
const readOr = (f) => { try { return fs.readFileSync(f); } catch { return null; } };

// Client modules: /app.js plus everything in public/js, read once at startup.
const MODULES = {}; // served path -> rewritten source
let APP_VERSION = '';
function loadModules() {
  const files = ['app.js'];
  try { for (const f of fs.readdirSync(path.join(PUBLIC_DIR, 'js')).sort()) if (f.endsWith('.js')) files.push(`js/${f}`); } catch {}
  const sources = files.map((f) => [f, readOr(path.join(PUBLIC_DIR, f))]).filter(([, b]) => b);
  APP_VERSION = hash(Buffer.concat(sources.map(([f, b]) => Buffer.concat([Buffer.from(f), b]))));
  for (const [f, b] of sources) {
    MODULES['/' + f] = b.toString('utf8').replace(/((?:\bfrom|\bimport)\s*\(?\s*)(['"])(\.{1,2}\/[^'"?]+\.js)\2/g, (m, pre, q, spec) => `${pre}${q}${spec}?v=${APP_VERSION}${q}`);
  }
}
loadModules();

const ASSET_VERSIONS = {};
for (const f of ['styles.css', 'theme.js']) { const b = readOr(path.join(PUBLIC_DIR, f)); if (b) ASSET_VERSIONS[f] = hash(b); }

function versionAssets(html) {
  html = html.replace(/(src|href)="\/(styles\.css|theme\.js)"/g, (m, attr, f) => (ASSET_VERSIONS[f] ? `${attr}="/${f}?v=${ASSET_VERSIONS[f]}"` : m));
  const preload = Object.keys(MODULES).filter((p) => p !== '/app.js').map((p) => `<link rel="modulepreload" href="${p}?v=${APP_VERSION}">`).join('\n    ');
  return html.replace(/<script[^>]*src="\/app\.js"[^>]*><\/script>/, `${preload}\n    <script type="module" src="/app.js?v=${APP_VERSION}"></script>`);
}

const SHELL = versionAssets(fs.readFileSync(path.join(PUBLIC_DIR, 'index.html'), 'utf8'));
const attr = (v) => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// Invite links get a tailored link preview (WhatsApp, iMessage, Slack…): "Join <group> on SplitCount".
function servePage(req, res, code) {
  let html = SHELL;
  const g = code ? db.prepare('SELECT name, emoji, (SELECT COUNT(*) FROM members m WHERE m.group_id = groups.id) AS n FROM groups WHERE invite_code = ?').get(code) : null;
  const proto = isSecure(req) ? 'https' : 'http';
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').replace(/[^\w.:-]/g, '');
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
}

function serveStatic(req, res, pathname, search = '') {
  const invite = pathname.match(/^\/join\/([\w-]{4,64})\/?$/);
  if (invite) return servePage(req, res, invite[1]);
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { res.writeHead(400); return res.end(); }
  if (rel === '/' || rel === '/index.html' || !path.extname(rel)) return servePage(req, res, null); // SPA shell
  const v = new URLSearchParams(search).get('v');
  if (MODULES[rel] !== undefined) {
    const body = Buffer.from(MODULES[rel]);
    const etag = `"${APP_VERSION}"`;
    const headers = { ...SECURITY_HEADERS, 'Content-Type': MIME['.js'], ETag: etag, 'Cache-Control': v === APP_VERSION ? 'public, max-age=31536000, immutable' : 'no-cache' };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }
    res.writeHead(200, { ...headers, 'Content-Length': body.length });
    return res.end(req.method === 'HEAD' ? undefined : body);
  }
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(403); return res.end(); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('The requested resource was not found'); }
    const etag = `"${st.size.toString(36)}-${st.mtimeMs.toString(36)}"`;
    const versioned = ASSET_VERSIONS[path.basename(file)] && v === ASSET_VERSIONS[path.basename(file)];
    const headers = { ...SECURITY_HEADERS, 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', ETag: etag, 'Cache-Control': versioned ? 'public, max-age=31536000, immutable' : 'no-cache' };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }
    res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

module.exports = { SECURITY_HEADERS, serveStatic, APP_VERSION: () => APP_VERSION };
