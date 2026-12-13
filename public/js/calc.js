import { $, av } from './util.js';
import { S } from './state.js';
import { LANG, LOCALE, setLangPref, th, thn, tr, trn } from './i18n.js';

// ════════════════════════════════════════════════════════════
//  Group: calculations
// ════════════════════════════════════════════════════════════
export function memberMap() { return Object.fromEntries(S.data.members.map((m) => [m.id, m])); }
export function nameOf(id, { you = true, cap = true } = {}) {
    const m = S.data.members.find((x) => x.id === id);
    if (!m) return tr('Removed person');
    if (you && m.id === S.data.meId) return cap ? tr('You') : tr('you');
    return m.name;
}

// "Ann paid Bob", "You paid Bob", "Ann paid you": French needs a different sentence when "you" is involved.
export function paidPhrase(from, to) {
    const me = S.data.meId;
    if (from === me) return tr('You paid {name}', { name: nameOf(to, { you: false }) });
    if (to === me) return tr('{name} paid you', { name: nameOf(from, { you: false }) });
    return tr('{a} paid {b}', { a: nameOf(from), b: nameOf(to) });
}

export function computeBalances(data = S.data) {
    const bal = Object.fromEntries(data.members.map((m) => [m.id, 0]));
    for (const e of data.expenses) {
        const sign = e.kind === 'income' ? -1 : 1;
        bal[e.payerId] = (bal[e.payerId] || 0) + sign * e.amount;
        for (const s of e.shares) bal[s.m] = (bal[s.m] || 0) - sign * s.c;
    }
    return bal;
}

// Minimal-ish set of transfers (greedy largest creditor/debtor).
export function simplifyDebts(bal) {
    const cred = [], debt = [];
    for (const [id, b] of Object.entries(bal)) { if (b > 0) cred.push([id, b]); else if (b < 0) debt.push([id, -b]); }
    cred.sort((a, b) => b[1] - a[1]); debt.sort((a, b) => b[1] - a[1]);
    const out = []; let i = 0, j = 0;
    while (i < cred.length && j < debt.length) {
        const x = Math.min(cred[i][1], debt[j][1]);
        if (x > 0) out.push({ from: debt[j][0], to: cred[i][0], amount: x });
        cred[i][1] -= x; debt[j][1] -= x;
        if (!cred[i][1]) i++;
        if (!debt[j][1]) j++;
    }
    return out;
}

// Pairwise debts without simplification: who owes whom directly from each expense.
export function pairwiseDebts(data = S.data) {
    const pair = {};
    const add = (from, to, c) => {
        if (from === to || !c) return;
        const [a, b] = from < to ? [from, to] : [to, from];
        const k = a + '|' + b;
        pair[k] = (pair[k] || 0) + (from === a ? c : -c); // positive: a owes b
    };
    for (const e of data.expenses) {
        for (const s of e.shares) {
            if (e.kind === 'income') add(e.payerId, s.m, s.c);
            else add(s.m, e.payerId, s.c);
        }
    }
    return Object.entries(pair).filter(([, v]) => v).map(([k, v]) => {
        const [a, b] = k.split('|');
        return v > 0 ? { from: a, to: b, amount: v } : { from: b, to: a, amount: -v };
    }).sort((x, y) => y.amount - x.amount);
}

// Couples: two paired people act as one unit for balances and settling up.
export function hasCouples(d = S.data) { return d.members.some((m) => m.partnerId); }
export function unitOf(id, d = S.data) {
    const m = d.members.find((x) => x.id === id);
    if (!m || !m.partnerId || !S.combine || !d.members.some((x) => x.id === m.partnerId)) return id;
    return [id, m.partnerId].sort().join('+');
}
export function unitMembers(u, d = S.data) {
    const ids = u.split('+');
    return d.members.filter((m) => ids.includes(m.id)).sort((a, b) => (b.id === d.meId) - (a.id === d.meId));
}
export function unitName(u, opts) {
    const ids = u.split('+');
    if (ids.length === 1) return nameOf(ids[0], opts);
    const ms = unitMembers(u);
    const meIn = ms.find((m) => m.id === S.data.meId);
    if (meIn && opts?.you !== false) { const other = ms.find((m) => m !== meIn); return tr(opts?.cap === false ? 'you & {name}' : 'You & {name}', { name: other.name }); }
    return ms.map((m) => m.name).join(' & ');
}
export function unitAv(u, size = 36) {
    const ms = unitMembers(u);
    return ms.length === 1 ? av(ms[0], size) : `<span class="av-couple" style="--s:${size}px">${av(ms[0], Math.round(size * 0.78))}${av(ms[1], Math.round(size * 0.78))}</span>`;
}
// Which real person records the payment for a unit: you if you're in it, else someone who joined.
export function unitRep(u) { const ms = unitMembers(u); return (ms.find((m) => m.id === S.data.meId) || ms.find((m) => m.claimed) || ms[0]).id; }
export function unitBalances(bal) {
    const out = {};
    for (const [id, b] of Object.entries(bal)) { const u = unitOf(id); out[u] = (out[u] || 0) + b; }
    return out;
}
export function unitPairwise(data = S.data) {
    const agg = {};
    for (const t of pairwiseDebts(data)) {
        const f = unitOf(t.from), to = unitOf(t.to);
        if (f === to) continue;
        const [a, b] = f < to ? [f, to] : [to, f];
        const k = a + '|' + b;
        agg[k] = (agg[k] || 0) + (f === a ? t.amount : -t.amount);
    }
    return Object.entries(agg).filter(([, v]) => v).map(([k, v]) => { const [a, b] = k.split('|'); return v > 0 ? { from: a, to: b, amount: v } : { from: b, to: a, amount: -v }; }).sort((x, y) => y.amount - x.amount);
}
export function settlePlan() {
    const bal = computeBalances();
    return S.simplify ? simplifyDebts(unitBalances(bal)) : unitPairwise();
}

export function myShareOf(e) { const s = e.shares.find((x) => x.m === S.data.meId); return s ? s.c : 0; }

export function groupTotals() {
    let spent = 0, myShare = 0, myPaid = 0;
    for (const e of S.data.expenses) {
        if (e.kind !== 'expense') continue;
        spent += e.amount; myShare += myShareOf(e);
        if (e.payerId === S.data.meId) myPaid += e.amount;
    }
    return { spent, myShare, myPaid };
}
