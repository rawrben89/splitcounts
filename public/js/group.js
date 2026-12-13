import { gTint, icon, illo } from './constants.js';
import { $, av, debounce, esc, money } from './util.js';
import { S, api, hooks } from './state.js';
import { readCachedGroup, reapply, useServer } from './sync.js';
import { toast, toastError } from './ui.js';
import { navigate } from './router.js';
import { topbar } from './chrome.js';
import { skeletonRows } from './home.js';
import { computeBalances, groupTotals } from './calc.js';
import { loadActivity, renderActivityTab, renderBalancesTab, renderExpenseList, renderExpensesTab, renderStatsTab } from './tabs.js';
import { LANG, LOCALE, setLangPref, th, thn, tr, trn } from './i18n.js';

// ════════════════════════════════════════════════════════════
//  Live updates: one stream per signed-in user (/api/me/events) tells every open tab when any of the
//  user's groups changes, and when there is something new for the notification bell.
// ════════════════════════════════════════════════════════════
const refreshSoon = debounce(() => refreshGroup(true), 250);
const refreshHomeSoon = debounce(() => { if (location.pathname === '/') hooks.refreshHome?.(); }, 400);
export function startLive() {
    if (S.es || !S.user || typeof EventSource === 'undefined') return;
    const es = new EventSource('/api/me/events');
    S.es = es;
    es.addEventListener('hello', () => {
        setLive(true);
        if (S.data && location.pathname.startsWith('/g/')) refreshSoon();
        hooks.bellRefresh?.();
    });
    es.addEventListener('change', (ev) => {
        const d = JSON.parse(ev.data);
        S.groups = null;
        refreshHomeSoon();
        if (d.groupId !== S.groupId || !S.data) return;
        if (d.deleted) { toast(tr('This group was deleted or you no longer have access')); return navigate('/', { replace: true }); }
        if (d.version > S.data.group.version) refreshSoon();
    });
    es.addEventListener('notify', () => hooks.bellRefresh?.());
    es.onerror = () => setLive(false);
}
export function stopLive() { if (S.es) { S.es.close(); S.es = null; } S.live = false; }
export function setLive(on) { S.live = on; const d = $('#liveDot'); if (d) { d.classList.toggle('off', !on); d.title = on ? tr('Live: changes appear instantly') : tr('Reconnecting…'); } }
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.data && location.pathname.startsWith('/g/')) refreshGroup(true); });

export async function refreshGroup(silent = false) {
    if (!S.groupId) return;
    const id = S.groupId;
    try {
        const before = S.data && S.data.group.version;
        const d = await api('GET', `/api/groups/${encodeURIComponent(id)}`);
        if (d.group.id !== S.groupId) return;
        useServer(d);
        if (d.group.version !== before) {
            renderGroup();
            if (S.tab === 'activity') loadActivity();
        }
    } catch (e) {
        if (e.status === 403 || e.status === 404) { toast(e.message, { error: true }); S.groups = null; navigate('/', { replace: true }); }
        else if (!silent) toastError(e);
    }
}

// After a change: show the group as the server returned it (plus anything still waiting to sync).
export function setData(d) {
    useServer(d);
    renderGroup();
    if (S.tab === 'activity') loadActivity();
}
// After a change to the outbox only.
export function rerender() {
    reapply();
    renderGroup();
}

// ════════════════════════════════════════════════════════════
//  Group: view
// ════════════════════════════════════════════════════════════
export async function viewGroup(id, tab) {
    document.body.classList.remove('no-tabbar');
    const switching = S.groupId !== id;
    S.tab = tab;
    if (switching) {
        S.groupId = id; S.server = null; S.data = null; S.q = ''; S.cat = ''; S.mineOnly = false; S.activity = null;
        // Open from the copy saved on this device, then fetch only what changed since.
        const cached = await readCachedGroup(id);
        if (S.groupId !== id) return;
        if (cached) { useServer(cached); renderGroup(); if (tab === 'activity') loadActivity(); }
        else $('#app').innerHTML = topbar({ left: `<a class="icon-btn" href="/" aria-label="${esc(tr('Back to groups'))}">${icon('back')}</a><span class="sk sk-line lg" style="width:180px"></span>` }) + `<main class="page"><div class="g-layout"><div class="g-main"><div class="tabs desktop"><span class="sk sk-line" style="width:280px;margin:14px 0"></span></div><div class="x-list">${skeletonRows(5)}</div></div><aside class="g-side"><div class="hero sk-hero"></div></aside></div></main>`;
        try {
            const d = await api('GET', `/api/groups/${encodeURIComponent(id)}`);
            if (S.groupId !== id) return;
            const changed = !cached || d.group.version !== cached.group.version;
            useServer(d);
            if (!changed) return;
        } catch (e) {
            if (e.status === 401 || S.groupId !== id) return;
            if (cached && e.status === 0) return; // offline: keep showing the saved copy
            if (cached) { toast(e.message, { error: true }); S.groups = null; return navigate('/', { replace: true }); }
            $('#app').innerHTML = topbar({ left: `<a class="icon-btn" href="/" aria-label="${esc(tr('Back'))}">${icon('back')}</a>` }) + `<main class="page page-narrow"><div class="card"><div class="empty">${illo('lock', 'warn')}<h3>${esc(tr('This group is unavailable'))}</h3><p>${esc(e.message)}</p><a class="btn btn-primary" href="/">${esc(tr('Back to your groups'))}</a></div></div></main>`;
            return;
        }
    }
    renderGroup();
    if (tab === 'activity') loadActivity();
    if (!switching) window.scrollTo({ top: 0 });
}

