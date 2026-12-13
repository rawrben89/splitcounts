import { CURRENCIES, GROUP_EMOJI, gTint, icon } from './constants.js';
import { $, $$, av, esc, money } from './util.js';
import { ACTIONS, S, api } from './state.js';
import { confirmDialog, openSheet, promptDialog, toast, toastError, withBusy } from './ui.js';
import { navigate } from './router.js';
import { setArchived } from './home.js';
import { computeBalances, hasCouples, unitAv, unitName, unitOf } from './calc.js';
import { renderGroup, setData } from './group.js';
import { openShare } from './share.js';
import { LANG, LOCALE, setLangPref, th, thn, tr, trn } from './i18n.js';

// ════════════════════════════════════════════════════════════
//  Group settings
// ════════════════════════════════════════════════════════════
ACTIONS['group-settings'] = () => openGroupSettings();
ACTIONS['couples'] = () => openCouples();
export function openCouples() {
    const d = S.data;
    const pairs = []; const seen = new Set();
    for (const m of d.members) if (m.partnerId && !seen.has(m.id)) { const p = d.members.find((x) => x.id === m.partnerId); if (p) { pairs.push([m, p]); seen.add(m.id); seen.add(p.id); } }
    const free = d.members.filter((m) => !seen.has(m.id));
    let pick = [];
    openSheet({
        title: tr('Couples'), cls: 'small',
        body: `<p class="muted" style="margin:0 0 14px">${th('Linked members settle as a single party: their balances are combined, so payments are made to and from the couple. Expenses are still split per person.')}</p>
            ${pairs.length ? `<div class="couple-list">${pairs.map(([a, b]) => `<div class="member-edit">${unitAv([a.id, b.id].sort().join('+'), 34)}<span class="nm">${esc(a.name)} &amp; ${esc(b.name)}<small>${icon('heart')} ${th('Couple')}</small></span><button type="button" class="btn btn-secondary btn-sm" data-unpair="${esc(a.id)}">${th('Remove')}</button></div>`).join('')}</div>` : ''}
            ${free.length >= 2 ? `<div class="field" style="margin-top:14px"><label>${th('Select two members')}</label><div class="chips" id="cpPick">${free.map((m) => `<button type="button" class="chip" data-cp="${esc(m.id)}" aria-pressed="false">${av(m, 22)}${esc(m.name)}</button>`).join('')}</div></div>` : (pairs.length ? '' : `<p class="muted">${th('At least two members are required.')}</p>`)}`,
        foot: free.length >= 2 ? `<span class="spacer"></span><button type="button" class="btn btn-secondary" data-close>${th('Done')}</button><button type="button" class="btn btn-primary" id="cpGo" disabled>${icon('heart')}${th('Link as couple')}</button>` : `<span class="spacer"></span><button type="button" class="btn btn-secondary" data-close>${th('Done')}</button>`,
        onMount(el, close) {
            const go = $('#cpGo', el);
            el.addEventListener('click', async (e) => {
                const c = e.target.closest('[data-cp]');
                if (c) {
                    const id = c.dataset.cp;
                    pick = pick.includes(id) ? pick.filter((x) => x !== id) : [...pick, id].slice(-2);
                    $$('[data-cp]', el).forEach((b) => b.setAttribute('aria-pressed', String(pick.includes(b.dataset.cp))));
                    if (go) { go.disabled = pick.length !== 2; }
                    return;
                }
                const u = e.target.closest('[data-unpair]');
                if (u) {
                    const a = d.members.find((m) => m.id === u.dataset.unpair); const b = a && d.members.find((m) => m.id === a.partnerId);
                    if (!await confirmDialog({ title: tr('Unlink {a} and {b}?', { a: a?.name || '', b: b?.name || '' }), message: tr('Their balances will be shown separately again. No expenses are changed.'), confirm: tr('Unlink'), danger: true, ic: 'heart' })) return;
                    try { setData(await api('PATCH', `/api/groups/${encodeURIComponent(S.groupId)}/members/${encodeURIComponent(u.dataset.unpair)}`, { partnerId: null })); close(); toast(tr('Couple removed')); openCouples(); } catch (ex) { toastError(ex); }
                }
            });
            if (go) go.addEventListener('click', async () => {
                if (pick.length !== 2) return;
                try {
                    setData(await api('PATCH', `/api/groups/${encodeURIComponent(S.groupId)}/members/${encodeURIComponent(pick[0])}`, { partnerId: pick[1] }));
                    S.combine = true; localStorage.setItem('splitcount-combine-couples', '1');
                    close(); toast(tr('{names} are now linked as a couple', { names: unitName(unitOf(pick[0]), { you: false }) }), { ic: 'heart' });
                } catch (ex) { toastError(ex); }
            });
        },
    });
}

