'use strict';
// The notification bell: recent activity by other people in your groups, and a live stream for the user.

const { db, now } = require('../lib/db');
const { route } = require('../lib/http');
const { translateActivity } = require('../lib/i18n');
const live = require('../lib/live');

const WINDOW = 60 * 864e5; // only the last 60 days
const FROM = `FROM activity a
  JOIN members m ON m.group_id = a.group_id AND m.user_id = ?
  JOIN groups g ON g.id = a.group_id
  WHERE (a.user_id IS NULL OR a.user_id != ?) AND a.created_at >= COALESCE(m.joined_at, 0) AND a.created_at > ?`;

function seenAt(user) {
  const r = db.prepare('SELECT notif_seen_at FROM users WHERE id = ?').get(user.id);
  if (r && r.notif_seen_at != null) return r.notif_seen_at;
  // First visit after this feature arrived: start with nothing unread.
  const t = now();
  db.prepare('UPDATE users SET notif_seen_at = ? WHERE id = ?').run(t, user.id);
  return t;
}

route('GET', '/api/notifications', ({ user, lang }) => {
  const seen = seenAt(user);
  const since = now() - WINDOW;
  const rows = db.prepare(`SELECT a.id, a.group_id, a.actor, a.action, a.summary, a.tpl, a.vars, a.created_at, g.name AS group_name, g.emoji ${FROM} ORDER BY a.created_at DESC, a.id DESC LIMIT 40`)
    .all(user.id, user.id, since);
  const unread = db.prepare(`SELECT COUNT(*) AS n ${FROM} AND a.created_at > ?`).get(user.id, user.id, since, seen).n;
  return {
    unread: Math.min(unread, 99),
    items: rows.map((a) => ({
      id: a.id, groupId: a.group_id, groupName: a.group_name, emoji: a.emoji,
      actor: a.actor, action: a.action, text: translateActivity(lang, a), at: a.created_at, unread: a.created_at > seen,
    })),
  };
});

route('POST', '/api/notifications/seen', ({ user }) => {
  db.prepare('UPDATE users SET notif_seen_at = ? WHERE id = ?').run(now(), user.id);
  return { ok: true, unread: 0 };
});

route('GET', '/api/me/events', ({ user, req, res }) => {
  live.openStream(req, res, { user: user.id });
  req.on('close', live.subscribeUser(user.id, res));
  return undefined;
});
