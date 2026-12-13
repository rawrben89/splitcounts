'use strict';
// Expenses: validation and exact math for input from the app, the stored row format, and balances.

const { db } = require('./db');
const { bad } = require('./http');
const { CURRENCIES, TAX_REGIONS, CATEGORIES, taxOn, currencyDigits, allocate } = require('./money');

function toMinor(v, code, field = 'Amount') {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'));
  if (!Number.isFinite(n)) throw bad('{field} is invalid', { field });
  return Math.round(n * 10 ** currencyDigits(code));
}
function currency(v) {
  const c = String(v || '').toUpperCase();
  if (!CURRENCIES.has(c)) throw bad('Unsupported currency');
  return c;
}
function cleanEmoji(v) {
  if (typeof v !== 'string' || !v.trim()) return '';
  const first = new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(v.trim())[Symbol.iterator]().next().value;
  return first && first.segment.length <= 16 ? first.segment : '';
}
const money = (m, c) => ({ m, c }); // a money value inside a translatable message

// Validate and compute an expense from client input. memberIds: the group's member ids.
function buildExpense(memberIds, group, body) {
  const kind = ['expense', 'income', 'transfer'].includes(body.kind) ? body.kind : 'expense';
  const title = kind === 'transfer' && !String(body.title || '').trim() ? 'Payment' : strTitle(body.title);
  const origCurrency = body.currency ? currency(body.currency) : group.currency;
  const entered = toMinor(body.amount, origCurrency);
  if (entered <= 0) throw bad('Amount must be greater than zero');
  if (entered > 1e13) throw bad('Amount is too large');
  // Optional sales tax: the entered amount is the pre-tax subtotal.
  let taxRegion = ''; let taxRate = 0; let subtotal = null; let origAmount = entered;
  const t = body.tax;
  if (t && t.region && kind !== 'transfer') {
    let parts;
    if (t.region === 'custom') {
      const pct = Number(t.rate);
      if (!Number.isFinite(pct) || pct <= 0 || pct > 30) throw bad('Enter a tax rate between 0 and 30%');
      parts = [Math.round(pct * 1000) / 100000];
    } else {
      parts = TAX_REGIONS[t.region];
      if (!parts) throw bad('Unknown tax region');
    }
    taxRegion = t.region; taxRate = parts.reduce((a, b) => a + b, 0); subtotal = entered;
    origAmount = entered + taxOn(entered, parts);
  }
  // Optional tip: a percentage (of the subtotal, or of the total after tax) or a fixed amount.
  let tipKind = ''; let tipValue = 0; let tipAfterTax = 0; let tipAmount = 0;
  const tp = body.tip;
  if (tp && tp.kind && kind !== 'transfer') {
    if (tp.kind === 'pct') {
      const pct = Number(tp.value);
      if (!Number.isFinite(pct) || pct <= 0 || pct > 100) throw bad('Enter a tip between 0 and 100%');
      tipAfterTax = tp.afterTax && taxRegion ? 1 : 0;
      tipAmount = Math.round(((tipAfterTax ? origAmount : entered) * pct) / 100);
      tipValue = pct;
    } else if (tp.kind === 'fixed') {
      tipAmount = toMinor(tp.value, origCurrency, 'Tip');
      if (tipAmount <= 0) throw bad('Enter a tip amount greater than zero');
      if (tipAmount > entered * 10) throw bad('The tip amount exceeds the allowed limit');
      tipValue = tipAmount;
    } else throw bad('Unknown tip type');
    tipKind = tp.kind; subtotal = entered;
    origAmount += tipAmount;
  }
  let rate = 1;
  if (origCurrency !== group.currency) {
    rate = Number(body.rate);
    if (!Number.isFinite(rate) || rate <= 0 || rate > 1e7) throw bad('Enter a valid exchange rate');
  }
  const amount = Math.round((origAmount / 10 ** currencyDigits(origCurrency)) * rate * 10 ** currencyDigits(group.currency));
  if (amount <= 0) throw bad('Converted amount is zero');

  const payerId = String(body.payerId || '');
  if (!memberIds.has(payerId)) throw bad('Select who paid');
  const date = String(body.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(Date.parse(date))) throw bad('Enter a valid date');
  const category = kind === 'transfer' ? 'transfer' : (CATEGORIES.has(body.category) ? body.category : 'other');
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) : '';

  let mode = ['equal', 'amount', 'percent', 'shares'].includes(body.splitMode) ? body.splitMode : 'equal';
  let input = Array.isArray(body.splits) ? body.splits : [];
  input = input.filter((s) => s && memberIds.has(String(s.memberId)));
  const seen = new Set();
  input = input.filter((s) => !seen.has(s.memberId) && seen.add(s.memberId));
  if (kind === 'transfer') {
    mode = 'equal';
    if (input.length !== 1) throw bad('Select who received the payment');
    if (input[0].memberId === payerId) throw bad("Sender and recipient can't be the same person");
  }
  if (!input.length) throw bad('Select at least one member to split with');

  let weights; let stored;
  if (mode === 'equal') {
    weights = input.map(() => 1);
    stored = input.map((s) => ({ m: s.memberId }));
  } else if (mode === 'shares') {
    weights = input.map((s) => { const n = Number(s.value); if (!Number.isFinite(n) || n < 0 || n > 1e6) throw bad('Invalid shares'); return n; });
    stored = input.map((s, i) => ({ m: s.memberId, v: weights[i] }));
  } else if (mode === 'percent') {
    weights = input.map((s) => { const n = Number(s.value); if (!Number.isFinite(n) || n < 0 || n > 100) throw bad('Invalid percentage'); return Math.round(n * 1000); });
    const sum = weights.reduce((a, b) => a + b, 0);
    if (sum !== 100000) throw bad('Percentages add up to {pct}%, not 100%', { pct: (sum / 1000).toFixed(2).replace(/\.?0+$/, '') });
    stored = input.map((s, i) => ({ m: s.memberId, v: weights[i] / 1000 }));
  } else {
    weights = input.map((s) => { const n = toMinor(s.value || 0, origCurrency, 'Split amount'); if (n < 0) throw bad('Split amounts cannot be negative'); return n; });
    const sum = weights.reduce((a, b) => a + b, 0);
    const target = subtotal ?? origAmount; // with tax, items are entered before tax and tax is shared proportionally
    if (sum !== target) {
      const vars = { sum: money(sum, origCurrency), target: money(target, origCurrency) };
      throw bad(subtotal != null ? 'Split amounts add up to {sum}, not {target} (before tax and tip)' : 'Split amounts add up to {sum}, not {target}', vars);
    }
    stored = input.map((s, i) => ({ m: s.memberId, v: weights[i] / 10 ** currencyDigits(origCurrency) }));
  }
  const alloc = allocate(amount, weights);
  if (!alloc) throw bad('Select at least one member to split with');
  const shares = input.map((s, i) => ({ m: s.memberId, c: alloc[i] })).filter((s) => s.c !== 0);
  if (!shares.length) throw bad('Select at least one member to split with');
  return { kind, title, amount, origAmount, origCurrency, rate, payerId, date, category, notes, mode, stored, shares, taxRegion, taxRate, subtotal, tipKind, tipValue, tipAfterTax, tipAmount };
}
function strTitle(v) {
  if (typeof v !== 'string' || !v.trim()) throw bad('{field} is required', { field: 'Title' });
  const s = v.trim().replace(/\s+/g, ' ');
  if (s.length > 80) throw bad('{field} is too long (max {max})', { field: 'Title', max: 80 });
  return s;
}

