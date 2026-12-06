// Noor Al Madinah Water Tanker Supply — Backend
// Zero-dependency Node.js server (Node 18+).
// Serves the website, saves orders to data/orders.json, and powers /admin.
//
// Run:   node server.js            (or: npm start)
// Env:   PORT (default 3000), ADMIN_PASSWORD (default "noor1234" — change it!),
//        DATA_FILE (default ./data/orders.json), PUBLIC_DIR (default ./public)
const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = Number(process.env.PORT || 3000);
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'noor1234';
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data', 'orders.json');
const PUBLIC_DIR = process.env.PUBLIC_DIR || path.join(__dirname, 'public');

const STATUSES = ['pending', 'confirmed', 'out_for_delivery', 'delivered', 'cancelled'];
const WATER_TYPES = ['Sweet water', 'Working water', 'Salt water'];
const SIZES = ['1,000 gallons', '1,500 gallons', '2,500 gallons', 'Not sure — advise me'];

// ---------- storage ----------
function seedOrders() {
  const now = new Date();
  const day = now.toISOString().slice(0, 10).replace(/-/g, '');
  return [
    { id: `NAM-${day}-1001`, name: 'Ahmed Raza', phone: '0501234567', waterType: 'Sweet water', size: '1,500 gallons', area: 'Al Barsha, Dubai', when: 'Today', payment: 'Cash on delivery', notes: 'Villa tank, gate code 1234', status: 'confirmed', source: 'website', sample: true, createdAt: new Date(now - 86400000).toISOString(), updatedAt: new Date(now - 86400000).toISOString() },
    { id: `NAM-${day}-1002`, name: 'Emily Thompson', phone: '0507654321', waterType: 'Sweet water', size: '1,000 gallons', area: 'Dubai Marina, Dubai', when: 'As soon as possible', payment: 'Online payment — send me a payment link', notes: 'Pool top-up before the weekend', status: 'pending', source: 'website', sample: true, createdAt: now.toISOString(), updatedAt: now.toISOString() },
  ];
}
function loadOrders() {
  try {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    if (!fs.existsSync(DATA_FILE)) { saveOrders(seedOrders()); return seedOrders(); }
    const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    return Array.isArray(data) ? data : [];
  } catch (e) { console.error('loadOrders failed:', e.message); return []; }
}
function saveOrders(orders) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(orders, null, 2) + '\n', 'utf8');
}
function nextId(orders) {
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const today = orders.filter(o => String(o.id || '').startsWith(`NAM-${day}-`));
  const max = today.reduce((m, o) => Math.max(m, parseInt(String(o.id).split('-').pop(), 10) || 1000), 1000);
  return `NAM-${day}-${max + 1}`;
}

// ---------- helpers ----------
function send(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Password', 'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS' });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let chunks = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > 100 * 1024) { reject(new Error('Body too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch (e) { reject(new Error('Invalid JSON')); } });
    req.on('error', reject);
  });
}
const clean = (v, max = 200) => String(v == null ? '' : v).trim().slice(0, max);
function isAdmin(req) { return req.headers['x-admin-password'] === ADMIN_PASSWORD; }

// simple rate limit: 20 order creations per IP per hour
const rate = new Map();
function rateOk(ip) {
  const now = Date.now(); const list = (rate.get(ip) || []).filter(t => now - t < 3600000);
  if (list.length >= 20) return false;
  list.push(now); rate.set(ip, list); return true;
}

// ---------- static files ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
function serveStatic(req, res, urlPath) {
  let file = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  if (file === 'admin' || file === 'admin/') file = 'admin.html';
  const full = path.normalize(path.join(PUBLIC_DIR, file));
  if (!full.startsWith(PUBLIC_DIR)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(full, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream' });
    res.end(data);
  });
}

