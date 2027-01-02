{
const WHATSAPP = '918667552502'; // country code + number, digits only
// Real photos: put files in public/photos and name them here. Rooms use the exact room name.
// Example: rooms: { 'Deluxe Suite': 'deluxe.jpg' }, gallery: [['front.jpg', 'The hotel at night']]
const PHOTOS = { rooms: {}, gallery: [] };
let rooms = [], picked = null, asked = 0, busy = false;

const W = { K: 112, Q: 98, D: 88, S: 58 };
const LOOK = [['#f6e2b8', '#0f6a74'], ['#f3d3a4', '#a4492b'], ['#f8e9cb', '#d98a1f'], ['#efd6ae', '#7a2f3b'], ['#f5dfc0', '#4b8a83']];
const scene = (b, i) => { // drawing of the room, with the right number and size of beds
  const [wall, runner] = LOOK[i % LOOK.length], sheet = '#fff', cover = '#fbf7ee', gap = 26, need = [...b].reduce((s, k) => s + W[k], 0) + gap * (b.length - 1), z = Math.min(1, 330 / need);
  let x = -need / 2;
  const beds = [...b].map(k => {
    const w = W[k], c = x + w / 2, f = w * .58, n = k === 'S' ? 1 : 2, pw = (w - 12) / n - 4; x += w + gap;
    return `<ellipse cx="${c}" cy="75" rx="${f + 10}" ry="8" fill="#0003"/><rect x="${c - w / 2 - 5}" y="-46" width="${w + 10}" height="74" rx="9" fill="#5a2415"/><rect x="${c - w / 2 + 2}" y="-39" width="${w - 4}" height="52" rx="6" fill="#7c3a22"/>
<path d="M${c - w / 2} 6h${w}L${c + f} 44H${c - f}z" fill="${sheet}"/>${Array.from({ length: n }, (_, j) => `<rect x="${c - w / 2 + 8 + j * (pw + 4)}" y="-12" width="${pw}" height="22" rx="8" fill="#fff"/><path d="M${c - w / 2 + 12 + j * (pw + 4)} 7h${pw - 8}" stroke="#cdd9d8" stroke-width="3" stroke-linecap="round"/>`).join('')}
<path d="M${c - w / 2 - w * .03} 19h${w * 1.06}L${c + f} 44v24q0 5-5 5H${c - f + 5}q-5 0-5-5V44z" fill="${cover}"/><path d="M${c - f} 44h${2 * f}v24q0 5-5 5H${c - f + 5}q-5 0-5-5z" fill="#0001"/><path d="M${c - w * .54} 31h${w * 1.08}L${c + f} 44v17H${c - f}V44z" fill="${runner}"/><path d="M${c - f} 44h${2 * f}v17H${c - f}z" fill="#0002"/><path d="M${c - w / 2 - w * .03} 19h${w * 1.06}l${w * .02} 7H${c - w / 2 - w * .05}z" fill="${sheet}"/>`;
  }).join('');
  return `<svg viewBox="0 0 400 236" aria-hidden="true"><path d="M0 0h400v170H0z" fill="${wall}"/><path d="M0 0h400v14H0z" fill="#fff" opacity=".35"/><path d="M0 164h400v72H0z" fill="#e9e2d6"/><path d="M0 164h400v6H0z" fill="#6d2c1a"/><path d="M0 190h400M0 214h400M70 170l-26 66M160 170l-9 66M250 170l9 66M340 170l26 66" stroke="#cfc4b2" stroke-width="1.500"/>
<path d="M26 32h74v84H26z" fill="#6d2c1a"/><path d="M32 38h62v72H32z" fill="#0d5560"/><circle cx="78" cy="54" r="7" fill="#fff1cf"/><path d="M46 110V90l4-6 2-10 3-8 3-6 3 6 3 8 2 10 4 6v20z" fill="#f0b45c"/><path d="M63 38v72" stroke="#6d2c1a" stroke-width="3"/><path d="M20 28h22q4 50-14 92h-8zM106 28H84q-4 50 14 92h8z" fill="#7a2f3b"/><path d="M14 25h98v5H14z" fill="#3b1a10"/>
<path d="M200 0v22" stroke="#3b1a10" stroke-width="4"/><path d="M200 24q-34-10-66-2 0 8 66 6 66 2 66-6-32-8-66 2z" fill="#6d2c1a"/><ellipse cx="200" cy="26" rx="13" ry="7" fill="#3b1a10"/><rect x="272" y="24" width="96" height="27" rx="6" fill="#fff"/><path d="M280 43h80" stroke="#b9c9c8" stroke-width="3"/><circle cx="358" cy="32" r="2" fill="#0f9d6a"/>
<g><path d="M368 164v-28h-22v28z" fill="#5a2415"/><path d="M357 136v-18" stroke="#3b1a10" stroke-width="3"/><circle cx="357" cy="112" r="30" fill="#fff1b8" opacity=".35"/><path d="M345 120l5-20h14l5 20z" fill="#ffe08a"/></g>
<g transform="translate(200 ${146}) scale(${z})">${beds}</g></svg>`;
};
$('photos').hidden = !PHOTOS.gallery.length; $('drawn').hidden = !!Object.keys(PHOTOS.rooms).length;
$('gallery').innerHTML = PHOTOS.gallery.map(([f, t]) => `<img src="/photos/${esc(f)}" alt="${esc(t)}" loading="lazy">`).join('');
$('five').innerHTML = [1, 1, 1, 1, .8].map((f, i) => `<svg viewBox="0 0 24 24"><defs><linearGradient id="st${i}"><stop offset="${f}" stop-color="#ffc233"/><stop offset="${f}" stop-color="#f1e6cd"/></linearGradient></defs><path fill="url(#st${i})" d="M12 2l3 7 7 .6-5.400 4.800L18.300 22 12 18l-6.300 4 1.700-7.600L2 9.600 9 9z"/></svg>`).join('');
$('guests').innerHTML = Array.from({ length: 12 }, (_, i) => `<option${i === 1 ? ' selected' : ''}>${i + 1}</option>`).join('');
$('count').innerHTML = Array.from({ length: 5 }, (_, i) => `<option>${i + 1}</option>`).join('');
const bars = (id, a, m, f) => $(id).innerHTML = a.map(([n, v]) => `<div><span>${n}</span><i style="width:${v / m * 100}%">${f(v)}</i></div>`).join('');
bars('bars', [['Clean rooms', 6], ['Comfortable stay', 6], ['Ambience', 5], ['Helpful staff', 3]], 6, v => v + (v === 6 ? ' reviews' : ''));
bars('far', [['Railway station', .4], ['Bus stand', .5], ['Murugan temple', 1.7]], 1.7, v => v + ' km');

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
    return `<label class="room${ok ? '' : ' full'}"><input type="radio" name="room" id="room-${r.id}" value="${r.id}"${r.id === picked ? ' checked' : ''}${ok ? '' : ' disabled'}>${PHOTOS.rooms[r.name] ? `<img src="/photos/${esc(PHOTOS.rooms[r.name])}" alt="">` : scene(r.beds, i)}<span class="info"><span><h3>${esc(r.name)}</h3><small>${bedText(r.beds)}${r.sleeps ? ', sleeps ' + r.sleeps : ''}</small></span><span class="rate"><b>${inr(r.rate)}</b>per night</span></span><span class="flag${why === 'Selected' ? ' pick' : ''}">${why}</span></label>`;
  }).join('');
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
