// Business Runner — public launch version (v1)
// Standalone Node.js + Express + SQLite app. No paid APIs required by default.
// Run: npm install && npm start  (then open http://localhost:3000)
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

const PORT = process.env.PORT || 3000;
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'business-runner.db');
const SESSION_SECRET = process.env.SESSION_SECRET || 'change-me-in-production';
const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', maxAge: 7 * 24 * 60 * 60 * 1000 },
}));

// ---------- DB ----------
const db = new DatabaseSync(DB_PATH);
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS businesses (
  id INTEGER PRIMARY KEY AUTOINCREMENT, owner_id INTEGER NOT NULL,
  name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE, type TEXT NOT NULL DEFAULT 'cafe',
  whatsapp TEXT, hours TEXT, location TEXT, currency TEXT NOT NULL DEFAULT 'P',
  description TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id INTEGER NOT NULL,
  name TEXT NOT NULL, price REAL NOT NULL, category TEXT DEFAULT '', description TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id INTEGER NOT NULL,
  customer_name TEXT NOT NULL, customer_phone TEXT NOT NULL,
  items_json TEXT NOT NULL, total REAL NOT NULL, status TEXT NOT NULL DEFAULT 'new',
  created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id INTEGER NOT NULL,
  customer_name TEXT NOT NULL, customer_phone TEXT NOT NULL,
  date TEXT NOT NULL, time TEXT NOT NULL, party_size INTEGER NOT NULL DEFAULT 2,
  notes TEXT DEFAULT '', status TEXT NOT NULL DEFAULT 'new', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS business_settings (
  business_id INTEGER PRIMARY KEY,
  paypal_enabled INTEGER NOT NULL DEFAULT 0,
  paypal_links_json TEXT NOT NULL DEFAULT '{}',
  whatsapp_display_number TEXT DEFAULT '',
  whatsapp_phone_number_id TEXT DEFAULT '',
  whatsapp_token TEXT DEFAULT '',
  whatsapp_utility_template TEXT DEFAULT 'order_update',
  whatsapp_marketing_template TEXT DEFAULT 'promo_offer');
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id INTEGER NOT NULL,
  tier TEXT NOT NULL, method TEXT NOT NULL, amount REAL NOT NULL,
  paid_until TEXT, recorded_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS whatsapp_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id INTEGER NOT NULL,
  to_phone TEXT NOT NULL, kind TEXT NOT NULL, body TEXT NOT NULL,
  status TEXT NOT NULL, meta_message_id TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id INTEGER NOT NULL,
  name TEXT, phone TEXT NOT NULL, marketing_consent INTEGER NOT NULL DEFAULT 0,
  reminder_consent INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL,
  UNIQUE(business_id, phone));
