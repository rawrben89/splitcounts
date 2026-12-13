import { icon } from './constants.js';
import { $, esc } from './util.js';
import { S, api } from './state.js';
import { toast } from './ui.js';
import { renderGroup, setData } from './group.js';
import { dropOp, readOutbox, reapply } from './sync.js';
import { LANG, LOCALE, setLangPref, th, thn, tr, trn } from './i18n.js';

// ════════════════════════════════════════════════════════════
//  Offline: an "Offline" pill, and sending the outbox (see sync.js) when the connection is back.
//  New entries carry a clientKey, so a send that reaches the server twice still creates one entry.
//  Edits and deletions carry the version they were based on: if someone else changed the entry in
//  the meantime, the server keeps their version and the change made here is dropped (with a message).
// ════════════════════════════════════════════════════════════
let syncing = false;
export async function syncOutbox() {
    if (syncing || !S.user || !navigator.onLine) return;
    if (!readOutbox().some((x) => x.uid === S.user.id)) return;
    syncing = true;
    try {
        // One tab at a time, so two open tabs don't send the same change twice.
        if (navigator.locks) await navigator.locks.request('splitcount-outbox', sendAll);
        else await sendAll();
    } finally { syncing = false; }
}
async function sendAll() {
    let done = 0;
    for (const item of readOutbox().filter((x) => x.uid === S.user.id)) {
        if (!readOutbox().some((x) => x.key === item.key)) continue; // already sent by another tab
        const base = `/api/groups/${encodeURIComponent(item.gid)}/expenses`;
        try {
            let data;
            if (item.op === 'create') data = await api('POST', base, item.body);
            else if (item.op === 'update') data = await api('PUT', `${base}/${encodeURIComponent(item.eid)}`, { ...item.body, ifUpdatedAt: item.base });
            else {
                try { data = await api('DELETE', `${base}/${encodeURIComponent(item.eid)}`, { ifUpdatedAt: item.base }); }
                catch (ex) { if (ex.status !== 404) throw ex; } // already gone: nothing to do
            }
            dropOp(item.key);
            done++;
            if (data && S.groupId === item.gid) setData(data);
        } catch (ex) {
            if (ex.status === 0) break; // still offline
            dropOp(item.key);
            const what = item.body?.title || tr('An entry');
            toast(tr('“{title}” could not be synced: {error}', { title: what, error: ex.message }), { error: true, ms: 9000 });
            if (S.groupId === item.gid) { reapply(); renderGroup(); }
        }
    }
    if (done) { toast(trn(done, '{n} offline change synced', '{n} offline changes synced'), { ic: 'cloud' }); S.groups = null; }
}
export function renderOfflineState() {
    document.body.classList.toggle('is-offline', !navigator.onLine);
    let pill = $('#offlinePill');
    if (!navigator.onLine && !pill) {
        pill = document.createElement('div'); pill.id = 'offlinePill'; pill.className = 'offline-pill'; pill.setAttribute('role', 'status');
        pill.innerHTML = `${icon('wifiOff')}<span>${esc(tr('Offline · changes sync when you reconnect'))}</span>`;
        document.body.appendChild(pill);
    } else if (navigator.onLine && pill) pill.remove();
}
window.addEventListener('online', () => { renderOfflineState(); syncOutbox(); });
window.addEventListener('offline', renderOfflineState);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncOutbox(); });
renderOfflineState();
