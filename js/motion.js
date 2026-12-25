// EVERYTHING THAT MOVES. The shop works without this file.
// The cakes in the top section: id from products.js, cut-out picture, background colour, text colour.
{
const CAKES = [
  {id: 'chocolate', field: '#ffd54a', ink: '#2e1510'},
  {id: 'starry', field: '#ffc2d1', ink: '#2e1510'},
  {id: 'butterscotch', field: '#a9dcf2', ink: '#2e1510'},
  {id: 'strawberry', field: '#2e1510', ink: '#ffffff'}
];
const EVERY = 5000;                                  // time each cake stays, in milliseconds
const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
CAKES.forEach(c => { new Image().src = `img/cut-${c.id}.webp`; });

// ---------- the top section ----------
let at = 0, front = $('cakeA'), back = $('cakeB'), paused = calm.matches, seen = true, timer;
$('h1').innerHTML = $('h1').textContent.split(' ').map((w, i) => `<span style="--i:${i}">${w}</span>`).join(' ');
const move = (el, frames, opt) => calm.matches ? null : el.animate(frames, opt);
function land(el) {
  // falls, squashes when it lands, then settles
  move(el, [
    {transform: 'translateY(-115%) rotate(-5deg)', easing: 'cubic-bezier(.5,0,.9,.5)'},
    {transform: 'none', offset: .46, easing: 'ease-out'},
    {transform: 'scale(1.1,.86)', offset: .56, easing: 'ease-in-out'},
    {transform: 'translateY(-5%) scale(.96,1.05)', offset: .7, easing: 'ease-in-out'},
    {transform: 'scale(1.03,.97)', offset: .84, easing: 'ease-in-out'},
    {transform: 'none'}], {duration: 1150});
  move($('shadow'), [{transform: 'scale(.2)', opacity: 0}, {transform: 'scale(1)', opacity: 1, offset: .46}, {transform: 'scale(1.12)', opacity: 1, offset: .56}, {transform: 'none', opacity: 1}], {duration: 1150});
  if (calm.matches) return;
  setTimeout(() => { burst(); [...$('h1').children].forEach((w, i) => move(w, [{transform: 'none'}, {transform: 'translateY(-.16em) rotate(-1.5deg)', offset: .35}, {transform: 'none'}], {duration: 420, delay: i * 45, easing: 'ease-out'})); }, 530);
}
function paint() {
  const c = CAKES[at], r = document.documentElement.style;
  r.setProperty('--field', c.field); r.setProperty('--fink', c.ink);
  $('nowName').textContent = bakery.name(c.id); $('nowPrice').textContent = bakery.price(c.id);
}
function go(n) {
  at = (n + CAKES.length) % CAKES.length;
  const old = front; front = back; back = old;
  front.src = `img/cut-${CAKES[at].id}.webp`; front.alt = bakery.name(CAKES[at].id); front.hidden = false; paint();
  const out = move(old, [{transform: 'none'}, {transform: 'translateX(-4%) rotate(-3deg)', offset: .25}, {transform: 'translateX(130%) rotate(14deg)'}], {duration: 480, easing: 'ease-in', fill: 'forwards'});
  if (out) out.onfinish = () => { if (old !== front) old.hidden = true; out.cancel(); }; else old.hidden = true;
  land(front); next();
}
function next() { clearTimeout(timer); if (!paused && seen && !document.hidden) timer = setTimeout(() => document.querySelector('dialog[open]') ? next() : go(at + 1), EVERY); }
function setPause(p) { paused = p; $('pauseI').setAttribute('d', p ? 'M8 5l11 7-11 7z' : 'M9 5v14M15 5v14'); $('pause').setAttribute('aria-label', p ? 'Play the moving cakes' : 'Pause the moving cakes'); next(); if (!p) run(); }
$('prev').addEventListener('click', () => go(at - 1));
$('next').addEventListener('click', () => go(at + 1));
$('pause').addEventListener('click', () => setPause(!paused));
$('choose').addEventListener('click', () => bakery.openItem(CAKES[at].id));

// ---------- sprinkles ----------
const cv = $('rain'), cx = cv.getContext('2d'), COL = ['#c8102e', '#ff7fa0', '#ffffff', '#58c4dd', '#7a3b22', '#ffb000'];
let bits = [], W = 0, H = 0, frame = 0, last = 0;
const size = new ResizeObserver(() => { const d = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0); });
size.observe(cv);
const rnd = (a, b) => a + Math.random() * (b - a);
const bit = o => ({a: rnd(0, 6.3), s: rnd(-5, 5), l: rnd(7, 13), c: COL[Math.random() * COL.length | 0], ...o});
function burst() {
  const r = $('shadow').getBoundingClientRect(), h = cv.getBoundingClientRect(), x = r.left - h.left + r.width / 2, y = r.top - h.top;
  for (let i = 0; i < 46; i++) { const side = i % 2 ? 1 : -1; bits.push(bit({x: x + side * r.width * rnd(.2, .5), y, vx: side * rnd(40, 330), vy: rnd(-620, -180), g: 900})); }
  run();
}
function draw(t) {
  frame = 0; const dt = Math.min(.04, (t - last) / 1000 || .016); last = t;
  if (!paused && bits.length < 90 && Math.random() < .16) bits.push(bit({x: rnd(W > 860 ? W * .42 : 0, W), y: -14, vx: rnd(-12, 12), vy: rnd(50, 110), g: 0}));
  cx.clearRect(0, 0, W, H); cx.lineCap = 'round'; cx.lineWidth = 4.5;
  bits = bits.filter(b => b.y < H + 20);
  for (const b of bits) { b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.s * dt; const c = Math.cos(b.a) * b.l / 2, s = Math.sin(b.a) * b.l / 2; cx.strokeStyle = b.c; cx.beginPath(); cx.moveTo(b.x - c, b.y - s); cx.lineTo(b.x + c, b.y + s); cx.stroke(); }
  if (seen && (bits.length || !paused)) run();
}
function run() { if (!frame && seen && !calm.matches) frame = requestAnimationFrame(draw); }
const look = new IntersectionObserver(e => { seen = e[0].isIntersecting; next(); run(); });
look.observe($('hero'));
document.addEventListener('visibilitychange', next);
calm.addEventListener('change', () => { if (calm.matches) { bits = []; cx.clearRect(0, 0, W, H); setPause(true); } });

