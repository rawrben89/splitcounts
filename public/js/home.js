import { CURRENCIES, GROUP_EMOJI, I, gTint, icon, illo } from './constants.js';
import { $, $$, av, avStack, esc, money } from './util.js';
import { ACTIONS, S, api, hooks } from './state.js';
import { openSheet, promptDialog, toast, toastError, withBusy } from './ui.js';
import { navigate, route } from './router.js';
import { topbar } from './chrome.js';
import { renderGroup } from './group.js';
import { openShare } from './share.js';
import { LANG, LOCALE, setLangPref, th, thn, tr, trn } from './i18n.js';

// ════════════════════════════════════════════════════════════
//  Home
// ════════════════════════════════════════════════════════════
export async function loadGroups() {
    const r = await api('GET', '/api/groups');
    S.groups = r.groups;
    return r.groups;
}

export async function viewHome() {
    document.title = 'SplitCount';
    document.body.classList.add('no-tabbar');
    S.data = null; S.server = null; S.groupId = null;
    if (!S.groups) $('#app').innerHTML = topbar({ left: `<a class="brand" href="/"><span class="brand-mark"></span>SplitCount</a>` }) + `<main class="page no-tabbar"><div class="hello"><span class="sk sk-line lg" style="width:220px"></span></div><div class="overview"><div class="card ov-card sk sk-card"></div><div class="card ov-card sk sk-card"></div><div class="card ov-card sk sk-card"></div></div><div class="group-grid" style="margin-top:28px">${'<div class="card sk sk-card tall"></div>'.repeat(3)}</div></main>`;
    try { await loadGroups(); } catch (e) { if (e.status !== 401) toastError(e); return; }
    if (location.pathname !== '/') return;
    renderHome();
}

// Live: another member changed one of your groups while you look at the list.
hooks.refreshHome = async () => {
    try { await loadGroups(); } catch { return; }
    if (location.pathname === '/' && S.user) renderHome();
};

export function renderHome() {
    const groups = S.groups || [];
    const byCur = {};
    for (const g of groups) {
        const c = (byCur[g.currency] ||= { owed: 0, owe: 0 });
        if (g.myBalance > 0) c.owed += g.myBalance; else c.owe -= g.myBalance;
    }
    const curs = Object.keys(byCur);
    const mainCur = curs.sort((a, b) => (byCur[b].owed + byCur[b].owe) - (byCur[a].owed + byCur[a].owe))[0] || 'USD';
    const totals = byCur[mainCur] || { owed: 0, owe: 0 };
    const net = totals.owed - totals.owe;
    const multi = curs.length > 1;
    const first = S.user.name.split(' ')[0];
    const active = groups.filter((g) => !g.archived);
    const archived = groups.filter((g) => g.archived);
    const pending = sessionStorage.getItem('sc-import');
    let pendingCount = 0;
    try { pendingCount = pending ? JSON.parse(pending).length : 0; } catch {}

    $('#app').innerHTML = topbar({
        left: `<a class="brand" href="/"><span class="brand-mark"></span>SplitCount</a>`,
        actions: `<button type="button" class="btn btn-primary btn-sm hide-sm" data-act="new-group">${icon('plus')}${th('New group')}</button>`,
    }) + `
    <main class="page no-tabbar fade-in">
        ${pendingCount ? `<div class="banner"><span class="b-ic">${icon('upload')}</span><div class="b-tx"><strong>${thn(pendingCount, '{n} group from the old SplitCounts app', '{n} groups from the old SplitCounts app')}</strong>${th('Import them into your account so you can share them.')}</div><button type="button" class="btn btn-sm btn-secondary" data-act="import-dismiss">${th('Dismiss')}</button><button type="button" class="btn btn-sm btn-primary" data-act="import-run">${th('Import')}</button></div>` : ''}
        <div class="hello"><h1>${th('Welcome back, {name}', { name: first })}</h1><p>${groups.length ? thn(groups.length, 'You are a member of {n} group.', 'You are a member of {n} groups.') : th('Create your first group to get started.')}</p></div>
        ${groups.length ? `
        <section class="ov-hero ${net > 0 ? 'is-pos' : net < 0 ? 'is-neg' : 'is-zero'}">
            <div class="hero-pattern" aria-hidden="true"></div>
            <div class="ov-top">
                <div style="min-width:0">
                    <div class="eyebrow">${th('Overall balance')}${multi ? ` · ${mainCur}` : ''}</div>
                    <div class="big num">${net === 0 ? th('All settled up') : money(net, mainCur, { abs: true })}</div>
                    <div class="sub">${net > 0 ? th('In total, you are owed') : net < 0 ? th('In total, you owe') : th('You have no outstanding balances')}</div>
                </div>
                <span class="ov-badge">${icon(net > 0 ? 'up' : net < 0 ? 'down' : 'check')}</span>
            </div>
            <div class="ov-split">
                <div><span class="l"><i class="dot pos"></i>${th('Owed to you')}</span><strong class="num">${money(totals.owed, mainCur)}</strong></div>
                <div><span class="l"><i class="dot neg"></i>${th('You owe')}</span><strong class="num">${money(totals.owe, mainCur)}</strong></div>
            </div>
        </section>
        <div class="section-head"><h2>${th('Your groups')} <span class="count">${active.length}</span></h2><button type="button" class="btn btn-ghost btn-sm" data-act="join-link">${icon('link')}${th('Join with a link')}</button></div>
        <div class="group-grid">
            ${active.map(groupCard).join('')}
            <button type="button" class="g-card new" data-act="new-group"><span class="plus">${icon('plus')}</span><span><strong>${th('Create a new group')}</strong><small>${th('For a trip, a household or an event')}</small></span></button>
        </div>
        ${archived.length ? `<details class="archived" ${S.showArchived ? 'open' : ''}>
            <summary>${icon('archive')}<span>${th('Archived groups')}</span><span class="count">${archived.length}</span>${icon('right')}</summary>
            <div class="group-grid">${archived.map(groupCard).join('')}</div>
        </details>` : ''}` : `
        <div class="card"><div class="empty">
            ${illo('users')}
            <h3>${th('No groups yet')}</h3>
            <p>${th('Create a group for a trip, a shared household or an event, then invite members with a link.')}</p>
            <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center">
                <button type="button" class="btn btn-primary btn-lg" data-act="new-group">${icon('plus')}${th('Create a group')}</button>
                <button type="button" class="btn btn-secondary btn-lg" data-act="join-link">${icon('link')}${th('I have an invite link')}</button>
            </div>
        </div></div>`}
    </main>
    <button type="button" class="fab" data-act="new-group" aria-label="${th('New group')}" style="bottom:calc(20px + var(--safe-b))">${icon('plus')}<span>${th('New group')}</span></button>`;
}