`);
const now = () => new Date().toISOString();
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'business';

// ---------- Seed data (demo only, clearly marked) ----------
function seed() {
  const count = db.prepare('SELECT COUNT(*) c FROM businesses').get().c;
  if (count > 0) return;
  const hash = bcrypt.hashSync('demo1234', 10);
  const owner = db.prepare('INSERT INTO users (name,email,password_hash,created_at) VALUES (?,?,?,?)')
    .run('Demo Owner', 'demo@vanguardcoherent.com', hash, now());
  const ownerId = Number(owner.lastInsertRowid);
  const mkBiz = (name, slug, type, whatsapp, hours, location, desc) => {
    const r = db.prepare(`INSERT INTO businesses (owner_id,name,slug,type,whatsapp,hours,location,currency,description,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?)`).run(ownerId, name, slug, type, whatsapp, hours, location, 'P', desc, now());
    db.prepare('INSERT INTO business_settings (business_id) VALUES (?)').run(Number(r.lastInsertRowid));
    return Number(r.lastInsertRowid);
  };
  const dg = mkBiz('The Daily Grind Cafe + Kitchen', 'daily-grind', 'cafe', '26774550802',
    'Mon-Fri 7am-4pm, Sat 8:30am-1pm', 'Plot 133 Independence Ave, Gaborone',
    'Cafe and kitchen in Gaborone — coffee, brunch and lunch.');
  const addItem = (b, name, price, cat = '') =>
    db.prepare('INSERT INTO items (business_id,name,price,category) VALUES (?,?,?,?)').run(b, name, price, cat);
  [['Single Cappuccino', 32, 'Coffee'], ['Large Latte', 40, 'Coffee'],
   ['Rich Hot Chocolate', 38, 'Drinks'], ['Spiced Ginger and Honey Tea', 30, 'Drinks'],
   ['Handcrafted Fruit Smoothies', 48, 'Drinks'],
   ['Pancakes with Berry Compote', 70, 'Brunch'], ['Smoked Salmon Benedict', 115, 'Brunch'],
   ['Fried Chicken Waffle with Maple Syrup', 105, 'Brunch'],
   ['Korean Fried Tofu Bun', 85, 'Lunch'], ['Mac and Cheese with Mushrooms and Bacon', 95, 'Lunch'],
   ['Herb Grilled Chicken Breast', 110, 'Lunch'], ['Passion Fruit Cheesecake', 55, 'Dessert']]
    .forEach(([n, p, c]) => addItem(dg, n, p, c));
  const gs = mkBiz('Glow Studio', 'glow-studio', 'salon', '26772345678',
    'Tue-Sun 9am-7pm', 'Broadhurst, Gaborone', 'Hair and beauty studio.');
  [['Braids', 250, 'Hair'], ['Wig Install', 180, 'Hair'], ['Manicure', 120, 'Nails'], ['Pedicure', 140, 'Nails']]
    .forEach(([n, p, c]) => addItem(gs, n, p, c));
  // Seeded test order (P134) + test booking, matching the Muse app test data
  db.prepare(`INSERT INTO orders (business_id,customer_name,customer_phone,items_json,total,status,created_at)
    VALUES (?,?,?,?,?,?,?)`).run(dg, 'Test Customer', '+26770000000',
    JSON.stringify([{ name: 'Single Cappuccino', qty: 2, price: 32 }, { name: 'Pancakes with Berry Compote', qty: 1, price: 70 }]),
    134, 'new', now());
  db.prepare(`INSERT INTO bookings (business_id,customer_name,customer_phone,date,time,party_size,notes,status,created_at)
    VALUES (?,?,?,?,?,?,?,?,?)`).run(dg, 'Test Customer', '+26770000000', '2026-12-12', '10:30', 2, 'Brunch table', 'new', now());
  db.prepare(`INSERT INTO customers (business_id,name,phone,marketing_consent,reminder_consent,created_at)
    VALUES (?,?,?,?,?,?)`).run(dg, 'Test Customer', '+26770000000', 0, 0, now());
  console.log('Seeded demo businesses: daily-grind, glow-studio (demo owner demo@vanguardcoherent.com / demo1234)');
}
seed();

// ---------- Helpers ----------
const requireAuth = (req, res, next) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Please log in first.' });
  next();
};
function getBusinessOwned(req, id) {
  const b = db.prepare('SELECT * FROM businesses WHERE id=?').get(id);
  if (!b) return null;
  if (b.owner_id !== req.session.userId) return 'forbidden';
  return b;
}
function settingsFor(businessId) {
  let s = db.prepare('SELECT * FROM business_settings WHERE business_id=?').get(businessId);
  if (!s) { db.prepare('INSERT INTO business_settings (business_id) VALUES (?)').run(businessId); s = db.prepare('SELECT * FROM business_settings WHERE business_id=?').get(businessId); }
  return s;
}
function publicSettings(s) {
  return {
    paypal_enabled: !!s.paypal_enabled,
    paypal_links: JSON.parse(s.paypal_links_json || '{}'),
    whatsapp_connected: !!(s.whatsapp_phone_number_id && s.whatsapp_token),
    whatsapp_display_number: s.whatsapp_display_number || '',
  };
}
function upsertCustomer(businessId, name, phone) {
  db.prepare(`INSERT INTO customers (business_id,name,phone,created_at) VALUES (?,?,?,?)
    ON CONFLICT(business_id, phone) DO UPDATE SET name=excluded.name`).run(businessId, name, phone, now());
}

// WhatsApp Cloud API — only called when a token + Phone Number ID are configured.
// Returns {ok, status, meta_message_id?, error?}. Never throws into the order flow.
async function sendWhatsApp(businessId, toPhone, kind, body, useTemplate = null) {
  const s = settingsFor(businessId);
  const log = (status, mid) => db.prepare(
    'INSERT INTO whatsapp_log (business_id,to_phone,kind,body,status,meta_message_id,created_at) VALUES (?,?,?,?,?,?,?)')
    .run(businessId, toPhone, kind, body, status, mid || '', now());
  if (!s.whatsapp_phone_number_id || !s.whatsapp_token) {
    log('not_connected', '');
    return { ok: false, status: 'not_connected', error: 'WhatsApp not connected for this business.' };
  }
  try {
    const payload = useTemplate
      ? { messaging_product: 'whatsapp', to: toPhone, type: 'template', template: { name: useTemplate, language: { code: 'en_US' } } }
      : { messaging_product: 'whatsapp', to: toPhone, type: 'text', text: { preview_url: false, body } };
    const r = await fetch(`https://graph.facebook.com/v21.0/${s.whatsapp_phone_number_id}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${s.whatsapp_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await r.json().catch(() => ({}));
    if (r.ok && data.messages && data.messages[0]) {
      log('accepted_by_meta', data.messages[0].id);
      return { ok: true, status: 'accepted_by_meta', meta_message_id: data.messages[0].id };
    }
    log('failed', '');
    return { ok: false, status: 'failed', error: (data.error && data.error.message) || `Meta returned HTTP ${r.status}` };
  } catch (e) {
    log('failed', '');
    return { ok: false, status: 'failed', error: String(e.message || e) };
  }
}