export function openGroupSettings() {
    const d = S.data; const g = d.group;
    let emoji = g.emoji;
    const hasExp = d.expenses.length > 0;
    const bal = computeBalances();
    openSheet({
        title: tr('Group settings'), cls: 'wide gs-sheet',
        body: `
        <section class="gs-card">
            <div class="gs-card-head"><span class="gs-ic">${icon('gear')}</span><h3>${th('Group')}</h3></div>
            <form id="gsForm">
                <div class="form-error" id="gsErr"></div>
                <div class="gs-ident">
                    <button type="button" class="g-emoji gs-emoji" id="gs-emoji-btn" style="--tint:${gTint(g.id)}" aria-label="${th('Change icon')}">${esc(emoji)}<span class="gs-emoji-edit">${icon('edit')}</span></button>
                    <div class="field" style="flex:1;margin:0"><label for="gs-name">${th('Group name')}</label><input class="input" id="gs-name" maxlength="60" value="${esc(g.name)}"></div>
                </div>
                <div class="field hidden" id="gs-emoji-wrap"><div class="emoji-grid">${GROUP_EMOJI.map((e) => `<button type="button" data-e="${e}" aria-pressed="${e === emoji}">${e}</button>`).join('')}</div></div>
                <div class="field" style="margin-bottom:0"><label for="gs-cur">${th('Currency')}</label><select class="select" id="gs-cur" ${hasExp ? 'disabled' : ''}>${CURRENCIES.map(([c, n]) => `<option value="${c}" ${c === g.currency ? 'selected' : ''}>${c} · ${esc(n)}</option>`).join('')}</select>
                ${hasExp ? `<span class="hint gs-lock">${icon('lock')}${th('Locked because the group has expenses. Individual expenses can still use another currency.')}</span>` : ''}</div>
            </form>
        </section>
        <section class="gs-card">
            <div class="gs-card-head"><span class="gs-ic">${icon('users')}</span><h3>${th('People')} <span class="count">${d.members.length}</span></h3><button type="button" class="btn btn-soft btn-sm" data-share>${icon('link')}${th('Invite')}</button></div>
            <div id="gsMembers">${d.members.map((m) => { const b = bal[m.id] || 0; const partner = m.partnerId && d.members.find((x) => x.id === m.partnerId); return `<div class="member-edit">${av(m, 38)}
                <span class="nm"><span class="nm-line">${esc(m.name)}${m.isMe ? ` <span class="badge primary">${th('You')}</span>` : ''}${m.isOwner ? ` <span class="badge">${th('Owner')}</span>` : ''}</span>
                <small><i class="st-dot ${m.claimed ? 'on' : ''}"></i>${m.claimed ? th('Joined') : th('Not joined yet')}${partner ? ` · ${icon('heart')}${esc(partner.name)}` : ''}<span class="gs-bal-in num ${b > 0 ? 'pos' : b < 0 ? 'neg' : ''}">· ${b ? money(b, g.currency, { sign: true }) : th('Settled')}</span></small></span>
                <span class="gs-bal num ${b > 0 ? 'pos' : b < 0 ? 'neg' : ''}">${b ? money(b, g.currency, { sign: true }) : th('Settled')}</span>
                <span class="gs-acts"><button type="button" class="icon-btn sm" data-rename="${esc(m.id)}" aria-label="${th('Rename {name}', { name: m.name })}">${icon('edit')}</button>
                ${m.isMe ? '<span class="icon-btn sm" aria-hidden="true"></span>' : `<button type="button" class="icon-btn sm danger-icon" data-remove="${esc(m.id)}" aria-label="${th('Remove {name}', { name: m.name })}">${icon('trash')}</button>`}</span></div>`; }).join('')}</div>
            <form id="gsAdd" class="gs-add"><span class="gs-add-ic">${icon('plus')}</span><input class="input" id="gs-new" placeholder="${th('Add someone by name')}" maxlength="40" autocomplete="off"><button type="submit" class="btn btn-secondary btn-sm">${th('Add')}</button></form>
            ${d.members.length >= 2 ? `<button type="button" class="gs-row" data-couples><span class="gs-row-ic pink">${icon('heart')}</span><span><strong>${hasCouples() ? th('Manage couples') : th('Set up couples')}</strong><small>${th('Combine partners into one balance')}</small></span>${icon('right')}</button>` : ''}
        </section>
        <section class="gs-card">
            <div class="gs-card-head"><span class="gs-ic">${icon('download')}</span><h3>${th('Data')}</h3></div>
            <a class="gs-row" href="/api/groups/${esc(g.id)}/export.csv" download><span class="gs-row-ic green">${icon('download')}</span><span><strong>${th('Export as CSV')}</strong><small>${th('Open every expense in Excel, Numbers or Google Sheets')}</small></span>${icon('right')}</a>
        </section>
        <section class="gs-card">
            <div class="gs-card-head"><span class="gs-ic">${icon('archive')}</span><h3>${th('Archive')}</h3></div>
            <button type="button" class="gs-row" data-archive><span class="gs-row-ic">${icon('archive')}</span><span><strong>${g.archived ? th('Unarchive group') : th('Archive group')}</strong><small>${g.archived ? th('Show it in your groups again') : th('Hide it from your home screen. Only for you; others are not affected.')}</small></span>${icon('right')}</button>
        </section>
        <section class="gs-card gs-danger">
            <div class="gs-card-head"><span class="gs-ic">${icon('alert')}</span><h3>${th('Danger zone')}</h3></div>
            <button type="button" class="gs-row" data-leave><span class="gs-row-ic red">${icon('door')}</span><span><strong>${th('Leave group')}</strong><small>${th('Your expenses stay; your name becomes unclaimed')}</small></span>${icon('right')}</button>
            ${g.isOwner ? `<button type="button" class="gs-row" data-delete><span class="gs-row-ic red">${icon('trash')}</span><span><strong>${th('Delete group')}</strong><small>${th('Permanently removes the group for everyone')}</small></span>${icon('right')}</button>` : ''}
        </section>`,
        foot: `<span class="spacer"></span><button type="button" class="btn btn-secondary" data-close>${th('Close')}</button><button type="submit" form="gsForm" class="btn btn-primary">${th('Save')}</button>`,
        onMount(el, close) {
            $('#gs-emoji-btn', el).addEventListener('click', () => $('#gs-emoji-wrap', el).classList.toggle('hidden'));
            $('#gs-emoji-wrap', el).addEventListener('click', (e) => {
                const b = e.target.closest('[data-e]'); if (!b) return;
                emoji = b.dataset.e; $('#gs-emoji-btn', el).firstChild.textContent = emoji;
                $$('[data-e]', el).forEach((x) => x.setAttribute('aria-pressed', x === b));
                $('#gs-emoji-wrap', el).classList.add('hidden');
            });
            $('#gsForm', el).addEventListener('submit', async (e) => {
                e.preventDefault();
                const body = { name: $('#gs-name', el).value.trim(), emoji };
                if (!hasExp) body.currency = $('#gs-cur', el).value;
                if (!body.name) { $('#gsErr', el).textContent = tr('Group name is required'); return; }
                await withBusy($('.sheet-foot .btn-primary', el), async () => {
                    try { setData(await api('PATCH', `/api/groups/${encodeURIComponent(S.groupId)}`, body)); close(); toast(tr('Group updated')); }
                    catch (ex) { $('#gsErr', el).textContent = ex.message; }
                });
            });
            $('#gsAdd', el).addEventListener('submit', async (e) => {
                e.preventDefault();
                const name = $('#gs-new', el).value.trim(); if (!name) return;
                try { setData(await api('POST', `/api/groups/${encodeURIComponent(S.groupId)}/members`, { name })); close(); toast(tr('Added {name}', { name })); openGroupSettings(); } catch (ex) { toastError(ex); }
            });
            el.addEventListener('click', async (e) => {
                let b;
                if (e.target.closest('[data-share]')) { close(); return openShare(); }
                if (e.target.closest('[data-couples]')) { close(); return openCouples(); }
                if (e.target.closest('[data-archive]')) {
                    const to = !g.archived;
                    const owed = Object.values(bal).some((v) => v);
                    if (to && owed && !await confirmDialog({ title: tr('Archive a group that is not settled?'), message: tr('Some balances are still outstanding. Archiving only hides the group from your home screen; balances stay as they are.'), confirm: tr('Archive'), ic: 'archive' })) return;
                    if (await setArchived(g.id, to)) { close(); if (to) navigate('/'); else renderGroup(); }
                    return;
                }
                if ((b = e.target.closest('[data-rename]'))) {
                    const m = d.members.find((x) => x.id === b.dataset.rename);
                    const name = await promptDialog({ title: tr('Rename {name}', { name: m.name }), label: tr('Name'), value: m.name });
                    if (!name || name === m.name) return;
                    try { setData(await api('PATCH', `/api/groups/${encodeURIComponent(S.groupId)}/members/${encodeURIComponent(m.id)}`, { name })); close(); openGroupSettings(); toast(tr('Name updated')); } catch (ex) { toastError(ex); }
                }
                if ((b = e.target.closest('[data-remove]'))) {
                    const m = d.members.find((x) => x.id === b.dataset.remove);
                    const ok = await confirmDialog({ title: tr('Remove {name}?', { name: m.name }), message: m.claimed ? tr('{name} will lose access to this group.', { name: m.name }) : tr('They can be added again at any time.'), confirm: tr('Remove'), danger: true, ic: 'userMinus' });
                    if (!ok) return;
                    try { setData(await api('DELETE', `/api/groups/${encodeURIComponent(S.groupId)}/members/${encodeURIComponent(m.id)}`)); close(); openGroupSettings(); toast(tr('Removed {name}', { name: m.name })); } catch (ex) { toastError(ex); }
                }
                if (e.target.closest('[data-leave]')) {
                    const others = d.members.filter((m) => m.claimed && !m.isMe).length;
                    const myBal = bal[d.meId] || 0;
                    const ok = await confirmDialog({
                        title: tr('Leave {name}?', { name: g.name }),
                        message: !others ? tr("You're the only person who has joined, so leaving will permanently delete the group and all its expenses.") : tr(!myBal ? 'Your name and expenses stay in the group so balances remain correct. You can rejoin with the invite link.' : myBal > 0 ? 'Your name and expenses stay in the group so balances remain correct (you are currently owed {amount}). You can rejoin with the invite link.' : 'Your name and expenses stay in the group so balances remain correct (you currently owe {amount}). You can rejoin with the invite link.', { amount: money(myBal, g.currency, { abs: true }) }),
                        confirm: !others ? tr('Leave and delete') : tr('Leave group'), danger: true, ic: 'door',
                    });
                    if (!ok) return;
                    try { await api('POST', `/api/groups/${encodeURIComponent(S.groupId)}/leave`); close(); S.groups = null; toast(tr('You left {name}', { name: g.name })); navigate('/'); } catch (ex) { toastError(ex); }
                }
                if (e.target.closest('[data-delete]')) {
                    const ok = await confirmDialog({ title: tr('Delete {name}?', { name: g.name }), message: trn(d.expenses.length, "This permanently deletes the group and its {n} entry for everyone. This can't be undone.", "This permanently deletes the group and all {n} entries for everyone. This can't be undone."), confirm: tr('Delete forever'), danger: true, ic: 'trash' });
                    if (!ok) return;
                    try { await api('DELETE', `/api/groups/${encodeURIComponent(S.groupId)}`); close(); S.groups = null; toast(tr('Group deleted')); navigate('/'); } catch (ex) { toastError(ex); }
                }
            });
        },
    });
}
