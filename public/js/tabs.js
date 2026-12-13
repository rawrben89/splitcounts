import { CATS, catOf, catTile, icon, illo, pctStr } from './constants.js';
import { $, ago, av, dayLabel, digits, esc, linkify, majorStr, money, parseAmount } from './util.js';
import { ACTIONS, S, api } from './state.js';
import { toast, toastError, withBusy } from './ui.js';
import { navigate } from './router.js';
import { skeletonRows } from './home.js';
import { paidPhrase, computeBalances, groupTotals, hasCouples, myShareOf, nameOf, settlePlan, simplifyDebts, unitAv, unitBalances, unitMembers, unitName, unitOf, unitRep } from './calc.js';
import { openExpenseDetail } from './detail.js';
import { openExpenseEditor } from './editor.js';
import { canNativeShare, copyWithFeedback, isTouch, nativeShare } from './share.js';
import { LANG, LOCALE, setLangPref, th, thn, tr, trn } from './i18n.js';

// ── Expenses tab
export function renderExpensesTab() {
    const d = S.data;
    if (!d.expenses.length) {
        const solo = d.members.length < 2;
        return `<div class="card"><div class="empty">
            ${illo('c_receipt')}
            <h3>${th('No expenses yet')}</h3>
            <p>${solo ? th('Invite the other participants, then record the first expense.') : th('Record the first expense and SplitCount will calculate who owes whom.')}</p>
            <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center">
                ${solo ? `<button type="button" class="btn btn-primary btn-lg" data-act="share">${icon('link')}${th('Invite friends')}</button><button type="button" class="btn btn-secondary btn-lg" data-act="add-member">${icon('plus')}${th('Add someone')}</button>` : `<button type="button" class="btn btn-primary btn-lg" data-act="add-expense">${icon('plus')}${th('Add an expense')}</button>`}
            </div>
        </div></div>`;
    }
    const usedCats = [...new Set(d.expenses.map((e) => e.category))];
    return `
    <div class="toolbar">
        <label class="search"><span class="sr-only">${th('Search expenses')}</span>${icon('search')}<input id="q" class="input" type="search" placeholder="${th('Search expenses')}" value="${esc(S.q)}" autocomplete="off"></label>
        <select id="catFilter" class="select" aria-label="${th('Filter by category')}">
            <option value="">${th('All')}</option>
            <option value="__mine" ${S.cat === '__mine' ? 'selected' : ''}>${th('Involving me')}</option>
            ${usedCats.map((c) => `<option value="${c}" ${S.cat === c ? 'selected' : ''}>${esc(catOf(c).l)}</option>`).join('')}
        </select>
    </div>
    <div id="xlist">${renderExpenseList()}</div>`;
}

export function renderExpenseList() { return renderExpenseListInner(); }
export function renderExpenseListInner() {
    const d = S.data; const cur = d.group.currency;
    if (!d.expenses.length) return '';
    const q = S.q.trim().toLowerCase();
    let list = d.expenses;
    if (q) list = list.filter((e) => e.title.toLowerCase().includes(q) || nameOf(e.payerId, { you: false }).toLowerCase().includes(q) || (e.notes || '').toLowerCase().includes(q) || (CATS[e.category]?.l || '').toLowerCase().includes(q));
    if (S.cat === '__mine') list = list.filter((e) => e.payerId === d.meId || e.shares.some((s) => s.m === d.meId));
    else if (S.cat) list = list.filter((e) => e.category === S.cat);
    if (!list.length) return `<div class="card"><div class="empty">${illo('search')}<h3>${th('No matches')}</h3><p>${th('Adjust your search or filter.')}</p></div></div>`;
    const days = [];
    for (const e of list) { const last = days[days.length - 1]; if (last && last.date === e.date) last.items.push(e); else days.push({ date: e.date, items: [e] }); }
    return days.map((day) => {
        const sum = day.items.filter((e) => e.kind === 'expense').reduce((s, e) => s + e.amount, 0);
        return `<div class="day-head"><span>${esc(dayLabel(day.date))}</span>${sum ? `<span class="num">${money(sum, cur)}</span>` : ''}</div>
        <div class="x-list">${day.items.map(expenseRowHtml).join('')}</div>`;
    }).join('');
}