// ---------- adding to the box ----------
window.fly = (src, r) => {
  const b = $('openCart'), to = b.getBoundingClientRect();
  if (calm.matches || !r.width) return;
  const im = Object.assign(new Image(), {src, alt: ''}), w = Math.min(r.width, 260), x = r.left + (r.width - w) / 2, y = Math.max(80, r.top + (r.height - w) / 2);
  im.className = 'flying'; Object.assign(im.style, {left: x + 'px', top: y + 'px', width: w + 'px', height: w + 'px'}); document.body.append(im);
  const dx = to.left + to.width / 2 - x - w / 2, dy = to.top + to.height / 2 - y - w / 2;
  const a = im.animate([{transform: 'none', borderRadius: '16px'}, {transform: `translate(${dx * .35}px,${dy * .35 - 90}px) scale(.62) rotate(-10deg)`, borderRadius: '50%', offset: .45}, {transform: `translate(${dx}px,${dy}px) scale(.08) rotate(12deg)`, borderRadius: '50%'}], {duration: 780, easing: 'cubic-bezier(.45,0,.6,1)'});
  a.onfinish = () => { im.remove(); move(b, [{transform: 'none'}, {transform: 'scale(1.16,.84)'}, {transform: 'scale(.94,1.1)'}, {transform: 'none'}], {duration: 420}); };
};
window.popCards = () => document.querySelectorAll('.card').forEach((c, i) => move(c, [{transform: 'translateY(26px) scale(.94)'}, {transform: 'translateY(-5px) scale(1.01)', offset: .7}, {transform: 'none'}], {duration: 420, delay: i * 35, easing: 'ease-out', fill: 'backwards'}));

paint(); setPause(paused); land(front);
}
