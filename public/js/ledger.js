// Pure money math shared by the app and the tests: no DOM, no state, no imports.
// buildLocalExpense mirrors the server (lib/expense.js buildExpense) so changes made offline show up with
// exactly the amounts the server will compute; test/ledger.test.js checks that both agree.

const digitsCache = {};
export function digits(cur) {
    if (!(cur in digitsCache)) {
        try { digitsCache[cur] = new Intl.NumberFormat('en', { style: 'currency', currency: cur }).resolvedOptions().maximumFractionDigits; }
        catch { digitsCache[cur] = 2; }
    }
    return digitsCache[cur];
}

// Canadian sales tax by province/territory (2026). Components are rounded separately, like on a receipt.
export const TAX_RATES = {
    QC: [0.05, 0.09975], ON: [0.13], BC: [0.05, 0.07], AB: [0.05], MB: [0.05, 0.07], SK: [0.05, 0.06],
    NS: [0.14], NB: [0.15], NL: [0.15], PE: [0.15], YT: [0.05], NT: [0.05], NU: [0.05],
};
export const taxOn = (subtotal, parts) => parts.reduce((t, r) => t + Math.round(subtotal * r), 0);

// Largest-remainder allocation: split `total` minor units by `weights`, exactly. null when all weights are 0.
export function allocate(total, weights) {
    const sum = weights.reduce((a, b) => a + b, 0);
    if (sum <= 0) return null;
    const sign = total < 0 ? -1 : 1;
    const abs = Math.abs(total);
    const raw = weights.map((w) => (abs * w) / sum);
    const out = raw.map(Math.floor);
    let rest = abs - out.reduce((a, b) => a + b, 0);
    const order = raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    for (let k = 0; rest > 0; k = (k + 1) % order.length, rest--) out[order[k][1]]++;
    return out.map((x) => x * sign);
}

const num = (v) => (typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.')));
const minor = (v, cur) => Math.round(num(v) * 10 ** digits(cur));

// The expense the server would store for this request body (the same body the editor sends).
// Returns null if the body is not valid; the editor validates before saving, so that is rare.
export function buildLocalExpense(memberIds, group, body, meta = {}) {
    const kind = ['expense', 'income', 'transfer'].includes(body.kind) ? body.kind : 'expense';
    const title = kind === 'transfer' && !String(body.title || '').trim() ? 'Payment' : String(body.title || '').trim().replace(/\s+/g, ' ');
    const origCurrency = body.currency ? String(body.currency).toUpperCase() : group.currency;
    const entered = minor(body.amount, origCurrency);
    if (!(entered > 0) || !title) return null;
    let tax = null; let subtotal = null; let origAmount = entered;
    if (body.tax && body.tax.region && kind !== 'transfer') {
        const parts = body.tax.region === 'custom' ? [Math.round(num(body.tax.rate) * 1000) / 100000] : TAX_RATES[body.tax.region];
        if (!parts || !(parts[0] > 0)) return null;
        subtotal = entered;
        origAmount = entered + taxOn(entered, parts);
        tax = { region: body.tax.region, rate: parts.reduce((a, b) => a + b, 0), subtotal: entered };
    }
    let tip = null;
    if (body.tip && body.tip.kind && kind !== 'transfer') {
        let amount; let value; let afterTax = false;
        if (body.tip.kind === 'pct') {
            value = num(body.tip.value);
            afterTax = !!(body.tip.afterTax && tax);
            amount = Math.round(((afterTax ? origAmount : entered) * value) / 100);
        } else {
            amount = minor(body.tip.value, origCurrency);
            value = amount;
        }
        if (!(amount > 0)) return null;
        tip = { kind: body.tip.kind, value, afterTax, amount };
        subtotal = entered;
        origAmount += amount;
    }
    if (tax) tax.amount = origAmount - subtotal - (tip ? tip.amount : 0);
    const rate = origCurrency !== group.currency ? num(body.rate) : 1;
    if (!(rate > 0)) return null;
    const amount = Math.round((origAmount / 10 ** digits(origCurrency)) * rate * 10 ** digits(group.currency));

    let mode = ['equal', 'amount', 'percent', 'shares'].includes(body.splitMode) ? body.splitMode : 'equal';
    const seen = new Set();
    const input = (Array.isArray(body.splits) ? body.splits : []).filter((s) => s && memberIds.has(String(s.memberId)) && !seen.has(s.memberId) && seen.add(s.memberId));
    if (kind === 'transfer') mode = 'equal';
    if (!input.length || !memberIds.has(String(body.payerId))) return null;
    let weights; let stored;
    if (mode === 'equal') { weights = input.map(() => 1); stored = input.map((s) => ({ m: s.memberId })); }
    else if (mode === 'shares') { weights = input.map((s) => num(s.value) || 0); stored = input.map((s, i) => ({ m: s.memberId, v: weights[i] })); }
    else if (mode === 'percent') { weights = input.map((s) => Math.round((num(s.value) || 0) * 1000)); stored = input.map((s, i) => ({ m: s.memberId, v: weights[i] / 1000 })); }
    else { weights = input.map((s) => minor(s.value || 0, origCurrency)); stored = input.map((s, i) => ({ m: s.memberId, v: weights[i] / 10 ** digits(origCurrency) })); }
    const alloc = allocate(amount, weights);
    if (!alloc) return null;
    const shares = input.map((s, i) => ({ m: s.memberId, c: alloc[i] })).filter((s) => s.c !== 0);
    const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) : '';
    return {
        id: meta.id, kind, title, amount, origAmount, origCurrency, rate, payerId: String(body.payerId), date: String(body.date || ''),
        category: kind === 'transfer' ? 'transfer' : (body.category || 'other'), notes, splitMode: mode, splitInput: stored, shares,
        subtotal, tax, tip, receipt: meta.receipt || null, comments: meta.comments || 0,
        createdBy: meta.createdBy || '', createdAt: meta.createdAt || Date.now(), updatedBy: meta.updatedBy || '', updatedAt: meta.updatedAt || Date.now(),
    };
}