// Entries changed on this device that the server doesn't have yet.
const pendingMark = (e) => (e.pending ? `<span class="x-pend" title="${th('Waiting to sync')}">${icon('cloud')}<span>${th('Pending')}</span></span>` : '');
export function expenseRowHtml(e) {
    const d = S.data; const cur = d.group.currency; const me = d.meId;
    const cat = CATS[e.category] || CATS.other;
    const mine = myShareOf(e);
    const right = (label, amt, cls) => `<span class="x-right ${cls}"><span class="x-lbl">${label}</span>${amt != null ? `<span class="x-amt num">${money(amt, cur)}</span>` : ''}</span>`;
    let sub, mineHtml;
    if (e.kind === 'transfer') {
        const to = e.shares[0]?.m;
        sub = `${money(e.amount, cur)}${e.title && e.title !== 'Payment' ? ` · ${esc(e.title)}` : ''}`;
        mineHtml = e.payerId === me ? right(th('You paid'), e.amount, 'xfer') : to === me ? right(th('You received'), e.amount, 'xfer') : right(th('Payment'), e.amount, 'muted');
        return `<button type="button" class="x-row transfer${e.pending ? ' pending' : ''}" data-x="${esc(e.id)}">
            ${catTile('transfer')}
            <span class="x-main"><span class="x-title">${esc(paidPhrase(e.payerId, to))}${pendingMark(e)}</span><span class="x-sub num">${sub}</span></span>
            ${mineHtml}
        </button>`;
    }
    const fx = e.origCurrency !== cur ? ` (${esc(money(e.origAmount, e.origCurrency))})` : '';
    if (e.kind === 'income') {
        sub = `${th(e.payerId === me ? 'You received {amount}' : '{name} received {amount}', { name: nameOf(e.payerId), amount: money(e.amount, cur) })}${fx}`;
        if (e.payerId === me) { const owe = e.amount - mine; mineHtml = owe > 0 ? right(th('You owe'), owe, 'neg') : right(th('Personal'), null, 'muted'); }
        else mineHtml = mine ? right(th('You receive'), mine, 'pos') : right(th('Not involved'), null, 'muted');
    } else {
        sub = `${th(e.payerId === me ? 'You paid {amount}' : '{name} paid {amount}', { name: nameOf(e.payerId), amount: money(e.amount, cur) })}${fx}${e.tax && e.tip ? ` · ${th('incl. tax & tip')}` : e.tax ? ` · ${th('incl. tax')}` : e.tip ? ` · ${th('incl. tip')}` : ''}`;
        if (e.payerId === me) { const lent = e.amount - mine; mineHtml = lent > 0 ? right(th('You are owed'), lent, 'pos') : right(th('Personal'), null, 'muted'); }
        else mineHtml = mine ? right(th('You owe'), mine, 'neg') : right(th('Not involved'), null, 'muted');
    }
    return `<button type="button" class="x-row${e.pending ? ' pending' : ''}" data-x="${esc(e.id)}">
        ${catTile(e.category)}
        <span class="x-main"><span class="x-title">${esc(e.title)}${pendingMark(e)}${e.kind === 'income' ? ` <span class="badge pos">${th('Income')}</span>` : ''}${e.receipt ? `<span class="x-rc" title="${th('Receipt attached')}" aria-label="${th('Receipt attached')}">${icon('receipt')}</span>` : ''}${e.comments ? `<span class="x-cm" title="${thn(e.comments, '{n} comment', '{n} comments')}">${icon('chat')}${e.comments}</span>` : ''}</span><span class="x-sub num">${sub}</span></span>
        ${mineHtml}
    </button>`;
}

document.addEventListener('click', (e) => {
    const row = e.target.closest('[data-x]');
    if (row && S.data) openExpenseDetail(row.dataset.x);
});

