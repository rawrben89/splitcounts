import { $ } from './util.js';
import { closeAllSheets } from './ui.js';
import { acceptPayload, sinceFor } from './sync.js';
import { LANG, LOCALE, setLangPref, th, thn, tr, trn } from './i18n.js';

// ════════════════════════════════════════════════════════════
//  API
// ════════════════════════════════════════════════════════════
export class ApiError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
export async function api(method, path, body, { full = false } = {}) {
    let res;
    const url = full ? path : path + sinceFor(path);
    try {
        res = await fetch(url, {
            method,
            credentials: 'same-origin',
            headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(method !== 'GET' ? { 'X-SplitCount': '1' } : {}), 'X-Lang': LANG },
            body: body !== undefined ? JSON.stringify(body) : undefined,
        });
    } catch {
        throw new ApiError(0, tr("Can't reach SplitCount. Check your connection and try again."));
    }
    let data = {};
    try { data = await res.json(); } catch {}
    if (!res.ok) {
        if (res.status === 401 && !path.startsWith('/api/auth/') && S.user) {
            S.user = null;
            closeAllSheets();
            hooks.route();
        }
        throw new ApiError(res.status, data.error || tr('Request failed ({status})', { status: res.status }));
    }
    return groupReply(data);
}
// Group replies may carry only what changed; callers always get the whole group.
export async function groupReply(data) {
    const full = acceptPayload(data);
    if (full) return full;
    const again = await api('GET', `/api/groups/${encodeURIComponent(data.group.id)}`, undefined, { full: true });
    return { ...again, createdId: data.createdId, duplicate: data.duplicate };
}

// ════════════════════════════════════════════════════════════
//  State
// ════════════════════════════════════════════════════════════
export const S = {
    user: null,
    groups: null,
    data: null,          // current group, as shown (server copy + changes waiting to sync)
    server: null,        // current group exactly as the server last sent it
    groupId: null,
    tab: 'expenses',
    q: '',
    cat: '',
    mineOnly: false,
    simplify: localStorage.getItem('splitcount-simplify') !== '0',
    combine: localStorage.getItem('splitcount-combine-couples') !== '0',
    myView: localStorage.getItem('splitcount-my-view') === 'me' ? 'me' : 'unit', // top Balances card: couple or just me
    activity: null,
    activityMore: false,
    es: null,
    live: false,
};

// Click handlers for [data-act] buttons, registered by each view.
export const ACTIONS = {};
// Functions of the upper layers that the API layer needs (set by router.js), so this file imports none of them.
export const hooks = { route: () => {} };
