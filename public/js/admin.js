import { icon } from './constants.js';
import { $, $$, ago, av, debounce, esc } from './util.js';
import { S, api } from './state.js';
import { confirmDialog, openSheet, toast, toastError, withBusy } from './ui.js';
import { topbar } from './chrome.js';
import { copyWithFeedback } from './share.js';
import { LANG, LOCALE, setLangPref, th, thn, tr, trn } from './i18n.js';

// ════════════════════════════════════════════════════════════
//  Admin: user management
// ════════════════════════════════════════════════════════════
export const AD = { q: '', users: [], stats: null, filter: 'all' };
export async function viewAdmin() {
    document.title = `${tr('Manage users')} · SplitCount`;
    document.body.classList.add('no-tabbar');
    S.data = null; S.server = null; S.groupId = null;
    $('#app').innerHTML = topbar({ left: `<a class="icon-btn" href="/" aria-label="${th('Back to your groups')}">${icon('back')}</a><div class="topbar-group" style="cursor:default"><span class="g-emoji adm-emoji">${icon('shield')}</span><span style="min-width:0"><h1>${th('Manage users')}</h1><div class="sub">${th('Administrator')}</div></span></div>` })
        + `<main class="page no-tabbar fade-in adm">
            <div class="adm-stats" id="admStats">${'<div class="card adm-stat sk"></div>'.repeat(4)}</div>
            <div class="adm-toolbar">
                <label class="adm-search">${icon('search')}<input id="admQ" type="search" placeholder="${th('Search by name or email')}" value="${esc(AD.q)}" autocomplete="off" aria-label="${th('Search users')}"></label>
                <div class="segmented adm-filter" role="group" aria-label="${th('Filter')}">
                    ${[['all', tr('All')], ['active', tr('Active')], ['disabled', tr('Disabled')]].map(([k, l]) => `<button type="button" data-af="${k}" aria-pressed="${AD.filter === k}">${esc(l)}</button>`).join('')}
                </div>
                <button type="button" class="btn btn-primary" id="admAdd">${icon('userPlus')}<span class="hide-sm">${th('Add user')}</span><span class="show-sm">${th('Add')}</span></button>
            </div>
            <div class="card adm-list" id="admList"><div class="adm-empty">${th('Loading…')}</div></div>
            <div class="section-head" style="margin-top:26px"><h2>${th('Backups')}</h2><button type="button" class="btn btn-secondary btn-sm" id="bkNow">${icon('database')}${th('Back up now')}</button></div>
            <div class="card bk-card" id="bkCard"><div class="adm-empty">${th('Loading…')}</div></div>
        </main>`;
    const fmtSize = (b) => (b > 1048576 ? tr('{n} MB', { n: (b / 1048576).toLocaleString(LOCALE, { maximumFractionDigits: 1 }) }) : tr('{n} KB', { n: Math.max(1, Math.round(b / 1024)) }));
    const renderBk = (r) => {
        const last = r.backups[0];
        $('#bkCard').innerHTML = `<div class="bk-head"><span class="bk-ic ${last && Date.now() - last.createdAt < 26 * 3600e3 ? 'ok' : 'warn'}">${icon(last ? 'check' : 'alert')}</span>
            <div><strong>${last ? th('Last backup: {when}', { when: ago(last.createdAt) }) : th('No backup yet')}</strong>
            <small>${th(r.external ? 'Automatic every 24 hours · newest {keep} kept · {n} stored in the backups folder on the server' : 'Automatic every 24 hours · newest {keep} kept · {n} stored', { keep: r.keep, n: r.backups.length })}</small></div></div>
            ${r.backups.length ? `<div class="bk-list">${r.backups.slice(0, 5).map((b) => `<a class="bk-row" href="/api/admin/backups/${encodeURIComponent(b.name)}" download>${icon('download')}<span>${esc(new Date(b.createdAt).toLocaleString(LOCALE, { dateStyle: 'medium', timeStyle: 'short' }))}</span><small>${fmtSize(b.size)}</small></a>`).join('')}</div>` : ''}`;
    };
    const loadBk = () => api('GET', '/api/admin/backups').then(renderBk).catch((ex) => { $('#bkCard').innerHTML = `<div class="adm-empty">${esc(ex.message)}</div>`; });
    $('#bkNow').addEventListener('click', (ev) => withBusy(ev.currentTarget, async () => {
        try { renderBk(await api('POST', '/api/admin/backups')); toast(tr('Backup created'), { ic: 'database' }); } catch (ex) { toastError(ex); }
    }));
    loadBk();
    const load = debounce(async () => {
        try {
            const r = await api('GET', `/api/admin/users${AD.q ? `?q=${encodeURIComponent(AD.q)}` : ''}`);
            AD.users = r.users; AD.stats = r.stats; renderAdmin();
        } catch (e) { toastError(e); }
    }, 200);
    $('#admQ').addEventListener('input', (e) => { AD.q = e.target.value.trim(); load(); });
    $('.adm-filter').addEventListener('click', (e) => { const b = e.target.closest('[data-af]'); if (!b) return; AD.filter = b.dataset.af; $$('[data-af]').forEach((x) => x.setAttribute('aria-pressed', x === b)); renderAdmin(); });
    $('#admAdd').addEventListener('click', () => openAdminAdd(load));
    $('#admList').addEventListener('click', (e) => { const r = e.target.closest('[data-uid]'); if (r) openAdminUser(r.dataset.uid, load); });
    load();
}
export function renderAdmin() {
    const st = AD.stats;
    if (!$('#admStats')) return;
    if (st) $('#admStats').innerHTML = [['users', tr('Users'), st.users], ['clock', tr('Active this week'), st.active], ['list', tr('Groups'), st.groups], ['receipt', tr('Expenses'), st.expenses]]
        .map(([ic, l, v]) => `<div class="card adm-stat"><span class="adm-stat-ic">${icon(ic)}</span><div><div class="adm-stat-v num">${v.toLocaleString(LOCALE)}</div><div class="adm-stat-l">${esc(l)}</div></div></div>`).join('');
    const week = Date.now() - 7 * 864e5;
    const list = AD.users.filter((u) => AD.filter === 'all' || (AD.filter === 'disabled' ? u.disabled : !u.disabled && u.lastSeen > week));
    $('#admList').innerHTML = list.length ? list.map((u) => `<button type="button" class="adm-row" data-uid="${esc(u.id)}">
            ${av({ name: u.name, color: 0 }, 40)}
            <span class="adm-main"><span class="adm-name">${esc(u.name)}${u.isAdmin ? ` <span class="badge primary">${th('Admin')}</span>` : ''}${u.disabled ? ` <span class="badge neg">${th('Disabled')}</span>` : ''}${u.id === S.user.id ? ` <span class="badge">${th('You')}</span>` : ''}</span>
                <span class="adm-email">${esc(u.email)}</span>
                <span class="adm-sub">${thn(u.groups, '{n} group', '{n} groups')} · ${u.lastSeen ? th('Active: {when}', { when: ago(u.lastSeen) }) : th('Never active')}</span></span>
            <span class="adm-meta"><span>${thn(u.groups, '{n} group', '{n} groups')}</span><span class="muted">${u.lastSeen ? th('Active: {when}', { when: ago(u.lastSeen) }) : th('Never active')}</span></span>
            <span class="adm-chev">${icon('right')}</span>
        </button>`).join('') : `<div class="adm-empty">${AD.q ? th('No users match your search.') : th('No users in this view.')}</div>`;
}
export function showTempPassword(u, password, title) {
    openSheet({
        title, cls: 'small',
        body: `<p class="muted" style="margin:0 0 12px">${tr('Share this temporary password with {who} through a private channel. They can change it in Account settings after logging in. It will not be shown again.', { who: `<strong>${esc(u.name)}</strong> (${esc(u.email)})` })}</p>
            <div class="link-box"><input class="lb-input num" id="tmpPw" readonly value="${esc(password)}" aria-label="${th('Temporary password')}"></div>`,
        foot: `<span class="spacer"></span><button type="button" class="btn btn-secondary" data-close>${th('Done')}</button><button type="button" class="btn btn-primary" id="cpPw">${icon('copy')}${th('Copy password')}</button>`,
        onMount(el) { const i = $('#tmpPw', el); $('#cpPw', el).addEventListener('click', (e) => copyWithFeedback(e.currentTarget, password, i, tr('Password copied'))); setTimeout(() => i.select(), 60); },
    });
}
export function openAdminAdd(reload) {
    openSheet({
        title: tr('Add user'), cls: 'small',
        body: `<form id="auf"><div class="form-error" id="aufErr"></div>
            <div class="field"><label for="au-name">${th('Name')}</label><input class="input" id="au-name" maxlength="40" autocomplete="off"></div>
            <div class="field"><label for="au-email">${th('Email')}</label><input class="input" id="au-email" type="email" maxlength="200" autocomplete="off"></div>
            <p class="muted" style="margin:0;font-size:13.5px">${th('A temporary password will be created for them to log in with.')}</p></form>`,
        foot: `<span class="spacer"></span><button type="button" class="btn btn-secondary" data-close>${th('Cancel')}</button><button type="submit" form="auf" class="btn btn-primary">${th('Create user')}</button>`,
        onMount(el, close) {
            setTimeout(() => $('#au-name', el).focus(), 60);
            $('#auf', el).addEventListener('submit', async (e) => {
                e.preventDefault();
                await withBusy($('.sheet-foot .btn-primary', el), async () => {
                    try {
                        const r = await api('POST', '/api/admin/users', { name: $('#au-name', el).value.trim(), email: $('#au-email', el).value.trim() });
                        close(); reload(); showTempPassword(r.user, r.password, tr('User created'));
                    } catch (ex) { $('#aufErr', el).textContent = ex.message; }
                });
            });
        },
    });
}
export function openAdminUser(uid, reload) {
    const u = AD.users.find((x) => x.id === uid); if (!u) return;
    const self = u.id === S.user.id;
    const date = (ts) => new Date(ts).toLocaleDateString(LOCALE, { year: 'numeric', month: 'long', day: 'numeric' });
    openSheet({
        title: tr('User details'), cls: 'small',
        body: `<div class="adm-head">${av({ name: u.name, color: 0 }, 56)}<div><h3>${esc(u.name)}</h3><p>${esc(u.email)}</p>
                <div class="adm-badges">${u.isAdmin ? `<span class="badge primary">${th('Admin')}</span>` : ''}${u.disabled ? `<span class="badge neg">${th('Disabled')}</span>` : `<span class="badge pos">${th('Active')}</span>`}</div></div></div>
            <dl class="kv"><dt>${th('Joined')}</dt><dd>${esc(date(u.createdAt))}</dd><dt>${th('Last active')}</dt><dd>${u.lastSeen ? esc(ago(u.lastSeen)) : th('Never')}</dd>
                <dt>${th('Groups')}</dt><dd>${u.groups}${u.owned ? ` ${th('(owner of {n})', { n: u.owned })}` : ''}</dd><dt>${th('Signed-in devices')}</dt><dd>${u.sessions}</dd></dl>
            <form id="aef" class="adm-edit"><div class="form-error" id="aefErr"></div>
                <div class="field"><label for="ae-name">${th('Name')}</label><input class="input" id="ae-name" maxlength="40" value="${esc(u.name)}"></div>
                <div class="field"><label for="ae-email">${th('Email')}</label><input class="input" id="ae-email" type="email" maxlength="200" value="${esc(u.email)}"></div>
                <button type="submit" class="btn btn-secondary btn-block">${th('Save changes')}</button></form>
            ${self ? `<p class="muted" style="font-size:13.5px;margin-top:14px">${th('This is your account. Use Account settings to change your password.')}</p>` : `
            <div class="adm-actions">
                <button type="button" class="adm-act" data-aa="reset">${icon('key')}<span><strong>${th('Reset password')}</strong><small>${th('Create a temporary password and sign them out')}</small></span></button>
                <button type="button" class="adm-act" data-aa="signout" ${u.sessions ? '' : 'disabled'}>${icon('logout')}<span><strong>${th('Sign out of all devices')}</strong><small>${u.sessions ? thn(u.sessions, '{n} active session', '{n} active sessions') : th('No active sessions')}</small></span></button>
                ${u.isAdmin ? '' : `<button type="button" class="adm-act" data-aa="toggle">${icon(u.disabled ? 'check' : 'ban')}<span><strong>${u.disabled ? th('Enable account') : th('Disable account')}</strong><small>${u.disabled ? th('Allow them to log in again') : th('Block login and sign them out')}</small></span></button>
                <button type="button" class="adm-act danger" data-aa="delete">${icon('trash')}<span><strong>${th('Delete account')}</strong><small>${th('Their names and expenses stay in shared groups')}</small></span></button>`}
            </div>`}`,
        foot: `<span class="spacer"></span><button type="button" class="btn btn-secondary" data-close>${th('Close')}</button>`,
        onMount(el, close) {
            const base = `/api/admin/users/${encodeURIComponent(u.id)}`;
            $('#aef', el).addEventListener('submit', async (e) => {
                e.preventDefault();
                const body = {}; const n = $('#ae-name', el).value.trim(); const em = $('#ae-email', el).value.trim();
                if (n !== u.name) body.name = n; if (em.toLowerCase() !== u.email.toLowerCase()) body.email = em;
                if (!Object.keys(body).length) return;
                try { await api('PATCH', base, body); close(); toast(tr('User updated')); reload(); } catch (ex) { $('#aefErr', el).textContent = ex.message; }
            });
            el.addEventListener('click', async (e) => {
                const b = e.target.closest('[data-aa]'); if (!b) return;
                const a = b.dataset.aa;
                try {
                    if (a === 'reset') {
                        if (!await confirmDialog({ title: tr("Reset {name}'s password?", { name: u.name }), message: tr('They will be signed out of all devices and need the temporary password to log in.'), confirm: tr('Reset password'), ic: 'key' })) return;
                        const r = await api('POST', `${base}/reset-password`); close(); reload(); showTempPassword(r.user, r.password, tr('Password reset'));
                    } else if (a === 'signout') {
                        await api('POST', `${base}/sign-out`); close(); toast(tr('{name} was signed out of all devices', { name: u.name })); reload();
                    } else if (a === 'toggle') {
                        if (!u.disabled && !await confirmDialog({ title: tr("Disable {name}'s account?", { name: u.name }), message: tr('They will be signed out and unable to log in until the account is enabled again. Their data is kept.'), confirm: tr('Disable account'), danger: true, ic: 'ban' })) return;
                        await api('PATCH', base, { disabled: !u.disabled }); close(); toast(u.disabled ? tr('Account enabled') : tr('Account disabled')); reload();
                    } else if (a === 'delete') {
                        if (!await confirmDialog({ title: tr("Delete {name}'s account?", { name: u.name }), message: tr('This permanently deletes the account. Their names and expenses remain in shared groups as unclaimed members. Groups where they are the only member are deleted. This cannot be undone.'), confirm: tr('Delete account'), danger: true, ic: 'trash' })) return;
                        await api('DELETE', base); close(); toast(tr('Account deleted')); reload();
                    }
                } catch (ex) { toastError(ex); }
            });
        },
    });
}