// ── Balances tab
let evAnimatedFor = null;
export function renderBalancesTab() {
    const d = S.data; const cur = d.group.currency;
    if (d.members.length < 2) return `<div class="card"><div class="empty">${illo('users')}<h3>${th('No other members yet')}</h3><p>${th('Invite members to begin sharing expenses.')}</p><button type="button" class="btn btn-primary" data-act="share">${icon('link')}${th('Invite friends')}</button></div></div>`;
    const bal = unitBalances(computeBalances());
    const max = Math.max(1, ...Object.values(bal).map(Math.abs));
    const units = [...new Set(d.members.map((m) => unitOf(m.id)))].sort((a, b) => bal[b] - bal[a]);
    const txs = settlePlan();
    const myUnit = unitOf(d.meId);
    const couples = hasCouples();
    const inCouple = myUnit.includes('+');
    const partner = inCouple ? unitMembers(myUnit).find((m) => m.id !== d.meId) : null;
    // "Just me": my own share, worked out as if couples were not combined.
    const justMe = inCouple && S.myView === 'me';
    let cardUnit = myUnit, myBal = bal[myUnit] || 0, cardTxs = txs;
    if (justMe) {
        const saved = S.combine; S.combine = false;
        try { cardUnit = d.meId; myBal = computeBalances()[d.meId] || 0; cardTxs = settlePlan(); } finally { S.combine = saved; }
    }
    const iOwe = cardTxs.filter((t) => t.from === cardUnit);
    const owedMe = cardTxs.filter((t) => t.to === cardUnit);
    const myTx = [...iOwe, ...owedMe];
    // Who each party pays, shown under their row in the Everyone list (your own payments are in the card above).
    const pays = (u) => txs.filter((t) => t.from === u);
    const nOwed = units.filter((u) => (bal[u] || 0) > 0).length; const nOwe = units.filter((u) => (bal[u] || 0) < 0).length;
    const both = inCouple && !justMe;
    const youRow = (t) => {
        const pay = t.from === cardUnit; const other = pay ? t.to : t.from;
        return `<div class="yb-row">${unitAv(other, 40)}
            <span class="yb-tx"><strong>${pay ? th('Pay {name}', { name: unitName(other, { cap: false }) }) : th(other.includes('+') ? '{name} owe you' : '{name} owes you', { name: unitName(other) })}</strong><span class="num ${pay ? 'neg' : 'pos'}">${money(t.amount, cur)}</span></span>
            ${pay ? `<button type="button" class="btn btn-primary btn-sm" data-act="mark-paid" data-from="${esc(unitRep(t.from))}" data-to="${esc(unitRep(t.to))}" data-amt="${t.amount}">${icon('check')}${th('Pay')}</button>`
                  : `<span class="yb-acts"><button type="button" class="icon-btn sm" data-act="remind" data-from="${esc(t.from)}" data-amt="${t.amount}" aria-label="${th('Send a reminder')}">${icon('bell')}</button><button type="button" class="btn btn-secondary btn-sm" data-act="mark-paid" data-from="${esc(unitRep(t.from))}" data-to="${esc(unitRep(t.to))}" data-amt="${t.amount}">${icon('check')}${th('Received')}</button></span>`}
        </div>`;
    };
    // Bars grow in once per group, not again on every refresh.
    const anim = evAnimatedFor !== d.group.id; evAnimatedFor = d.group.id;
    // Everyone list: people who are owed, then people who owe (each with the payments they make), then the settled.
    const evUnits = [...units].sort((a, b) => { const x = bal[a] || 0, y = bal[b] || 0; const g = (v) => (v > 0 ? 0 : v < 0 ? 1 : 2); return g(x) - g(y) || Math.abs(y) - Math.abs(x); });
    const names = (us) => {
        const n = [...us].sort((a, b) => (b === myUnit) - (a === myUnit)).map((u) => unitName(u, { cap: false }));
        return n.length > 1 ? `${n.slice(0, -1).join(', ')}${tr(' and ')}${n[n.length - 1]}` : n[0];
    };
    const evRow = (u) => {
        const b = bal[u] || 0; const w = b ? Math.max(4, Math.round((Math.abs(b) / max) * 50)) : 0;
        const ms = unitMembers(u); const pair = ms.length > 1; const me = u === myUnit;
        const out = pays(u); const inn = txs.filter((t) => t.to === u);
        const chips = !me && out.length;
        const cap = b > 0 ? (inn.length ? th('Gets back from {names}', { names: names(inn.map((t) => t.from)) }) : th('Is owed'))
            : b < 0 ? (out.length ? th('Pays {names}', { names: names(out.map((t) => t.to)) }) : th('Owes'))
            : '';
        const tone = b > 0 ? 'pos' : b < 0 ? 'neg' : 'zero';
        return `<div class="ev-row ${tone}${me ? ' me' : ''}${pair ? ' couple' : ''}">
            <div class="ev-line"${cap ? ` title="${cap}"` : ''}>
                ${unitAv(u, 32)}
                <span class="ev-nm"><span class="ev-name">${esc(ms.map((m) => m.name).join(' & '))}</span>${pair ? `<span class="ev-heart" title="${th('Couple')}" aria-label="${th('Couple')}">${icon('heart')}</span>` : ''}${me ? `<span class="badge primary">${th('You')}</span>` : ''}</span>
                <span class="ev-track" aria-hidden="true">${b ? `<i class="ev-bar" style="--w:${w}%"></i>` : ''}</span>
                <span class="ev-amt num">${b ? money(b, cur, { sign: true }) : `${icon('check')}${th('Settled')}`}</span>
            </div>
            ${chips ? `<div class="ev-pays">${out.map((t) => `<div class="ev-pay">
                <span class="ev-to">${tr(t.from.includes('+') ? '{a} pay {b}' : '{a} pays {b}', { a: `<strong>${esc(unitName(t.from))}</strong>`, b: `<strong>${esc(unitName(t.to, { cap: false }))}</strong>` })}</span>
                <span class="ev-pamt num">${money(t.amount, cur)}</span>
                <button type="button" class="ev-paid" data-act="mark-paid" data-from="${esc(unitRep(t.from))}" data-to="${esc(unitRep(t.to))}" data-amt="${t.amount}" aria-label="${th('Mark as paid')}" title="${th('Mark as paid')}">${icon('check')}</button>
            </div>`).join('')}</div>` : ''}
        </div>`;
    };
    return `
    <section class="yb-card ${myBal > 0 ? 'is-pos' : myBal < 0 ? 'is-neg' : 'is-zero'}">
        <div class="yb-head">
            <span class="yb-ic">${icon(myBal > 0 ? 'up' : myBal < 0 ? 'down' : 'sparkles')}</span>
            <div class="yb-txt"><div class="yb-l">${myBal > 0 ? th(both ? 'You & {name} are owed' : 'You are owed', { name: partner?.name }) : myBal < 0 ? th(both ? 'You & {name} owe' : 'You owe', { name: partner?.name }) : both ? th('Balance for you & {name}', { name: partner.name }) : th('Your balance')}</div><div class="yb-amt num">${myBal ? money(myBal, cur, { abs: true }) : th('All settled up')}</div></div>
            ${myTx.length ? `<span class="yb-count">${thn(myTx.length, '{n} payment', '{n} payments')}</span>` : ''}
        </div>
        ${inCouple ? `<div class="segmented yb-view" role="group" aria-label="${th('Show balance for')}">
            <button type="button" data-my-view="unit" aria-pressed="${!justMe}">${icon('heart')}${th('You & {name}', { name: partner.name })}</button>
            <button type="button" data-my-view="me" aria-pressed="${justMe}">${th('Just me')}</button>
        </div>` : ''}
        ${myTx.length ? `<div class="yb-list">${myTx.map(youRow).join('')}</div>` : `<p class="yb-empty">${cardTxs.length ? th('You have nothing to pay or collect.') : th('Nobody in this group owes anything.')}</p>`}
        ${justMe ? `<p class="yb-note">${th("Only your own share. {name}'s share is not included.", { name: partner.name })}</p>` : ''}
    </section>
    <div class="section-head"><h2>${th('Everyone')}</h2><span class="bal-sum">${nOwed ? `<span class="pos">${thn(nOwed, '{n} is owed', '{n} are owed')}</span>` : ''}${nOwe ? `<span class="neg">${thn(nOwe, '{n} owes', '{n} owe')}</span>` : ''}</span></div>
    <div class="card ev-list${anim ? ' anim' : ''}">${evUnits.map(evRow).join('')}</div>
    <div class="section-head"><h2>${th('Options')}</h2></div>
    <div class="card" style="overflow:hidden">
        <div class="toggle-row">
            <div class="t"><strong>${th('Simplify debts')}</strong><span>${th('Reduce the number of payments needed to settle')}</span></div>
            <label class="switch"><input type="checkbox" id="simplify" ${S.simplify ? 'checked' : ''} aria-label="${th('Simplify debts')}"><span></span></label>
        </div>
        ${couples ? `<div class="toggle-row">
            <div class="t"><strong>${th('Combine couples')}</strong><span>${th('Couples settle their balance as a single party')}</span></div>
            <label class="switch"><input type="checkbox" id="combine" ${S.combine ? 'checked' : ''} aria-label="${th('Combine couples')}"><span></span></label>
        </div>` : `<div class="toggle-row"><div class="t"><strong>${th('Couples')}</strong><span>${th('Link two members so they settle as one party')}</span></div><button type="button" class="btn btn-secondary btn-sm" data-act="couples">${icon('heart')}${th('Set up')}</button></div>`}
    </div>`;
}

