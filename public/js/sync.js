import { S } from './state.js';
import { mergeDelta, overlay } from './ledger.js';
import { LANG, LOCALE, setLangPref, th, thn, tr, trn } from './i18n.js';

// ════════════════════════════════════════════════════════════
//  Group data on this device.
//  S.server is the group exactly as the server last sent it (delta replies are merged into it);
//  S.data is what the app shows: S.server with changes still waiting in the outbox applied on top.
//  The merged copy is also saved in the offline cache, so a group opens instantly (and offline),
//  and then only what changed since is fetched.
// ════════════════════════════════════════════════════════════
const DATA_CACHE = 'sc-data-v1';
const groupPath = (id) => `/api/groups/${encodeURIComponent(id)}`;

// The `since` to send with a request about the open group, so the reply only carries changes.
export function sinceFor(path) {
    const s = S.server;
    if (!s || path.includes('?')) return '';
    const p = groupPath(s.group.id);
    return path === p || path.startsWith(p + '/') ? `?since=${s.group.version}` : '';
}

// Turn any group reply into the full group. Returns null if a delta can't be applied (fetch again).
export function acceptPayload(d) {
    if (!d || !d.group || !Array.isArray(d.members) || !Array.isArray(d.expenses)) return d;
    let full = d;
    if (d.delta !== undefined) {
        full = mergeDelta(S.server, d);
        if (!full) return null;
    }
    if (S.server && S.server.group.id === full.group.id && S.server.group.version > full.group.version) {
        // A slower reply arrived after a newer one: keep the newer copy.
        return { ...S.server, createdId: d.createdId, duplicate: d.duplicate };
    }
    if (S.groupId === full.group.id) S.server = stripExtras(full);
    cacheGroup(full);
    return full;
}
const stripExtras = (d) => { const { createdId, duplicate, ...rest } = d; return rest; };

export function cacheGroup(d) {
    if (!window.caches) return;
    const body = JSON.stringify(stripExtras(d));
    caches.open(DATA_CACHE).then((c) => c.put(groupPath(d.group.id), new Response(body, { headers: { 'Content-Type': 'application/json' } }))).catch(() => {});
}
export async function readCachedGroup(id) {
    if (!window.caches) return null;
    try {
        const hit = await (await caches.open(DATA_CACHE)).match(groupPath(id), { ignoreVary: true });
        const d = hit ? await hit.json() : null;
        return d && d.group && d.group.id === id && d.delta === undefined ? d : null;
    } catch { return null; }
}

// Show the server copy with the outbox on top.
export function useServer(d) {
    S.server = d;
    S.data = d ? overlay(d, opsFor(d.group.id), (d.members.find((m) => m.id === d.meId) || {}).name || '') : null;
    return S.data;
}
export const reapply = () => useServer(S.server);

// ════════════════════════════════════════════════════════════
//  Outbox: changes made without a connection, sent in order when back online.
//  { op: 'create', key, body } adds an entry (the clientKey makes a repeated send harmless);
//  { op: 'update', eid, body, base } and { op: 'delete', eid, base } change one, where `base` is the
//  entry's updatedAt when it was changed here, so the server refuses it if someone else changed it since.
// ════════════════════════════════════════════════════════════
export const OUTBOX_KEY = 'splitcount-outbox';
export function readOutbox() {
    try { return JSON.parse(localStorage.getItem(OUTBOX_KEY) || '[]').map((x) => (x.op ? x : { ...x, op: 'create' })); } catch { return []; }
}
export function writeOutbox(list) { localStorage.setItem(OUTBOX_KEY, JSON.stringify(list)); }
export function opsFor(gid) { return readOutbox().filter((x) => x.gid === gid && x.uid === S.user?.id); }
export const isLocalId = (id) => String(id).startsWith('local-');
const keyOf = (id) => String(id).slice(6);
const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/[^\w-]/g, '');

export function queueCreate(gid, body) {
    const list = readOutbox();
    const key = body.clientKey || newKey();
    list.push({ op: 'create', key, uid: S.user.id, gid, body: { ...body, clientKey: key }, at: Date.now() });
    writeOutbox(list);
    return 'local-' + key;
}
// Editing an entry that only exists here changes the queued create; otherwise the latest edit wins
// and keeps the version the first edit was based on.
export function queueUpdate(gid, eid, body, base) {
    const list = readOutbox();
    if (isLocalId(eid)) {
        const c = list.find((x) => x.op === 'create' && x.key === keyOf(eid));
        if (c) c.body = { ...body, clientKey: c.key };
    } else {
        const prev = list.find((x) => x.op === 'update' && x.gid === gid && x.eid === eid);
        if (prev) { prev.body = body; prev.at = Date.now(); }
        else list.push({ op: 'update', key: newKey(), uid: S.user.id, gid, eid, body, base, at: Date.now() });
    }
    writeOutbox(list);
}
// Returns the outbox entries removed, so "Undo" can put them back.
export function queueDelete(gid, eid, base) {
    const all = readOutbox();
    const mine = (x) => (isLocalId(eid) ? x.op === 'create' && x.key === keyOf(eid) : x.gid === gid && x.eid === eid);
    const removed = all.filter(mine);
    const list = all.filter((x) => !mine(x));
    if (!isLocalId(eid)) {
        const edit = removed.find((x) => x.op === 'update');
        list.push({ op: 'delete', key: newKey(), uid: S.user.id, gid, eid, base: edit ? edit.base : base, at: Date.now() });
    }
    writeOutbox(list);
    return removed;
}
// Undo of a delete made offline: drop the queued delete and restore what it replaced.
export function undoQueuedDelete(gid, eid, removed) {
    const list = readOutbox().filter((x) => !(x.op === 'delete' && x.gid === gid && x.eid === eid));
    writeOutbox([...list, ...removed]);
}
export function dropOp(key) { writeOutbox(readOutbox().filter((x) => x.key !== key)); }
