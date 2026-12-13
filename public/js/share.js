import { gTint, icon } from './constants.js';
import { $, av, copyText, esc } from './util.js';
import { ACTIONS, S, api } from './state.js';
import { confirmDialog, openSheet, promptDialog, toast, toastError } from './ui.js';
import { setData } from './group.js';
import { LANG, LOCALE, setLangPref, th, thn, tr, trn } from './i18n.js';

// ════════════════════════════════════════════════════════════
//  Share / invite
// ════════════════════════════════════════════════════════════
ACTIONS['share'] = () => openShare();
export function inviteUrl() { return `${location.origin}/join/${S.data.group.inviteCode}`; }
export function inviteMessage() { const g = S.data.group; return tr('You are invited to join “{name}” on SplitCount to track shared expenses: {url}', { name: g.name, url: inviteUrl() }); }
export const canNativeShare = () => typeof navigator.share === 'function';
export const isTouch = () => matchMedia('(pointer: coarse)').matches;

// Copy with visible feedback on the button; if the clipboard is blocked, select the text so it can be copied by hand.
export async function copyWithFeedback(btn, text, selectEl, okMsg) {
    const ok = await copyText(text);
    if (ok) {
        toast(okMsg || tr('Copied'));
        if (btn && document.contains(btn)) {
            const html = btn.innerHTML;
            btn.classList.add('copied'); btn.innerHTML = btn.classList.contains('icon-btn') ? icon('check') : `${icon('check')}${th('Copied')}`;
            setTimeout(() => { if (document.contains(btn)) { btn.classList.remove('copied'); btn.innerHTML = html; } }, 1800);
        }
        return true;
    }
    if (selectEl) {
        if (selectEl.select) { selectEl.focus(); selectEl.select(); selectEl.setSelectionRange?.(0, text.length); }
        else { const r = document.createRange(); r.selectNodeContents(selectEl); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); }
    }
    toast(isTouch() ? tr('Press and hold the link to copy it') : tr('Press Ctrl+C (⌘C) to copy the selected link'), { ic: 'info' });
    return false;
}

export async function nativeShare(data) {
    try { await navigator.share(data); return true; }
    catch (e) { if (e && e.name === 'AbortError') return true; return false; }
}

export function openShare(fresh = false) {
    if (!S.data) return;
    const d = S.data; const g = d.group;
    const joined = d.members.filter((m) => m.claimed).length;
    const native = canNativeShare();
    openSheet({
        title: fresh ? tr('Your group is ready') : tr('Invite people'),
        body: `
        <div class="share-art">
            <span class="g-emoji" style="--tint:${gTint(g.id)}">${esc(g.emoji)}</span>
            <h3>${esc(g.name)}</h3>
            <p>${th('Anyone with this link can create an account and join. New members select their name from the list, so previously recorded expenses are linked to them.')}</p>
        </div>
        <label class="label" for="inviteUrl">${th('Invite link')}</label>
        <div class="link-box">
            <span class="lb-ic">${icon('link')}</span>
            <input id="inviteUrl" class="lb-input" readonly value="${esc(inviteUrl())}" aria-label="${th('Invite link')}">
            <button type="button" class="btn btn-sm ${native && isTouch() ? 'btn-secondary' : 'btn-primary'}" data-copy>${icon('copy')}${th('Copy')}</button>
        </div>
        <div class="share-actions">
            ${native ? `<button type="button" class="btn ${isTouch() ? 'btn-primary' : 'btn-secondary'}" data-native>${icon('share')}${th('Share invite')}</button>` : ''}
            <button type="button" class="btn btn-secondary" data-copy-msg>${icon('send')}${th('Copy message')}</button>
        </div>
        <ol class="steps"><li>${th('Share the link with participants')}</li><li>${th('Participants sign in and select their name')}</li><li>${th('All members see the same expenses and balances in real time')}</li></ol>
        <div class="section-head" style="margin:24px 0 6px"><h2>${th('People')}</h2><span class="muted" style="font-size:13px">${th('{a} of {b} joined', { a: joined, b: d.members.length })}</span></div>
        ${d.members.map((m) => `<div class="member-edit">${av(m, 32)}<span class="nm">${esc(m.name)}${m.isMe ? ` <span class="badge primary">${th('You')}</span>` : ''}</span>${m.claimed ? `<span class="badge pos">${icon('check')}${th('Joined')}</span>` : `<span class="badge warn">${th('Not joined yet')}</span>`}</div>`).join('')}
        <form id="addMemberForm" class="input-group" style="margin-top:12px"><input class="input" id="newMember" placeholder="${th('Add someone by name')}" maxlength="40" autocomplete="off"><button type="submit" class="btn btn-secondary">${icon('plus')}${th('Add')}</button></form>
        ${g.isOwner ? `<div class="danger-zone"><button type="button" class="btn btn-ghost btn-sm" data-reset>${icon('refresh')}${th('Reset invite link')}</button><span class="muted" style="font-size:12.5px;align-self:center;flex:1;min-width:200px">${th('The current link will stop working. Existing members are not affected.')}</span></div>` : ''}`,
        foot: `<span class="spacer"></span><button type="button" class="btn btn-primary" data-close>${th('Done')}</button>`,
        onMount(el, close) {
            const input = $('#inviteUrl', el);
            input.addEventListener('focus', () => input.select());
            input.addEventListener('click', () => input.select());
            $('[data-copy]', el).addEventListener('click', (e) => copyWithFeedback(e.currentTarget, inviteUrl(), input, tr('Invite link copied')));
            $('[data-copy-msg]', el).addEventListener('click', (e) => copyWithFeedback(e.currentTarget, inviteMessage(), input, tr('Invitation copied to clipboard')));
            const n = $('[data-native]', el);
            if (n) n.addEventListener('click', async (e) => {
                const btn = e.currentTarget;
                const ok = await nativeShare({ title: tr('Join {name} on SplitCount', { name: g.name }), text: tr('You are invited to join “{name}” on SplitCount to track shared expenses.', { name: g.name }), url: inviteUrl() });
                if (!ok) copyWithFeedback(btn, inviteUrl(), input, tr('Sharing is not available on this device. The link was copied instead.'));
            });
            const r = $('[data-reset]', el);
            if (r) r.addEventListener('click', async () => {
                const ok = await confirmDialog({ title: tr('Reset invite link?'), message: tr("The current link will stop working. You'll need to share the new link with anyone who hasn't joined yet."), confirm: tr('Reset link'), ic: 'refresh' });
                if (!ok) return;
                try { setData(await api('POST', `/api/groups/${encodeURIComponent(S.groupId)}/invite/reset`)); input.value = inviteUrl(); toast(tr('New invite link created')); } catch (ex) { toastError(ex); }
            });
            $('#addMemberForm', el).addEventListener('submit', async (e) => {
                e.preventDefault();
                const name = $('#newMember', el).value.trim(); if (!name) return;
                try { setData(await api('POST', `/api/groups/${encodeURIComponent(S.groupId)}/members`, { name })); close(); toast(tr('Added {name}', { name })); openShare(); } catch (ex) { toastError(ex); }
            });
        },
    });
}
ACTIONS['add-member'] = async () => {
    const name = await promptDialog({ title: tr('Add someone'), label: tr('Name'), confirm: tr('Add'), placeholder: tr('e.g. Alex') });
    if (!name) return;
    try { setData(await api('POST', `/api/groups/${encodeURIComponent(S.groupId)}/members`, { name })); toast(tr('{name} was added. Share the invite link so they can join.', { name })); } catch (e) { toastError(e); }
};