ACTIONS['mark-paid'] = (el) => openExpenseEditor(null, { kind: 'transfer', payerId: el.dataset.from, toId: el.dataset.to, amount: majorStr(+el.dataset.amt, S.data.group.currency) });
ACTIONS['remind'] = async (el) => {
    const d = S.data; const ms = unitMembers(el.dataset.from);
    const text = tr(unitOf(d.meId).includes('+') ? 'Hello {names}, this is a reminder that {amount} is outstanding to us for “{group}”. Details: {url}' : 'Hello {names}, this is a reminder that {amount} is outstanding to me for “{group}”. Details: {url}', { names: ms.map((m) => m.name.split(' ')[0]).join(tr(' and ')), amount: money(+el.dataset.amt, d.group.currency), group: d.group.name, url: `${location.origin}/g/${d.group.id}/balances` });
    if (canNativeShare() && isTouch() && await nativeShare({ text })) return;
    copyWithFeedback(el, text, null, tr('Reminder copied to clipboard'));
};
ACTIONS['settle-up'] = () => {
    const d = S.data;
    const txs = simplifyDebts(unitBalances(computeBalances()));
    const myUnit = unitOf(d.meId);
    const mineTx = txs.filter((t) => t.from === myUnit || t.to === myUnit);
    if (!txs.length) return toast(tr("Everyone's settled up"), { ic: 'sparkles' });
    if (mineTx.length === 1 && mineTx[0].from === myUnit) {
        const t = mineTx[0];
        return openExpenseEditor(null, { kind: 'transfer', payerId: d.meId, toId: unitRep(t.to), amount: majorStr(t.amount, d.group.currency) });
    }
    navigate(`/g/${d.group.id}/balances`);
};

