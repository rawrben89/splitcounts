'use strict';
// Reads the useful numbers out of OCR text from a receipt (English or French):
// the final total, subtotal, taxes, tip, date and store name. Pure function, no I/O.

const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Things that look like numbers but are not prices: dates, times, percentages, long ids.
const NOISE = [
  /\b\d{4}[-/.]\d{1,2}[-/.]\d{1,2}\b/g,
  /\b\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}\b/g,
  /\b\d{1,2}:\d{2}(?::\d{2})?\b/g,
  /\d+(?:[.,]\d+)?\s?%/g,
  /\b\d{7,}\b/g,
];
const AMOUNT = /(?<![\d.,])(-)?\$?\s?(\d{1,3}(?:[ ,.]\d{3})+|\d{1,6})\s?[.,]\s?(\d{2})(?!\d)/g;

function amountsIn(line) {
  let clean = line.replace(/[oO](?=\d)|(?<=\d)[oO]/g, '0');
  for (const re of NOISE) clean = clean.replace(re, ' ');
  const out = [];
  for (const m of clean.matchAll(AMOUNT)) {
    const whole = m[2].replace(/[ ,.]/g, '');
    const v = Number(`${whole}.${m[3]}`);
    if (Number.isFinite(v) && v < 1e6) out.push(m[1] ? -v : v);
  }
  return out;
}

const RE = {
  sub: /\b(sub\s*-?\s*total|sous\s*-?\s*total|s\/total|subtotal|montant avant taxes?)\b/,
  total: /\b(total|grand total|amount due|balance due|total due|montant du|a payer|net a payer|montant total|montant)\b/,
  skip: /\b(change|monnaie|rendu|remis|cash|comptant|tendered|recu|savings|economi\w*|rabais|discount|escompte|points?|items?|articles?|qte|qty|suggest\w*|sugger\w*|approuve|approved|balance restante|solde)\b/,
  tax: /\b(gst|hst|pst|qst|rst|tps|tvq|tvh|tax|taxe|taxes|tx)\b/,
  tip: /\b(tip|tips|gratuity|pourboire)\b/,
};

const MONTHS = { jan: 1, janv: 1, feb: 2, fev: 2, fevr: 2, mar: 3, mars: 3, apr: 4, avr: 4, may: 5, mai: 5, jun: 6, juin: 6, jul: 7, juil: 7, aug: 8, aou: 8, aout: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };

function findDate(text, today) {
  const t = norm(text);
  const cands = [];
  const push = (y, m, d) => {
    if (y < 100) y += 2000;
    if (m < 1 || m > 12 || d < 1 || d > 31) return;
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCMonth() !== m - 1) return;
    const age = (today - dt) / 864e5;
    if (age < -1 || age > 730) return;
    cands.push({ iso: dt.toISOString().slice(0, 10), age: Math.abs(age) });
  };
  for (const m of t.matchAll(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/g)) push(+m[1], +m[2], +m[3]);
  for (const m of t.matchAll(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2}|\d{2})\b/g)) {
    const a = +m[1], b = +m[2], y = +m[3];
    if (a > 12) push(y, b, a); else if (b > 12) push(y, a, b); else { push(y, a, b); push(y, b, a); }
  }
  const mon = '(jan|janv|feb|fev|fevr|mar|mars|apr|avr|may|mai|jun|juin|jul|juil|aug|aou|aout|sep|sept|oct|nov|dec)[a-z]*\\.?';
  for (const m of t.matchAll(new RegExp(`\\b(\\d{1,2})(?:er)?\\s+${mon},?\\s+(20\\d{2})\\b`, 'g'))) push(+m[3], MONTHS[m[2]], +m[1]);
  for (const m of t.matchAll(new RegExp(`\\b${mon}\\s+(\\d{1,2}),?\\s+(20\\d{2})\\b`, 'g'))) push(+m[3], MONTHS[m[1]], +m[2]);
  cands.sort((a, b) => a.age - b.age);
  return cands[0]?.iso || null;
}

