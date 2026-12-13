'use strict';
// Groups, members, couples, comments, invites, activity, CSV export and live updates for one group.

const { db, now, uid, tx } = require('../lib/db');
const { HttpError, bad, str, route } = require('../lib/http');
const { rateLimit } = require('../lib/auth');
const { translateActivity } = require('../lib/i18n');
const { currencyDigits } = require('../lib/money');
const { currency, cleanEmoji, balancesFor } = require('../lib/expense');
const { removeGroupReceipts } = require('../lib/receipts');
const live = require('../lib/live');
const G = require('../lib/groups');

route('GET', '/api/groups', ({ user }) => {
  const rows = db.prepare('SELECT g.*, m.id AS me_id, m.archived AS archived FROM groups g JOIN members m ON m.group_id = g.id AND m.user_id = ? ORDER BY g.updated_at DESC').all(user.id);
  return {
    groups: rows.map((g) => {
      const bal = balancesFor(g.id);
      const members = db.prepare('SELECT id, name, color, user_id FROM members WHERE group_id = ? ORDER BY created_at, rowid').all(g.id);
      const total = db.prepare("SELECT COALESCE(SUM(amount),0) AS t, COUNT(*) AS n FROM expenses WHERE group_id = ? AND kind = 'expense'").get(g.id);
      return {
        id: g.id, name: g.name, emoji: g.emoji, currency: g.currency, updatedAt: g.updated_at,
        myBalance: bal[g.me_id] || 0, total: total.t, expenseCount: total.n, archived: !!g.archived,
        members: members.map((m) => ({ id: m.id, name: m.name, color: m.color, claimed: !!m.user_id })),
      };
    }),
  };
});

route('POST', '/api/groups', ({ user, body }) => {
  const name = str(body.name, { max: 60, field: 'Group name' });
  const emoji = cleanEmoji(body.emoji) || '✈️';
  const cur = body.currency ? currency(body.currency) : 'USD';
  const myName = body.myName ? str(body.myName, { max: 40, field: 'Your name' }) : user.name;
  const others = Array.isArray(body.members) ? body.members.map((n) => String(n).trim().replace(/\s+/g, ' ').slice(0, 40)).filter(Boolean) : [];
  const id = uid();
  tx(() => {
    const t = now();
    db.prepare('INSERT INTO groups (id, name, emoji, currency, owner_id, invite_code, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)')
      .run(id, name, emoji, cur, user.id, G.inviteCode(), t, t);
    G.addMember(id, myName, user.id);
    const seen = new Set([myName.toLowerCase()]);
    for (const n of others.slice(0, 50)) {
      if (seen.has(n.toLowerCase())) continue;
      seen.add(n.toLowerCase());
      G.addMember(id, n);
    }
    G.logActivity(id, user, myName, 'create', 'created the group “{name}”', { name }, t);
  });
  return { id };
});

route('GET', '/api/groups/:id', ({ user, params, since }) => G.groupPayload(params.id, user, since));

route('PATCH', '/api/groups/:id', ({ user, params, body, since }) => {
  const { group, me } = G.membership(params.id, user);
  const name = body.name !== undefined ? str(body.name, { max: 60, field: 'Group name' }) : group.name;
  const emoji = cleanEmoji(body.emoji) || group.emoji;
  const cur = body.currency !== undefined ? currency(body.currency) : group.currency;
  if (cur !== group.currency && db.prepare('SELECT COUNT(*) AS n FROM expenses WHERE group_id = ?').get(params.id).n) {
    throw bad("The group currency can't be changed once expenses exist. Use a different currency on individual expenses instead.");
  }
  tx(() => {
    db.prepare('UPDATE groups SET name = ?, emoji = ?, currency = ? WHERE id = ?').run(name, emoji, cur, params.id);
    const parts = [];
    if (name !== group.name) parts.push({ tpl: 'renamed the group to “{name}”', vars: { name } });
    if (emoji !== group.emoji) parts.push({ tpl: 'changed the group icon to {emoji}', vars: { emoji } });
    if (cur !== group.currency) parts.push({ tpl: 'set the currency to {cur}', vars: { cur } });
    if (parts.length) G.touch(params.id, user, me, 'group', '{_parts}', { _parts: parts });
    else G.touch(params.id, user, me, 'group');
  });
  G.afterChange(params.id, user.id);
  return G.groupPayload(params.id, user, since);
});

