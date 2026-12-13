'use strict';
// Live updates over Server-Sent Events.
// Group streams (/api/groups/:id/events) carry "change" events for one group.
// User streams (/api/me/events) carry "change" events for all of the user's groups plus "notify" for the bell.

const groupListeners = new Map(); // groupId -> Set<res>
const userListeners = new Map(); // userId -> Set<res>

function add(map, key, res) {
  if (!map.has(key)) map.set(key, new Set());
  map.get(key).add(res);
  return () => {
    const set = map.get(key);
    if (set) { set.delete(res); if (!set.size) map.delete(key); }
  };
}
const subscribe = (groupId, res) => add(groupListeners, groupId, res);
const subscribeUser = (userId, res) => add(userListeners, userId, res);

function send(set, event, payload) {
  if (!set) return;
  const msg = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of set) res.write(msg);
}
function broadcast(groupId, payload) { send(groupListeners.get(groupId), 'change', payload); }
function toUsers(userIds, event, payload) { for (const id of userIds) send(userListeners.get(id), event, payload); }

function startPings() {
  setInterval(() => {
    for (const map of [groupListeners, userListeners]) for (const set of map.values()) for (const res of set) res.write(': ping\n\n');
  }, 25e3).unref();
}

function openStream(req, res, hello) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write(`retry: 5000\nevent: hello\ndata: ${JSON.stringify(hello)}\n\n`);
}

module.exports = { subscribe, subscribeUser, broadcast, toUsers, startPings, openStream };