// ── Stats tab
export function renderStatsTab() {
    const d = S.data; const cur = d.group.currency;
    const exps = d.expenses.filter((e) => e.kind === 'expense');
    if (!exps.length) return `<div class="card"><div class="empty">${illo('chart')}<h3>${th('No stats yet')}</h3><p>${th('Statistics appear once expenses are recorded.')}</p></div></div>`;
    const t = groupTotals();
    const byCat = {};
    for (const e of exps) byCat[e.category] = (byCat[e.category] || 0) + e.amount;
    const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    const catMax = cats[0][1];
    const per = d.members.map((m) => {
        let paid = 0, share = 0;
        for (const e of exps) { if (e.payerId === m.id) paid += e.amount; const s = e.shares.find((x) => x.m === m.id); if (s) share += s.c; }
        return { m, paid, share };
    }).sort((a, b) => b.share - a.share);
    const ppMax = Math.max(1, ...per.flatMap((p) => [p.paid, p.share]));
    // months
    const byMonth = {};
    for (const e of exps) { const k = e.date.slice(0, 7); byMonth[k] = (byMonth[k] || 0) + e.amount; }
    const keys = Object.keys(byMonth).sort();
    const months = [];
    if (keys.length) {
        let [y, mo] = keys[0].split('-').map(Number);
        const [ey, em] = keys[keys.length - 1].split('-').map(Number);
        while (y < ey || (y === ey && mo <= em)) { const k = `${y}-${String(mo).padStart(2, '0')}`; months.push([k, byMonth[k] || 0]); mo++; if (mo > 12) { mo = 1; y++; } }
    }
    const shownMonths = months.slice(-12);
    const mMax = Math.max(1, ...shownMonths.map((x) => x[1]));
    const days = new Set(exps.map((e) => e.date)).size;
    const compact = (minor) => new Intl.NumberFormat(LOCALE, { style: 'currency', currency: cur, notation: 'compact', maximumFractionDigits: 1 }).format(minor / 10 ** digits(cur));
    // Daily spending when everything falls within one month
    const byDay = {};
    for (const e of exps) byDay[e.date] = (byDay[e.date] || 0) + e.amount;
    const dayKeys = Object.keys(byDay).sort();
    const dayCols = [];
    if (shownMonths.length <= 1 && dayKeys.length > 1) {
        const d0 = new Date(dayKeys[0] + 'T12:00'); const d1 = new Date(dayKeys[dayKeys.length - 1] + 'T12:00');
        for (let x = new Date(Math.max(d0, d1 - 20 * 864e5)); x <= d1; x = new Date(+x + 864e5)) { const k = x.toISOString().slice(0, 10); dayCols.push([k, byDay[k] || 0]); }
    }
    const dMax = Math.max(1, ...dayCols.map((x) => x[1]));
    const pct = (v) => (t.spent ? Math.round((v / t.spent) * 100) : 0);
    // Donut of categories (conic gradient)
    let acc = 0;
    const stops = cats.map(([c, v]) => { const from = acc; acc += (v / t.spent) * 100; return `${catOf(c).t} ${from.toFixed(2)}% ${acc.toFixed(2)}%`; }).join(', ');
    const biggest = exps.reduce((m, e) => (e.amount > m.amount ? e : m), exps[0]);
    const avgPP = Math.round(t.spent / Math.max(1, d.members.length));
    return `
    <section class="card st-summary">
        <div class="st-donut" style="--stops:${stops}" role="img" aria-label="${th('Spending by category')}"><div class="st-donut-in"><span class="num">${cats.length}</span><small>${thn(cats.length, 'Category', 'Categories')}</small></div></div>
        <div class="st-sum-main">
            <div class="eyebrow">${th('Total group spending')}</div>
            <div class="st-total num">${money(t.spent, cur)}</div>
            <div class="st-sub">${thn(exps.length, '{n} expense', '{n} expenses')} · ${thn(days, '{n} day', '{n} days')}</div>
            <div class="st-facts">
                <div><span class="l">${th('Per person')}</span><strong class="num">${money(avgPP, cur)}</strong></div>
                <div><span class="l">${th('Largest expense')}</span><strong class="num" title="${esc(biggest.title)}">${money(biggest.amount, cur)}</strong><small>${esc(biggest.title)}</small></div>
            </div>
        </div>
    </section>
    <div class="st-pair">
        <div class="card st-me"><div class="st-me-top"><span class="st-me-ic pay">${icon('coins')}</span><span class="l">${th('You paid')}</span></div><div class="v num">${money(t.myPaid, cur)}</div><div class="st-meter"><i style="width:${pct(t.myPaid)}%"></i></div><div class="s">${th('{pct} of the total', { pct: pctStr(pct(t.myPaid) / 100) })}</div></div>
        <div class="card st-me"><div class="st-me-top"><span class="st-me-ic share">${icon('percent')}</span><span class="l">${th('Your share')}</span></div><div class="v num">${money(t.myShare, cur)}</div><div class="st-meter share"><i style="width:${pct(t.myShare)}%"></i></div><div class="s">${th('{pct} of the total', { pct: pctStr(pct(t.myShare) / 100) })}</div></div>
    </div>
    ${shownMonths.length > 1 ? `<div class="section-head"><h2>${th('Spending by month')}</h2></div>
    <div class="card card-pad"><div class="months">${shownMonths.map(([k, v]) => `<div class="month"><div class="col" style="height:${Math.max(2, (v / mMax) * 100)}%" title="${money(v, cur)}"><span class="num">${v ? compact(v) : ''}</span></div><div class="m">${new Date(k + '-15').toLocaleDateString(LOCALE, { month: 'short' })}</div></div>`).join('')}</div></div>` : ''}
    ${dayCols.length > 1 ? `<div class="section-head"><h2>${th('Spending by day')}</h2></div>
    <div class="card card-pad"><div class="months days">${dayCols.map(([k, v]) => { const dt = new Date(k + 'T12:00'); return `<div class="month${v ? '' : ' empty'}"><div class="col" style="height:${v ? Math.max(4, (v / dMax) * 100) : 2}%" title="${esc(dt.toLocaleDateString(LOCALE))}: ${money(v, cur)}"><span class="num">${v ? compact(v) : ''}</span></div><div class="m">${dt.getDate()}</div></div>`; }).join('')}</div></div>` : ''}
    <div class="section-head"><h2>${th('By category')}</h2></div>
    <div class="card st-cats">
        ${cats.map(([c, v]) => `<div class="st-cat">${catTile(c, 'x-ic sm')}<div class="st-cat-main"><span class="nm">${esc(catOf(c).l)}</span><div class="bar"><i style="width:${(v / catMax) * 100}%;background:${catOf(c).t}"></i></div></div><div class="st-cat-v"><strong class="num">${money(v, cur)}</strong><small class="num">${pctStr(pct(v) / 100)}</small></div></div>`).join('')}
    </div>
    <div class="section-head"><h2>${th('Paid vs. share')}</h2><span class="st-legend"><i class="paid"></i>${th('Paid')}<i class="share"></i>${th('Share')}</span></div>
    <div class="card st-pp">
        ${per.map((p) => { return `<div class="pp-row"><div class="pp-head">${av(p.m, 30)}<span class="nm">${esc(p.m.name)}${p.m.isMe ? ` <span class="badge primary">${th('You')}</span>` : ''}</span></div>
            <div class="pp-bars">
                <div class="pp-bar"><div class="bar"><i class="paid" style="width:${(p.paid / ppMax) * 100}%"></i></div><span class="v num">${money(p.paid, cur)}</span></div>
                <div class="pp-bar"><div class="bar"><i class="share" style="width:${(p.share / ppMax) * 100}%"></i></div><span class="v num">${money(p.share, cur)}</span></div>
            </div></div>`; }).join('')}
    </div>`;
}