route('DELETE', '/api/groups/:id', ({ user, params }) => {
  const { group } = G.membership(params.id, user);
  if (group.owner_id !== user.id) throw new HttpError(403, 'Only the group owner can delete this group');
  const users = G.groupUserIds(params.id);
  db.prepare('DELETE FROM groups WHERE id = ?').run(params.id);
  removeGroupReceipts(params.id);
  G.afterChange(params.id, user.id, users);
  return { ok: true };
});

route('POST', '/api/groups/:id/leave', ({ user, params }) => {
  const { group, me } = G.membership(params.id, user);
  let deleted = false;
  tx(() => {
    db.prepare('UPDATE members SET user_id = NULL, joined_at = NULL WHERE id = ?').run(me.id);
    const others = db.prepare('SELECT user_id FROM members WHERE group_id = ? AND user_id IS NOT NULL ORDER BY created_at').all(params.id);
    if (!others.length) {
      db.prepare('DELETE FROM groups WHERE id = ?').run(params.id);
      deleted = true;
      return;
    }
    if (group.owner_id === user.id) db.prepare('UPDATE groups SET owner_id = ? WHERE id = ?').run(others[0].user_id, params.id);
    G.touch(params.id, user, me, 'leave', 'left the group');
  });
  if (deleted) removeGroupReceipts(params.id);
  G.afterChange(params.id, user.id, deleted ? [user.id] : null);
  return { ok: true, deleted };
});

// Archiving is personal: it hides the group from your home screen only.
route('POST', '/api/groups/:id/archive', ({ user, params, body }) => {
  const { me } = G.membership(params.id, user);
  db.prepare('UPDATE members SET archived = ? WHERE id = ?').run(body.archived ? 1 : 0, me.id);
  return { ok: true, archived: !!body.archived };
});

// comments
function commentsFor(groupId, expenseId, user) {
  return db.prepare('SELECT * FROM comments WHERE group_id = ? AND expense_id = ? ORDER BY created_at, rowid').all(groupId, expenseId)
    .map((c) => ({ id: c.id, author: c.author, memberId: c.member_id, body: c.body, at: c.created_at, mine: !!user && c.user_id === user.id }));
}
function expenseIn(groupId, eid) {
  const e = db.prepare('SELECT id, title FROM expenses WHERE id = ? AND group_id = ?').get(eid, groupId);
  if (!e) throw new HttpError(404, 'This entry no longer exists');
  return e;
}
route('GET', '/api/groups/:id/expenses/:eid/comments', ({ user, params }) => {
  G.membership(params.id, user); expenseIn(params.id, params.eid);
  return { comments: commentsFor(params.id, params.eid, user) };
});
route('POST', '/api/groups/:id/expenses/:eid/comments', ({ user, params, body }) => {
  const { me } = G.membership(params.id, user);
  const e = expenseIn(params.id, params.eid);
  rateLimit('comment:' + user.id, 120, 3600e3);
  const text = String(body.body || '').replace(/\r\n?/g, '\n').trim();
  if (!text) throw bad('Write a comment first');
  if (text.length > 1000) throw bad('Comments are limited to 1000 characters');
  tx(() => {
    db.prepare('INSERT INTO comments (id, group_id, expense_id, member_id, user_id, author, body, created_at) VALUES (?,?,?,?,?,?,?,?)')
      .run(uid(), params.id, e.id, me.id, user.id, me.name, text, now());
    G.touch(params.id, user, me, 'comment', 'commented on “{title}”: {text}', { title: e.title, text: text.length > 80 ? text.slice(0, 77) + '…' : text });
    G.bumpExpense(params.id, e.id);
  });
  G.afterChange(params.id, user.id);
  return { comments: commentsFor(params.id, e.id, user) };
});
route('DELETE', '/api/groups/:id/comments/:cid', ({ user, params }) => {
  const { group, me } = G.membership(params.id, user);
  const c = db.prepare('SELECT * FROM comments WHERE id = ? AND group_id = ?').get(params.cid, params.id);
  if (!c) throw new HttpError(404, 'This comment no longer exists');
  if (c.user_id !== user.id && group.owner_id !== user.id) throw new HttpError(403, 'You can only delete your own comments');
  tx(() => {
    db.prepare('DELETE FROM comments WHERE id = ?').run(c.id);
    G.touch(params.id, user, me, 'comment');
    G.bumpExpense(params.id, c.expense_id);
  });
  G.afterChange(params.id, user.id);
  return { comments: commentsFor(params.id, c.expense_id, user) };
});

