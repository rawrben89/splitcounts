import { $, $$ } from './util.js';
import { S, hooks } from './state.js';
import { closeAllSheets, closeSheet, sheets } from './ui.js';
import { viewAuth } from './auth.js';
import { viewAdmin } from './admin.js';
import { captureImport, viewHome } from './home.js';
import { viewJoin } from './join.js';
import { startLive, stopLive, viewGroup } from './group.js';
import { openExpenseEditor } from './editor.js';
import { LANG, LOCALE, setLangPref, th, thn, tr, trn } from './i18n.js';

// ════════════════════════════════════════════════════════════
//  Router
// ════════════════════════════════════════════════════════════
export function navigate(path, { replace = false } = {}) {
    if (path === location.pathname + location.search) return route();
    history[replace ? 'replaceState' : 'pushState'](null, '', path);
    route();
}
window.addEventListener('popstate', () => { closeAllSheets(); route(); });

export function route() {
    const p = location.pathname.replace(/\/+$/, '') || '/';
    let m;
    if ((m = p.match(/^\/join\/([\w-]+)$/))) return viewJoin(m[1]);
    if (p === '/import') return captureImport();
    if (!S.user) {
        stopLive();
        if (p === '/signup') return viewAuth('signup');
        if (p !== '/login') history.replaceState(null, '', '/login' + (p !== '/' ? `?next=${encodeURIComponent(p)}` : ''));
        return viewAuth('login');
    }
    if (p === '/login' || p === '/signup') {
        const next = new URLSearchParams(location.search).get('next');
        return navigate(next && next.startsWith('/') && !next.startsWith('//') ? next : '/', { replace: true });
    }
    startLive();
    if ((m = p.match(/^\/g\/([\w-]+)(?:\/(expenses|balances|stats|activity))?$/))) return viewGroup(m[1], m[2] || 'expenses');
    if (p === '/admin') return S.user.isAdmin ? viewAdmin() : navigate('/', { replace: true });
    return viewHome();
}

// Intercept internal links
document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="/"]');
    if (!a || a.target || a.hasAttribute('download') || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    navigate(a.getAttribute('href'));
});

// Topbar border on scroll; extended FAB shrinks to a round button while scrolling down.
export let lastY = 0;
window.addEventListener('scroll', () => {
    const y = window.scrollY;
    const t = $('.topbar'); if (t) t.classList.toggle('scrolled', y > 4);
    const f = $('.fab'); if (f) f.classList.toggle('mini', y > 120 && y > lastY);
    lastY = y;
}, { passive: true });

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sheets.length) {
        const top = sheets[sheets.length - 1];
        if (top.dismissable) { e.preventDefault(); closeSheet(top); }
        return;
    }
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
    if (!typing && !sheets.length && S.data && location.pathname.startsWith('/g/')) {
        if (e.key === 'n' || e.key === 'a') { e.preventDefault(); openExpenseEditor(); }
        if (e.key === '/') { const s = $('#q'); if (s) { e.preventDefault(); s.focus(); } }
    }
});

// ════════════════════════════════════════════════════════════
//  Theme
// ════════════════════════════════════════════════════════════
export function getThemePref() { try { return localStorage.getItem('splitcount-theme') || 'system'; } catch { return 'system'; } }
export function applyTheme(pref = getThemePref()) {
    const dark = pref === 'dark' || (pref === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    for (const m of $$('meta[name="theme-color"]')) m.setAttribute('content', dark ? '#0E0E13' : '#F6F5F2');
}
export function setTheme(pref) { try { localStorage.setItem('splitcount-theme', pref); } catch {} applyTheme(pref); }
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme());
hooks.route = route;