// Free built-in AI: answers ONLY from this business's real menu/hours/prices.
// Labelled honestly; no paid API, no key.
function freeAiReply(business, items, question) {
  const q = (question || '').toLowerCase();
  const money = (p) => `${business.currency}${p}`;
  const menuLine = items.map(i => `${i.name} ${money(i.price)}`).join(', ');
  if (/\b(open|hour|close|when)/.test(q)) return `We're open ${business.hours}.`;
  if (/price|cost|how much/.test(q)) {
    const hit = items.find(i => q.includes(i.name.toLowerCase().split(' ')[0]) || i.name.toLowerCase().includes(q.replace(/[^a-z ]/g, '').trim().split(' ').pop() || ''));
    if (hit) return `${hit.name} is ${money(hit.price)}.`;
    return `Here's our menu with prices: ${menuLine}.`;
  }
  if (/book|table|reserv/.test(q)) return `You can book a table on our page — pick a date, time and party size and we'll confirm it. We're open ${business.hours}.`;
  if (/order|deliver|whatsapp/.test(q)) return `You can order right here on our page, or WhatsApp us on ${business.whatsapp || 'the number on our page'}.`;
  if (/where|location|address/.test(q)) return `You'll find us at ${business.location || 'see our page for details'}. We're open ${business.hours}.`;
  return `Hi! Here's what we have: ${menuLine}. We're open ${business.hours} at ${business.location || ''}. What would you like to order or book?`;
}

// ---------- Auth ----------
app.post('/api/auth/signup', (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || !password || password.length < 6) return res.status(400).json({ error: 'Name, a valid email and a password of 6+ characters are required.' });
  const exists = db.prepare('SELECT id FROM users WHERE email=?').get(email.toLowerCase());
  if (exists) return res.status(400).json({ error: 'That email already has an account — please log in.' });
  const r = db.prepare('INSERT INTO users (name,email,password_hash,created_at) VALUES (?,?,?,?)')
    .run(name.trim(), email.toLowerCase(), bcrypt.hashSync(password, 10), now());
  req.session.userId = Number(r.lastInsertRowid);
  res.json({ ok: true, user: { id: req.session.userId, name, email: email.toLowerCase() } });
});
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  const u = db.prepare('SELECT * FROM users WHERE email=?').get((email || '').toLowerCase());
  if (!u || !bcrypt.compareSync(password || '', u.password_hash)) return res.status(401).json({ error: 'Wrong email or password.' });
  req.session.userId = u.id;
  res.json({ ok: true, user: { id: u.id, name: u.name, email: u.email } });
});
app.post('/api/auth/logout', (req, res) => { req.session.destroy(() => res.json({ ok: true })); });
app.get('/api/auth/me', (req, res) => {
  if (!req.session.userId) return res.json({ user: null });
  const u = db.prepare('SELECT id,name,email FROM users WHERE id=?').get(req.session.userId);
  res.json({ user: u || null });
});