route('POST', '/api/groups/:id/invite/reset', ({ user, params, since }) => {
  const { group, me } = G.membership(params.id, user);
  if (group.owner_id !== user.id) throw new HttpError(403, 'Only the group owner can reset the invite link');
  tx(() => {
    db.prepare('UPDATE groups SET invite_code = ? WHERE id = ?').run(G.inviteCode(), params.id);
    G.touch(params.id, user, me, 'invite', 'reset the invite link');
  });
  G.afterChange(params.id, user.id);
  return G.groupPayload(params.id, user, since);
});

// members
route('POST', '/api/groups/:id/members', ({ user, params, body, since }) => {
  const { me } = G.membership(params.id, user);
  const name = str(body.name, { max: 40, field: 'Name' });
  tx(() => {
    if (db.prepare('SELECT COUNT(*) AS n FROM members WHERE group_id = ?').get(params.id).n >= 100) throw bad('A group can have at most 100 members');
    G.addMember(params.id, name);
    G.touch(params.id, user, me, 'member', 'added {name}', { name });
  });
  G.afterChange(params.id, user.id);
  return G.groupPayload(params.id, user, since);
});

route('PATCH', '/api/groups/:id/members/:mid', ({ user, params, body, since }) => {
  const { me } = G.membership(params.id, user);
  const m = db.prepare('SELECT * FROM members WHERE id = ? AND group_id = ?').get(params.mid, params.id);
  if (!m) throw new HttpError(404, 'Member not found');
  // Couples: pair two people so balances can be combined. partnerId null unpairs.
  if ('partnerId' in body) {
    const pid = body.partnerId;
    if (pid == null || pid === '') {
      if (m.partner_id) tx(() => {
        const p = db.prepare('SELECT name FROM members WHERE id = ?').get(m.partner_id);
        db.prepare('UPDATE members SET partner_id = NULL WHERE group_id = ? AND (id = ? OR id = ?)').run(params.id, m.id, m.partner_id);
        if (p) G.touch(params.id, user, me, 'member', 'unpaired {a} and {b}', { a: m.name, b: p.name });
        else G.touch(params.id, user, me, 'member', 'unpaired {a} from their partner', { a: m.name });
      });
    } else {
      const p = db.prepare('SELECT * FROM members WHERE id = ? AND group_id = ?').get(pid, params.id);
      if (!p) throw bad('That member is not in this group');
      if (p.id === m.id) throw bad('A member cannot be paired with themselves');
      if (m.partner_id && m.partner_id !== p.id) throw bad('{name} is already in a couple', { name: m.name });
      if (p.partner_id && p.partner_id !== m.id) throw bad('{name} is already in a couple', { name: p.name });
      tx(() => {
        db.prepare('UPDATE members SET partner_id = ? WHERE id = ?').run(p.id, m.id);
        db.prepare('UPDATE members SET partner_id = ? WHERE id = ?').run(m.id, p.id);
        G.touch(params.id, user, me, 'member', 'paired {a} and {b} as a couple', { a: m.name, b: p.name });
      });
    }
    if (body.name === undefined) { G.afterChange(params.id, user.id); return G.groupPayload(params.id, user, since); }
  }
  const name = str(body.name, { max: 40, field: 'Name' });
  if (db.prepare('SELECT 1 FROM members WHERE group_id = ? AND name = ? COLLATE NOCASE AND id != ?').get(params.id, name, m.id)) throw bad('"{name}" is already in this group', { name });
  tx(() => {
    db.prepare('UPDATE members SET name = ? WHERE id = ?').run(name, m.id);
    if (name !== m.name) G.touch(params.id, user, me.id === m.id ? { name } : me, 'member', 'renamed {from} to {to}', { from: m.name, to: name });
  });
  G.afterChange(params.id, user.id);
  return G.groupPayload(params.id, user, since);
});

