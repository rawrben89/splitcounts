import { FR } from './fr.js';

// ════════════════════════════════════════════════════════════
//  Language. English text is the key: tr('Add expense') looks the phrase up in the French dictionary
//  (fr.js) and falls back to English. {placeholders} are filled from vars. trn() picks singular or
//  plural by each language's rule (French uses the singular for 0 and 1).
//  The choice (auto, en, fr) is kept on the device; changing it reloads the app.
// ════════════════════════════════════════════════════════════
const PREF_KEY = 'splitcount-lang';
export function langPref() { try { return localStorage.getItem(PREF_KEY) || 'auto'; } catch { return 'auto'; } }
const browserLang = (typeof navigator !== 'undefined' && navigator.language) || 'en';
const browserFr = /^fr\b/i.test(browserLang);
export const LANG = (() => { const p = langPref(); return p === 'en' || p === 'fr' ? p : (browserFr ? 'fr' : 'en'); })();
// Dates and amounts follow the chosen language, keeping the browser's region when it matches.
export const LOCALE = LANG === 'fr' ? (browserFr ? browserLang : 'fr-CA') : (browserFr ? 'en-CA' : browserLang);
export function setLangPref(p) { try { localStorage.setItem(PREF_KEY, p); } catch {} location.reload(); }

const fill = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : s);
// A key may end in |one to give French its own singular where English uses one form for both ("{n} joined|one").
export function tr(s, vars) { return fill((LANG === 'fr' && FR[s]) || s.replace(/\|one$/, ''), vars); }
export function trn(n, one, other, vars) {
    const singular = LANG === 'fr' ? Math.abs(n) < 2 : n === 1;
    return tr(singular ? one : other, { n, ...vars });
}
// Translate and escape for HTML (text and attributes). Use tr() when vars already hold escaped HTML.
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const th = (s, vars) => tr(s, vars).replace(/[&<>"']/g, (c) => ESC[c]);
export const thn = (n, one, other, vars) => trn(n, one, other, vars).replace(/[&<>"']/g, (c) => ESC[c]);
if (typeof document !== 'undefined') document.documentElement.lang = LANG;