export function skeletonRows(n = 4) {
    return Array.from({ length: n }, () => `<div class="x-row sk-row"><span class="sk sk-tile"></span><span class="x-main"><span class="sk sk-line" style="width:${45 + Math.random() * 30}%"></span><span class="sk sk-line sm" style="width:${25 + Math.random() * 20}%"></span></span><span class="sk sk-line" style="width:64px"></span></div>`).join('');
}

export function groupCard(g) {
    const b = g.myBalance;
    const state = b > 0 ? 'pos' : b < 0 ? 'neg' : 'zero';
    return `<a class="g-card" href="/g/${esc(g.id)}">
        <span class="g-emoji" style="--tint:${gTint(g.id)}">${esc(g.emoji)}</span>
        <span class="g-main">
            <h3>${esc(g.name)}</h3>
            <span class="meta">${thn(g.members.length, '{n} person', '{n} people')} · ${thn(g.expenseCount, '{n} expense', '{n} expenses')}</span>
            <span class="g-avs">${avStack(g.members, 5, 24)}</span>
        </span>
        <span class="g-bal ${state}">
            ${b === 0 ? `<span class="l">${icon('check')}${th('Settled')}</span>` : `<span class="l">${b > 0 ? th('You are owed') : th('You owe')}</span><span class="v num">${money(b, g.currency, { abs: true })}</span>`}
        </span>
    </a>`;
}