export function computeBalances(data) {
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
export function pairwiseDebts(data) {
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

// Server lists entries newest date first, then newest created first.
export const byDateDesc = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.createdAt || 0) - (a.createdAt || 0));

// Apply a delta reply (only what changed after `delta`) to the full copy the app already has.
// Returns null when the copy is too old for this delta, so the caller must fetch everything.
export function mergeDelta(base, d) {
    if (!base || base.group.id !== d.group.id || d.delta > base.group.version) return null;
    const gone = new Set(d.deleted || []);
    const changed = new Map(d.expenses.map((e) => [e.id, e]));
    const expenses = base.expenses.filter((e) => !gone.has(e.id) && !changed.has(e.id)).concat(d.expenses).sort(byDateDesc);
    const out = { ...d, expenses };
    delete out.delta; delete out.deleted;
    return out;
}

// What the app shows: the server's data with changes still waiting in the outbox applied on top.
// Ops: { op: 'create', key, body } | { op: 'update', eid, body } | { op: 'delete', eid }.
export function overlay(server, ops, me = '') {
    if (!server || !ops.length) return server;
    const ids = new Set(server.members.map((m) => m.id));
    let expenses = server.expenses.slice();
    for (const o of ops) {
        if (o.op === 'delete') { expenses = expenses.filter((e) => e.id !== o.eid); continue; }
        if (o.op === 'update') {
            const i = expenses.findIndex((e) => e.id === o.eid);
            if (i < 0) continue;
            const old = expenses[i];
            const x = buildLocalExpense(ids, server.group, o.body, { id: old.id, receipt: old.receipt, comments: old.comments, createdBy: old.createdBy, createdAt: old.createdAt, updatedBy: me, updatedAt: o.at });
            if (x) expenses[i] = { ...x, pending: 'update' };
            continue;
        }
        const x = buildLocalExpense(ids, server.group, o.body, { id: 'local-' + o.key, createdBy: me, createdAt: o.at, updatedBy: me, updatedAt: o.at });
        if (x) expenses.push({ ...x, pending: 'create' });
    }
    return { ...server, expenses: expenses.sort(byDateDesc) };
}
