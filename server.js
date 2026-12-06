// NestFinder — real estate listings for rent and sale. Run: node server.js
const { createApp, openDb, USERS_SQL, mountAuth, seedUser, need, fail, page, isEmail } = require('./lib/core');
const images = require('./images.json');

const db = openDb(__dirname, USERS_SQL + `
CREATE TABLE IF NOT EXISTS listings (id INTEGER PRIMARY KEY, agent_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL, description TEXT, purpose TEXT NOT NULL CHECK(purpose IN ('rent','sale')), type TEXT NOT NULL,
  price REAL NOT NULL, city TEXT NOT NULL, address TEXT, beds INTEGER DEFAULT 0, baths INTEGER DEFAULT 0, area INTEGER DEFAULT 0,
  amenities TEXT DEFAULT '[]', images TEXT DEFAULT '[]', status TEXT NOT NULL DEFAULT 'available', views INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS favorites (user_id INTEGER REFERENCES users(id) ON DELETE CASCADE, listing_id INTEGER REFERENCES listings(id) ON DELETE CASCADE, PRIMARY KEY(user_id, listing_id));
CREATE TABLE IF NOT EXISTS inquiries (id INTEGER PRIMARY KEY, listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id), name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT, message TEXT NOT NULL,
  visit_date TEXT, handled INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now')));
`);
const app = createApp({ dir: __dirname, name: 'NestFinder', port: 3002, images });
mountAuth(app, db, { roles: ['user', 'agent'] });

const parse = (l) => l && ({ ...l, amenities: JSON.parse(l.amenities || '[]'), images: JSON.parse(l.images || '[]') });
const SELECT = `SELECT l.*, u.name AS agent_name, u.email AS agent_email, u.avatar AS agent_avatar FROM listings l JOIN users u ON u.id = l.agent_id`;

app.get('/listings', (req) => {
  const q = req.query; const { limit, offset } = page(q, 12); const w = ["l.status != 'hidden'"]; const a = [];
  if (q.q) { w.push('(l.title LIKE ? OR l.city LIKE ? OR l.address LIKE ?)'); a.push(`%${q.q}%`, `%${q.q}%`, `%${q.q}%`); }
  if (q.purpose) { w.push('l.purpose = ?'); a.push(q.purpose); }
  if (q.type) { w.push('l.type = ?'); a.push(q.type); }
  if (q.city) { w.push('l.city = ?'); a.push(q.city); }
  if (q.beds) { w.push('l.beds >= ?'); a.push(Number(q.beds)); }
  if (q.min) { w.push('l.price >= ?'); a.push(Number(q.min)); }
  if (q.max) { w.push('l.price <= ?'); a.push(Number(q.max)); }
  const order = { price_asc: 'l.price ASC', price_desc: 'l.price DESC', popular: 'l.views DESC' }[q.sort] || 'l.id DESC';
  const where = ' WHERE ' + w.join(' AND ');
  return { items: db.all(`${SELECT}${where} ORDER BY ${order} LIMIT ? OFFSET ?`, ...a, limit, offset).map(parse),
    total: db.get(`SELECT COUNT(*) n FROM listings l${where}`, ...a).n };
});
app.get('/meta', () => ({
  cities: db.all("SELECT city, COUNT(*) n FROM listings WHERE status != 'hidden' GROUP BY city ORDER BY n DESC"),
  types: ['Apartment', 'House', 'Townhouse', 'Studio', 'Office', 'Land'],
}));
app.get('/listings/:id', (req) => {
  db.run('UPDATE listings SET views = views + 1 WHERE id = ?', req.params.id);
  const l = parse(db.get(`${SELECT} WHERE l.id = ?`, req.params.id)) || fail(404, 'Listing not found');
  l.similar = db.all(`${SELECT} WHERE l.city = ? AND l.id != ? AND l.status != 'hidden' LIMIT 3`, l.city, l.id).map(parse);
  return l;
});