route('DELETE', '/api/groups/:id/members/:mid', ({ user, params, since }) => {
  const { group, me } = G.membership(params.id, user);
  const m = db.prepare('SELECT * FROM members WHERE id = ? AND group_id = ?').get(params.mid, params.id);
  if (!m) throw new HttpError(404, 'Member not found');
  if (m.id === me.id) throw bad('Use “Leave group” to remove yourself');
  if (m.user_id && group.owner_id !== user.id) throw new HttpError(403, 'Only the group owner can remove a member who has joined');
  const used = db.prepare('SELECT COUNT(*) AS n FROM expenses WHERE group_id = ? AND (payer_id = ? OR shares LIKE ? OR split_input LIKE ?)')
    .get(params.id, m.id, `%"${m.id}"%`, `%"${m.id}"%`).n;
  if (used) throw bad(used === 1 ? '{name} is part of 1 expense. Remove them from it first.' : '{name} is part of {n} expenses. Remove them from those first.', { name: m.name, n: used });
  tx(() => {
    db.prepare('UPDATE members SET partner_id = NULL WHERE partner_id = ?').run(m.id);
    db.prepare('DELETE FROM members WHERE id = ?').run(m.id);
    G.touch(params.id, user, me, 'member', 'removed {name}', { name: m.name });
  });
  G.afterChange(params.id, user.id);
  return G.groupPayload(params.id, user, since);
});

route('GET', '/api/groups/:id/activity', ({ user, params, url, lang }) => {
  G.membership(params.id, user);
  const before = Number(url.searchParams.get('before')) || Number.MAX_SAFE_INTEGER;
  const items = db.prepare('SELECT id, actor, action, summary, tpl, vars, created_at FROM activity WHERE group_id = ? AND id < ? ORDER BY id DESC LIMIT 50').all(params.id, before);
  return { items: items.map((a) => ({ id: a.id, actor: a.actor, action: a.action, summary: translateActivity(lang, a), kind: a.tpl || a.summary, at: a.created_at })) };
});