// ---------- Owner: businesses / items / orders / bookings / payments / settings ----------
app.get('/api/businesses', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT * FROM businesses WHERE owner_id=? ORDER BY id').all(req.session.userId);
  res.json({ businesses: rows });
});
app.post('/api/businesses', requireAuth, (req, res) => {
  const { name, type, whatsapp, hours, location, description } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Business name is required.' });
  let slug = slugify(name), base = slug, n = 2;
  while (db.prepare('SELECT id FROM businesses WHERE slug=?').get(slug)) slug = `${base}-${n++}`;
  const r = db.prepare(`INSERT INTO businesses (owner_id,name,slug,type,whatsapp,hours,location,currency,description,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)`).run(req.session.userId, name.trim(), slug, type || 'cafe', whatsapp || '', hours || '', location || '', 'P', description || '', now());
  db.prepare('INSERT INTO business_settings (business_id) VALUES (?)').run(Number(r.lastInsertRowid));
  res.json({ ok: true, business: db.prepare('SELECT * FROM businesses WHERE id=?').get(Number(r.lastInsertRowid)) });
});
app.get('/api/businesses/:id', requireAuth, (req, res) => {
  const b = getBusinessOwned(req, req.params.id);
  if (!b) return res.status(404).json({ error: 'Business not found.' });
  if (b === 'forbidden') return res.status(403).json({ error: 'That business belongs to someone else.' });
  res.json({ business: b, items: db.prepare('SELECT * FROM items WHERE business_id=? ORDER BY id').all(b.id) });
});
app.post('/api/businesses/:id/items', requireAuth, (req, res) => {
  const b = getBusinessOwned(req, req.params.id);
  if (!b) return res.status(404).json({ error: 'Business not found.' });
  if (b === 'forbidden') return res.status(403).json({ error: 'That business belongs to someone else.' });
  const { name, price, category, description } = req.body || {};
  if (!name || price === undefined || isNaN(Number(price))) return res.status(400).json({ error: 'Item name and a numeric price are required.' });
  const r = db.prepare('INSERT INTO items (business_id,name,price,category,description) VALUES (?,?,?,?,?)')
    .run(b.id, name.trim(), Number(price), category || '', description || '');
  res.json({ ok: true, item: db.prepare('SELECT * FROM items WHERE id=?').get(Number(r.lastInsertRowid)) });
});
app.delete('/api/businesses/:id/items/:itemId', requireAuth, (req, res) => {
  const b = getBusinessOwned(req, req.params.id);
  if (!b) return res.status(404).json({ error: 'Business not found.' });
  if (b === 'forbidden') return res.status(403).json({ error: 'That business belongs to someone else.' });
  db.prepare('DELETE FROM items WHERE id=? AND business_id=?').run(req.params.itemId, b.id);
  res.json({ ok: true });
});
app.get('/api/businesses/:id/orders', requireAuth, (req, res) => {
  const b = getBusinessOwned(req, req.params.id);
  if (!b) return res.status(404).json({ error: 'Business not found.' });
  if (b === 'forbidden') return res.status(403).json({ error: 'That business belongs to someone else.' });
  const orders = db.prepare('SELECT * FROM orders WHERE business_id=? ORDER BY id DESC').all(b.id);
  const total = db.prepare("SELECT COALESCE(SUM(total),0) t FROM orders WHERE business_id=? AND status!='cancelled'").get(b.id).t;
  res.json({ orders, sales_total: total });
});
app.patch('/api/businesses/:id/orders/:orderId', requireAuth, async (req, res) => {
  const b = getBusinessOwned(req, req.params.id);
  if (!b) return res.status(404).json({ error: 'Business not found.' });
  if (b === 'forbidden') return res.status(403).json({ error: 'That business belongs to someone else.' });
  const { status } = req.body || {};
  if (!['new', 'preparing', 'ready', 'delivered', 'cancelled'].includes(status)) return res.status(400).json({ error: 'Invalid status.' });
  const order = db.prepare('SELECT * FROM orders WHERE id=? AND business_id=?').get(req.params.orderId, b.id);
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  db.prepare('UPDATE orders SET status=? WHERE id=?').run(status, order.id);
  let whatsapp = null;
  if (['preparing', 'ready', 'delivered'].includes(status)) {
    whatsapp = await sendWhatsApp(b.id, order.customer_phone, 'order_status',
      `Hi ${order.customer_name}, your order from ${b.name} is now ${status}. Total ${b.currency}${order.total}. Thank you!`);
  }
  res.json({ ok: true, whatsapp });
});
app.get('/api/businesses/:id/bookings', requireAuth, (req, res) => {
  const b = getBusinessOwned(req, req.params.id);
  if (!b) return res.status(404).json({ error: 'Business not found.' });
  if (b === 'forbidden') return res.status(403).json({ error: 'That business belongs to someone else.' });
  res.json({ bookings: db.prepare('SELECT * FROM bookings WHERE business_id=? ORDER BY date, time').all(b.id) });
});
app.patch('/api/businesses/:id/bookings/:bookingId', requireAuth, async (req, res) => {
  const b = getBusinessOwned(req, req.params.id);
  if (!b) return res.status(404).json({ error: 'Business not found.' });
  if (b === 'forbidden') return res.status(403).json({ error: 'That business belongs to someone else.' });
  const { status } = req.body || {};
  if (!['new', 'confirmed', 'cancelled', 'completed'].includes(status)) return res.status(400).json({ error: 'Invalid status.' });
  const bk = db.prepare('SELECT * FROM bookings WHERE id=? AND business_id=?').get(req.params.bookingId, b.id);
  if (!bk) return res.status(404).json({ error: 'Booking not found.' });
  db.prepare('UPDATE bookings SET status=? WHERE id=?').run(status, bk.id);
  let whatsapp = null;
  if (status === 'confirmed') {
    whatsapp = await sendWhatsApp(b.id, bk.customer_phone, 'booking_confirmation',
      `Hi ${bk.customer_name}, your booking at ${b.name} is confirmed: ${bk.date} at ${bk.time} for ${bk.party_size}. See you then!`);
  }
  res.json({ ok: true, whatsapp });
});
app.get('/api/businesses/:id/settings', requireAuth, (req, res) => {
  const b = getBusinessOwned(req, req.params.id);
  if (!b) return res.status(404).json({ error: 'Business not found.' });
  if (b === 'forbidden') return res.status(403).json({ error: 'That business belongs to someone else.' });
  const s = settingsFor(b.id);
  res.json({ settings: { ...publicSettings(s), has_token: !!s.whatsapp_token,
    whatsapp_utility_template: s.whatsapp_utility_template, whatsapp_marketing_template: s.whatsapp_marketing_template } });
});
app.put('/api/businesses/:id/settings', requireAuth, (req, res) => {
  const b = getBusinessOwned(req, req.params.id);
  if (!b) return res.status(404).json({ error: 'Business not found.' });
  if (b === 'forbidden') return res.status(403).json({ error: 'That business belongs to someone else.' });
  const { paypal_enabled, paypal_links, whatsapp_display_number, whatsapp_phone_number_id, whatsapp_token,
    whatsapp_utility_template, whatsapp_marketing_template } = req.body || {};
  const s = settingsFor(b.id);
  // Empty token field = keep the existing token (it is never sent to the browser).
  db.prepare(`UPDATE business_settings SET paypal_enabled=?, paypal_links_json=?, whatsapp_display_number=?,
    whatsapp_phone_number_id=?, whatsapp_token=?, whatsapp_utility_template=?, whatsapp_marketing_template=? WHERE business_id=?`)
    .run(paypal_enabled ? 1 : 0, JSON.stringify(paypal_links || {}), whatsapp_display_number || '',
      whatsapp_phone_number_id || '', whatsapp_token ? whatsapp_token : s.whatsapp_token,
      whatsapp_utility_template || 'order_update', whatsapp_marketing_template || 'promo_offer', b.id);
  res.json({ ok: true });
});
app.post('/api/businesses/:id/whatsapp/test', requireAuth, async (req, res) => {
  const b = getBusinessOwned(req, req.params.id);
  if (!b) return res.status(404).json({ error: 'Business not found.' });
  if (b === 'forbidden') return res.status(403).json({ error: 'That business belongs to someone else.' });
  const s = settingsFor(b.id);
  const to = (req.body && req.body.to) || b.whatsapp || '';
  if (!to) return res.status(400).json({ error: 'Give a phone number to send the test to (e.g. your own WhatsApp number).' });
  const result = await sendWhatsApp(b.id, to, 'test',
    `Test message from Business Runner — ${b.name} is connected to WhatsApp Business.`);
  res.json(result);
});
app.get('/api/businesses/:id/whatsapp/log', requireAuth, (req, res) => {
  const b = getBusinessOwned(req, req.params.id);
  if (!b) return res.status(404).json({ error: 'Business not found.' });
  if (b === 'forbidden') return res.status(403).json({ error: 'That business belongs to someone else.' });
  res.json({ log: db.prepare('SELECT * FROM whatsapp_log WHERE business_id=? ORDER BY id DESC LIMIT 50').all(b.id) });
});
app.get('/api/businesses/:id/payments', requireAuth, (req, res) => {
  const b = getBusinessOwned(req, req.params.id);
  if (!b) return res.status(404).json({ error: 'Business not found.' });
  if (b === 'forbidden') return res.status(403).json({ error: 'That business belongs to someone else.' });
  res.json({ payments: db.prepare('SELECT * FROM payments WHERE business_id=? ORDER BY id DESC').all(b.id) });
});
app.post('/api/businesses/:id/payments', requireAuth, (req, res) => {
  const b = getBusinessOwned(req, req.params.id);
  if (!b) return res.status(404).json({ error: 'Business not found.' });
  if (b === 'forbidden') return res.status(403).json({ error: 'That business belongs to someone else.' });
  const { tier, method, amount, paid_until } = req.body || {};
  if (!tier || !method || amount === undefined || isNaN(Number(amount))) return res.status(400).json({ error: 'Tier, method and amount are required.' });
  const r = db.prepare('INSERT INTO payments (business_id,tier,method,amount,paid_until,recorded_at) VALUES (?,?,?,?,?,?)')
    .run(b.id, tier, method, Number(amount), paid_until || '', now());
  res.json({ ok: true, payment: db.prepare('SELECT * FROM payments WHERE id=?').get(Number(r.lastInsertRowid)) });
});
app.get('/api/businesses/:id/customers', requireAuth, (req, res) => {
  const b = getBusinessOwned(req, req.params.id);
  if (!b) return res.status(404).json({ error: 'Business not found.' });
  if (b === 'forbidden') return res.status(403).json({ error: 'That business belongs to someone else.' });
  res.json({ customers: db.prepare('SELECT * FROM customers WHERE business_id=? ORDER BY id DESC').all(b.id) });
});