// favorites
app.get('/favorites', app.auth(), (req) => db.all(`${SELECT} JOIN favorites f ON f.listing_id = l.id WHERE f.user_id = ? ORDER BY l.id DESC`, req.user.id).map(parse));
app.get('/favorites/ids', app.auth(), (req) => db.all('SELECT listing_id FROM favorites WHERE user_id = ?', req.user.id).map((r) => r.listing_id));
app.post('/favorites/:id', app.auth(), (req) => {
  const has = db.get('SELECT 1 FROM favorites WHERE user_id = ? AND listing_id = ?', req.user.id, req.params.id);
  if (has) db.run('DELETE FROM favorites WHERE user_id = ? AND listing_id = ?', req.user.id, req.params.id);
  else { db.get('SELECT id FROM listings WHERE id = ?', req.params.id) || fail(404, 'Listing not found'); db.run('INSERT INTO favorites VALUES (?,?)', req.user.id, req.params.id); }
  return { saved: !has };
});

// inquiries
app.post('/listings/:id/inquiries', (req) => {
  const b = req.body; need(b, ['name', 'email', 'message']); if (!isEmail(b.email)) fail(400, 'Enter a valid email');
  db.get('SELECT id FROM listings WHERE id = ?', req.params.id) || fail(404, 'Listing not found');
  db.run('INSERT INTO inquiries (listing_id, user_id, name, email, phone, message, visit_date) VALUES (?,?,?,?,?,?,?)',
    req.params.id, req.user?.id ?? null, b.name, b.email, b.phone || '', b.message, b.visit_date || null);
  return app.created({ ok: true });
});

// agent dashboard
function owned(req) {
  const l = db.get('SELECT * FROM listings WHERE id = ?', req.params.id) || fail(404, 'Listing not found');
  if (l.agent_id !== req.user.id) fail(403, 'Not your listing'); return l;
}
function fields(b, old = {}) {
  const f = { title: b.title ?? old.title, description: b.description ?? old.description, purpose: b.purpose ?? old.purpose, type: b.type ?? old.type,
    price: Number(b.price ?? old.price), city: b.city ?? old.city, address: b.address ?? old.address,
    beds: parseInt(b.beds ?? old.beds ?? 0, 10) || 0, baths: parseInt(b.baths ?? old.baths ?? 0, 10) || 0, area: parseInt(b.area ?? old.area ?? 0, 10) || 0,
    status: ['available', 'rented', 'sold', 'hidden'].includes(b.status) ? b.status : old.status || 'available' };
  if (!['rent', 'sale'].includes(f.purpose)) fail(400, 'Purpose must be rent or sale');
  if (!(f.price > 0)) fail(400, 'Price must be more than 0');
  const amen = b.amenities !== undefined ? (Array.isArray(b.amenities) ? b.amenities : String(b.amenities).split(',')).map((s) => s.trim()).filter(Boolean) : JSON.parse(old.amenities || '[]');
  return { ...f, amenities: JSON.stringify(amen) };
}
const saveImages = (list, old = '[]') => (Array.isArray(list) && list.length ? JSON.stringify(list.slice(0, 8).map(app.saveUpload)) : old);

app.get('/agent/listings', app.auth('agent'), (req) => db.all(`SELECT l.*, (SELECT COUNT(*) FROM inquiries i WHERE i.listing_id = l.id) AS inquiries,
  (SELECT COUNT(*) FROM favorites f WHERE f.listing_id = l.id) AS saves FROM listings l WHERE agent_id = ? ORDER BY id DESC`, req.user.id).map(parse));
