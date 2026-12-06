const { api, html, toast, modal, money, date, ago, formData, fileToDataUrl, authView, actions, shell, requireUser } = UI;
let favIds = new Set();
async function loadFavs() { favIds = new Set(UI.user ? await api('/favorites/ids').catch(() => []) : []); }

const priceLabel = (l) => html`${money(l.price)}${l.purpose === 'rent' ? html`<span class="muted small"> / month</span>` : ''}`;
const card = (l) => html`<article class="tile hcard">
  <span class="tag">For ${l.purpose}</span>
  <button class="save ${favIds.has(l.id) ? 'on' : ''}" data-act="fav" data-id="${l.id}" aria-label="Save listing">${favIds.has(l.id) ? '♥' : '♡'}</button>
  <a href="#/listing/${l.id}" style="color:inherit"><div class="media"><img loading="lazy" src="${l.images[0] || '/img/hero.jpg'}" alt="${l.title}"></div>
  <div class="hcard__body"><div class="hcard__top"><strong>${l.title}</strong><span class="price">${priceLabel(l)}</span></div>
  <div class="hcard__sub"><span>${l.city}${l.address ? ', ' + l.address : ''}</span><span>${l.type}</span></div>
  <div class="facts"><span>🛏 ${l.beds} bd</span><span>🛁 ${l.baths} ba</span><span>${l.area} m²</span>${l.status !== 'available' ? html`<span class="badge err">${l.status}</span>` : ''}</div></div></a></article>`;
const favActions = (el, after) => actions(el, {
  fav: async (b) => {
    if (!UI.user) { toast('Log in to save homes', 'err'); location.hash = '#/login'; return; }
    const r = await api.post('/favorites/' + b.dataset.id); const id = +b.dataset.id;
    r.saved ? favIds.add(id) : favIds.delete(id); b.classList.toggle('on', r.saved); b.textContent = r.saved ? '♥' : '♡';
    toast(r.saved ? 'Saved to your list' : 'Removed from saved'); after?.();
  },
});

async function home(_, __, el) {
  await loadFavs();
  const [meta, latest, rent] = await Promise.all([api('/meta'), api('/listings?purpose=sale&limit=3'), api('/listings?purpose=rent&limit=3')]);
  el.innerHTML = String(html`<section class="hero bleed"><img src="/img/hero.jpg?w=1800" alt="Modern home exterior">
    <div class="hero__copy"><h1>Browse Homes, Apartments<br>&amp; Rentals with Ease</h1>
    <a class="btn pill-outline" href="#/search">Explore listings</a></div></section>
  <div class="hero-tools">
    <form class="finder" id="finder">
      <label><span>▤</span><select name="purpose" aria-label="Rent or buy"><option value="rent">Rent</option><option value="sale">Buy</option></select></label>
      <label><span>⌖</span><select name="city" aria-label="City"><option value="">Any location</option>${meta.cities.map((c) => html`<option>${c.city}</option>`)}</select></label>
      <label><span>⌂</span><select name="type" aria-label="Property type"><option value="">Any type</option>${meta.types.map((t) => html`<option>${t}</option>`)}</select></label>
      <label><span>◷</span><select name="beds" aria-label="Bedrooms"><option value="">Any beds</option>${[1, 2, 3, 4].map((n) => html`<option value="${n}">${n}+ beds</option>`)}</select></label>
      <button class="btn dark">Search homes</button></form>
    <div class="feats">${[['✓', 'Verified Listings', 'Checked by local agents'], ['⌂', 'Homes &amp; Rentals', 'Apartments to villas'], ['☎', 'Direct Enquiries', 'Message agents fast'], ['♥', 'Saved Homes', 'Keep a shortlist']].map(([i, b, s]) => html`<div><i>${UI.raw(i)}</i><p><b>${UI.raw(b)}</b><small>${s}</small></p></div>`)}</div>
  </div>
  <h2 class="ctitle">New Homes for Sale</h2><div class="hgrid">${latest.items.map(card)}</div>
  <p class="center"><a class="btn ghost" href="#/search?purpose=sale">See all homes for sale →</a></p>
  <h2 class="ctitle">Ready-to-Rent Spaces</h2><div class="hgrid">${rent.items.map(card)}</div>
  <p class="center"><a class="btn ghost" href="#/search?purpose=rent">See all rentals →</a></p>
  <section class="agentband"><div><h2>Are you an agent or landlord?</h2><p>List properties and manage enquiries in one place.</p></div><a class="btn" href="#/register">Join as an agent</a></section>`);
  el.querySelector('#finder').onsubmit = (e) => { e.preventDefault(); location.hash = '#/search?' + new URLSearchParams(Object.entries(formData(e.target)).filter(([, v]) => v)); };
  favActions(el);
}