// ── Activity tab
export function renderActivityTab() {
    if (!S.activity) return `<div class="card">${skeletonRows(5)}</div>`;
    if (!S.activity.length) return `<div class="card"><div class="empty">${illo('clock')}<h3>${th('No activity yet')}</h3></div></div>`;
    const byName = Object.fromEntries(S.data.members.map((m) => [m.name, m]));
    const actIcon = (a) => {
        const t = a.kind || a.summary;
        if (/^recorded a payment/.test(t)) return ['send', 'pos'];
        if (/^added .*\(/.test(t) || a.action === 'add') return ['plus', 'pri'];
        if (a.action === 'delete' || /^removed /.test(t)) return ['trash', 'neg'];
        if (/receipt/.test(t)) return ['camera', 'pri'];
        if (a.action === 'edit') return ['edit', 'muted'];
        if (a.action === 'join') return ['users', 'pos'];
        if (a.action === 'leave') return ['door', 'neg'];
        if (a.action === 'invite') return ['link', 'muted'];
        if (/couple/.test(t)) return ['heart', 'pri'];
        if (/^created the group/.test(t)) return ['sparkles', 'pri'];
        return ['user', 'muted'];
    };
    return `<div class="card act-card">${S.activity.map((a) => { const [ic, tone] = actIcon(a); return `<div class="act-row"><span class="act-av">${av(byName[a.actor] || { name: a.actor, color: 0 }, 36)}<span class="act-ic ${tone}">${icon(ic)}</span></span><div class="tx"><div><strong>${esc(a.actor === (S.data.members.find((m) => m.isMe) || {}).name && LANG === 'en' ? 'You' : a.actor)}</strong> ${linkify(a.summary)}</div><div class="when" title="${esc(new Date(a.at).toLocaleString(LOCALE))}">${esc(ago(a.at))}</div></div></div>`; }).join('')}</div>
    ${S.activityMore ? `<div style="text-align:center;margin-top:14px"><button type="button" class="btn btn-secondary" data-act="more-activity">${th('Load older activity')}</button></div>` : ''}`;
}
export async function loadActivity(more = false) {
    try {
        const before = more && S.activity?.length ? S.activity[S.activity.length - 1].id : '';
        const r = await api('GET', `/api/groups/${encodeURIComponent(S.groupId)}/activity${before ? `?before=${before}` : ''}`);
        S.activity = more ? [...(S.activity || []), ...r.items] : r.items;
        S.activityMore = r.items.length === 50;
        if (S.tab === 'activity' && $('#tabBody')) $('#tabBody').innerHTML = renderActivityTab();
    } catch (e) { toastError(e); }
}
ACTIONS['more-activity'] = (btn) => withBusy(btn, () => loadActivity(true));