// ---------- Public storefront (NO login) ----------
app.get('/api/public/business/:slug', (req, res) => {
  const b = db.prepare('SELECT id,name,slug,type,whatsapp,hours,location,currency,description FROM businesses WHERE slug=?').get(req.params.slug);
  if (!b) return res.status(404).json({ error: 'Business not found.' });
  const items = db.prepare('SELECT id,name,price,category,description FROM items WHERE business_id=? ORDER BY id').all(b.id);
  const s = settingsFor(b.id);
  res.json({ business: b, items, paypal: publicSettings(s) });
});
app.post('/api/public/business/:slug/orders', async (req, res) => {
  const b = db.prepare('SELECT * FROM businesses WHERE slug=?').get(req.params.slug);
  if (!b) return res.status(404).json({ error: 'Business not found.' });
  const { customer_name, customer_phone, items } = req.body || {};
  if (!customer_name || !customer_phone || !Array.isArray(items) || items.length === 0)
    return res.status(400).json({ error: 'Your name, phone number and at least one item are required.' });
  let total = 0; const lines = [];
  for (const line of items) {
    const item = db.prepare('SELECT * FROM items WHERE id=? AND business_id=?').get(line.id, b.id);
    if (!item) return res.status(400).json({ error: 'One of the items is not on this menu.' });
    const qty = Math.max(1, Math.min(20, Number(line.qty) || 1));
    total += item.price * qty;
    lines.push({ name: item.name, qty, price: item.price });
  }
  const r = db.prepare(`INSERT INTO orders (business_id,customer_name,customer_phone,items_json,total,status,created_at)
    VALUES (?,?,?,?,?,?,?)`).run(b.id, customer_name.trim(), customer_phone.trim(), JSON.stringify(lines), total, 'new', now());
  upsertCustomer(b.id, customer_name.trim(), customer_phone.trim());
  const order = db.prepare('SELECT * FROM orders WHERE id=?').get(Number(r.lastInsertRowid));
  // Try a direct WhatsApp confirmation; the order is saved either way.
  const whatsapp = await sendWhatsApp(b.id, customer_phone.trim(), 'order_confirmation',
    `Hi ${customer_name}, thanks for ordering from ${b.name}! Your order (total ${b.currency}${total}) is received and we'll confirm it shortly.`);
  const s = settingsFor(b.id);
  const waFallback = (!whatsapp.ok)
    ? `https://wa.me/${(b.whatsapp || '').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`Hi ${b.name}, I'd like to order: ${lines.map(l => `${l.qty}x ${l.name}`).join(', ')} — total ${b.currency}${total}`)}`
    : null;
  res.json({ ok: true, order: { ...order, items: lines }, whatsapp, wa_fallback_url: waFallback });
});
app.post('/api/public/business/:slug/bookings', async (req, res) => {
  const b = db.prepare('SELECT * FROM businesses WHERE slug=?').get(req.params.slug);
  if (!b) return res.status(404).json({ error: 'Business not found.' });
  const { customer_name, customer_phone, date, time, party_size, notes } = req.body || {};
  if (!customer_name || !customer_phone || !date || !time) return res.status(400).json({ error: 'Name, phone, date and time are required.' });
  const r = db.prepare(`INSERT INTO bookings (business_id,customer_name,customer_phone,date,time,party_size,notes,status,created_at)
    VALUES (?,?,?,?,?,?,?,?,?)`).run(b.id, customer_name.trim(), customer_phone.trim(), date, time, Number(party_size) || 2, notes || '', 'new', now());
  upsertCustomer(b.id, customer_name.trim(), customer_phone.trim());
  const booking = db.prepare('SELECT * FROM bookings WHERE id=?').get(Number(r.lastInsertRowid));
  const whatsapp = await sendWhatsApp(b.id, customer_phone.trim(), 'booking_received',
    `Hi ${customer_name}, your booking request at ${b.name} for ${date} at ${time} (${booking.party_size} people) is received — we'll confirm it shortly.`);
  res.json({ ok: true, booking, whatsapp });
});
app.post('/api/public/business/:slug/ask', (req, res) => {
  const b = db.prepare('SELECT * FROM businesses WHERE slug=?').get(req.params.slug);
  if (!b) return res.status(404).json({ error: 'Business not found.' });
  const items = db.prepare('SELECT * FROM items WHERE business_id=?').all(b.id);
  res.json({ answer: freeAiReply(b, items, (req.body && req.body.question) || ''), source: 'Business Runner AI — free, built-in' });
});
app.get('/api/public/businesses', (req, res) => {
  res.json({ businesses: db.prepare('SELECT name,slug,type,location,hours FROM businesses ORDER BY id').all() });
});

// ---------- Frontend ----------
app.get('/b/:slug', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.use(express.static(path.join(__dirname, 'public')));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/health', (req, res) => res.json({ ok: true, businesses: db.prepare('SELECT COUNT(*) c FROM businesses').get().c }));

app.listen(PORT, () => console.log(`Business Runner running at http://localhost:${PORT}`));