// ---------- server ----------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const p = url.pathname;
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Password', 'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS' }); return res.end(); }

  // Health
  if (p === '/api/health' && req.method === 'GET') {
    return send(res, 200, { ok: true, service: 'noor-al-madinah-backend', time: new Date().toISOString(), orders: loadOrders().length });
  }
  // Admin login check
  if (p === '/api/admin/check' && req.method === 'GET') {
    if (!isAdmin(req)) return send(res, 401, { ok: false, error: 'Wrong admin password' });
    return send(res, 200, { ok: true });
  }
  // Stats (admin)
  if (p === '/api/stats' && req.method === 'GET') {
    if (!isAdmin(req)) return send(res, 401, { ok: false, error: 'Admin password required' });
    const orders = loadOrders();
    const byStatus = {}; STATUSES.forEach(s => byStatus[s] = orders.filter(o => o.status === s).length);
    const byWater = {}; WATER_TYPES.forEach(t => byWater[t] = orders.filter(o => o.waterType === t).length);
    return send(res, 200, { ok: true, total: orders.length, byStatus, byWater });
  }
  // List orders (admin)
  if (p === '/api/orders' && req.method === 'GET') {
    if (!isAdmin(req)) return send(res, 401, { ok: false, error: 'Admin password required' });
    let orders = loadOrders().slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const status = url.searchParams.get('status');
    const q = (url.searchParams.get('q') || '').toLowerCase();
    if (status && STATUSES.includes(status)) orders = orders.filter(o => o.status === status);
    if (q) orders = orders.filter(o => [o.id, o.name, o.phone, o.area, o.waterType].join(' ').toLowerCase().includes(q));
    return send(res, 200, { ok: true, count: orders.length, orders });
  }
  // Create order (public — this is what the website form calls)
  if (p === '/api/orders' && req.method === 'POST') {
    const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown';
    if (!rateOk(ip)) return send(res, 429, { ok: false, error: 'Too many orders — please try again later' });
    let body;
    try { body = await readBody(req); } catch (e) { return send(res, 400, { ok: false, error: e.message }); }
    const name = clean(body.name, 100), phone = clean(body.phone, 30), area = clean(body.area, 200);
    const waterType = WATER_TYPES.includes(body.waterType) ? body.waterType : 'Sweet water';
    const size = SIZES.includes(body.size) ? body.size : '1,500 gallons';
    if (!name) return send(res, 400, { ok: false, error: 'Name is required' });
    if (!phone || phone.replace(/\D/g, '').length < 9) return send(res, 400, { ok: false, error: 'A valid mobile number is required' });
    if (!area) return send(res, 400, { ok: false, error: 'Delivery area is required' });
    const orders = loadOrders();
    const now = new Date().toISOString();
    const order = { id: nextId(orders), name, phone, waterType, size, area, when: clean(body.when, 60) || 'As soon as possible', payment: clean(body.payment, 100) || 'Cash on delivery', notes: clean(body.notes, 500), status: 'pending', source: 'website', createdAt: now, updatedAt: now };
    orders.push(order); saveOrders(orders);
    console.log(`[order] ${order.id} ${order.name} — ${order.waterType} ${order.size} — ${order.area}`);
    return send(res, 201, { ok: true, order });
  }
  // Get / update / delete one order
  const one = p.match(/^\/api\/orders\/([A-Za-z0-9-]+)$/);
  if (one) {
    const id = decodeURIComponent(one[1]);
    if (req.method === 'GET') {
      if (!isAdmin(req)) return send(res, 401, { ok: false, error: 'Admin password required' });
      const o = loadOrders().find(x => x.id === id);
      return o ? send(res, 200, { ok: true, order: o }) : send(res, 404, { ok: false, error: 'Order not found' });
    }
    if (req.method === 'PATCH') {
      if (!isAdmin(req)) return send(res, 401, { ok: false, error: 'Admin password required' });
      let body; try { body = await readBody(req); } catch (e) { return send(res, 400, { ok: false, error: e.message }); }
      if (!STATUSES.includes(body.status)) return send(res, 400, { ok: false, error: 'Invalid status. Use: ' + STATUSES.join(', ') });
      const orders = loadOrders(); const o = orders.find(x => x.id === id);
      if (!o) return send(res, 404, { ok: false, error: 'Order not found' });
      o.status = body.status; o.updatedAt = new Date().toISOString(); saveOrders(orders);
      return send(res, 200, { ok: true, order: o });
    }
    if (req.method === 'DELETE') {
      if (!isAdmin(req)) return send(res, 401, { ok: false, error: 'Admin password required' });
      const orders = loadOrders(); const i = orders.findIndex(x => x.id === id);
      if (i === -1) return send(res, 404, { ok: false, error: 'Order not found' });
      orders.splice(i, 1); saveOrders(orders);
      return send(res, 200, { ok: true, deleted: id });
    }
  }
  // Static site + admin page
  if (req.method === 'GET') return serveStatic(req, res, p);
  res.writeHead(405, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
});

server.listen(PORT, () => {
  console.log(`Noor Al Madinah backend running on http://localhost:${PORT}`);
  console.log(`Website: http://localhost:${PORT}/   Admin: http://localhost:${PORT}/admin`);
  console.log(`Orders file: ${DATA_FILE}`);
  if (ADMIN_PASSWORD === 'noor1234') console.log('WARNING: using default admin password "noor1234" — set ADMIN_PASSWORD to change it.');
});
