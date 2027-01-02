const $ = i => document.getElementById(i);
const inr = n => '₹' + Number(n).toLocaleString('en-IN');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const day = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const add = (s, n) => { const d = day(s); return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
const show = s => day(s).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const nightsOf = (a, b) => Math.round((day(b) - day(a)) / 864e5);
const indiaToday = () => new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10);
const BED = { K: 'king', Q: 'queen', D: 'double', S: 'single' };
const bedText = b => Object.keys(BED).map(k => [k, b.split(k).length - 1]).filter(x => x[1]).map(([k, n]) => plural(n, BED[k] + ' bed')).join(' and ');
async function api(path, data) {
  let r;
  try { r = await fetch('/api/' + path, data ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) } : {}); }
  catch { throw new Error('No connection. Check your internet and try again.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong. Please try again.'), { status: r.status });
  return j;
}