ACTIONS['new-group'] = () => openCreateGroup();
document.addEventListener('toggle', (e) => { if (e.target.matches?.('details.archived')) S.showArchived = e.target.open; }, true);
export async function setArchived(gid, archived) {
    try {
        await api('POST', `/api/groups/${encodeURIComponent(gid)}/archive`, { archived });
        if (S.data && S.data.group.id === gid) S.data.group.archived = archived;
        S.groups = null;
        toast(archived ? tr('Group archived. It is still available under “Archived groups”.') : tr('Group restored to your groups'), { ic: 'archive' });
        return true;
    } catch (ex) { toastError(ex); return false; }
}
ACTIONS['unarchive'] = async () => { if (await setArchived(S.groupId, false)) renderGroup(); };
ACTIONS['join-link'] = async () => {
    const v = await promptDialog({ title: tr('Join a group'), label: tr('Paste the invite link'), placeholder: `${location.origin}/join/…`, confirm: tr('Continue'), max: 300 });
    if (!v) return;
    const m = v.match(/join\/([\w-]+)/) || v.match(/^([\w-]{8,})$/);
    if (!m) return toast(tr("That doesn't look like a SplitCount invite link"), { error: true });
    navigate(`/join/${m[1]}`);
};
ACTIONS['import-dismiss'] = () => { sessionStorage.removeItem('sc-import'); renderHome(); };
ACTIONS['import-run'] = (btn) => withBusy(btn, async () => {
    try {
        const groups = JSON.parse(sessionStorage.getItem('sc-import') || '[]');
        const r = await api('POST', '/api/import', { groups });
        sessionStorage.removeItem('sc-import');
        toast(trn(r.ids.length, 'Imported {n} group', 'Imported {n} groups'), { ic: 'sparkles' });
        await loadGroups(); renderHome();
    } catch (e) { toastError(e); }
});

export function captureImport() {
    const m = location.hash.match(/data=([^&]+)/);
    if (m) {
        try {
            const json = decodeURIComponent(escape(atob(decodeURIComponent(m[1]))));
            const groups = JSON.parse(json);
            if (Array.isArray(groups) && groups.length) sessionStorage.setItem('sc-import', JSON.stringify(groups));
        } catch { toast(tr("Couldn't read the saved groups"), { error: true }); }
    }
    history.replaceState(null, '', '/');
    route();
}

