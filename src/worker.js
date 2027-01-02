const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });
class Bad extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }

const DAY = 864e5;
const today = () => new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10); // India time
const isDate = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const nightsOf = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const text = (v, max) => String(v ?? '').replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').trim().slice(0, max);
const int = (v, lo, hi, what) => { const n = Number(v); if (!Number.isInteger(n) || n < lo || n > hi) throw new Bad(`${what} must be a whole number from ${lo} to ${hi}.`); return n; };
const phoneOf = v => { let d = String(v ?? '').replace(/\D/g, '').replace(/^0+/, ''); if (d.length === 10) d = '91' + d; if (d.length < 11 || d.length > 15) throw new Bad('Enter a mobile number with at least 10 digits.'); return d; };

function dates(a, b, staff) {
  if (!isDate(a) || !isDate(b)) throw new Bad('Choose your check-in and check-out dates.');
  if (a < today() && !(staff && nightsOf(a, today()) <= 1)) throw new Bad('Check-in can’t be in the past.');
  const n = nightsOf(a, b);
  if (n < 1) throw new Bad('Check-out must be after check-in.');
  if (n > (staff ? 180 : 30)) throw new Bad('For stays longer than 30 nights, please call us.');
  if (nightsOf(today(), a) > 365) throw new Bad('Bookings open one year ahead.');
  return n;
}

// Highest number of rooms of a type in use on any single night of the stay
const NIGHTS = `WITH RECURSIVE n(d) AS (SELECT ?1 UNION ALL SELECT date(d,'+1 day') FROM n WHERE date(d,'+1 day') < ?2)`;
const USED = `(SELECT coalesce(sum(b.qty),0) FROM bookings b WHERE b.type_id=t.id AND b.status!='cancelled' AND b.checkin<=n.d AND b.checkout>n.d)`;

const availability = async (db, a, b) => (await db.prepare(
  `${NIGHTS} SELECT t.id,t.name,t.beds,t.rate,t.sleeps, max(0, t.units-(SELECT max(${USED}) FROM n)) AS free FROM types t WHERE t.active=1 ORDER BY t.id`
).bind(a, b).all()).results;

async function limit(db, key, max, minutes) {
  const now = Date.now();
  const r = await db.batch([
    db.prepare('DELETE FROM hits WHERE at < ?').bind(now - DAY),
    db.prepare('INSERT INTO hits (k, at) VALUES (?, ?)').bind(key, now),
    db.prepare('SELECT count(*) AS c FROM hits WHERE k = ? AND at > ?').bind(key, now - minutes * 6e4),
  ]);
  if (r[2].results[0].c > max) throw new Bad('Too many tries. Please wait a while, or call the hotel.', 429);
}

const newRef = () => { const s = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; return [...crypto.getRandomValues(new Uint8Array(7))].map(x => s[x % s.length]).join(''); };

// One statement checks every night and saves, so two guests can never take the same last room.
async function book(db, v, staff) {
  const nights = dates(v.checkin, v.checkout, staff);
  const block = staff && v.status === 'blocked';
  const qty = int(v.qty, 1, staff ? 50 : 5, 'Rooms'), type = int(v.type, 1, 1e9, 'Room type');
  const guests = block ? 0 : int(v.guests, 1, 60, 'Guests');
  if (!block && guests < qty) throw new Bad('You have more rooms than guests.');
  const name = block ? 'Blocked' : text(v.name, 80), phone = block ? '' : phoneOf(v.phone);
  if (!name) throw new Bad('Enter your name.');
  const t = await db.prepare('SELECT * FROM types WHERE id=? AND active=1').bind(type).first();
  if (!t) throw new Bad('Choose a room.');
  if (!staff && t.sleeps && guests > t.sleeps * qty) throw new Bad(`${t.name} sleeps ${t.sleeps}. Add a room or choose a bigger one.`);
  const ref = newRef(), status = staff ? (block ? 'blocked' : 'confirmed') : 'new';
  const r = await db.prepare(
    `${NIGHTS} INSERT INTO bookings (ref,type_id,qty,checkin,checkout,guests,name,phone,arrival,note,total,status,source)
     SELECT ?3,t.id,?4,?1,?2,?5,?6,?7,?8,?9,?10*t.rate*?4,?11,?12 FROM types t
     WHERE t.id=?13 AND t.active=1 AND (SELECT max(${USED}) FROM n)+?4 <= t.units`
  ).bind(v.checkin, v.checkout, ref, qty, guests, name, phone, text(v.arrival, 40), text(v.note, 300), block ? 0 : nights, status, staff ? 'staff' : 'website', type).run();
  if (!r.meta.changes) throw new Bad(staff ? 'Not enough free rooms of this type on those dates. Check the calendar, or raise the number of rooms.' : 'Sorry, that room was just taken for these dates. Please choose another room or dates.', 409);
  return db.prepare('SELECT b.ref,b.qty,b.checkin,b.checkout,b.guests,b.name,b.total,b.status,t.name AS room FROM bookings b JOIN types t ON t.id=b.type_id WHERE b.ref=?').bind(ref).first();
}

/* ---- staff login ---- */
const enc = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function sign(env, msg) {
  const k = await crypto.subtle.importKey('raw', enc.encode(env.SESSION_SECRET + '\n' + env.ADMIN_PASSWORD), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1)); return d === 0; };
const cookie = (v, age) => ({ 'set-cookie': `staff=${v}; Path=/api/admin; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}` });
async function signedIn(req, env) {
  const m = /(?:^|; )staff=(\d+)\.([0-9a-f]{64})/.exec(req.headers.get('cookie') || '');
  return !!m && +m[1] > Date.now() && same(m[2], await sign(env, m[1]));
}