function findMerchant(lines) {
  for (const raw of lines.slice(0, 8)) {
    const l = raw.trim();
    const n = norm(l);
    const letters = (l.match(/[A-Za-zÀ-ÿ]/g) || []).length;
    if (letters < 3 || letters / l.replace(/\s/g, '').length < 0.6 || l.length > 40) continue;
    if (/welcome|bienvenue|receipt|recu|facture|invoice|\btel\b|phone|www|http|@|merci|thank|client|copy|copie|order|commande|table|server|serveur/.test(n)) continue;
    const clean = l.replace(/[^\p{L}\p{N} &'’.-]/gu, '').replace(/\s+/g, ' ').trim();
    if (clean.length < 3) continue;
    if (clean !== clean.toUpperCase()) return clean;
    // ALL CAPS → Title Case, but keep short words that are likely acronyms (IGA, SAQ, A&W).
    return clean.split(' ').map((w) => (w.replace(/[^\p{L}]/gu, '').length <= 3 ? w : w.charAt(0) + w.slice(1).toLowerCase())).join(' ');
  }
  return null;
}

// Line items: a name followed by a price, above the subtotal/total. Used to split a bill item by item.
function findItems(lines) {
  const items = [];
  for (const line of lines) {
    const n = norm(line);
    if (RE.sub.test(n) || RE.total.test(n)) break;
    if (RE.tax.test(n) || RE.tip.test(n) || RE.skip.test(n)) continue;
    const amts = amountsIn(line);
    if (!amts.length) continue;
    const price = amts[amts.length - 1];
    if (!(price > 0)) continue;
    // Name = text before the first price, without item codes, quantities and tax flags.
    let name = line.split(/(?<![\d.,])-?\$?\s?\d{1,6}\s?[.,]\s?\d{2}(?!\d)/)[0]
      .replace(/^\s*\d{3,}\s+/, '').replace(/^\s*\d+\s*[x@*]\s*/i, '').replace(/\s+[A-Z]{1,2}\s*$/, '')
      .replace(/[^\p{L}\p{N} &'’().,/-]/gu, ' ').replace(/\s+/g, ' ').trim();
    if ((name.match(/\p{L}/gu) || []).length < 2) continue;
    if (name.length > 40) name = name.slice(0, 40).trim();
    if (name === name.toUpperCase()) name = name.charAt(0) + name.slice(1).toLowerCase();
    items.push({ name, price });
    if (items.length >= 40) break;
  }
  return items;
}

function parseReceipt(text, today = new Date()) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let subtotal = null, totals = [], taxes = [], taxTotal = null, tip = null;
  const all = [];
  lines.forEach((line, i) => {
    const n = norm(line);
    let amts = amountsIn(line);
    // OCR often puts the label and the price on separate lines.
    if (!amts.length && (RE.total.test(n) || RE.sub.test(n) || RE.tax.test(n) || RE.tip.test(n)) && lines[i + 1] && !/[a-z]{3}/i.test(lines[i + 1])) amts = amountsIn(lines[i + 1]);
    const v = amts.length ? amts[amts.length - 1] : null;
    if (v == null) return;
    if (!RE.skip.test(n)) all.push(v);
    if (RE.skip.test(n)) return;
    if (RE.sub.test(n)) { subtotal = v; return; }
    if (RE.tip.test(n) && !/%/.test(line)) { tip = v; return; }
    if (RE.tax.test(n)) {
      if (/total|totale/.test(n)) taxTotal = v; else taxes.push(v);
      return;
    }
    if (RE.total.test(n)) totals.push(v);
  });
  const tax = taxTotal ?? (taxes.length ? Math.round(taxes.reduce((a, b) => a + b, 0) * 100) / 100 : null);
  let total = totals.length ? Math.max(...totals) : null;
  let confidence = total != null ? 'medium' : 'low';
  if (total == null && subtotal != null) total = Math.round((subtotal + (tax || 0) + (tip || 0)) * 100) / 100;
  if (total == null && all.length) total = Math.max(...all.filter((x) => x > 0));
  let taxOut = tax;
  if (total != null && subtotal != null) {
    const expect = subtotal + (tax || 0);
    if (Math.abs(expect - total) < 0.03 || Math.abs(expect + (tip || 0) - total) < 0.03) confidence = 'high';
    // OCR often garbles a tax line; when both totals are known, the difference is more reliable.
    const diff = Math.round((total - subtotal - (tip || 0)) * 100) / 100;
    if (diff >= 0 && diff <= subtotal * 0.3) taxOut = diff || null;
  }
  return {
    total: total != null && total > 0 ? total : null,
    subtotal, tax: taxOut, tip,
    date: findDate(text, today),
    merchant: findMerchant(lines),
    items: findItems(lines),
    confidence,
  };
}

module.exports = { parseReceipt };