// Create group
export function openCreateGroup() {
    let emoji = '✈️';
    const people = [];
    const curGuess = (() => {
        try {
            const region = (navigator.language.split('-')[1] || '').toUpperCase();
            const map = { US: 'USD', CA: 'CAD', GB: 'GBP', AU: 'AUD', NZ: 'NZD', JP: 'JPY', IN: 'INR', CH: 'CHF', SE: 'SEK', NO: 'NOK', DK: 'DKK', MX: 'MXN', BR: 'BRL', SG: 'SGD', HK: 'HKD', KR: 'KRW', CN: 'CNY', ZA: 'ZAR', PL: 'PLN' };
            if (map[region]) return map[region];
            if (['DE', 'FR', 'ES', 'IT', 'NL', 'BE', 'AT', 'PT', 'IE', 'FI', 'GR'].includes(region)) return 'EUR';
        } catch {}
        return 'USD';
    })();
    openSheet({
        title: tr('New group'), cls: 'wide gs-sheet',
        body: `
        <form id="cgForm">
            <div class="form-error" id="cgErr"></div>
            <section class="gs-card">
                <div class="gs-card-head"><span class="gs-ic">${icon('sparkles')}</span><h3>${th('Group')}</h3></div>
                <div class="gs-ident">
                    <button type="button" class="g-emoji gs-emoji" id="cg-emoji-btn" aria-label="${th('Choose icon')}">${emoji}<span class="gs-emoji-edit">${icon('edit')}</span></button>
                    <div class="field" style="flex:1;margin:0"><label for="cg-name">${th('Group name')}</label><input class="input" id="cg-name" maxlength="60" placeholder="${th('e.g. Chalet 2027, Roommates')}"></div>
                </div>
                <div class="field hidden" id="cg-emoji-wrap"><div class="emoji-grid">${GROUP_EMOJI.map((e) => `<button type="button" data-e="${e}" aria-pressed="${e === emoji}">${e}</button>`).join('')}</div></div>
                <div class="field" style="margin-bottom:0"><label for="cg-cur">${th('Currency')}</label><select class="select" id="cg-cur">${CURRENCIES.map(([c, n]) => `<option value="${c}"${c === curGuess ? ' selected' : ''}>${c} · ${esc(n)}</option>`).join('')}</select></div>
            </section>
            <section class="gs-card">
                <div class="gs-card-head"><span class="gs-ic">${icon('users')}</span><h3>${th('People')}</h3></div>
                <div class="field"><label for="cg-me">${th('Your name in this group')}</label><input class="input" id="cg-me" maxlength="40" value="${esc(S.user.name)}"></div>
                <div class="field" style="margin-bottom:0"><label for="cg-people">${th('Who else is in?')}</label>
                    <div class="chip-input" id="cg-chips"><input id="cg-people" placeholder="${th('Type a name, then press Enter')}" maxlength="40" autocomplete="off"></div>
                    <span class="hint">${th('Add everyone now, even people without an account. When they open the invite link, they pick their name.')}</span>
                </div>
            </section>
        </form>`,
        foot: `<span class="spacer"></span><button type="button" class="btn btn-secondary" data-close>${th('Cancel')}</button><button type="submit" form="cgForm" class="btn btn-primary">${th('Create group')}</button>`,
        onMount(el, close) {
            const chips = $('#cg-chips', el); const pin = $('#cg-people', el);
            const renderChips = () => {
                $$('.chip', chips).forEach((c) => c.remove());
                pin.insertAdjacentHTML('beforebegin', people.map((p, i) => `<span class="chip">${av({ name: p, color: i + 1 }, 22)}${esc(p)}<button type="button" class="x" data-rm="${i}" aria-label="${th('Remove {name}', { name: p })}">${icon('x')}</button></span>`).join(''));
            };
            const addPerson = () => {
                const v = pin.value.replace(/,/g, ' ').trim().replace(/\s+/g, ' ');
                if (!v) return false;
                const me = $('#cg-me', el).value.trim().toLowerCase();
                if (people.some((p) => p.toLowerCase() === v.toLowerCase()) || v.toLowerCase() === me) { toast(tr('{name} is already added', { name: v })); pin.value = ''; return true; }
                people.push(v); pin.value = ''; renderChips(); return true;
            };
            pin.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addPerson(); }
                if (e.key === 'Backspace' && !pin.value && people.length) { people.pop(); renderChips(); }
            });
            pin.addEventListener('blur', addPerson);
            chips.addEventListener('click', (e) => { const b = e.target.closest('[data-rm]'); if (b) { people.splice(+b.dataset.rm, 1); renderChips(); } else pin.focus(); });
            $('#cg-emoji-btn', el).addEventListener('click', () => $('#cg-emoji-wrap', el).classList.toggle('hidden'));
            $('#cg-emoji-wrap', el).addEventListener('click', (e) => {
                const b = e.target.closest('[data-e]'); if (!b) return;
                emoji = b.dataset.e; $('#cg-emoji-btn', el).firstChild.textContent = emoji;
                $$('[data-e]', el).forEach((x) => x.setAttribute('aria-pressed', x === b));
                $('#cg-emoji-wrap', el).classList.add('hidden');
            });
            $('#cg-name', el).addEventListener('input', (e) => {
                if (emoji !== '✈️' && !$('#cg-emoji-wrap', el).dataset.auto) return;
                const t = e.target.value.toLowerCase();
                const guess = /flat|apartment|house|home|rent|roommate|appart|maison|loyer|coloc/.test(t) ? '🏠' : /dinner|lunch|food|pizza|brunch|souper|dîner|resto|bouffe/.test(t) ? '🍕' : /ski|snow|neige/.test(t) ? '⛷️' : /beach|island|plage|île/.test(t) ? '🏖️' : /camp/.test(t) ? '🏕️' : /party|birthday|bachelor|fête|anniv|party/.test(t) ? '🎉' : /road|car|route|auto/.test(t) ? '🚗' : /family|famille/.test(t) ? '👨‍👩‍👧' : /work|office|travail|bureau/.test(t) ? '💼' : '✈️';
                emoji = guess; $('#cg-emoji-btn', el).firstChild.textContent = guess; $('#cg-emoji-wrap', el).dataset.auto = '1';
            });
            $('#cg-emoji-wrap', el).addEventListener('click', () => delete $('#cg-emoji-wrap', el).dataset.auto, true);
            $('#cgForm', el).addEventListener('submit', async (e) => {
                e.preventDefault(); addPerson();
                const err = $('#cgErr', el); err.textContent = '';
                const name = $('#cg-name', el).value.trim();
                if (!name) { err.textContent = tr('Give your group a name'); return $('#cg-name', el).focus(); }
                await withBusy($('.sheet-foot .btn-primary', el), async () => {
                    try {
                        const r = await api('POST', '/api/groups', { name, emoji, currency: $('#cg-cur', el).value, myName: $('#cg-me', el).value.trim(), members: people });
                        close();
                        S.groups = null;
                        await navigate(`/g/${r.id}`);
                        setTimeout(() => openShare(true), 350);
                    } catch (ex) { err.textContent = ex.message; }
                });
            });
        },
    });
}