export function renderGroup() {
    if (!S.data) return;
    const d = S.data; const g = d.group;
    document.title = `${g.name} · SplitCount`;
    const focused = document.activeElement && document.activeElement.id === 'q' ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
    const base = `/g/${esc(g.id)}`;
    const tabs = [['expenses', tr('Expenses'), 'list'], ['balances', tr('Balances'), 'scale'], ['stats', tr('Stats'), 'chart'], ['activity', tr('Activity'), 'clock']];
    const joined = d.members.filter((m) => m.claimed).length;

    $('#app').innerHTML = topbar({
        left: `<a class="icon-btn" href="/" aria-label="${th('Back to groups')}">${icon('back')}</a>
               <button type="button" class="topbar-group" data-act="group-settings" style="text-align:left">
                   <span class="g-emoji" style="--tint:${gTint(g.id)}">${esc(g.emoji)}</span>
                   <span style="min-width:0"><h1>${esc(g.name)}</h1><div class="sub"><span id="liveDot" class="live-dot${S.live ? '' : ' off'}"></span>${thn(d.members.length, '{n} person', '{n} people')} · ${thn(joined, '{n} joined|one', '{n} joined')}</div></span>
               </button>`,
        actions: `<button type="button" class="btn btn-soft btn-sm" data-act="share">${icon('link')}<span class="hide-sm">${th('Invite')}</span></button>
                  <button type="button" class="icon-btn" data-act="group-settings" aria-label="${th('Group settings')}">${icon('gear')}</button>`,
        cls: 'tb-group',
    }) + `
    <main class="page">
        <div class="g-layout">
            <div class="g-main">
                <nav class="tabs desktop" aria-label="${th('Group sections')}">${tabs.map(([k, l, ic]) => `<a class="tab" href="${base}${k === 'expenses' ? '' : '/' + k}" ${S.tab === k ? 'aria-current="page"' : ''}>${icon(ic)}${esc(l)}</a>`).join('')}</nav>
                ${g.archived ? `<div class="arch-banner">${icon('archive')}<span><strong>${th('This group is archived')}</strong><small>${th('It is hidden from your home screen. Everything still works.')}</small></span><button type="button" class="btn btn-secondary btn-sm" data-act="unarchive">${th('Unarchive')}</button></div>` : ''}
                <div id="tabBody" class="fade-in">${renderTab()}</div>
            </div>
            <aside class="g-side">${renderHero()}${renderSideMembers()}</aside>
        </div>
    </main>
    <nav class="tabbar" aria-label="${th('Group sections')}">${tabs.map(([k, l, ic]) => `<a href="${base}${k === 'expenses' ? '' : '/' + k}" ${S.tab === k ? 'aria-current="page"' : ''}>${icon(ic)}${esc(l)}</a>`).join('')}</nav>
    <button type="button" class="fab" data-act="add-expense" aria-label="${th('Add expense')}">${icon('plus')}<span>${th('Add expense')}</span></button>`;

    // mobile: hero above content on expenses & balances
    if (window.matchMedia('(max-width: 960px)').matches) {
        const side = $('.g-side'); const main = $('.g-main');
        if (S.tab === 'expenses') main.prepend(side); else side.remove();
        side.style.marginBottom = '18px';
    }
    bindTab();
    animateHero();
    if (focused) { const q = $('#q'); if (q) { q.focus(); q.setSelectionRange(...focused); } }
}

