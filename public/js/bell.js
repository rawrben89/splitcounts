import { icon } from './constants.js';
import { $, $$, ago, debounce, esc } from './util.js';
import { ACTIONS, S, api, hooks } from './state.js';
import { navigate } from './router.js';
import { LANG, LOCALE, setLangPref, th, thn, tr, trn } from './i18n.js';

// ════════════════════════════════════════════════════════════
//  Notification bell: what other people did in your groups (added, edited, joined…).
//  The badge counts entries since you last opened the list; it updates live (see startLive).
// ════════════════════════════════════════════════════════════
S.notif = { unread: 0, items: null };

export const bellButton = () => `<button type="button" class="icon-btn bell-btn" data-act="bell" aria-label="${esc(bellLabel())}" aria-haspopup="true">${icon('bell')}<span class="bell-badge"${S.notif.unread ? '' : ' hidden'}>${badgeText()}</span></button>`;
const badgeText = () => (S.notif.unread > 9 ? '9+' : String(S.notif.unread || ''));
const bellLabel = () => (S.notif.unread ? trn(S.notif.unread, 'Notifications: {n} new', 'Notifications: {n} new') : tr('Notifications'));

function paintBadges() {
    for (const b of $$('.bell-btn')) {
        b.setAttribute('aria-label', bellLabel());
        const badge = $('.bell-badge', b);
        badge.textContent = badgeText();
        badge.hidden = !S.notif.unread;
    }
}

export async function loadNotifications() {
    if (!S.user) return;
    try {
        const r = await api('GET', '/api/notifications');
        S.notif = { unread: r.unread, items: r.items };
        paintBadges();
        const open = $('.bell-menu');
        if (open) $('.bell-list', open).innerHTML = listHtml();
    } catch { /* offline: keep what we have */ }
}
hooks.bellRefresh = debounce(loadNotifications, 300);

function listHtml() {
    const items = S.notif.items;
    if (!items) return `<div class="bell-empty"><span class="spin"></span></div>`;
    if (!items.length) return `<div class="bell-empty">${icon('bell')}<strong>${esc(tr('No notifications yet'))}</strong><span>${esc(tr('When others add or change expenses in your groups, you will see it here.'))}</span></div>`;
    return items.map((n) => `<button type="button" class="bell-item${n.unread ? ' unread' : ''}" data-g="${esc(n.groupId)}">
        <span class="bell-emoji" aria-hidden="true">${esc(n.emoji)}</span>
        <span class="bell-tx"><span><strong>${esc(n.actor)}</strong> ${esc(n.text)}</span><small>${esc(n.groupName)} · ${esc(ago(n.at))}</small></span>
        ${n.unread ? `<span class="bell-dot" aria-label="${esc(tr('New'))}"></span>` : ''}
    </button>`).join('');
}

function openBell(btn) {
    const r = btn.getBoundingClientRect();
    const menu = document.createElement('div');
    menu.className = 'menu bell-menu';
    menu.setAttribute('role', 'dialog');
    menu.setAttribute('aria-label', tr('Notifications'));
    menu.style.top = `${r.bottom + 8}px`;
    menu.style.right = `${Math.max(8, window.innerWidth - r.right)}px`;
    menu.innerHTML = `<div class="bell-head"><strong>${esc(tr('Notifications'))}</strong></div><div class="bell-list">${listHtml()}</div>`;
    document.body.appendChild(menu);
    const close = () => { menu.remove(); document.removeEventListener('mousedown', outside, true); window.removeEventListener('resize', close); document.removeEventListener('keydown', esc_); };
    const outside = (e) => { if (!menu.contains(e.target) && !btn.contains(e.target)) close(); };
    const esc_ = (e) => { if (e.key === 'Escape') { close(); btn.focus(); } };
    setTimeout(() => document.addEventListener('mousedown', outside, true));
    window.addEventListener('resize', close);
    document.addEventListener('keydown', esc_);
    menu.addEventListener('click', (e) => {
        const it = e.target.closest('[data-g]');
        if (!it) return;
        close();
        navigate(`/g/${it.dataset.g}/activity`);
    });
    // Opening the list marks everything as seen (the highlight stays until it is opened again).
    const fresh = new Set((S.notif.items || []).filter((n) => n.unread).map((n) => n.id));
    if (S.notif.unread) {
        S.notif.unread = 0;
        paintBadges();
        api('POST', '/api/notifications/seen', {}).catch(() => {});
    }
    loadNotificationsQuietly(fresh);
}
// Refresh the list while it is open without counting the new items as unread again.
async function loadNotificationsQuietly(fresh) {
    try {
        const r = await api('GET', '/api/notifications');
        S.notif.items = r.items.map((n) => ({ ...n, unread: n.unread || fresh.has(n.id) }));
        const open = $('.bell-menu');
        if (open) $('.bell-list', open).innerHTML = listHtml();
    } catch {}
}

ACTIONS['bell'] = (el) => {
    const open = $('.bell-menu');
    if (open) return open.remove();
    $$('.menu').forEach((m) => m.remove());
    openBell(el);
};
