'use strict';
// Integration tests: the real server and database, on a temporary data directory.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stopServer, Client, newUser } = require('./helpers');

before(startServer);
after(stopServer);

const today = new Date().toISOString().slice(0, 10);
async function groupWith(c, names = ['Bob', 'Cleo']) {
  const { id } = await c.ok('POST', '/api/groups', { name: 'Trip', currency: 'CAD', myName: 'Ann', members: names });
  const d = await c.ok('GET', `/api/groups/${id}`);
  const by = Object.fromEntries(d.members.map((m) => [m.name, m.id]));
  return { id, d, by };
}
const expense = (by, extra = {}) => ({ title: 'Dinner', amount: '30.00', payerId: by.Ann, date: today, splitMode: 'equal', splits: [{ memberId: by.Ann }, { memberId: by.Bob }, { memberId: by.Cleo }], ...extra });

test('sign up, log in, log out', async () => {
  const c = await newUser('Ann');
  assert.equal((await c.ok('GET', '/api/me')).user.name, 'Ann');
  await c.ok('POST', '/api/auth/logout', {});
  assert.equal((await c.ok('GET', '/api/me')).user, null);
  const bad = await c.call('POST', '/api/auth/login', { email: c.email, password: 'wrong-password' });
  assert.equal(bad.status, 401);
  await c.ok('POST', '/api/auth/login', { email: c.email, password: 'password123' });
  assert.equal((await c.ok('GET', '/api/me')).user.name, 'Ann');
});