async function search(_, q, el) {
  await loadFavs();
  const [meta, res] = await Promise.all([api('/meta'), api('/listings?limit=60&' + new URLSearchParams(q))]);
  const sel = (n, v) => (q[n] === String(v) ? 'selected' : '');
  el.innerHTML = String(html`<div class="layout"><form class="filters card" id="filters"><h3 style="margin:0">Filters</h3>
    <label>Looking to<select name="purpose"><option value="">Rent or buy</option><option value="rent" ${sel('purpose', 'rent')}>Rent</option><option value="sale" ${sel('purpose', 'sale')}>Buy</option></select></label>
    <label>Keyword<input name="q" value="${q.q || ''}" placeholder="Area, street…"></label>
    <label>Location<select name="city"><option value="">Anywhere</option>${meta.cities.map((c) => html`<option ${sel('city', c.city)}>${c.city}</option>`)}</select></label>
    <label>Type<select name="type"><option value="">Any</option>${meta.types.map((t) => html`<option ${sel('type', t)}>${t}</option>`)}</select></label>
    <label>Min bedrooms<select name="beds"><option value="">Any</option>${[1, 2, 3, 4].map((n) => html`<option value="${n}" ${sel('beds', n)}>${n}+</option>`)}</select></label>
    <div class="row"><label class="grow">Min GHS<input name="min" type="number" value="${q.min || ''}"></label><label class="grow">Max GHS<input name="max" type="number" value="${q.max || ''}"></label></div>
    <label>Sort<select name="sort"><option value="">Newest</option><option value="price_asc" ${sel('sort', 'price_asc')}>Lowest price</option><option value="price_desc" ${sel('sort', 'price_desc')}>Highest price</option><option value="popular" ${sel('sort', 'popular')}>Most viewed</option></select></label>
    <button class="btn primary">Apply</button><a class="btn ghost" href="#/search">Reset</a></form>
    <section><h1>${res.total} ${res.total === 1 ? 'home' : 'homes'} ${q.purpose === 'rent' ? 'for rent' : q.purpose === 'sale' ? 'for sale' : 'found'}</h1>
    ${res.items.length ? html`<div class="grid" style="--min:270px">${res.items.map(card)}</div>` : html`<div class="empty"><h3>No homes match these filters</h3><a class="btn" href="#/search">Clear filters</a></div>`}</section></div>`);
  el.querySelector('#filters').onsubmit = (e) => { e.preventDefault(); location.hash = '#/search?' + new URLSearchParams(Object.entries(formData(e.target)).filter(([, v]) => v)); };
  favActions(el);
}

async function listing({ id }, _, el) {
  await loadFavs();
  const l = await api('/listings/' + id); const u = UI.user;
  el.innerHTML = String(html`<p><a href="#/search?purpose=${l.purpose}">← Back to results</a></p>
  <div class="gallery mb">${(l.images.length ? l.images : ['/img/hero.jpg']).slice(0, 3).map((src) => html`<img src="${src}" alt="${l.title}" data-act="zoom" data-src="${src}">`)}</div>
  <div class="cols-2"><section>
    <div class="row between"><span class="badge ${l.purpose === 'rent' ? 'info' : 'warn'}">For ${l.purpose} · ${l.type}</span>
      <button class="btn sm" data-act="fav" data-id="${l.id}">${favIds.has(l.id) ? '♥ Saved' : '♡ Save'}</button></div>
    <h1 class="mt">${l.title}</h1><p class="muted">📍 ${l.city}${l.address ? ', ' + l.address : ''} · ${l.views} views</p>
    <div class="price" style="font-size:1.8rem">${priceLabel(l)}</div>
    <div class="grid mt" style="--min:120px">${[['Bedrooms', l.beds], ['Bathrooms', l.baths], ['Area', l.area + ' m²'], ['Status', l.status]].map(([k, v]) => html`<div class="card stat"><span>${k}</span><b style="font-size:1.2rem;text-transform:capitalize">${v}</b></div>`)}</div>
    <h3 class="mt">About this home</h3><p>${l.description}</p>
    ${l.amenities.length ? html`<h3>Amenities</h3><div class="amen">${l.amenities.map((a) => html`<span class="chip">✓ ${a}</span>`)}</div>` : ''}
  </section>
  <aside class="card stack" style="align-self:start">
    <div class="row">${UI.avatar({ name: l.agent_name, avatar: l.agent_avatar }, 48)}<div><strong>${l.agent_name}</strong><div class="muted small">Listing agent</div></div></div>
    <form id="inq" class="stack"><label>Your name<input name="name" required value="${u?.name || ''}"></label><label>Email<input name="email" type="email" required value="${u?.email || ''}"></label>
      <label>Phone<input name="phone" type="tel"></label><label>Preferred viewing date<input name="visit_date" type="date" min="${new Date().toISOString().slice(0, 10)}"></label>
      <label>Message<textarea name="message" required>Hi, I'm interested in "${l.title}". Is it still available?</textarea></label>
      <button class="btn primary">Contact agent</button></form></aside></div>
  ${l.similar.length ? html`<div class="section-title"><h2>More in ${l.city}</h2></div><div class="grid" style="--min:270px">${l.similar.map(card)}</div>` : ''}`);
  el.querySelector('#inq').onsubmit = async (e) => {
    e.preventDefault();
    try { await api.post(`/listings/${id}/inquiries`, formData(e.target)); toast('Message sent — the agent will contact you'); e.target.reset(); } catch (err) { toast(err.message, 'err'); }
  };
  favActions(el, () => listing({ id }, _, el));
  actions(el, { zoom: (img) => modal(String(html`<img src="${img.dataset.src}" alt="" style="border-radius:12px">`)) });
}

