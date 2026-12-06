# Noor Al Madinah — Backend

Full server backend for the Noor Al Madinah Water Tanker Supply website.
Zero dependencies — only Node.js 18+ is needed. Orders are saved in
`data/orders.json` (a plain file, easy to back up).

## What it does

- Serves the website at `/` (the file in `public/index.html`)
- **POST /api/orders** — the website order form saves every order here
  (name, phone, water type, tanker size, area, when, payment, notes).
  Each order gets a number like `NAM-20261207-1001` and starts as `pending`.
  WhatsApp still opens as before — saving to the backend is extra, not a replacement.
- **GET /api/orders** (admin) — list / search / filter orders
- **PATCH /api/orders/:id** (admin) — change status:
  `pending → confirmed → out_for_delivery → delivered` (or `cancelled`)
- **DELETE /api/orders/:id** (admin)
- **GET /api/stats** (admin) — totals by status and by water type
- **GET /api/health** — server check
- **Admin panel at /admin** — login, stats, search, status changes, delete,
  CSV export. Admin calls need the `X-Admin-Password` header.

## Run it (on your computer / server)

```bash
cd noor-backend
node server.js
# Website: http://localhost:3000/
# Admin:   http://localhost:3000/admin   (default password: noor1234)
```

Change the port and password with environment variables:

```bash
PORT=8080 ADMIN_PASSWORD="apna-strong-password" node server.js
```

Or copy `.env.example` to `.env` and edit it (the server reads
`PORT` and `ADMIN_PASSWORD` from the environment, not from `.env` directly —
set them in your hosting dashboard when you deploy).

## Put it live (free)

1. Push this folder to a GitHub repo.
2. On [Render](https://render.com) → New → Web Service → pick the repo.
   Build command: (leave empty) · Start command: `node server.js`
   Environment: `ADMIN_PASSWORD` = your password. Free plan is enough to start.
   (Railway / Fly.io work the same way.)
3. Render gives you a URL like `https://noor-backend.onrender.com`.
   Point your domain `noor-al-madinah.com` to it (or put the site on
   Netlify and set the backend URL in the form code — see below).
4. Change the default admin password **before** going live.

## How the website talks to the backend

In `public/index.html`, the WhatsApp button (`#wa-btn`) also sends the order
to the backend with `fetch('/api/orders', { method: 'POST', ... })`.
It never blocks WhatsApp: if the backend is down or the file is opened
directly from disk, WhatsApp still opens and the order is just not saved.
If you host the website somewhere else than the backend, change the fetch
URL in that file from `'/api/orders'` to your full backend URL, e.g.
`'https://noor-backend.onrender.com/api/orders'`.

## Data

- Orders live in `data/orders.json`. Back it up by copying that file.
- The file starts with 2 clearly marked SAMPLE orders so the admin panel
  isn't empty — delete them from the admin panel when real orders arrive.
- To reset everything, stop the server, delete `data/orders.json`, start again.

## Security notes

- Change `ADMIN_PASSWORD` before going live. The default `noor1234` is only
  for testing.
- Admin reads/writes need that password. Creating an order from the website
  is public by design (any visitor can order) and is rate-limited
  (20 orders per IP per hour).
- This backend does **not** take online payments. Payment stays as it is on
  the site: cash/card on delivery, or an online payment link sent on WhatsApp
  after the price is confirmed. To take card payments online, connect a
  payment provider (Stripe / Network International / Telr) — ask Muse to add it.
