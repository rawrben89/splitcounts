/* SplitCount client entry. The app is split into ES modules in /js (no build step, CSP-friendly: no inline handlers).
   Modules are listed in dependency order so each one's top-level code runs after what it relies on. */
import './js/constants.js';
import './js/util.js';
import './js/i18n.js';
import './js/ledger.js';
import './js/state.js';
import './js/sync.js';
import './js/ui.js';
import './js/receipts.js';
import './js/router.js';
import './js/bell.js';
import './js/chrome.js';
import './js/auth.js';
import './js/account.js';
import './js/admin.js';
import './js/home.js';
import './js/join.js';
import './js/calc.js';
import './js/group.js';
import './js/tabs.js';
import './js/detail.js';
import './js/editor.js';
import './js/itemsplit.js';
import './js/share.js';
import './js/settings.js';
import './js/offline.js';
import { illo } from './js/constants.js';
import { $, esc } from './js/util.js';
import { S, api } from './js/state.js';
import { applyTheme, route } from './js/router.js';
import { syncOutbox } from './js/offline.js';
import { tr } from './js/i18n.js';

// ════════════════════════════════════════════════════════════
//  Boot
// ════════════════════════════════════════════════════════════
(async function boot() {
    applyTheme();
    try { const me = await api('GET', '/api/me'); S.user = me.user; S.features = me.features || {}; }
    catch (e) {
        $('#app').innerHTML = `<main class="page page-narrow"><div class="card" style="margin-top:40px"><div class="empty">${illo('wifiOff', 'warn')}<h3>${esc(tr('Connection unavailable'))}</h3><p>${esc(e.message)}</p><button type="button" class="btn btn-primary" id="retry">${esc(tr('Try again'))}</button></div></div></main>`;
        $('#retry').addEventListener('click', () => location.reload());
        return;
    }
    route();
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
    setTimeout(syncOutbox, 1500);
})();

// ════════════════════════════════════════════════════════════
//  Auto-update: a tab or home-screen app left open keeps the old code in
//  memory. When the app comes back into view (and every 5 minutes), check
//  the version the server is serving and reload if it changed, but never
//  while a form or dialog is open.
// ════════════════════════════════════════════════════════════
(() => {
    const mine = (document.querySelector('script[src*="app.js?v="]')?.getAttribute('src') || '').match(/v=([a-f0-9]+)/)?.[1];
    if (!mine) return;
    let pending = false, last = 0;
    const busy = () => !!document.querySelector('.sheet, .menu') || document.activeElement?.matches('input, textarea, select');
    const apply = () => { if (pending && !busy() && document.visibilityState === 'visible') location.reload(); };
    async function check() {
        if (pending || Date.now() - last < 30e3) return apply();
        last = Date.now();
        try {
            const html = await (await fetch('/', { cache: 'no-store', credentials: 'same-origin' })).text();
            const live = html.match(/app\.js\?v=([a-f0-9]+)/)?.[1];
            if (live && live !== mine) pending = true;
        } catch { /* offline: try again later */ }
        apply();
    }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    window.addEventListener('focus', check);
    window.addEventListener('popstate', apply);
    document.addEventListener('click', () => setTimeout(apply, 0), true);
    setInterval(check, 5 * 60e3);
})();
