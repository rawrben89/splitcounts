'use strict';
// Receipt scanning with the local Tesseract binary (installed in the Docker image). Nothing leaves the server.

const { spawn, spawnSync } = require('node:child_process');
const { HttpError } = require('./http');
const { parseReceipt } = require('./receipt');

const OCR_LANGS = process.env.OCR_LANGS || 'eng+fra';
const OCR_AVAILABLE = process.env.OCR_DISABLED === '1' ? false
  : (() => { try { return spawnSync('tesseract', ['--version'], { timeout: 5000 }).status === 0; } catch { return false; } })();
let running = 0;

function runOcr(buf, psm) {
  return new Promise((resolve, reject) => {
    const p = spawn('tesseract', ['stdin', 'stdout', '-l', OCR_LANGS, '--psm', String(psm), '-c', 'preserve_interword_spaces=1'], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, OMP_THREAD_LIMIT: '1' } });
    let out = ''; let err = '';
    const timer = setTimeout(() => { p.kill('SIGKILL'); reject(new HttpError(504, 'Reading the receipt took too long. Please try a clearer photo.')); }, 30e3);
    p.stdout.on('data', (c) => { out += c; if (out.length > 200_000) p.kill('SIGKILL'); });
    p.stderr.on('data', (c) => { err += c; });
    p.on('error', (e) => { clearTimeout(timer); reject(e); });
    p.on('close', (code) => { clearTimeout(timer); if (code === 0) resolve(out); else reject(new Error(`tesseract exited ${code}: ${err.slice(0, 300)}`)); });
    p.stdin.on('error', () => {});
    p.stdin.end(buf);
  });
}

// Mode 6 keeps each label and its price on one line; mode 4 is a fallback for unusual layouts.
async function scanReceipt(buf) {
  if (running >= 2) throw new HttpError(503, 'The scanner is busy. Please try again in a moment.');
  running++;
  try {
    let best = null;
    for (const psm of [6, 4]) {
      const r = parseReceipt(await runOcr(buf, psm));
      if (!best || (r.total && (!best.total || (best.confidence === 'low' && r.confidence !== 'low')))) best = r;
      if (best.total && best.confidence !== 'low') break;
    }
    return best;
  } finally { running--; }
}

module.exports = { OCR_AVAILABLE, scanReceipt };