export function renderHero() {
    const d = S.data; const cur = d.group.currency;
    const bal = computeBalances();
    const mine = bal[d.meId] || 0;
    const t = groupTotals();
    const status = mine > 0 ? th('You are owed') : mine < 0 ? th('You owe') : d.expenses.length ? th('All balances are settled') : th('No expenses yet');
    const chip = mine > 0 ? `<span class="hero-chip up">${icon('up')}</span>` : mine < 0 ? `<span class="hero-chip down">${icon('down')}</span>` : `<span class="hero-chip">${icon('check')}</span>`;
    return `<section class="hero">
        <div class="hero-pattern" aria-hidden="true"></div>
        <div class="eyebrow">${th('Your balance')}</div>
        <div class="amount num" id="heroAmt" data-v="${Math.abs(mine)}">${money(Math.abs(mine), cur)}</div>
        <div class="status">${chip}${status}</div>
        <div class="hero-stats">
            <div><div class="l">${th('Group spending')}</div><div class="v num">${money(t.spent, cur)}</div></div>
            <div><div class="l">${th('Your share')}</div><div class="v num">${money(t.myShare, cur)}</div></div>
        </div>
        <div class="hero-actions">
            <button type="button" class="btn solid hide-sm-fab" data-act="add-expense">${icon('plus')}${th('Expense')}</button>
            <button type="button" class="btn" data-act="settle-up">${icon('check')}${th('Settle up')}</button>
        </div>
    </section>`;
}

// Count the hero balance up/down from its previous value.
export const heroLast = {};
export function animateHero() {
    const el = $('#heroAmt'); if (!el || !S.data) return;
    const to = +el.dataset.v; const key = S.data.group.id; const from = heroLast[key];
    heroLast[key] = to;
    if (from === undefined || from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cur = S.data.group.currency; const t0 = performance.now(); const dur = 650;
    const step = (t) => {
        const k = Math.min(1, (t - t0) / dur); const e = 1 - Math.pow(1 - k, 3);
        el.textContent = money(Math.round(from + (to - from) * e), cur);
        if (k < 1 && document.contains(el)) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
}

export function renderSideMembers() {
    const d = S.data; const bal = computeBalances(); const cur = d.group.currency;
    return `<section class="card side-card side-members">
        <div class="section-head"><h2>${th('People')}</h2><button type="button" class="btn btn-ghost btn-sm" data-act="share">${icon('plus')}${th('Invite')}</button></div>
        ${d.members.map((m) => {
            const b = bal[m.id] || 0;
            return `<div class="m-row">${av(m, 34)}<span class="nm">${esc(m.name)}${m.isMe ? ` <span class="badge primary">${th('You')}</span>` : ''}<small>${m.claimed ? (m.isOwner ? th('Owner') : th('Joined')) : th('Not joined yet')}</small></span><span class="bv num ${b > 0 ? 'pos' : b < 0 ? 'neg' : 'muted'}">${b === 0 ? th('Settled') : money(b, cur, { sign: true })}</span></div>`;
        }).join('')}
    </section>`;
}

export function renderTab() {
    switch (S.tab) {
        case 'balances': return renderBalancesTab();
        case 'stats': return renderStatsTab();
        case 'activity': return renderActivityTab();
        default: return renderExpensesTab();
    }
}

export function bindTab() {
    const q = $('#q');
    if (q) q.addEventListener('input', () => { S.q = q.value; $('#xlist').innerHTML = renderExpenseList(); });
    const cat = $('#catFilter');
    if (cat) cat.addEventListener('change', () => { S.cat = cat.value; $('#xlist').innerHTML = renderExpenseList(); });
    const simp = $('#simplify');
    if (simp) simp.addEventListener('change', () => { S.simplify = simp.checked; localStorage.setItem('splitcount-simplify', simp.checked ? '1' : '0'); $('#tabBody').innerHTML = renderBalancesTab(); bindTab(); });
    document.querySelectorAll('[data-my-view]').forEach((b) => b.addEventListener('click', () => {
        S.myView = b.dataset.myView; localStorage.setItem('splitcount-my-view', S.myView);
        $('#tabBody').innerHTML = renderBalancesTab(); bindTab();
    }));
    const comb = $('#combine');
    if (comb) comb.addEventListener('change', () => { S.combine = comb.checked; localStorage.setItem('splitcount-combine-couples', comb.checked ? '1' : '0'); $('#tabBody').innerHTML = renderBalancesTab(); bindTab(); });
}
