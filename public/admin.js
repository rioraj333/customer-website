{
let D = null, tab = 'today', from = '';
const tabs = [...document.querySelectorAll('[data-t]')];
const LABEL = { new: 'Waiting', confirmed: 'Confirmed', cancelled: 'Cancelled', blocked: 'Blocked' };

const card = (b, brief) => `<div class="b"><div><strong>${esc(b.name)}</strong> <span class="tag ${b.status}">${LABEL[b.status]}</span>${b.phone ? `<small><a href="tel:+${esc(b.phone)}">+${esc(b.phone)}</a></small>` : ''}<small>Code ${esc(b.ref)}, from ${b.source === 'staff' ? 'staff' : 'the website'}</small></div>
<div>${esc(b.room)}${b.qty > 1 ? ' × ' + b.qty : ''}<small>${show(b.checkin)} to ${show(b.checkout)}, ${plural(nightsOf(b.checkin, b.checkout), 'night')}</small></div>
<div>${b.status === 'blocked' ? '' : `${inr(b.total)}<small>${plural(b.guests, 'guest')}${b.arrival ? ', arriving ' + esc(b.arrival) : ''}</small>`}${b.note ? `<small>Note: ${esc(b.note)}</small>` : ''}</div>
<div class="acts">${b.status === 'new' ? `<button class="btn" data-id="${b.id}" data-to="confirmed">Confirm</button>` : ''}${b.phone && !brief && b.status !== 'cancelled' ? `<a class="btn line" target="_blank" rel="noopener" href="https://wa.me/${esc(b.phone)}?text=${encodeURIComponent(b.status === 'confirmed' ? `Hello ${b.name}, your room at Amuthan Elite Rooms is confirmed.\nBooking code: ${b.ref}\n${b.room}, ${show(b.checkin)} to ${show(b.checkout)}\nTotal: ${inr(b.total)}` : `Hello ${b.name}, this is Amuthan Elite Rooms about your booking ${b.ref}.`)}">WhatsApp</a>` : ''}${!brief && b.status !== 'cancelled' && b.checkout >= D.today ? `<button class="btn red" data-id="${b.id}" data-to="cancelled">${b.status === 'blocked' ? 'Unblock' : 'Cancel'}</button>` : ''}</div></div>`;
const put = (id, list, none, brief) => $(id).innerHTML = list.map(b => card(b, brief)).join('') || `<p class="empty">${none}</p>`;

const drawList = () => {
  const q = $('q').value.trim().toLowerCase(), f = $('f').value, dig = q.replace(/\D/g, '');
  const test = { up: b => b.checkout >= D.today && b.status !== 'cancelled', new: b => b.status === 'new', past: b => b.checkout < D.today && b.status !== 'cancelled', cancelled: b => b.status === 'cancelled', all: () => true }[f];
  put('rows', D.bookings.filter(b => test(b) && (!q || (b.name + ' ' + b.ref).toLowerCase().includes(q) || (dig.length > 2 && b.phone.includes(dig)))), 'No bookings here.');
};
const typeForm = t => {
  const n = k => t.beds.split(k).length - 1;
  return `<form class="type" data-type="${t.id || ''}"><label>Room name<input name="name" value="${esc(t.name)}"></label><label>Rate per night (₹)<input name="rate" type="number" min="1" value="${t.rate}"></label><label>How many rooms<input name="units" type="number" min="0" value="${t.units}"></label><label>Sleeps (each)<input name="sleeps" type="number" min="1" value="${t.sleeps ?? ''}" placeholder="Not set"></label><div class="beds">${Object.entries(BED).map(([k, v]) => `<label>${v[0].toUpperCase() + v.slice(1)} beds<input name="${k}" type="number" min="0" max="6" value="${n(k)}"></label>`).join('')}</div><div class="end"><label><input name="active" type="checkbox"${t.active ? ' checked' : ''}>Show on website</label><button class="btn">${t.id ? 'Save' : 'Add room type'}</button><span role="status"></span></div></form>`;
};
const drawTypes = () => $('tl').innerHTML = D.types.map(typeForm).join('') + '<h3>New room type</h3>' + typeForm({ name: '', beds: 'D', rate: '', units: 1, active: 1 });
const draw = () => {
  const live = D.bookings.filter(b => b.status === 'new' || b.status === 'confirmed'), t = D.today;
  const fresh = D.bookings.filter(b => b.status === 'new' && b.checkout >= t);
  $('tday').textContent = show(t);
  const col = (h, l, name, list, none, brief) => { $(h).innerHTML = `<b>${list.length}</b>${name}`; put(l, list, none, brief); };
  $('newN').textContent = `Waiting for you to confirm (${fresh.length})`; put('newL', fresh, 'Nothing is waiting.');
  col('arrN', 'arr', 'Arriving', live.filter(b => b.checkin === t), 'No arrivals today.', true);
  col('stayN', 'stayL', 'Staying on', live.filter(b => b.checkin < t && b.checkout > t), 'No one is mid-stay.', true);
  col('depN', 'dep', 'Leaving', live.filter(b => b.checkout === t), 'No departures today.', true);
  document.title = (fresh.length ? `(${fresh.length}) ` : '') + 'Staff bookings, Amuthan Elite Rooms';
  drawList();
  const days = Array.from({ length: 14 }, (_, i) => add(D.from, i)), free = new Map(D.calendar.map(c => [c.id + c.d, c.free]));
  $('grid').innerHTML = `<tr><th>Room</th>${days.map(d => `<th>${day(d).toLocaleDateString('en-IN', { weekday: 'short' })}<br>${day(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</th>`).join('')}</tr>` + D.types.filter(x => x.active).map(x => `<tr><th>${esc(x.name)}</th>${days.map(d => { const f = free.get(x.id + d); return `<td class="${f > 0 ? '' : 'no'}">${Math.max(0, f)}</td>`; }).join('')}</tr>`).join('');
  const keep = $('aType').value;
  $('aType').innerHTML = D.types.filter(x => x.active).map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join(''); if (keep) $('aType').value = keep;
  $('fresh').textContent = 'Updated ' + new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
};
const go = t => { tab = t; for (const b of tabs) { b.setAttribute('aria-selected', b.dataset.t === t); $(b.dataset.t).hidden = b.dataset.t !== t; } };
const fail = e => { if (e.status === 401) { $('app').hidden = true; $('login').hidden = false; $('pw').focus(); } else $('err').textContent = e.message; };
// Room forms are redrawn only when asked, so the minute refresh never wipes what staff are typing
const load = async types => { try { D = await api('admin/data?from=' + from); from = D.from; $('err').textContent = ''; $('login').hidden = true; $('app').hidden = false; draw(); if (types) drawTypes(); } catch (e) { fail(e); } };

for (const b of tabs) b.addEventListener('click', () => go(b.dataset.t));
$('login').addEventListener('submit', async e => { e.preventDefault(); try { await api('admin/login', { password: $('pw').value }); $('pw').value = ''; $('pwErr').textContent = ''; await load(true); } catch (x) { $('pwErr').textContent = x.message; } });
$('eye').addEventListener('click', () => { const on = $('pw').type === 'password'; $('pw').type = on ? 'text' : 'password'; $('eye').textContent = on ? 'Hide' : 'Show'; $('eye').setAttribute('aria-pressed', on); });
$('logout').addEventListener('click', async () => { try { await api('admin/logout', {}); location.reload(); } catch (e) { fail(e); } });
$('refresh').addEventListener('click', () => load());
$('q').addEventListener('input', drawList); $('f').addEventListener('change', drawList);
$('prev').addEventListener('click', () => { from = add(from, -14); load(); }); $('next').addEventListener('click', () => { from = add(from, 14); load(); });
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-to]'); if (!b) return;
  if (b.dataset.to === 'cancelled' && !b.dataset.sure) { const t = b.textContent; b.dataset.sure = 1; b.textContent = 'Tap again to ' + t.toLowerCase(); setTimeout(() => { delete b.dataset.sure; b.textContent = t; }, 4000); return; }
  b.disabled = true;
  try { await api('admin/status', { id: +b.dataset.id, status: b.dataset.to }); await load(); } catch (x) { await load(); fail(x); }
});
$('aKind').addEventListener('change', () => document.querySelectorAll('.g').forEach(x => x.hidden = !!$('aKind').value));
$('aIn').value = indiaToday(); $('aOut').value = add(indiaToday(), 1);
$('aIn').addEventListener('change', () => { if ($('aIn').value && $('aOut').value <= $('aIn').value) $('aOut').value = add($('aIn').value, 1); });
$('addF').addEventListener('submit', async e => {
  e.preventDefault(); const b = e.submitter; if (b) b.disabled = true;
  try {
    const r = await api('admin/bookings', { status: $('aKind').value, type: +$('aType').value, qty: +$('aQty').value, checkin: $('aIn').value, checkout: $('aOut').value, guests: +$('aGuests').value, name: $('aName').value, phone: $('aTel').value, note: $('aNote').value });
    $('aErr').textContent = ''; $('aQty').value = 1; for (const i of ['aName', 'aTel', 'aNote']) $(i).value = '';
    await load(); $('f').value = 'all'; $('q').value = r.ref; drawList(); go('list');
  } catch (x) { x.status === 401 ? fail(x) : $('aErr').textContent = x.message; }
  if (b) b.disabled = false;
});
$('tl').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, v = n => f.elements[n].value, s = f.querySelector('[role=status]');
  try {
    await api('admin/types', { id: +f.dataset.type || 0, name: v('name'), rate: v('rate'), units: v('units'), sleeps: v('sleeps'), active: f.elements.active.checked, beds: Object.keys(BED).map(k => k.repeat(Math.min(9, +v(k) || 0))).join('') });
    s.className = ''; s.textContent = 'Saved'; await load(!f.dataset.type);
  } catch (x) { s.className = 'err'; s.textContent = x.message; if (x.status === 401) fail(x); }
});
setInterval(() => { if (D && !$('app').hidden && !document.hidden) load(); }, 60000);
go('today'); load(true);
}
