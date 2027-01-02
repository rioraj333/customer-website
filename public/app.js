{
const WHATSAPP = '919487732560'; // country code + number, digits only
// Real photos: put files in public/photos and name them here. Rooms use the exact room name.
// Example: rooms: { 'Deluxe Suite': 'deluxe.jpg' }, gallery: [['front.jpg', 'The hotel at night']]
const PHOTOS = {
  page: { hero: 'hotel-night.jpg' },
  rooms: {},
  gallery: [['hotel-day.jpg', 'The front of Amuthan Elite Rooms by day'], ['corridor.jpg', 'A bright corridor with marble-look floors'], ['lounge.jpg', 'The waiting area near reception']]
};
let rooms = [], picked = null, asked = 0, busy = false;

const pic = r => PHOTOS.rooms[r.name] ? `<img src="/photos/${esc(PHOTOS.rooms[r.name])}" alt="">` : `<i>${bedText(r.beds)}<small>Photo coming soon</small></i>`;
document.querySelectorAll('[data-photo]').forEach(im => { const f = PHOTOS.page[im.dataset.photo]; if (f) { im.onerror = () => { im.hidden = true; }; im.src = '/photos/' + f; im.hidden = false; } });
$('photos').hidden = !PHOTOS.gallery.length; $('drawn').hidden = !!Object.keys(PHOTOS.rooms).length;
$('gallery').innerHTML = PHOTOS.gallery.map(([f, t]) => `<img src="/photos/${esc(f)}" alt="${esc(t)}" >`).join('');
$('gallery').querySelectorAll('img').forEach(im => { im.onerror = () => { im.remove(); $('photos').hidden = !$('gallery').children.length; }; });
$('five').innerHTML = [1, 1, 1, 1, .8].map((f, i) => `<svg viewBox="0 0 24 24"><defs><linearGradient id="st${i}"><stop offset="${f}" stop-color="#cfae68"/><stop offset="${f}" stop-color="#4b7061"/></linearGradient></defs><path fill="url(#st${i})" d="M12 2l3 7 7 .6-5.400 4.800L18.300 22 12 18l-6.300 4 1.700-7.600L2 9.600 9 9z"/></svg>`).join('');
const top = () => $('bar').classList.toggle('on', scrollY > 40); addEventListener('scroll', top, { passive: true }); top();
$('guests').innerHTML = Array.from({ length: 12 }, (_, i) => `<option${i === 1 ? ' selected' : ''}>${i + 1}</option>`).join('');
$('count').innerHTML = Array.from({ length: 5 }, (_, i) => `<option>${i + 1}</option>`).join('');
$('bars').innerHTML = [['Clean rooms', 6], ['Comfortable stay', 6], ['Ambience', 5], ['Helpful staff', 3]].map(([n, v]) => `<div><span>${n}</span><i style="--v:${v / 6 * 100}%"></i><b>${v} reviews</b></div>`).join('');

$('in').value = add(indiaToday(), 1); $('out').value = add(indiaToday(), 2);
const qty = () => +$('count').value, guests = () => +$('guests').value;
const problem = () => {
  const a = $('in').value, b = $('out').value;
  return !a || !b ? 'Choose your check-in and check-out dates.' : a < indiaToday() ? 'Check-in can’t be in the past.' : nightsOf(a, b) < 1 ? 'Check-out must be after check-in.' : nightsOf(a, b) > 30 ? 'For stays longer than 30 nights, please call us.' : qty() > guests() ? 'You have more rooms than guests.' : '';
};
const fits = r => r.free >= qty() && !(r.sleeps && guests() > r.sleeps * qty());
const rows = x => x.map(([a, b], i) => `<div${i === x.length - 1 ? ' class="sum"' : ''}><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('');
const stay = b => [['Room', b.room + (b.qty > 1 ? ' × ' + b.qty : '')], ['Check-in', show(b.checkin) + ', 12 PM'], ['Check-out', show(b.checkout) + ', 11 AM'], ['Stay', plural(nightsOf(b.checkin, b.checkout), 'night') + ', ' + plural(b.guests, 'guest')], ['Total, pay at the hotel', inr(b.total)]];

const summary = () => {
  const r = rooms.find(x => x.id === picked);
  $('sum').innerHTML = r ? rows(stay({ room: r.name, qty: qty(), checkin: $('in').value, checkout: $('out').value, guests: guests(), total: r.rate * qty() * nightsOf($('in').value, $('out').value) })) : '';
  $('go').disabled = busy || !r;
};
const draw = () => {
  if (!rooms.some(r => r.id === picked && fits(r))) picked = rooms.find(fits)?.id ?? null;
  $('list').innerHTML = rooms.map((r, i) => {
    const ok = fits(r), why = !r.free ? 'Full on these dates' : r.free < qty() ? `Only ${r.free} left` : !ok ? `Sleeps ${r.sleeps} in each room` : r.id === picked ? 'Selected' : r.free === 1 ? 'Last room' : '';
    return `<label class="room${ok ? '' : ' full'}"><input type="radio" name="room" id="room-${r.id}" value="${r.id}"${r.id === picked ? ' checked' : ''}${ok ? '' : ' disabled'}><span class="pic">${pic(r)}</span><span class="info"><span><h3>${esc(r.name)}</h3><small>${bedText(r.beds)}${r.sleeps ? ', sleeps ' + r.sleeps : ''}</small></span><span class="rate"><b>${inr(r.rate)}</b>per night</span></span><span class="flag${why === 'Selected' ? ' pick' : ''}">${why}</span></label>`;
  }).join('') + (picked === null ? '' : `<div id="next"><p>Your choice</p><h3>${esc(rooms.find(r => r.id === picked).name)}</h3><a class="btn gold" href="#you">Enter your details</a></div>`);
  $('wait').textContent = rooms.length && picked === null ? 'No room fits these dates and guests. Try other dates, or call us.' : '';
  summary();
};
const load = async () => {
  const me = ++asked, bad = problem();
  $('in').min = indiaToday(); $('out').min = $('in').value ? add($('in').value, 1) : indiaToday();
  $('dateErr').textContent = '';
  if (bad) { picked = null; rooms = []; $('list').innerHTML = ''; summary(); $('wait').textContent = $('dateErr').textContent = bad; return; }
  $('wait').textContent = 'Checking rooms…'; $('go').disabled = true;
  try {
    const r = await api(`availability?in=${$('in').value}&out=${$('out').value}`);
    if (me !== asked) return;
    rooms = r.rooms; draw();
  } catch (e) { if (me === asked) { rooms = []; picked = null; $('list').innerHTML = ''; summary(); $('wait').textContent = e.message; } }
};
$('in').addEventListener('change', () => { if ($('in').value && $('out').value <= $('in').value) $('out').value = add($('in').value, 1); });
for (const i of ['in', 'out', 'guests', 'count']) $(i).addEventListener('change', load);
$('list').addEventListener('change', e => { picked = +e.target.value; draw(); $('room-' + picked).focus({ preventScroll: true }); });
$('dates').addEventListener('submit', e => { e.preventDefault(); if (!problem()) $('rooms').scrollIntoView(); else $('dateErr').textContent = problem(); });
$('you').addEventListener('submit', async e => {
  e.preventDefault();
  if (busy || picked === null) return;
  const fail = (id, t) => { $('youErr').textContent = t; if (id) $(id).focus(); };
  if (!$('who').value.trim()) return fail('who', 'Enter your name.');
  if ($('tel').value.replace(/\D/g, '').length < 10) return fail('tel', 'Enter a mobile number with at least 10 digits.');
  fail('', ''); busy = true; $('go').disabled = true; $('go').textContent = 'Booking…';
  try {
    const b = await api('book', { type: picked, qty: qty(), guests: guests(), checkin: $('in').value, checkout: $('out').value, name: $('who').value, phone: $('tel').value, arrival: $('eta').value, note: $('note').value, website: $('website').value });
    $('code').textContent = b.ref; $('done').innerHTML = rows(stay(b));
    $('wa').href = 'https://wa.me/' + WHATSAPP + '?text=' + encodeURIComponent(`Hello Amuthan Elite Rooms, I booked on your website.\nBooking code: ${b.ref}\nName: ${b.name}\n` + stay(b).map(x => x.join(': ')).join('\n'));
    $('ask').hidden = true; $('sent').hidden = false; $('sent').focus({ preventScroll: true }); $('you').scrollIntoView({ block: 'nearest' });
    $('note').value = '';
  } catch (x) { fail('', x.message); if (x.status === 409) await load(); }
  busy = false; $('go').textContent = 'Book this room'; summary();
});
$('again').addEventListener('click', () => { $('sent').hidden = true; $('ask').hidden = false; load(); $('rooms').scrollIntoView(); });
$('look').addEventListener('submit', async e => {
  e.preventDefault();
  try {
    const b = await api('lookup', { ref: $('ref').value, phone: $('ltel').value });
    $('found').innerHTML = `<b>${{ new: 'Room held. The hotel has not confirmed it yet.', confirmed: 'Confirmed. We look forward to your stay.', cancelled: 'This booking is cancelled.' }[b.status]}</b><dl>${rows(stay(b))}</dl>`;
  } catch (x) { $('found').textContent = x.message; }
});
load();
}
