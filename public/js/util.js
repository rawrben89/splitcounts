import { CATS, CAT_INDEX, COLORS } from './constants.js';
import { LANG, LOCALE, setLangPref, th, thn, tr, trn } from './i18n.js';

// ════════════════════════════════════════════════════════════
//  Utilities
// ════════════════════════════════════════════════════════════
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
export { linkify } from './linkify.js';
export const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

export const digitsCache = {};
export function digits(cur) {
    if (!(cur in digitsCache)) {
        try { digitsCache[cur] = new Intl.NumberFormat('en', { style: 'currency', currency: cur }).resolvedOptions().maximumFractionDigits; }
        catch { digitsCache[cur] = 2; }
    }
    return digitsCache[cur];
}
export const fmtCache = {};
export function money(minor, cur, { abs = false, sign = false } = {}) {
    const key = cur;
    if (!fmtCache[key]) fmtCache[key] = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: cur });
    let v = minor / 10 ** digits(cur);
    if (abs) v = Math.abs(v);
    const s = fmtCache[key].format(v);
    return sign && minor > 0 ? '+' + s : s;
}
export function parseAmount(v) {
    if (typeof v === 'number') return v;
    const s = String(v ?? '').trim().replace(/\s/g, '').replace(/,(?=\d{1,2}$)/, '.').replace(/,/g, '');
    if (!s) return NaN;
    return /^-?\d*\.?\d*$/.test(s) ? parseFloat(s) : NaN;
}
export const toMinor = (v, cur) => Math.round(parseAmount(v) * 10 ** digits(cur));
export const majorStr = (minor, cur) => (minor / 10 ** digits(cur)).toFixed(digits(cur));

export function isoDaysAgo(n) { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
export function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function dayLabel(iso) {
    const today = todayISO();
    const y = new Date(); y.setDate(y.getDate() - 1);
    const yIso = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
    if (iso === today) return tr('Today');
    if (iso === yIso) return tr('Yesterday');
    const d = new Date(iso + 'T12:00:00');
    const sameYear = d.getFullYear() === new Date().getFullYear();
    return d.toLocaleDateString(LOCALE, { weekday: 'short', month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
}
export function fullDate(iso) {
    return new Date(iso + 'T12:00:00').toLocaleDateString(LOCALE, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}
export function ago(ts) {
    const s = Math.round((Date.now() - ts) / 1000);
    if (s < 45) return tr('Just now');
    if (s < 3600) return tr('{n} min ago', { n: Math.round(s / 60) });
    if (s < 86400) return tr('{n} h ago', { n: Math.round(s / 3600) });
    if (s < 172800) return tr('yesterday');
    if (s < 604800) return tr('{n} days ago', { n: Math.round(s / 86400) });
    return new Date(ts).toLocaleDateString(LOCALE, { month: 'short', day: 'numeric', year: 'numeric' });
}
export const initials = (name) => {
    const parts = String(name).trim().split(/\s+/).filter(Boolean);
    const a = [...(parts[0] || '?')][0] || '?';
    const b = parts.length > 1 ? [...parts[parts.length - 1]][0] : '';
    return (a + b).toUpperCase();
};
export function av(m, size = 36, extra = '') {
    if (!m) return `<span class="av ghost" style="--s:${size}px">?</span>`;
    return `<span class="av ${extra}" style="--s:${size}px;--c:${COLORS[(m.color || 0) % COLORS.length]}" title="${esc(m.name)}">${esc(initials(m.name))}</span>`;
}
export function avStack(members, max = 4, size = 30) {
    const shown = members.slice(0, max).map((m) => av(m, size)).join('');
    const more = members.length > max ? `<span class="av av-more" style="--s:${size}px">+${members.length - max}</span>` : '';
    return `<div class="av-stack">${shown}${more}</div>`;
}
// Common Canadian stores, checked before generic keywords ("Metro" is a grocer, not the subway).
export const STORE_CATS = [
    ['groceries', ['metro', 'iga', 'maxi', 'provigo', 'super c', 'loblaws', 'sobeys', 'costco', 'walmart', 'adonis', 'avril', 'no frills', 'food basics', 'freshco', 'save-on-foods', 'safeway', 'real canadian superstore', 'superstore', 'marche', 'marché', 'epicerie', 'épicerie', 'fruiterie', 't&t']],
    ['drinks', ['saq', 'lcbo', 'bc liquor', 'beer store', 'nyx', 'depanneur', 'dépanneur']],
    ['health', ['jean coutu', 'pharmaprix', 'shoppers drug mart', 'shoppers', 'uniprix', 'familiprix', 'proxim', 'rexall', 'london drugs', 'pharmacie', 'pharmacy']],
    ['fuel', ['petro-canada', 'petro canada', 'shell', 'esso', 'ultramar', 'irving', 'husky', 'chevron', 'couche-tard', 'couche tard', 'circle k']],
    ['shopping', ['canadian tire', 'home depot', 'rona', 'reno-depot', 'ikea', 'dollarama', 'winners', 'simons', 'best buy', 'staples', 'bureau en gros', 'amazon']],
    ['food', ['tim hortons', 'mcdonald', "mcdonald's", 'starbucks', 'a&w', 'subway', 'st-hubert', 'st hubert', 'harvey', 'poulet rouge', 'second cup', 'boulangerie', 'restaurant', 'resto', 'bistro', 'cafe', 'café', 'pizzeria']],
    ['transport', ['stm', 'exo', 'ttc', 'translink', 'presto', 'opus', 'uber', 'lyft', 'via rail', 'communauto', 'bixi']],
];
export function suggestCategory(title) {
    const low = ` ${String(title).toLowerCase().replace(/\s+/g, ' ')} `;
    for (const [cat, names] of STORE_CATS) if (names.some((n) => low.startsWith(` ${n} `) || low.startsWith(` ${n}`) && /\W/.test(low[n.length + 1] || ' ')) && CATS[cat]) return cat;
    const t = low;
    for (const [w, k] of CAT_INDEX) {
        if (t.includes(` ${w} `) || t.includes(` ${w}s `) || t.startsWith(` ${w}`)) return k;
    }
    return null;
}

// Largest-remainder allocation (mirrors the server).
export function allocate(total, weights) {
    const sum = weights.reduce((a, b) => a + b, 0);
    if (sum <= 0) return null;
    const raw = weights.map((w) => (total * w) / sum);
    const out = raw.map(Math.floor);
    let rest = total - out.reduce((a, b) => a + b, 0);
    const order = raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    for (let k = 0; rest > 0; k = (k + 1) % order.length, rest--) out[order[k][1]]++;
    return out;
}

export async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch {
        const ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch {}
        ta.remove();
        return ok;
    }
}
