'use strict';
// Expenses, income and payments, and their receipt photos.

const fs = require('node:fs');
const { db, now, uid, tx } = require('../lib/db');
const { HttpError, bad, route } = require('../lib/http');
const { rateLimit } = require('../lib/auth');
const { buildExpense, expenseRow, describeExpense, money } = require('../lib/expense');
const { sniffImage, receiptFile, saveReceipt, removeReceipt } = require('../lib/receipts');
const G = require('../lib/groups');

const memberIdsOf = (groupId) => new Set(db.prepare('SELECT id FROM members WHERE group_id = ?').all(groupId).map((m) => m.id));
const findExpense = (groupId, eid) => db.prepare('SELECT * FROM expenses WHERE id = ? AND group_id = ?').get(eid, groupId);
// Offline edits carry the version they were based on; a change made by someone else in between wins.
function checkUnchanged(old, body) {
  if (body.ifUpdatedAt != null && Number(body.ifUpdatedAt) !== old.updated_at) {
    throw new HttpError(409, '{by} changed this entry while you were offline, so your change was not saved', { by: old.updated_by || 'Someone' });
  }
}

route('POST', '/api/groups/:id/expenses', ({ user, params, body, since }) => {
  const { group, me } = G.membership(params.id, user);
  // Offline saves are retried with the same clientKey; a repeat returns the entry already created.
  const clientKey = typeof body.clientKey === 'string' && /^[\w-]{8,64}$/.test(body.clientKey) ? body.clientKey : null;
  if (clientKey) {
    const dup = db.prepare('SELECT id FROM expenses WHERE group_id = ? AND client_key = ?').get(params.id, clientKey);
    if (dup) return { ...G.groupPayload(params.id, user, since), createdId: dup.id, duplicate: true };
  }
  const x = buildExpense(memberIdsOf(params.id), group, body);
  const t = now();
  const newId = uid();
  tx(() => {
    if (db.prepare('SELECT COUNT(*) AS n FROM expenses WHERE group_id = ?').get(params.id).n >= 10000) throw bad('This group has reached the maximum number of entries');
    // Undo of a delete may bring back the photo, if it still exists and no other entry uses it.
    const rk = typeof body.receipt === 'string' && receiptFile(params.id, body.receipt)
      && !db.prepare('SELECT 1 FROM expenses WHERE group_id = ? AND receipt = ?').get(params.id, body.receipt) ? body.receipt : '';
    db.prepare(`INSERT INTO expenses (id, group_id, kind, title, amount, orig_amount, orig_currency, rate, payer_id, date, category, notes, split_mode, split_input, shares, created_by, created_at, updated_by, updated_at, tax_region, tax_rate, subtotal, tip_kind, tip_value, tip_after_tax, tip_amount, receipt, client_key)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      newId, params.id, x.kind, x.title, x.amount, x.origAmount, x.origCurrency, x.rate, x.payerId, x.date, x.category, x.notes,
      x.mode, JSON.stringify(x.stored), JSON.stringify(x.shares), me.name, t, me.name, t, x.taxRegion, x.taxRate, x.subtotal, x.tipKind, x.tipValue, x.tipAfterTax, x.tipAmount, rk, clientKey);
    const d = describeExpense(x, group.currency, 'add');
    G.touch(params.id, user, me, x.kind, d.tpl, d.vars);
    G.bumpExpense(params.id, newId);
    db.prepare('DELETE FROM tombstones WHERE group_id = ? AND expense_id = ?').run(params.id, newId);
  });
  G.afterChange(params.id, user.id);
  return { ...G.groupPayload(params.id, user, since), createdId: newId };
});

route('PUT', '/api/groups/:id/expenses/:eid', ({ user, params, body, since }) => {
  const { group, me } = G.membership(params.id, user);
  const old = findExpense(params.id, params.eid);
  if (!old) throw new HttpError(404, 'This entry was deleted by someone else');
  checkUnchanged(old, body);
  const x = buildExpense(memberIdsOf(params.id), group, body);
  tx(() => {
    db.prepare('UPDATE expenses SET kind=?, title=?, amount=?, orig_amount=?, orig_currency=?, rate=?, payer_id=?, date=?, category=?, notes=?, split_mode=?, split_input=?, shares=?, updated_by=?, updated_at=?, tax_region=?, tax_rate=?, subtotal=?, tip_kind=?, tip_value=?, tip_after_tax=?, tip_amount=? WHERE id = ?').run(
      x.kind, x.title, x.amount, x.origAmount, x.origCurrency, x.rate, x.payerId, x.date, x.category, x.notes,
      x.mode, JSON.stringify(x.stored), JSON.stringify(x.shares), me.name, now(), x.taxRegion, x.taxRate, x.subtotal, x.tipKind, x.tipValue, x.tipAfterTax, x.tipAmount, old.id);
    const d = describeExpense(x, group.currency, 'edit');
    G.touch(params.id, user, me, 'edit', d.tpl, d.vars);
    G.bumpExpense(params.id, old.id);
  });
  G.afterChange(params.id, user.id);
  return G.groupPayload(params.id, user, since);
});

route('DELETE', '/api/groups/:id/expenses/:eid', ({ user, params, body, since }) => {
  const { group, me } = G.membership(params.id, user);
  const old = findExpense(params.id, params.eid);
  if (!old) throw new HttpError(404, 'This entry has already been deleted');
  checkUnchanged(old, body);
  tx(() => {
    db.prepare('DELETE FROM expenses WHERE id = ?').run(old.id);
    const d = describeExpense(expenseRow(old), group.currency, 'delete');
    G.touch(params.id, user, me, 'delete', d.tpl, d.vars);
    G.tombstone(params.id, old.id);
  });
  G.afterChange(params.id, user.id);
  return G.groupPayload(params.id, user, since);
});

// receipts
const receiptVars = (e, group) => ({ title: e.title, amount: money(e.amount, group.currency) });
route('POST', '/api/groups/:id/expenses/:eid/receipt', ({ user, params, body, since }) => {
  const { group, me } = G.membership(params.id, user);
  rateLimit('receipt:' + user.id, 120, 60 * 60e3);
  const e = findExpense(params.id, params.eid);
  if (!e) throw new HttpError(404, 'This entry has been deleted');
  if (!Buffer.isBuffer(body) || !body.length) throw bad('No photo was received');
  const ext = sniffImage(body);
  if (!ext) throw bad('Only JPEG, PNG or WebP photos are supported');
  if (db.prepare("SELECT COUNT(*) AS n FROM expenses WHERE group_id = ? AND receipt != ''").get(params.id).n >= 5000) throw bad('This group has reached the maximum number of receipts');
  const key = uid() + uid();
  saveReceipt(params.id, key, ext, body);
  tx(() => {
    db.prepare('UPDATE expenses SET receipt = ?, updated_by = ?, updated_at = ? WHERE id = ?').run(key, me.name, now(), e.id);
    G.touch(params.id, user, me, 'edit', e.receipt ? 'replaced the receipt on “{title}” ({amount})' : 'attached a receipt to “{title}” ({amount})', receiptVars(e, group));
    G.bumpExpense(params.id, e.id);
  });
  removeReceipt(params.id, e.receipt);
  G.afterChange(params.id, user.id);
  return G.groupPayload(params.id, user, since);
}, { raw: true });

route('DELETE', '/api/groups/:id/expenses/:eid/receipt', ({ user, params, since }) => {
  const { group, me } = G.membership(params.id, user);
  const e = findExpense(params.id, params.eid);
  if (!e) throw new HttpError(404, 'This entry has been deleted');
  if (e.receipt) {
    tx(() => {
      db.prepare("UPDATE expenses SET receipt = '', updated_by = ?, updated_at = ? WHERE id = ?").run(me.name, now(), e.id);
      G.touch(params.id, user, me, 'edit', 'removed the receipt from “{title}” ({amount})', receiptVars(e, group));
      G.bumpExpense(params.id, e.id);
    });
    removeReceipt(params.id, e.receipt);
    G.afterChange(params.id, user.id);
  }
  return G.groupPayload(params.id, user, since);
});

route('GET', '/api/groups/:id/receipts/:key', ({ user, params, res }) => {
  G.membership(params.id, user);
  const r = receiptFile(params.id, params.key);
  if (!r) throw new HttpError(404, 'Receipt not found');
  res.writeHead(200, {
    'Content-Type': r.type, 'Content-Length': fs.statSync(r.file).size,
    'Cache-Control': 'private, max-age=31536000, immutable', 'Content-Disposition': 'inline',
  });
  fs.createReadStream(r.file).pipe(res);
  return undefined;
});