async function saved(_, __, el) {
  requireUser(); await loadFavs();
  const list = await api('/favorites');
  el.innerHTML = String(html`<h1>Saved homes</h1>${list.length ? html`<div class="grid" style="--min:280px">${list.map(card)}</div>` : html`<div class="empty"><h3>Nothing saved yet</h3><p>Tap ♡ on any listing to keep it here.</p><a class="btn primary" href="#/search">Browse homes</a></div>`}`);
  favActions(el, () => saved(_, __, el));
}

// ---------- agent ----------
const TYPES = ['Apartment', 'House', 'Townhouse', 'Studio', 'Office', 'Land'];
const listingForm = (l = {}) => html`<form id="lf" class="stack"><h2>${l.id ? 'Edit listing' : 'New listing'}</h2>
  <label>Title<input name="title" required value="${l.title || ''}"></label>
  <div class="row"><label class="grow">Purpose<select name="purpose"><option value="rent" ${l.purpose === 'rent' ? 'selected' : ''}>For rent</option><option value="sale" ${l.purpose === 'sale' ? 'selected' : ''}>For sale</option></select></label>
    <label class="grow">Type<select name="type">${TYPES.map((t) => html`<option ${l.type === t ? 'selected' : ''}>${t}</option>`)}</select></label>
    <label class="grow">Price (GHS)<input name="price" type="number" min="1" required value="${l.price || ''}"></label></div>
  <div class="row"><label class="grow">City / area<input name="city" required value="${l.city || ''}"></label><label class="grow">Street<input name="address" value="${l.address || ''}"></label></div>
  <div class="row"><label class="grow">Beds<input name="beds" type="number" min="0" value="${l.beds ?? 1}"></label><label class="grow">Baths<input name="baths" type="number" min="0" value="${l.baths ?? 1}"></label><label class="grow">Area m²<input name="area" type="number" min="0" value="${l.area ?? ''}"></label></div>
  <label>Description<textarea name="description">${l.description || ''}</textarea></label>
  <label>Amenities (comma separated)<input name="amenities" value="${(l.amenities || []).join(', ')}"></label>
  ${l.id ? html`<label>Status<select name="status">${['available', 'rented', 'sold', 'hidden'].map((s) => html`<option ${l.status === s ? 'selected' : ''}>${s}</option>`)}</select></label>` : ''}
  <label>Photos (up to 8${l.id ? ', replaces current photos' : ''})<input name="files" type="file" accept="image/*" multiple></label>
  <button class="btn primary">Save listing</button></form>`;

