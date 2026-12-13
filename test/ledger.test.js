'use strict';
// Unit tests for the money math: server allocation, and the app's copy of the expense calculation
// (public/js/ledger.js), which must give exactly the same amounts as the server.

const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');

process.env.DATA_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), 'splitcount-unit-'));
const { allocate } = require('../lib/money');
const { buildExpense } = require('../lib/expense');

let L;
before(async () => { L = await import('../public/js/ledger.js'); });

test('allocate splits exactly, remainders to the largest fractions', () => {
  assert.deepEqual(allocate(1000, [1, 1, 1]), [334, 333, 333]);
  assert.deepEqual(allocate(-1000, [1, 1, 1]), [-334, -333, -333]);
  assert.deepEqual(allocate(100, [1, 2]), [33, 67]);
  assert.equal(allocate(5, [0, 0]), null);
  for (let i = 0; i < 200; i++) {
    const total = Math.floor(Math.random() * 1e6);
    const w = Array.from({ length: 1 + (i % 7) }, () => Math.floor(Math.random() * 100));
    const out = allocate(total, w);
    if (out) assert.equal(out.reduce((a, b) => a + b, 0), total);
  }
});

const group = { currency: 'CAD' };
const ids = new Set(['a', 'b', 'c']);
const base = { title: 'Dinner', amount: '47.33', payerId: 'a', date: '2026-12-01', category: 'food' };
const CASES = [
  { ...base, splitMode: 'equal', splits: [{ memberId: 'a' }, { memberId: 'b' }, { memberId: 'c' }] },
  { ...base, splitMode: 'shares', splits: [{ memberId: 'a', value: 2 }, { memberId: 'b', value: 1 }, { memberId: 'c', value: 0.5 }] },
  { ...base, splitMode: 'percent', splits: [{ memberId: 'a', value: 33.333 }, { memberId: 'b', value: 33.333 }, { memberId: 'c', value: 33.334 }] },
  { ...base, splitMode: 'amount', splits: [{ memberId: 'a', value: '20.00' }, { memberId: 'b', value: '27.33' }] },
  { ...base, tax: { region: 'QC' }, splitMode: 'equal', splits: [{ memberId: 'a' }, { memberId: 'b' }] },
  { ...base, tax: { region: 'custom', rate: 8.25 }, splitMode: 'equal', splits: [{ memberId: 'b' }, { memberId: 'c' }] },
  { ...base, tax: { region: 'ON' }, tip: { kind: 'pct', value: 18, afterTax: true }, splitMode: 'amount', splits: [{ memberId: 'a', value: '40' }, { memberId: 'c', value: '7.33' }] },
  { ...base, tip: { kind: 'pct', value: 15 }, splitMode: 'equal', splits: [{ memberId: 'a' }, { memberId: 'b' }, { memberId: 'c' }] },
  { ...base, tip: { kind: 'fixed', value: '5.50' }, tax: { region: 'BC' }, splitMode: 'shares', splits: [{ memberId: 'a', value: 1 }, { memberId: 'b', value: 3 }] },
  { ...base, currency: 'USD', rate: 1.3712, splitMode: 'equal', splits: [{ memberId: 'a' }, { memberId: 'c' }] },
  { ...base, currency: 'JPY', amount: '12345', rate: 0.0091, tax: { region: 'AB' }, splitMode: 'equal', splits: [{ memberId: 'a' }, { memberId: 'b' }, { memberId: 'c' }] },
  { kind: 'transfer', title: '', amount: '25', payerId: 'b', date: '2026-12-02', splits: [{ memberId: 'a' }] },
  { kind: 'income', title: 'Refund', amount: '9.99', payerId: 'c', date: '2026-12-03', splitMode: 'equal', splits: [{ memberId: 'a' }, { memberId: 'b' }, { memberId: 'c' }] },
];

test('the app computes every kind of entry exactly like the server', () => {
  for (const body of CASES) {
    const s = buildExpense(ids, group, body);
    const c = L.buildLocalExpense(ids, group, body);
    const label = JSON.stringify(body).slice(0, 80);
    assert.ok(c, `local build failed for ${label}`);
    assert.equal(c.amount, s.amount, label);
    assert.equal(c.origAmount, s.origAmount, label);
    assert.equal(c.title, s.title, label);
    assert.equal(c.subtotal, s.subtotal, label);
    assert.deepEqual(c.shares, s.shares, label);
    assert.deepEqual(c.splitInput, s.stored, label);
    if (s.tipKind) assert.equal(c.tip.amount, s.tipAmount, label);
    assert.equal(c.shares.reduce((a, x) => a + x.c, 0), c.amount, label);
  }
});

test('balances sum to zero and simplified debts settle them', () => {
  const members = [...ids].map((id) => ({ id }));
  const expenses = CASES.map((b) => L.buildLocalExpense(ids, group, b));
  const bal = L.computeBalances({ members, expenses });
  assert.equal(Object.values(bal).reduce((a, b) => a + b, 0), 0);
  const after = { ...bal };
  for (const t of L.simplifyDebts(bal)) { after[t.from] += t.amount; after[t.to] -= t.amount; }
  assert.ok(Object.values(after).every((v) => v === 0));
  const pw = { ...bal };
  for (const t of L.pairwiseDebts({ members, expenses })) { pw[t.from] += t.amount; pw[t.to] -= t.amount; }
  assert.ok(Object.values(pw).every((v) => v === 0));
});

const srv = (version, expenses) => ({ group: { id: 'g', version, currency: 'CAD' }, meId: 'a', members: [...ids].map((id) => ({ id, name: id })), expenses });
const ex = (id, date, createdAt, title = id) => ({ id, date, createdAt, title, kind: 'expense', amount: 100, payerId: 'a', shares: [{ m: 'a', c: 100 }] });

test('a delta reply merges into the full copy', () => {
  const full = srv(5, [ex('x', '2026-12-02', 2), ex('y', '2026-12-01', 1)]);
  const d = { ...srv(7, [ex('z', '2026-12-03', 3), ex('y', '2026-12-01', 1, 'Y2')]), delta: 5, deleted: ['x'] };
  const m = L.mergeDelta(full, d);
  assert.deepEqual(m.expenses.map((e) => e.id), ['z', 'y']);
  assert.equal(m.expenses[1].title, 'Y2');
  assert.equal(m.group.version, 7);
  assert.equal(m.delta, undefined);
  assert.equal(L.mergeDelta(srv(4, []), d), null, 'copy older than the delta');
  assert.equal(L.mergeDelta(null, d), null);
});

test('queued offline changes are shown on top of the server data', () => {
  const s = srv(3, [ex('x', '2026-12-02', 2), ex('y', '2026-12-01', 1)]);
  const body = { title: 'Taxi', amount: '12', payerId: 'b', date: '2026-12-05', splitMode: 'equal', splits: [{ memberId: 'a' }, { memberId: 'b' }] };
  const v = L.overlay(s, [
    { op: 'create', key: 'k1', body, at: 10 },
    { op: 'update', eid: 'y', body: { ...body, title: 'Y edited', date: '2026-12-01' }, at: 11 },
    { op: 'delete', eid: 'x', at: 12 },
  ], 'Ann');
  assert.deepEqual(v.expenses.map((e) => [e.id, e.pending || '']), [['local-k1', 'create'], ['y', 'update']]);
  assert.equal(v.expenses[1].title, 'Y edited');
  assert.equal(v.expenses[1].createdAt, 1, 'keeps the original creation time');
  assert.equal(s.expenses.length, 2, 'server copy untouched');
  assert.equal(L.overlay(s, []), s);
});