route('GET', '/api/groups/:id/export.csv', ({ user, params, res }) => {
  const data = G.groupPayload(params.id, user);
  const names = Object.fromEntries(data.members.map((m) => [m.id, m.name]));
  const d = currencyDigits(data.group.currency);
  const money = (c) => (c / 10 ** d).toFixed(d);
  const orig = (c, cur) => (c / 10 ** currencyDigits(cur)).toFixed(currencyDigits(cur));
  const q = (v) => { const s = String(v ?? ''); return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? `"${s.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : s; };
  const header = ['Date', 'Type', 'Title', 'Category', `Amount (${data.group.currency})`, 'Original amount', 'Original currency', 'Tax included', 'Tax region', 'Tip included', 'Paid by', ...data.members.map((m) => `${m.name} share`), 'Notes'];
  const rows = [...data.expenses].reverse().map((e) => {
    const shares = Object.fromEntries(e.shares.map((s) => [s.m, s.c]));
    return [e.date, e.kind, e.title, e.category, money(e.amount), orig(e.origAmount, e.origCurrency), e.origCurrency,
      e.tax ? orig(e.tax.amount, e.origCurrency) : '', e.tax ? e.tax.region : '',
      e.tip ? orig(e.tip.amount, e.origCurrency) : '', names[e.payerId] || '',
      ...data.members.map((m) => (shares[m.id] ? money(shares[m.id]) : '')), e.notes];
  });
  const csv = '﻿' + [header, ...rows].map((r) => r.map(q).join(',')).join('\r\n');
  const fname = data.group.name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'group';
  res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="splitcount-${fname}.csv"`, 'Cache-Control': 'no-store' });
  res.end(csv);
  return undefined;
});

route('GET', '/api/groups/:id/events', ({ user, params, req, res }) => {
  const { group } = G.membership(params.id, user);
  live.openStream(req, res, { groupId: group.id, version: group.version });
  req.on('close', live.subscribe(params.id, res));
  return undefined;
});

// invites
const INVALID_INVITE = 'This invitation link is invalid or has been reset. Please request a new link.';
route('GET', '/api/invite/:code', ({ user, params }) => {
  const g = db.prepare('SELECT * FROM groups WHERE invite_code = ?').get(params.code);
  if (!g) throw new HttpError(404, INVALID_INVITE);
  const count = db.prepare('SELECT COUNT(*) AS n FROM members WHERE group_id = ?').get(g.id).n;
  const base = { group: { name: g.name, emoji: g.emoji, memberCount: count } };
  if (!user) return base;
  const mine = db.prepare('SELECT id FROM members WHERE group_id = ? AND user_id = ?').get(g.id, user.id);
  const members = db.prepare('SELECT id, name, color, user_id FROM members WHERE group_id = ? ORDER BY created_at, rowid').all(g.id);
  return { ...base, groupId: g.id, alreadyMember: !!mine, members: members.map((m) => ({ id: m.id, name: m.name, color: m.color, claimed: !!m.user_id })) };
}, { auth: false });

route('POST', '/api/invite/:code/join', ({ user, params, body }) => {
  const g = db.prepare('SELECT * FROM groups WHERE invite_code = ?').get(params.code);
  if (!g) throw new HttpError(404, INVALID_INVITE);
  if (db.prepare('SELECT 1 FROM members WHERE group_id = ? AND user_id = ?').get(g.id, user.id)) return { id: g.id };
  tx(() => {
    let name;
    if (body.memberId) {
      const m = db.prepare('SELECT * FROM members WHERE id = ? AND group_id = ?').get(String(body.memberId), g.id);
      if (!m) throw bad('That member is no longer in the group');
      if (m.user_id) throw new HttpError(409, '{name} is already linked to another account', { name: m.name });
      db.prepare('UPDATE members SET user_id = ?, joined_at = ? WHERE id = ?').run(user.id, now(), m.id);
      name = m.name;
    } else {
      if (db.prepare('SELECT COUNT(*) AS n FROM members WHERE group_id = ?').get(g.id).n >= 100) throw bad('This group is full');
      name = str(body.name || user.name, { max: 40, field: 'Name' });
      G.addMember(g.id, name, user.id);
    }
    G.touch(g.id, user, { name }, 'join', 'joined the group');
  });
  G.afterChange(g.id, user.id);
  return { id: g.id };
});

route('POST', '/api/import', ({ user, body }) => {
  const list = Array.isArray(body.groups) ? body.groups.slice(0, 50) : [];
  if (!list.length) throw bad('Nothing to import');
  return { ids: tx(() => list.map((g) => G.importLegacy(user, g))) };
});

route('GET', '/api/health', () => ({ ok: true }), { auth: false });