app.post('/agent/listings', app.auth('agent'), (req) => {
  need(req.body, ['title', 'purpose', 'type', 'price', 'city']); const f = fields(req.body);
  const r = db.run(`INSERT INTO listings (agent_id, title, description, purpose, type, price, city, address, beds, baths, area, amenities, images, status)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, req.user.id, f.title, f.description, f.purpose, f.type, f.price, f.city, f.address, f.beds, f.baths, f.area, f.amenities, saveImages(req.body.images), f.status);
  return app.created(parse(db.get('SELECT * FROM listings WHERE id = ?', r.lastInsertRowid)));
});
app.put('/agent/listings/:id', app.auth('agent'), (req) => {
  const old = owned(req); const f = fields(req.body, old);
  db.run(`UPDATE listings SET title=?, description=?, purpose=?, type=?, price=?, city=?, address=?, beds=?, baths=?, area=?, amenities=?, images=?, status=? WHERE id=?`,
    f.title, f.description, f.purpose, f.type, f.price, f.city, f.address, f.beds, f.baths, f.area, f.amenities, saveImages(req.body.images, old.images), f.status, old.id);
  return parse(db.get('SELECT * FROM listings WHERE id = ?', old.id));
});
app.del('/agent/listings/:id', app.auth('agent'), (req) => { owned(req); db.run('DELETE FROM listings WHERE id = ?', req.params.id); return { ok: true }; });
app.get('/agent/inquiries', app.auth('agent'), (req) => db.all(`SELECT i.*, l.title FROM inquiries i JOIN listings l ON l.id = i.listing_id WHERE l.agent_id = ? ORDER BY i.handled, i.id DESC`, req.user.id));
app.put('/agent/inquiries/:id', app.auth('agent'), (req) => {
  const i = db.get('SELECT i.*, l.agent_id FROM inquiries i JOIN listings l ON l.id = i.listing_id WHERE i.id = ?', req.params.id) || fail(404, 'Inquiry not found');
  if (i.agent_id !== req.user.id) fail(403, 'Not your inquiry');
  db.run('UPDATE inquiries SET handled = ? WHERE id = ?', req.body.handled ? 1 : 0, i.id); return { ok: true };
});

if (db.fresh) db.tx(() => {
  const a1 = seedUser(db, 'Yaw Boateng', 'agent@nestfinder.test', 'password', 'agent', { avatar: '/img/agent-1.jpg' });
  const a2 = seedUser(db, 'Akosua Darko', 'akosua@nestfinder.test', 'password', 'agent', { avatar: '/img/agent-2.jpg' });
  seedUser(db, 'Kwame Ofori', 'user@nestfinder.test', 'password', 'user');
  const L = [
    [a1, 'Modern 4-bed villa with pool', 'Bright open-plan living, fitted kitchen, private pool and a gated compound with 24-hour security.', 'sale', 'House', 2850000, 'East Legon', 'Lagos Ave', 4, 5, 380, 'Pool,Garden,Security,Parking,Solar backup', ['h-pool', 'h-white', 'h-brown-white']],
    [a1, 'Family home with garden', 'Quiet street, large lawn, two living rooms and a detached boys quarters.', 'sale', 'House', 1650000, 'Tema', 'Community 25', 3, 3, 260, 'Garden,Parking,Boys quarters', ['h-grey-lawn', 'h-two-storey']],
    [a2, 'Furnished 2-bed apartment', 'Fully furnished with air conditioning, fast Wi-Fi and a backup generator. Ideal for professionals.', 'rent', 'Apartment', 9500, 'Airport Residential', 'Volta St', 2, 2, 120, 'Furnished,AC,Wi-Fi,Gym,Generator', ['h-concrete', 'h-modern-grey']],
    [a2, 'Cosy studio near the mall', 'Self-contained studio, walking distance to shops and transport.', 'rent', 'Studio', 3200, 'Achimota', 'Mile 7', 1, 1, 45, 'Water tank,Security', ['h-stucco']],
    [a1, 'Townhouse in a gated estate', 'Three floors, rooftop terrace and shared playground. Close to schools.', 'rent', 'Townhouse', 14000, 'Cantonments', 'Switchback Rd', 3, 4, 210, 'Rooftop,Playground,Security,Parking', ['h-farmhouse', 'h-chimney']],
    [a2, 'Classic bungalow', 'Single-storey home on a large plot with mature mango trees.', 'sale', 'House', 980000, 'Ho', 'Bankoe', 3, 2, 190, 'Large plot,Garden,Borehole', ['h-grey-wood', 'h-brown-black']],
    [a1, 'Penthouse with city views', 'Top-floor apartment with wrap-around balcony and concierge.', 'sale', 'Apartment', 3400000, 'Airport Residential', 'Liberation Rd', 3, 3, 240, 'Balcony,Concierge,Gym,Pool', ['h-white-sky', 'h-pool']],
    [a2, 'Detached house with flowers', 'Well-kept compound, new roof and fitted wardrobes.', 'rent', 'House', 12000, 'Tema', 'Community 6', 4, 3, 300, 'Garden,Parking,Fitted wardrobes', ['h-bushes', 'h-brown-white']],
  ];
  for (const [ag, t, d, p, ty, pr, c, ad, be, ba, ar, am, im] of L)
    db.run(`INSERT INTO listings (agent_id, title, description, purpose, type, price, city, address, beds, baths, area, amenities, images, views) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      ag, t, d, p, ty, pr, c, ad, be, ba, ar, JSON.stringify(am.split(',')), JSON.stringify(im.map((k) => `/img/${k}.jpg`)), Math.floor(Math.random() * 200));
});

app.listen();