async function agent(_, q, el) {
  requireUser('agent');
  const tab = q.tab || 'listings';
  const [list, inq] = await Promise.all([api('/agent/listings'), api('/agent/inquiries')]);
  const open = inq.filter((i) => !i.handled).length;
  el.innerHTML = String(html`<div class="row between mb"><h1 style="margin:0">Agent dashboard</h1><button class="btn primary" data-act="new">+ New listing</button></div>
  <div class="grid mb" style="--min:180px">${[['Listings', list.length], ['Total views', list.reduce((s, l) => s + l.views, 0)], ['Saves', list.reduce((s, l) => s + l.saves, 0)], ['Open enquiries', open]].map(([k, v]) => html`<div class="card stat"><span>${k}</span><b>${v}</b></div>`)}</div>
  <div class="tabs"><a class="${tab === 'listings' ? 'on' : ''}" href="#/agent">Listings</a><a class="${tab === 'inquiries' ? 'on' : ''}" href="#/agent?tab=inquiries">Enquiries ${open ? html`<span class="badge warn">${open}</span>` : ''}</a></div>
  ${tab === 'listings' ? html`<div class="card flush table-wrap"><table><thead><tr><th>Listing</th><th>Price</th><th>Status</th><th>Views</th><th>Enquiries</th><th></th></tr></thead><tbody>
    ${list.map((l) => html`<tr><td><div class="row"><img src="${l.images[0] || '/img/hero.jpg'}" alt="" style="width:64px;height:48px;object-fit:cover;border-radius:8px"><div><a href="#/listing/${l.id}">${l.title}</a><div class="muted small">${l.city} · ${l.purpose}</div></div></div></td>
      <td>${money(l.price)}</td><td><span class="badge ${l.status === 'available' ? 'ok' : ''}">${l.status}</span></td><td>${l.views}</td><td>${l.inquiries}</td>
      <td class="right"><button class="btn sm" data-act="edit" data-id="${l.id}">Edit</button> <button class="btn sm ghost danger" data-act="del" data-id="${l.id}">Delete</button></td></tr>`)}
    </tbody></table></div>`
    : inq.length ? inq.map((i) => html`<div class="card mb" style="${i.handled ? 'opacity:.6' : ''}"><div class="row between"><strong>${i.name} · <a href="mailto:${i.email}">${i.email}</a> ${i.phone ? '· ' + i.phone : ''}</strong><span class="muted small">${ago(i.created_at)}</span></div>
      <p class="small muted" style="margin:4px 0">Re: ${i.title}${i.visit_date ? html` · wants to view on <b>${date(i.visit_date)}</b>` : ''}</p><p>${i.message}</p>
      <button class="btn sm" data-act="handle" data-id="${i.id}" data-v="${i.handled ? 0 : 1}">${i.handled ? 'Mark as open' : 'Mark as handled'}</button></div>`)
    : html`<div class="empty">No enquiries yet.</div>`}`);
  const reload = () => agent(_, q, el);
  const bind = (submit) => (m, close) => m.querySelector('#lf').addEventListener('submit', async (e) => {
    e.preventDefault(); const d = formData(e.target); delete d.files;
    try { const files = [...e.target.files.files]; if (files.length) d.images = await Promise.all(files.slice(0, 8).map(fileToDataUrl)); await submit(d); close(); reload(); } catch (err) { toast(err.message, 'err'); }
  });
  actions(el, {
    new: () => modal(String(listingForm()), { onMount: bind(async (d) => { await api.post('/agent/listings', d); toast('Listing published'); }) }),
    edit: (b) => { const l = list.find((x) => x.id === +b.dataset.id); modal(String(listingForm(l)), { onMount: bind(async (d) => { await api.put('/agent/listings/' + l.id, d); toast('Listing updated'); }) }); },
    del: async (b) => { if (!confirm('Delete this listing?')) return; await api.del('/agent/listings/' + b.dataset.id); toast('Listing deleted'); reload(); },
    handle: async (b) => { await api.put('/agent/inquiries/' + b.dataset.id, { handled: b.dataset.v === '1' }); reload(); },
  });
}

UI.router({
  '/': home, '/search': search, '/listing/:id': listing, '/saved': saved, '/agent': agent,
  '/profile': () => { const u = requireUser(); return html`<section class="auth-card card row">${UI.avatar(u, 56)}<div><h2 style="margin:0">${u.name}</h2><span class="muted">${u.email}</span> <span class="badge info">${u.role}</span></div></section>`; },
  '/login': () => authView({ title: 'Welcome back', demo: [{ label: 'House hunter', email: 'user@nestfinder.test' }, { label: 'Agent', email: 'agent@nestfinder.test' }], onDone: () => (location.hash = UI.user.role === 'agent' ? '#/agent' : '#/') }),
  '/register': () => authView({ mode: 'register', roles: [{ value: 'user', label: 'Looking for a home' }, { value: 'agent', label: 'Agent / landlord' }], onDone: () => (location.hash = UI.user.role === 'agent' ? '#/agent' : '#/') }),
}, { before: shell });