function expenseRow(e) {
  return {
    id: e.id, kind: e.kind, title: e.title, amount: e.amount,
    origAmount: e.orig_amount, origCurrency: e.orig_currency, rate: e.rate,
    payerId: e.payer_id, date: e.date, category: e.category, notes: e.notes,
    splitMode: e.split_mode, splitInput: JSON.parse(e.split_input), shares: JSON.parse(e.shares),
    subtotal: e.subtotal,
    tax: e.tax_region ? { region: e.tax_region, rate: e.tax_rate, subtotal: e.subtotal, amount: e.orig_amount - e.subtotal - (e.tip_amount || 0) } : null,
    receipt: e.receipt || null,
    comments: e.comment_count || 0,
    tip: e.tip_kind ? { kind: e.tip_kind, value: e.tip_value, afterTax: !!e.tip_after_tax, amount: e.tip_amount } : null,
    createdBy: e.created_by, createdAt: e.created_at, updatedBy: e.updated_by, updatedAt: e.updated_at,
  };
}

function balancesFor(groupId) {
  const bal = {};
  for (const m of db.prepare('SELECT id FROM members WHERE group_id = ?').all(groupId)) bal[m.id] = 0;
  for (const e of db.prepare('SELECT kind, amount, payer_id, shares FROM expenses WHERE group_id = ?').all(groupId)) {
    const sign = e.kind === 'income' ? -1 : 1;
    bal[e.payer_id] = (bal[e.payer_id] || 0) + sign * e.amount;
    for (const s of JSON.parse(e.shares)) bal[s.m] = (bal[s.m] || 0) - sign * s.c;
  }
  return bal;
}

function memberName(id) {
  const r = db.prepare('SELECT name FROM members WHERE id = ?').get(id);
  return r ? r.name : 'someone';
}
// The activity message for adding, editing or deleting an entry, as a translatable template.
const DESCRIBE = {
  transfer: { add: 'recorded a payment: {from} paid {to} {amount}', edit: 'edited a payment: {from} paid {to} {amount}', delete: 'deleted a payment: {from} paid {to} {amount}' },
  income: { add: 'added “{title}” ({amount} received)', edit: 'edited “{title}” ({amount} received)', delete: 'deleted “{title}” ({amount} received)' },
  expense: { add: 'added “{title}” ({amount})', edit: 'edited “{title}” ({amount})', delete: 'deleted “{title}” ({amount})' },
};
function describeExpense(x, groupCurrency, verb) {
  const amount = money(x.amount, groupCurrency);
  if (x.kind === 'transfer') return { tpl: DESCRIBE.transfer[verb], vars: { from: memberName(x.payerId), to: memberName(x.shares[0].m), amount } };
  return { tpl: (DESCRIBE[x.kind] || DESCRIBE.expense)[verb], vars: { title: x.title, amount } };
}

module.exports = { toMinor, currency, cleanEmoji, money, buildExpense, expenseRow, balancesFor, describeExpense };
