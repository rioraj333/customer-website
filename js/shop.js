{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const rs = n => '₹' + Math.round(n).toLocaleString('en-IN');
const store = {get(k, d) { try { return JSON.parse(localStorage.getItem('bakery_' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('bakery_' + k, JSON.stringify(v)); } catch {} }};
const product = id => PRODUCTS.find(p => p.id === id);

// ---------- dates and times (always the visitor's local date) ----------
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const day = n => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const nice = s => new Date(s + 'T00:00').toLocaleDateString('en-IN', {weekday: 'long', day: 'numeric', month: 'long'});
const hour = h => (h % 12 || 12) + (h < 12 ? ' am' : ' pm');
const slotName = s => `${hour(s.from)} to ${hour(s.to)}`;
const openSlots = date => SHOP.slots.filter(s => date > iso(day(0)) || (date === iso(day(0)) && s.from >= new Date().getHours() + new Date().getMinutes() / 60 + SHOP.hoursNotice));
const needDays = items => Math.max(0, ...items.map(l => product(l.id).days));
function earliest(items) { let n = needDays(items); if (!openSlots(iso(day(n))).length) n++; return iso(day(n)); }

// ---------- prices ----------
const unit = l => { const p = product(l.id), s = p.sizes[l.size]; return s.price + (p.egg === 'choice' && l.egg === 'Eggless' ? Math.round(SHOP.egglessPerKg * (s.kg || 1)) : 0); };
const describe = l => { const p = product(l.id); return [p.sizes[l.size].name, l.egg, l.msg && `Message: "${l.msg}"`].filter(Boolean); };
let cart = store.get('cart', []);
if (!Array.isArray(cart)) cart = [];
cart = cart.filter(l => l && product(l.id)?.sizes[l.size] && l.qty > 0);
const sub = () => cart.reduce((n, l) => n + unit(l) * l.qty, 0);
let form = {how: 'Delivery', name: '', phone: '', area: '', address: '', date: '', slot: '', note: '', ...store.get('form', {})};
function fee() {
  if (form.how === 'Pickup') return 0;
  if (SHOP.freeAbove && sub() >= SHOP.freeAbove) return 0;
  return SHOP.areas.find(a => a.name === form.area)?.fee ?? null;
}
function save() { store.set('cart', cart); $('count').textContent = cart.reduce((n, l) => n + l.qty, 0); }
let timer; const toast = t => { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(timer); timer = setTimeout(() => $('toast').classList.remove('on'), 2200); };

// ---------- menu ----------
let cat = '', eggless = false;
function menu() {
  $('cats').innerHTML = [['', 'Everything'], ...CATS].map(([k, n]) => `<button type="button" data-cat="${k}" aria-pressed="${k === cat}">${n}</button>`).join('');
  $('eggless').setAttribute('aria-pressed', eggless);
  const words = $('q').value.toLowerCase().split(/\s+/).filter(Boolean);
  const list = PRODUCTS.filter(p => (!cat || p.cat === cat) && (!eggless || p.egg !== 'yes') && words.every(w => `${p.name} ${p.text}`.toLowerCase().includes(w)));
  $('grid').innerHTML = list.map(p => `<article class="card"><button class="pic" type="button" data-item="${p.id}" aria-label="${esc(p.name)}, see options"><img src="img/${p.img}.webp" alt="${esc(p.alt || p.name)}" width="640" height="640" loading="lazy"></button>
    <h3>${esc(p.name)}</h3><p>${esc(p.text)}</p><div class="buy"><span><strong>${rs(p.sizes[0].price)}</strong> <small>${esc(p.sizes[0].name)}</small></span><button class="add" type="button" data-item="${p.id}">Choose<span class="sr"> ${esc(p.name)}</span></button></div></article>`).join('')
    || '<p class="none">Nothing on the menu matches that. <button class="add" type="button" id="reset">Show everything</button></p>';
}

// ---------- choosing an item ----------
let pick;
function openItem(id) { const p = product(id); pick = {id, size: 0, egg: p.egg === 'choice' ? 'Eggless' : '', msg: '', qty: 1}; drawItem(); $('item').showModal(); }
function drawItem() {
  const p = product(pick.id), first = earliest([pick]);
  const opts = (name, list, on) => `<div class="opts">${list.map(([v, t]) => `<button type="button" id="${name}${v}" data-k="${name}" data-v="${v}" aria-pressed="${v === on}">${t}</button>`).join('')}</div>`;
  $('item').innerHTML = `<button class="x" type="button" data-close aria-label="Close">×</button><div class="pd"><div class="ph"><img src="img/${p.img}.webp" alt="${esc(p.alt || p.name)}" width="640" height="640">${p.message ? '<div class="ice" id="ice" hidden aria-hidden="true"></div>' : ''}</div><form>
    <div><h2 id="iName">${esc(p.name)}</h2><p>${esc(p.text)}</p></div>
    <fieldset><legend>Size</legend>${opts('size', p.sizes.map((s, i) => [i, `${esc(s.name)} <small>${rs(s.price)}</small>`]), pick.size)}</fieldset>
    ${p.egg === 'choice' ? `<fieldset><legend>Sponge</legend>${opts('egg', [['Eggless', 'Eggless'], ['With egg', 'With egg']], pick.egg)}</fieldset>` : `<p>${p.egg === 'none' ? 'This item is always eggless.' : 'This item contains egg.'}</p>`}
    ${p.message ? `<label for="msg">Message on the cake (optional)<input id="msg" maxlength="30" value="${esc(pick.msg)}" placeholder="Happy birthday Anu"></label>` : ''}
    <p class="fine">Earliest: ${nice(first)}</p>
    <div class="sum"><div class="qty"><button type="button" data-q="-1" aria-label="One less">−</button><b id="iQty">${pick.qty}</b><button type="button" data-q="1" aria-label="One more">+</button></div><strong id="iTot">${rs(unit(pick) * pick.qty)}</strong><button class="btn">Add to box</button></div></form></div>`;
  ice(true);
}
// the message, written in icing on a plaque over the picture. Only new letters are animated.
let iced = '';
function ice(still) {
  const box = $('ice'); if (!box) return;
  const t = pick.msg, keep = still ? t.length : [...t].findIndex((c, i) => c !== iced[i]);
  box.hidden = !t.trim();
  box.innerHTML = t.split(/( )/).reduce((o, w) => { o.html += w === ' ' ? ' ' : `<span>${[...w].map((c, i) => `<b${keep >= 0 && o.n + i >= keep ? ' class="new"' : ''}>${esc(c)}</b>`).join('')}</span>`; o.n += w.length; return o; }, {html: '', n: 0}).html;
  iced = t;
}
$('item').addEventListener('click', e => {
  const o = e.target.closest('[data-k]'), q = e.target.closest('[data-q]');
  if (o) { pick[o.dataset.k] = o.dataset.k === 'size' ? +o.dataset.v : o.dataset.v; drawItem(); $(o.id).focus(); }
  if (q) { pick.qty = Math.min(50, Math.max(1, pick.qty + +q.dataset.q)); $('iQty').textContent = pick.qty; $('iTot').textContent = rs(unit(pick) * pick.qty); }
});
$('item').addEventListener('input', e => { if (e.target.id === 'msg') { pick.msg = e.target.value; ice(); } });
$('item').addEventListener('submit', e => {
  e.preventDefault(); pick.msg = pick.msg.trim();
  const same = cart.find(l => ['id', 'size', 'egg', 'msg'].every(k => l[k] === pick[k]));
  if (same) same.qty = Math.min(50, same.qty + pick.qty); else cart.push({...pick});
  const from = $('item').querySelector('img').getBoundingClientRect(), src = $('item').querySelector('img').src;
  save(); $('item').close(); window.fly?.(src, from); toast(`${product(pick.id).name} added to your box`);
});

// ---------- the box and checkout ----------
function fixTimes() {
  const min = earliest(cart), max = iso(day(SHOP.daysAhead));
  if (!form.date || form.date < min || form.date > max) form.date = min;
  if (!openSlots(form.date).some(s => slotName(s) === form.slot)) form.slot = '';
  return [min, max];
}
function drawCart() {
  const c = $('cart');
  if (!cart.length) { c.innerHTML = '<div class="cart"><button class="x" type="button" data-close aria-label="Close">×</button><h2 id="cTitle">Your box</h2><div class="empty"><p>Your box is empty.</p><button class="btn" type="button" data-close>Choose something</button></div></div>'; return; }
  const [min, max] = fixTimes(), f = fee(), home = form.how === 'Delivery';
  c.innerHTML = `<div class="cart"><button class="x" type="button" data-close aria-label="Close">×</button><h2 id="cTitle">Your box</h2>
    ${cart.map((l, i) => `<div class="li"><img src="img/${product(l.id).img}.webp" alt="" width="76" height="76"><div><h3>${esc(product(l.id).name)}</h3><p>${describe(l).map(esc).join('<br>')}</p><div class="qty"><button type="button" id="m${i}" data-n="${i}" data-d="-1" aria-label="One less">−</button><b>${l.qty}</b><button type="button" id="p${i}" data-n="${i}" data-d="1" aria-label="One more">+</button></div></div><div><strong>${rs(unit(l) * l.qty)}</strong><button class="rm" type="button" data-rm="${i}">Remove</button></div></div>`).join('')}
    <form id="order" novalidate>
      <fieldset><legend>How would you like it?</legend><div class="opts">${['Delivery', 'Pickup'].map(h => `<button type="button" id="how${h}" data-how="${h}" aria-pressed="${h === form.how}">${h}</button>`).join('')}</div></fieldset>
      <div class="row"><label>Date<input type="date" id="date" min="${min}" max="${max}" value="${form.date}"></label>
      <label>Time<select id="slot"><option value="">Choose a time</option>${openSlots(form.date).map(s => `<option ${slotName(s) === form.slot ? 'selected' : ''}>${slotName(s)}</option>`).join('')}</select></label></div>
      ${needDays(cart) ? `<p class="fine">Your cake is made to order, so the earliest day is ${nice(min)}.</p>` : ''}
      <div class="row"><label>Your name<input id="name" autocomplete="name" maxlength="60" value="${esc(form.name)}"></label><label>Phone<input id="phone" type="tel" autocomplete="tel" maxlength="16" value="${esc(form.phone)}"></label></div>
      ${home ? `<label>Area<select id="area"><option value="">Choose your area</option>${SHOP.areas.map(a => `<option ${a.name === form.area ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>
      <label>Address<textarea id="address" rows="2" maxlength="250" autocomplete="street-address">${esc(form.address)}</textarea></label>` : `<p>Pick up from ${esc(SHOP.address)}.</p>`}
      <label>Note for the baker (optional)<input id="note" maxlength="200" value="${esc(form.note)}"></label>
      <div class="tot"><div><span>Items</span><span>${rs(sub())}</span></div><div><span>${home ? 'Delivery' : 'Pickup'}</span><span>${f === null ? 'Choose your area' : f ? rs(f) : 'Free'}</span></div><div class="all"><span>Total</span><span id="total">${rs(sub() + (f || 0))}</span></div></div>
      <p class="err" id="cErr" role="alert"></p><button class="btn wide">Order on WhatsApp</button><p class="fine">No payment now. We confirm your order and share the UPI details on WhatsApp.</p>
    </form></div>`;
}
function redraw(focus) { const y = $('cart').scrollTop; drawCart(); $('cart').scrollTop = y; if (focus) $(focus)?.focus(); }
$('cart').addEventListener('click', e => {
  const n = e.target.closest('[data-n]'), r = e.target.closest('[data-rm]'), h = e.target.closest('[data-how]');
  if (n) { const l = cart[n.dataset.n]; l.qty = Math.min(50, l.qty + +n.dataset.d); if (l.qty < 1) cart.splice(n.dataset.n, 1); save(); redraw(n.id); }
  if (r) { cart.splice(r.dataset.rm, 1); save(); redraw(); }
  if (h) { form.how = h.dataset.how; store.set('form', form); redraw(h.id); }
});
$('cart').addEventListener('input', e => { if (e.target.id in form) { form[e.target.id] = e.target.value; store.set('form', form); } });
$('cart').addEventListener('change', e => { if (['date', 'area'].includes(e.target.id)) redraw(e.target.id); });
$('cart').addEventListener('submit', e => {
  e.preventDefault();
  const was = form.slot; fixTimes();
  const fail = (id, t) => { if (was && !form.slot) redraw(); $('cErr').textContent = t; $(id)?.focus(); };
  if (!form.slot) return fail('slot', was ? 'That time has passed. Please choose another time.' : 'Please choose a time.');
  if (form.name.trim().length < 2) return fail('name', 'Please enter your name.');
  if (!/^(\+?91)?[6-9]\d{9}$/.test(form.phone.replace(/[\s()-]/g, ''))) return fail('phone', 'Please enter a 10-digit mobile number.');
  if (form.how === 'Delivery' && !form.area) return fail('area', 'Please choose your area.');
  if (form.how === 'Delivery' && form.address.trim().length < 5) return fail('address', 'Please enter your address.');
  const f = fee(), t = [`Hi ${SHOP.name}, I would like to order:`, ''];
  cart.forEach((l, i) => t.push(`${i + 1}. ${product(l.id).name} x ${l.qty}, ${rs(unit(l) * l.qty)}`, ...describe(l).map(d => '   ' + d)));
  t.push('', `Items: ${rs(sub())}`, `${form.how}: ${f ? rs(f) : 'Free'}`, `Total: ${rs(sub() + f)}`, '', `${form.how} on ${nice(form.date)}, ${form.slot}`, `Name: ${form.name.trim()}`, `Phone: ${form.phone.trim()}`);
  if (form.how === 'Delivery') t.push(`Address: ${form.address.trim()}, ${form.area}`);
  if (form.note.trim()) t.push(`Note: ${form.note.trim()}`);
  $('cart').close(); send(t.join('\n'), true);
});

// ---------- WhatsApp ----------
function send(text, order) {
  const demo = !SHOP.whatsapp;
  $('sent').innerHTML = `<div class="sent"><button class="x" type="button" data-close aria-label="Close">×</button><h2 id="sTitle">${demo ? 'The bakery gets this on WhatsApp' : 'Send your message'}</h2><pre></pre>
    ${demo ? '<p>This is a demo shop, so nothing has been sent.</p>' : `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${SHOP.whatsapp}?text=${encodeURIComponent(text)}">Open WhatsApp</a><p>Tap Send in WhatsApp to finish.</p>`}
    ${order ? '<button class="btn line" type="button" id="fresh">Empty my box</button>' : ''}</div>`;
  $('sent').querySelector('pre').textContent = text; $('sent').showModal();
}
$('sent').addEventListener('click', e => { if (e.target.id === 'fresh') { cart = []; save(); $('sent').close(); toast('Your box is empty'); } });
$('ask').addEventListener('submit', e => {
  e.preventDefault(); const v = id => $(id).value.trim();
  $('aErr').textContent = !v('aIdea') ? 'Please tell us your idea.' : !v('aDate') ? 'Please choose the date you need it.' : v('aDate') < iso(day(0)) ? 'That date has passed. Please choose another.' : '';
  if ($('aErr').textContent) return;
  send([`Hi ${SHOP.name}, I would like a custom cake.`, '', `Occasion: ${v('aFor')}`, `Needed on: ${nice(v('aDate'))}`, v('aGuests') && `Guests: ${v('aGuests')}`, `Sponge: ${v('aEgg')}`, `Idea: ${v('aIdea')}`].filter((x, i) => x || i === 1).join('\n'));
});

// keep a half-written enquiry if the page is reloaded
const draft = store.get('ask', {}), askIds = ['aFor', 'aDate', 'aGuests', 'aEgg', 'aIdea'];
askIds.forEach(id => { if (draft[id]) $(id).value = draft[id]; });
$('ask').addEventListener('input', () => store.set('ask', Object.fromEntries(askIds.map(id => [id, $(id).value]))));

// ---------- page ----------
document.addEventListener('click', e => {
  const i = e.target.closest('[data-item]'), c = e.target.closest('[data-cat]');
  if (i) { iced = ''; openItem(i.dataset.item); }
  if (c) { cat = c.dataset.cat; menu(); window.popCards?.(); document.querySelector(`[data-cat="${cat}"]`).focus(); }
  if (e.target.closest('[data-close]') || e.target.tagName === 'DIALOG') e.target.closest('dialog').close();
  if (e.target.id === 'reset') { cat = ''; eggless = false; $('q').value = ''; menu(); }
});
$('eggless').addEventListener('click', () => { eggless = !eggless; menu(); window.popCards?.(); });
$('q').addEventListener('input', menu);
$('openCart').addEventListener('click', () => { drawCart(); $('cart').showModal(); });
$('shopName').textContent = SHOP.name; $('addr').textContent = SHOP.address; $('hours').textContent = 'Open ' + SHOP.hours[0].toLowerCase() + SHOP.hours.slice(1);
$('tel').textContent = SHOP.phone; $('tel').href = 'tel:' + SHOP.phone.replace(/\s/g, '');
$('freeLine').textContent = SHOP.freeAbove ? `Free delivery on orders of ${rs(SHOP.freeAbove)} or more` : 'Delivery charge by area';
$('fees').innerHTML = SHOP.areas.map(a => `<li><span>${esc(a.name)}</span><b>${rs(a.fee)}</b></li>`).join('') + '<li><span>Pickup from the bakery</span><b>Free</b></li>';
$('foot').textContent = SHOP.name + (SHOP.whatsapp ? '' : '. Demo website: the shop, menu and prices are samples.');
$('credits').innerHTML = CREDITS.map(c => `<li>${esc(c)}</li>`).join('');
$('aDate').min = iso(day(1));
const cakeDay = earliest([{id: PRODUCTS.find(p => p.cat === 'cakes').id}]);
$('soon').textContent = `Order now and get your cake from ${nice(cakeDay)}.`;
menu(); save();
window.bakery = {openItem, price: id => `from ${rs(product(id).sizes[0].price)}`, name: id => product(id).name};
}