test('cross-site and header-less writes are refused', async () => {
  const c = await newUser();
  assert.equal((await c.call('POST', '/api/groups', { name: 'x' }, { 'X-SplitCount': '' })).status, 403);
  assert.equal((await c.call('POST', '/api/groups', { name: 'x' }, { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  assert.equal((await c.call('POST', '/api/groups', { name: 'x' }, { 'Sec-Fetch-Site': 'same-site' })).status, 403);
  // Older browsers without Sec-Fetch-Site: the Origin must match the host.
  const host = new URL((await startServer())).host;
  assert.equal((await c.call('POST', '/api/groups', { name: 'x' }, { 'Sec-Fetch-Site': '', Origin: 'https://evil.example' })).status, 403);
  assert.equal((await c.call('POST', '/api/groups', { name: 'ok' }, { 'Sec-Fetch-Site': '', Origin: `http://${host}` })).status, 200);
});

test('expenses split exactly and balances add up to zero', async () => {
  const c = await newUser('Ann');
  const { id, by } = await groupWith(c);
  let d = await c.ok('POST', `/api/groups/${id}/expenses`, expense(by, { amount: '10.00' }));
  const e = d.expenses[0];
  assert.deepEqual(e.shares.map((s) => s.c).sort(), [333, 333, 334]);
  assert.equal(e.shares.reduce((a, s) => a + s.c, 0), 1000);
  // With Québec tax: 10.00 + 0.50 GST + 1.00 QST (0.9975 rounds to 1.00) = 11.50
  d = await c.ok('POST', `/api/groups/${id}/expenses`, expense(by, { amount: '10.00', tax: { region: 'QC' } }));
  assert.equal(d.expenses.find((x) => x.tax).amount, 1150);
  const groups = await c.ok('GET', '/api/groups');
  assert.equal(groups.groups.find((g) => g.id === id).myBalance, 1000 - 334 + 1150 - 384);
});

test('validation messages are translated', async () => {
  const c = await newUser('Ann', 'fr');
  const { id, by } = await groupWith(c);
  const r = await c.call('POST', `/api/groups/${id}/expenses`, expense(by, { splitMode: 'percent', splits: [{ memberId: by.Ann, value: 50 }, { memberId: by.Bob, value: 40 }] }));
  assert.equal(r.status, 400);
  assert.equal(r.data.error, 'Les pourcentages totalisent 90 %, pas 100 %');
  const r2 = await c.call('POST', `/api/groups/${id}/expenses`, expense(by, { title: '' }));
  assert.equal(r2.data.error, 'Titre : champ obligatoire');
  const en = await c.call('POST', `/api/groups/${id}/expenses`, expense(by, { title: '' }), { 'X-Lang': 'en' });
  assert.equal(en.data.error, 'Title is required');
});

test('activity is translated when read', async () => {
  const c = await newUser('Ann');
  const { id, by } = await groupWith(c);
  await c.ok('POST', `/api/groups/${id}/expenses`, expense(by, { amount: '12.5' }));
  const en = await c.ok('GET', `/api/groups/${id}/activity`);
  assert.equal(en.items[0].summary, 'added “Dinner” (CA$12.50)');
  c.lang = 'fr';
  const fr = await c.ok('GET', `/api/groups/${id}/activity`);
  assert.match(fr.items[0].summary, /^a ajouté « Dinner » \(12,50\s\$\)$/);
  assert.match(fr.items.at(-1).summary, /^a créé le groupe « Trip »$/);
});

test('delta sync returns only changes and deletions', async () => {
  const c = await newUser('Ann');
  const { id, by, d: start } = await groupWith(c);
  const v0 = start.group.version;
  const a = (await c.ok('POST', `/api/groups/${id}/expenses`, expense(by, { title: 'A' }))).createdId;
  const b = (await c.ok('POST', `/api/groups/${id}/expenses`, expense(by, { title: 'B' }))).createdId;
  const full = await c.ok('GET', `/api/groups/${id}`);
  assert.equal(full.delta, undefined);
  assert.equal(full.expenses.length, 2);
  const v1 = full.group.version;
  let d = await c.ok('GET', `/api/groups/${id}?since=${v1}`);
  assert.equal(d.delta, v1);
  assert.deepEqual(d.expenses, []);
  assert.deepEqual(d.deleted, []);
  await c.ok('DELETE', `/api/groups/${id}/expenses/${a}`, {});
  await c.ok('POST', `/api/groups/${id}/expenses/${b}/comments`, { body: 'nice' });
  d = await c.ok('GET', `/api/groups/${id}?since=${v1}`);
  assert.deepEqual(d.deleted, [a]);
  assert.deepEqual(d.expenses.map((e) => e.id), [b]);
  assert.equal(d.expenses[0].comments, 1);
  // From the very start: both entries were created after v0, A is gone.
  d = await c.ok('GET', `/api/groups/${id}?since=${v0}`);
  assert.deepEqual(d.expenses.map((e) => e.id), [b]);
  assert.deepEqual(d.deleted, [a]);
  // Mutations accept since too.
  const after = await c.ok('PUT', `/api/groups/${id}/expenses/${b}?since=${d.group.version}`, expense(by, { title: 'B2' }));
  assert.equal(after.delta, d.group.version);
  assert.deepEqual(after.expenses.map((e) => e.title), ['B2']);
});

test('offline edits based on an old version are refused', async () => {
  const c = await newUser('Ann');
  const { id, by } = await groupWith(c);
  const d = await c.ok('POST', `/api/groups/${id}/expenses`, expense(by));
  const e = d.expenses[0];
  await c.ok('PUT', `/api/groups/${id}/expenses/${e.id}`, { ...expense(by, { title: 'First' }), ifUpdatedAt: e.updatedAt });
  const stale = await c.call('PUT', `/api/groups/${id}/expenses/${e.id}`, { ...expense(by, { title: 'Second' }), ifUpdatedAt: e.updatedAt });
  assert.equal(stale.status, 409);
  const del = await c.call('DELETE', `/api/groups/${id}/expenses/${e.id}`, { ifUpdatedAt: e.updatedAt });
  assert.equal(del.status, 409);
  // clientKey makes a retried create idempotent
  const body = { ...expense(by, { title: 'Once' }), clientKey: 'abcdefgh1234' };
  const one = await c.ok('POST', `/api/groups/${id}/expenses`, body);
  const two = await c.ok('POST', `/api/groups/${id}/expenses`, body);
  assert.equal(two.duplicate, true);
  assert.equal(two.createdId, one.createdId);
});

test('notifications show what other members did', async () => {
  const ann = await newUser('Ann');
  const bob = await newUser('Bob');
  const { id, by } = await groupWith(ann);
  const { d } = { d: await ann.ok('GET', `/api/groups/${id}`) };
  const invite = d.group.inviteCode;
  // Bob opens the bell before joining: nothing yet.
  assert.equal((await bob.ok('GET', '/api/notifications')).unread, 0);
  await bob.ok('POST', `/api/invite/${invite}/join`, { memberId: by.Bob });
  await ann.ok('GET', '/api/notifications'); // Ann's first visit starts her at zero
  await new Promise((r) => setTimeout(r, 5));
  await ann.ok('POST', `/api/groups/${id}/expenses`, expense(by, { title: 'Taxi' }));
  const nb = await bob.ok('GET', '/api/notifications');
  assert.equal(nb.unread, 1);
  assert.equal(nb.items[0].actor, 'Ann');
  assert.equal(nb.items[0].groupId, id);
  assert.match(nb.items[0].text, /Taxi/);
  // Bob's own join does not notify Bob; Ann sees it.
  assert.ok(!nb.items.some((i) => i.action === 'join'));
  const na = await ann.ok('GET', '/api/notifications');
  assert.ok(na.items.some((i) => i.action === 'join' && i.actor === 'Bob'));
  await bob.ok('POST', '/api/notifications/seen', {});
  assert.equal((await bob.ok('GET', '/api/notifications')).unread, 0);
});

test('rate limits are stored and enforced', async () => {
  const c = new Client();
  let last;
  for (let i = 0; i < 11; i++) last = await c.call('POST', '/api/auth/login', { email: 'nobody@example.test', password: 'x' });
  assert.equal(last.status, 429);
});

test('members, couples and permissions', async () => {
  const ann = await newUser('Ann');
  const { id, by } = await groupWith(ann);
  let d = await ann.ok('PATCH', `/api/groups/${id}/members/${by.Bob}`, { partnerId: by.Cleo });
  assert.equal(d.members.find((m) => m.id === by.Bob).partnerId, by.Cleo);
  const again = await ann.call('PATCH', `/api/groups/${id}/members/${by.Ann}`, { partnerId: by.Bob });
  assert.equal(again.status, 400);
  assert.equal(again.data.error, 'Bob is already in a couple');
  await ann.ok('POST', `/api/groups/${id}/expenses`, expense(by));
  const del = await ann.call('DELETE', `/api/groups/${id}/members/${by.Cleo}`, {});
  assert.equal(del.data.error, 'Cleo is part of 1 expense. Remove them from it first.');
  const stranger = await newUser('Eve');
  assert.equal((await stranger.call('GET', `/api/groups/${id}`)).status, 403);
  d = await ann.ok('POST', `/api/groups/${id}/members`, { name: 'Dan' });
  assert.ok(d.members.some((m) => m.name === 'Dan'));
});

test('the app shell preloads versioned modules', async () => {
  const base = await startServer();
  const html = await (await fetch(base + '/')).text();
  const m = html.match(/<script type="module" src="\/app\.js\?v=([a-f0-9]+)"><\/script>/);
  assert.ok(m, 'module entry with version');
  const js = await fetch(`${base}/app.js?v=${m[1]}`);
  assert.equal(js.status, 200);
  assert.match(js.headers.get('cache-control'), /immutable/);
  const csp = js.headers.get('content-security-policy');
  assert.match(csp, /script-src 'self'/);
});
