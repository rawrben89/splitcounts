# SplitCount

Split shared expenses with friends: accounts, invite links, live shared groups.

- **Server:** Node 22 with zero dependencies (`node:http`, `node:sqlite`, scrypt password hashing). Data is stored in `/data/splitcount.db`.
  `server.js` only wires things together; the endpoints are in `routes/` (auth, admin, groups, expenses, notifications) and the shared pieces in `lib/` (database and migrations, money and splits, sessions and rate limits, live updates, receipts, backups, OCR, translations).
- **Client:** `public/`, a vanilla-JS single-page app with no build step, split into ES modules in `public/js/` (`app.js` is the entry). The server serves the modules with a version stamp so a new deploy is never mixed with cached old files. A strict CSP is in place (no inline scripts).
- **`index.html` (repo root):** the GitHub Pages hand-off. It forwards visitors of the old static app to `https://splitcount.rawrben.ca/`. It also passes along any groups saved in their browser, so they can import them after logging in.
- **Admin user management** at `/admin` for the emails listed in `ADMIN_EMAILS` (in `.env`): search, add users with a temporary password, rename, reset passwords, sign out devices, disable or delete accounts.

## Features

- Accounts (email + password). An account is required to join a group.
- Invite links (`/join/<code>`). A new member either picks an existing participant name, so expenses already recorded for them carry over, or joins as a new person. The owner can reset the link.
- Participants can exist without an account and claim their name later.
- Expenses, income and payments. Splits can be equal, exact amounts, percentages or shares, with exact rounding to the cent.
- An expense can use another currency with an exchange rate. The group currency locks once expenses exist.
- Optional Canadian sales tax per expense (QC GST+QST, ON HST, BC/MB/SK GST+PST, Atlantic HST, GST-only regions, or a custom rate). Each part is rounded like on a receipt.
- Optional tip per expense: preset or custom percentage (before or after tax) or a fixed amount, shared in proportion.
- Couples: link two members so their balances are combined and they settle up as one party.
- Receipt photos on expenses. Photos are resized on the device (max 1600 px, JPEG, location data removed), stored in the data volume under `receipts/`, and visible only to group members.
- Receipt scanning: reads the total, date, store and line items from a photo with Tesseract OCR (English + French), running locally in the container. No data leaves the server.
- Split by item: list what was on the bill (from a scan or typed in) and tap who had each item; tax and tip are shared in proportion.
- Comments on expenses, shown in the activity feed.
- Archive groups: hide finished groups from your home screen (personal; others are not affected).
- Works offline: the app and your groups open without a connection. New entries, edits and deletions are saved on the device, marked "Pending", and synced when you reconnect (no duplicates, even on retry). If someone else changed the same entry in the meantime, their version is kept and you are told.
- Fast sync: after the first load the app only downloads what changed since its last copy (`?since=`), for groups and for live updates.
- Notification bell: what other people added or changed in your groups, with a live unread count.
- English and French (Canadian), following the browser or chosen in Account → Language. Server messages and the activity feed are translated too.
- Balances, with simplified debts or pairwise debts. One-tap "Mark as paid" and "Remind".
- Stats (by category, by month, paid vs. share), an activity feed, and undo after a delete.
- Live updates via Server-Sent Events (one stream per user). CSV export.
- Dark mode, installable as a PWA, mobile-first layout.

## Run

```sh
cp .env.example .env
docker compose up -d --build                     # http://127.0.0.1:8097
```

Dev without Docker: `DATA_DIR=./data node server.js`

Tests (no install needed): `node --test 'test/*.test.js'`. They cover the API (accounts, splits, balances, sync, conflicts, notifications, rate limits, French messages), the shared ledger maths against the server, and that every phrase has a French translation.

## Security

- Changes are refused when they come from another site (`Sec-Fetch-Site`, then the `Origin` header as a fallback).
- Rate limits are stored in the database, so they survive restarts: logins, sign-ups and password changes, and receipt scanning (20 an hour per user).

## Translations

The English text is the key. In the browser, wrap text in `tr('…')` (or `th('…')` inside HTML, `trn(n, one, other)` for plurals) and add the French to `public/js/fr.js`. Server messages and activity templates are in `lib/i18n.js`. `test/i18n.test.js` fails when a phrase has no French.

## Publish at splitcount.rawrben.ca (Cloudflare Tunnel)

1. Cloudflare dashboard → Zero Trust → Networks → Tunnels → **Create a tunnel** (cloudflared), named `splitcount`.
2. Copy the token into `.env` as `CLOUDFLARE_TUNNEL_TOKEN=`.
3. Add a public hostname: `splitcount.rawrben.ca` → Service **HTTP** → `app:8097`.
4. Start it: `docker compose -f docker-compose.yml -f docker-compose.tunnel.yml up -d --build`

Session cookies get `Secure` automatically when a request arrives over HTTPS through Cloudflare (`cf-visitor`) or a proxy (`X-Forwarded-Proto`).

## Backup and restore

Backups are automatic: every 24 hours the server writes a consistent copy of the database to `./backups/` on the host
(`BACKUP_PATH`), keeps the newest 30 (`BACKUP_KEEP`), and mirrors receipt photos to `./backups/receipts/`.
Admins can also see, download and trigger backups under **Manage users → Backups**.

The `backups/` folder is on the same machine; copy it elsewhere (another disk, NAS or cloud drive) for protection against disk failure.

```sh
scripts/restore.sh                               # list backups
scripts/restore.sh splitcount-2026-12-11-0300.db # restore one (current data is kept as splitcount.db.before-restore)
```