async function admin(req, env, path, url, body, ip) {
  const db = env.DB;
  if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET) throw new Bad('Staff login is not set up yet.', 503);
  if (path === 'login' && req.method === 'POST') {
    await limit(db, 'login:' + ip, 8, 15);
    if (!same(await sign(env, 'pw' + text(body.password, 200)), await sign(env, 'pw' + env.ADMIN_PASSWORD))) throw new Bad('That password is not right.', 401);
    const exp = String(Date.now() + 7 * DAY);
    return json({ ok: 1 }, 200, cookie(exp + '.' + await sign(env, exp), 7 * 86400));
  }
  if (!await signedIn(req, env)) throw new Bad('Please sign in.', 401);
  if (path === 'logout' && req.method === 'POST') return json({ ok: 1 }, 200, cookie('', 0));

  if (path === 'data' && req.method === 'GET') {
    const from = isDate(url.searchParams.get('from')) ? url.searchParams.get('from') : today();
    const [types, bookings, cal] = await db.batch([
      db.prepare('SELECT * FROM types ORDER BY active DESC, id'),
      db.prepare(`SELECT b.*, t.name AS room FROM bookings b JOIN types t ON t.id=b.type_id WHERE b.checkout >= date(?1,'-60 days') ORDER BY b.checkin, b.id LIMIT 2000`).bind(today()),
      db.prepare(`${NIGHTS} SELECT t.id, n.d, t.units-${USED} AS free FROM types t, n WHERE t.active=1 ORDER BY t.id, n.d`).bind(from, new Date(Date.parse(from) + 14 * DAY).toISOString().slice(0, 10)),
    ]);
    return json({ today: today(), from, types: types.results, bookings: bookings.results, calendar: cal.results });
  }
  if (path === 'bookings' && req.method === 'POST') return json(await book(db, body, true), 201);
  if (path === 'status' && req.method === 'POST') {
    const id = int(body.id, 1, 1e12, 'Booking');
    const q = body.status === 'confirmed' ? `UPDATE bookings SET status='confirmed' WHERE id=? AND status='new'`
      : body.status === 'cancelled' ? `UPDATE bookings SET status='cancelled' WHERE id=? AND status!='cancelled'` : null;
    if (!q) throw new Bad('Unknown status.');
    if (!(await db.prepare(q).bind(id).run()).meta.changes) throw new Bad('This booking has already changed. Refresh the page.', 409);
    return json({ ok: 1 });
  }
  if (path === 'types' && req.method === 'POST') {
    const name = text(body.name, 60), beds = String(body.beds || '');
    if (!name) throw new Bad('Enter a room name.');
    if (!/^[KQDS]{1,6}$/.test(beds)) throw new Bad('Choose 1 to 6 beds.');
    const v = [name, beds, int(body.rate, 1, 1e6, 'Rate'), int(body.units, 0, 200, 'Number of rooms'), body.sleeps ? int(body.sleeps, 1, 30, 'Sleeps') : null, body.active ? 1 : 0];
    if (body.id) await db.prepare('UPDATE types SET name=?,beds=?,rate=?,units=?,sleeps=?,active=? WHERE id=?').bind(...v, int(body.id, 1, 1e9, 'Room')).run();
    else await db.prepare('INSERT INTO types (name,beds,rate,units,sleeps,active) VALUES (?,?,?,?,?,?)').bind(...v).run();
    return json({ ok: 1 });
  }
  throw new Bad('Not found.', 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), path = url.pathname.replace(/^\/api\//, ''), db = env.DB;
    try {
      const ip = req.headers.get('cf-connecting-ip') || 'local';
      let body = {};
      if (req.method === 'POST') {
        const origin = req.headers.get('origin');
        if (origin && origin !== url.origin) throw new Bad('Not allowed.', 403);
        if (!(req.headers.get('content-type') || '').startsWith('application/json')) throw new Bad('Send JSON.', 415);
        const raw = await req.text();
        if (raw.length > 5000) throw new Bad('Too long.', 413);
        try { body = JSON.parse(raw); } catch { throw new Bad('Send JSON.'); }
        if (!body || typeof body !== 'object') throw new Bad('Send JSON.');
      }
      if (path.startsWith('admin/')) return await admin(req, env, path.slice(6), url, body, ip);
      if (path === 'availability' && req.method === 'GET') {
        const a = url.searchParams.get('in'), b = url.searchParams.get('out');
        dates(a, b);
        return json({ rooms: await availability(db, a, b) });
      }
      if (path === 'book' && req.method === 'POST') {
        if (body.website) throw new Bad('Not allowed.'); // hidden field only bots fill
        dates(body.checkin, body.checkout);
        const phone = phoneOf(body.phone);
        await limit(db, 'book:' + ip, 10, 60);
        const open = await db.prepare(`SELECT count(*) AS c FROM bookings WHERE phone=? AND status='new' AND checkout>?`).bind(phone, today()).first();
        if (open.c >= 3) throw new Bad('You already have 3 bookings waiting for the hotel. Please call us to book more.', 429);
        return json(await book(db, { ...body, status: '' }, false), 201);
      }
      if (path === 'lookup' && req.method === 'POST') {
        await limit(db, 'look:' + ip, 15, 15);
        const r = await db.prepare('SELECT b.ref,b.qty,b.checkin,b.checkout,b.guests,b.total,b.status,t.name AS room FROM bookings b JOIN types t ON t.id=b.type_id WHERE b.ref=? AND b.phone=?')
          .bind(text(body.ref, 12).toUpperCase(), phoneOf(body.phone)).first();
        if (!r) throw new Bad('No booking matches that number and booking code.', 404);
        return json(r);
      }
      throw new Bad('Not found.', 404);
    } catch (e) {
      if (e instanceof Bad) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: 'Something went wrong. Please try again, or call the hotel.' }, 500);
    }
  },
};
