import { gTint, icon, illo } from './constants.js';
import { $, $$, av, esc } from './util.js';
import { S, api } from './state.js';
import { toast, withBusy } from './ui.js';
import { navigate } from './router.js';
import { topbar } from './chrome.js';
import { viewAuth } from './auth.js';
import { LANG, LOCALE, setLangPref, th, thn, tr, trn } from './i18n.js';

// ════════════════════════════════════════════════════════════
//  Join via invite
// ════════════════════════════════════════════════════════════
export async function viewJoin(code) {
    document.body.classList.add('no-tabbar');
    let info;
    try { info = await api('GET', `/api/invite/${encodeURIComponent(code)}`); }
    catch (e) {
        document.title = `${tr('Invite not found')} · SplitCount`;
        $('#app').innerHTML = `<main class="page page-narrow no-tabbar"><div class="card join-card fade-in"><div class="empty">${illo('link', 'warn')}<h3>${th('This invitation is no longer valid')}</h3><p>${esc(e.message)}</p><a class="btn btn-primary" href="/">${th('Go to SplitCount')}</a></div></div></main>`;
        return;
    }
    document.title = `${tr('Join {name}', { name: info.group.name })} · SplitCount`;
    if (!S.user) return viewAuth('signup', info.group);
    if (info.alreadyMember) { toast(tr("You're already in {name}", { name: info.group.name })); return navigate(`/g/${info.groupId}`, { replace: true }); }

    const free = info.members.filter((m) => !m.claimed);
    const match = free.find((m) => m.name.toLowerCase() === S.user.name.toLowerCase()) || free.find((m) => m.name.toLowerCase().split(' ')[0] === S.user.name.toLowerCase().split(' ')[0]);
    let pick = match ? match.id : (free.length ? null : 'new');

    $('#app').innerHTML = topbar({ left: `<a class="brand" href="/"><span class="brand-mark"></span>SplitCount</a>` }) + `
    <main class="page page-narrow no-tabbar">
        <div class="card join-card fade-in">
            <div class="share-art"><span class="g-emoji" style="--tint:${gTint(info.groupId)}">${esc(info.group.emoji)}</span>
                <h1>${th('Join {name}', { name: info.group.name })}</h1>
                <p>${thn(info.members.length, '{n} person in this group', '{n} people in this group')}</p>
            </div>
            <form id="joinForm">
                <div class="form-error" id="joinErr"></div>
                ${free.length ? `<div class="label">${th('Select your name')}</div><p class="muted" style="font-size:13.5px;margin-top:2px">${th('Select your name to link existing expenses to your account.')}</p>` : ''}
                <div class="pick-list">
                    ${info.members.map((m) => `<button type="button" class="pick" data-pick="${esc(m.id)}" aria-pressed="${pick === m.id}" ${m.claimed ? 'disabled' : ''}>${av(m, 34)}<span class="nm">${esc(m.name)}</span>${m.claimed ? `<span class="badge pos">${th('Joined')}</span>` : '<span class="radio"></span>'}</button>`).join('')}
                    <button type="button" class="pick" data-pick="new" aria-pressed="${pick === 'new'}"><span class="av ghost" style="--s:34px">${icon('plus')}</span><span class="nm">${th('My name is not listed')}</span><span class="radio"></span></button>
                </div>
                <div class="field ${pick === 'new' ? '' : 'hidden'}" id="joinNameF"><label for="joinName">${th('Your name in this group')}</label><input class="input" id="joinName" maxlength="40" value="${esc(S.user.name)}"></div>
                <button class="btn btn-primary btn-lg btn-block" type="submit" ${pick ? '' : 'disabled'}>${th('Join group')}</button>
            </form>
        </div>
    </main>`;
    const form = $('#joinForm');
    form.addEventListener('click', (e) => {
        const b = e.target.closest('[data-pick]'); if (!b || b.disabled) return;
        pick = b.dataset.pick;
        $$('[data-pick]', form).forEach((x) => x.setAttribute('aria-pressed', x === b));
        $('#joinNameF').classList.toggle('hidden', pick !== 'new');
        form.querySelector('[type=submit]').disabled = false;
        if (pick === 'new') $('#joinName').focus();
    });
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!pick) return;
        await withBusy(form.querySelector('[type=submit]'), async () => {
            try {
                const r = await api('POST', `/api/invite/${encodeURIComponent(code)}/join`, pick === 'new' ? { name: $('#joinName').value.trim() } : { memberId: pick });
                S.groups = null;
                toast(tr('You joined {name}', { name: info.group.name }), { ic: 'sparkles' });
                navigate(`/g/${r.id}`, { replace: true });
            } catch (ex) { $('#joinErr').textContent = ex.message; }
        });
    });
}
