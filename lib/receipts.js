'use strict';
// Receipt photos live in DATA_DIR/receipts/<groupId>/<key>.<ext>. Keys are random, so files can be cached forever.

const fs = require('node:fs');
const path = require('node:path');
const { db, DATA_DIR } = require('./db');

const RECEIPT_DIR = path.join(DATA_DIR, 'receipts');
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
function saveReceipt(groupId, key, ext, buf) {
  fs.mkdirSync(path.join(RECEIPT_DIR, groupId), { recursive: true });
  fs.writeFileSync(path.join(RECEIPT_DIR, groupId, `${key}.${ext}`), buf);
}
function removeReceipt(groupId, key) { const r = key && receiptFile(groupId, key); if (r) fs.rmSync(r.file, { force: true }); }
function removeGroupReceipts(groupId) { fs.rmSync(path.join(RECEIPT_DIR, groupId), { recursive: true, force: true }); }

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

module.exports = { RECEIPT_DIR, sniffImage, receiptFile, saveReceipt, removeReceipt, removeGroupReceipts, sweepReceipts };
