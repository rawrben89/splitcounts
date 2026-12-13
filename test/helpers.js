'use strict';
// Test helpers: an in-process server on a throwaway data directory, and a small API client with cookies.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

let base = null;
let dataDir = null;

async function startServer() {
  if (base) return base;
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'splitcount-test-'));
  process.env.DATA_DIR = dataDir;
  process.env.BACKUP_DIR = path.join(dataDir, 'backups');
  process.env.OCR_DISABLED = '1';
  process.env.ADMIN_EMAILS = 'admin@example.test';
  const { server } = require('../server');
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  return base;
}
function stopServer() {
  const { server } = require('../server');
  server.closeAllConnections?.();
  server.close();
  if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true });
}

let ipN = 1;
class Client {
  constructor(lang) { this.cookie = ''; this.lang = lang; this.ip = `10.0.${(ipN >> 8) & 255}.${ipN++ & 255}`; }
  async call(method, p, body, headers = {}) {
    const res = await fetch(base + p, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(method !== 'GET' ? { 'X-SplitCount': '1', 'Sec-Fetch-Site': 'same-origin' } : {}),
        ...(this.cookie ? { Cookie: this.cookie } : {}),
        ...(this.lang ? { 'X-Lang': this.lang } : {}),
        'CF-Connecting-IP': this.ip,
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) this.cookie = set.split(';')[0];
    let data = null;
    const text = await res.text();
    try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data, headers: res.headers };
  }
  async ok(method, p, body) {
    const r = await this.call(method, p, body);
    if (r.status !== 200) throw new Error(`${method} ${p} -> ${r.status}: ${JSON.stringify(r.data)}`);
    return r.data;
  }
}

let n = 0;
async function newUser(name = 'Test', lang) {
  const c = new Client(lang);
  const email = `user${++n}-${Date.now()}@example.test`;
  const r = await c.ok('POST', '/api/auth/signup', { name, email, password: 'password123' });
  c.user = r.user; c.email = email;
  return c;
}

module.exports = { startServer, stopServer, Client, newUser };
