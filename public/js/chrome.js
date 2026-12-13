import { icon } from './constants.js';
import { $, $$, av, esc } from './util.js';
import { ACTIONS, S, api } from './state.js';
import { stopLive } from './group.js';
import { getThemePref, navigate, setTheme } from './router.js';
import { openAccount } from './account.js';
import { bellButton } from './bell.js';
import { LANG, LOCALE, setLangPref, th, thn, tr, trn } from './i18n.js';

// ════════════════════════════════════════════════════════════
//  Shared chrome
// ════════════════════════════════════════════════════════════
export function topbar({ left, actions = '', cls = '' }) {
    return `<header class="topbar${cls ? ' ' + cls : ''}${window.scrollY > 4 ? ' scrolled' : ''}"><div class="topbar-inner">
        <div class="topbar-title">${left}</div>
        <div class="topbar-actions">${actions}${bellButton()}<button type="button" class="me-btn" data-act="me-menu" aria-label="${esc(tr('Account menu'))}">${av({ name: S.user.name, color: 0 }, 36)}</button></div>
    </div></header>`;
}

export function openMeMenu(btn) {
    const r = btn.getBoundingClientRect();
    const menu = document.createElement('div');
    menu.className = 'menu';
    menu.style.top = `${r.bottom + 8}px`;
    menu.style.right = `${Math.max(8, window.innerWidth - r.right)}px`;
    const pref = getThemePref();
    menu.innerHTML = `
        <div class="menu-head"><strong>${esc(S.user.name)}</strong><span>${esc(S.user.email)}</span></div>
        <a class="menu-item" href="/">${icon('users')} ${esc(tr('Your groups'))}</a>
        <button type="button" class="menu-item" data-m="account">${icon('user')} ${esc(tr('Account settings'))}</button>
        ${S.user.isAdmin ? `<a class="menu-item" href="/admin">${icon('shield')} ${esc(tr('Manage users'))}</a>` : ''}
        <div class="menu-sep"></div>
        <div class="eyebrow" style="padding:4px 12px 0">${esc(tr('Appearance'))}</div>
        <div class="menu-theme">${['system', 'light', 'dark'].map((t) => `<button type="button" data-theme-set="${t}" aria-pressed="${pref === t}">${esc(tr(t[0].toUpperCase() + t.slice(1)))}</button>`).join('')}</div>
        <div class="menu-sep"></div>
        <button type="button" class="menu-item danger" data-m="logout">${icon('logout')} ${esc(tr('Log out'))}</button>`;
    document.body.appendChild(menu);
    const close = () => { menu.remove(); document.removeEventListener('mousedown', outside, true); window.removeEventListener('resize', close); };
    const outside = (e) => { if (!menu.contains(e.target) && !btn.contains(e.target)) close(); };
    setTimeout(() => document.addEventListener('mousedown', outside, true));
    window.addEventListener('resize', close);
    menu.addEventListener('click', async (e) => {
        const t = e.target.closest('[data-theme-set]');
        if (t) { setTheme(t.dataset.themeSet); $$('[data-theme-set]', menu).forEach((b) => b.setAttribute('aria-pressed', b === t)); return; }
        const m = e.target.closest('[data-m], a');
        if (!m) return;
        close();
        if (m.dataset.m === 'account') openAccount();
        if (m.dataset.m === 'logout') {
            await api('POST', '/api/auth/logout').catch(() => {});
            if (window.caches) caches.delete('sc-data-v1').catch(() => {});
            S.user = null; S.groups = null; S.data = null; S.server = null; S.groupId = null; stopLive();
            navigate('/login');
        }
    });
}

// Global click delegation for data-act buttons
document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.closest('.menu')) return;
    const fn = ACTIONS[el.dataset.act];
    if (fn) { e.preventDefault(); fn(el, e); }
});
ACTIONS['me-menu'] = (el) => { const open = $('.menu:not(.bell-menu)'); $$('.menu').forEach((m) => m.remove()); if (!open) openMeMenu(el); };
