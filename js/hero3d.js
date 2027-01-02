/* Home page hero: one outfit at a time inside a temple-arch frame. The whole
   background takes the outfit's colour, the arch turns in 3D to the next outfit,
   and the colour swatches on the right jump straight to any outfit. */
window.startHero = function () {
  const SLIDES = [
    { id: 1, t1: "Woven for", t2: "your big day.",  img: "images/products/kanchipuram-silk-maroon.jpg", video: "video/kanchipuram-maroon.mp4",      bg: "#7a1424", cat: "Wedding silk",  name: "Kanchipuram Pure Silk, Maroon", price: 8999, sw: "#9b1b30" },
    { id: 2, t1: "Light as", t2: "a peacock feather.",  img: "images/products/soft-silk-teal.jpg", video: "video/soft-silk-teal.mp4",               bg: "#0f4a4a", cat: "Soft silk",     name: "Soft Silk Saree, Peacock Teal", price: 3499, sw: "#13706b" },
    { id: 3, t1: "Mirrors that", t2: "catch the light.",  img: "images/products/mirror-work-patiala-mustard.jpg", video: "video/mirror-work-mustard.mp4",  bg: "#a8661a", cat: "Festive suit",  name: "Mirror Work Patiala, Mustard",  price: 2799, sw: "#d99a2b" },
    { id: 9, t1: "Blush pink,", t2: "pure charm.",  img: "images/products/patiala-dusty-rose.jpg", cut: "images/hero/patiala-dusty-rose-cut.webp", video: "video/patiala-dusty-rose.mp4",           bg: "#a64c62", cat: "Salwar set",    name: "Patiala Salwar Set, Dusty Rose", price: 1799, sw: "#d88a98" },
    { id: 12, t1: "Threads of", t2: "fresh mint.", img: "images/products/chikankari-patiala-mint.jpg", cut: "images/hero/chikankari-patiala-mint-cut.webp", video: "video/chikankari-mint.mp4",      bg: "#3f7a68", cat: "Chikankari",    name: "Chikankari Patiala, Mint Green", price: 2299, sw: "#9fd3bd" },
    { id: 8, t1: "Navy nights,", t2: "golden threads.",  img: "images/products/embroidered-suit-navy.jpg", cut: "images/hero/embroidered-suit-navy-cut.webp", video: "video/embroidered-navy.mp4",        bg: "#1d2a52", cat: "Embroidered",   name: "Embroidered Salwar Suit, Navy", price: 2499, sw: "#2c3f7a" },
  ];
  const root = document.getElementById("silk");
  if (!root) return () => {};
  const stage = root.querySelector(".sk-stage"), card = root.querySelector(".sk-card");
  const sws = root.querySelector(".sk-swatches"), title = root.querySelector(".sk-title");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const N = SLIDES.length, DELAY = 5000;
  let cur = 0, timer = null, paused = false, stopped = false;

  // live prices from the shop, if it has them
  const priceOf = s => {
    const p = (typeof PRODUCTS === "undefined" ? [] : PRODUCTS).find(p => p.id === s.id);
    return "₹" + (p ? p.price : s.price).toLocaleString("en-IN");
  };

  // What plays inside the arch: an AI clip if the slide has one, otherwise a "live photo"
  // made from the real photo (slow 3D depth zoom, gold sheen on the outfit, falling petals),
  // otherwise the plain photo. To swap in a clip later, just add  video: "video/name.mp4"  to the slide.
  const PETALS = [[8,0,9],[22,1.8,6],[36,3.4,9],[50,.9,7],[64,2.6,9],[78,4.2,6],[90,1.2,8],[15,4.8,5],[58,5.4,5],[84,3,5]]
    .map(([x, d, w], k) => `<b style="left:${x}%;--dl:${d}s;width:${w}px;height:${w}px${k > 6 ? ";border-radius:50%;background:#fff3c4" : ""}"></b>`).join("");
  function media(s, i) {
    if (s.video && !reduce)
      return `<video src="${s.video}" poster="${s.img}" muted loop playsinline preload="${i ? "none" : "auto"}"></video>`;
    if (s.cut && !reduce)
      return `<div class="sk-live">
        <img class="bg" src="${s.img}" alt="" ${i ? 'loading="lazy"' : ""}>
        <img class="fg" src="${s.cut}" alt="" ${i ? 'loading="lazy"' : ""}>
        <i class="sheen" style="-webkit-mask-image:url('${s.cut}');mask-image:url('${s.cut}')"></i>
        <span class="petals">${PETALS}</span>
      </div>`;
    return `<img src="${s.img}" alt="" width="900" height="1200" ${i ? 'loading="lazy"' : ""}>`;
  }
  stage.innerHTML = SLIDES.map((s, i) =>
    `<div class="sk-arch" data-i="${i}">${media(s, i)}</div>`).join("");
  sws.innerHTML = SLIDES.map((s, i) =>
    `<button role="tab" data-i="${i}" style="--sw:${s.sw}" aria-label="${s.name}"></button>`).join("");
  const arches = [...stage.children], dots = [...sws.children];

  function show(i, dir = 1) {
    const prev = cur;
    cur = (i + N) % N;
    const s = SLIDES[cur];
    root.style.setProperty("--c", s.bg);
    arches.forEach((a, k) => {
      a.classList.remove("in", "out", "back");
      if (k === cur) a.classList.add("in");
      else if (k === prev && prev !== cur) { a.style.setProperty("--dir", dir); a.classList.add("out"); }
    });
    dots.forEach((d, k) => d.setAttribute("aria-selected", k === cur));
    arches.forEach((a, k) => {           // only the outfit on show plays its clip
      const v = a.querySelector("video");
      if (!v) return;
      if (k === cur) { v.currentTime = 0; v.play().catch(() => {}); } else v.pause();
    });
    title.innerHTML = `<span class="sk-l">${s.t1}</span> <span class="sk-r">${s.t2}</span>`;
    title.classList.remove("pop"); void title.offsetWidth; title.classList.add("pop");
    card.innerHTML = `
      <small>${s.cat}</small>
      <b>${s.name}</b>
      <span class="sk-price">${priceOf(s)}</span>
      <div class="sk-btns">
        <a class="btn btn-gold" href="product.html?id=${s.id}">Shop now</a>
        <a class="btn sk-ghost" href="shop.html">View all</a>
      </div>`;
    card.classList.remove("pop"); void card.offsetWidth; card.classList.add("pop");
    restart();
  }
  function restart() {
    clearTimeout(timer);
    if (!reduce && !paused && !stopped) timer = setTimeout(() => show(cur + 1, 1), SLIDES[cur].video ? 8200 : SLIDES[cur].cut ? 7000 : DELAY);
  }

  dots.forEach(d => d.onclick = () => show(+d.dataset.i, +d.dataset.i > cur ? 1 : -1));
  root.addEventListener("mouseenter", () => { paused = true; restart(); });
  root.addEventListener("mouseleave", () => { paused = false; restart(); stage.style.transform = ""; });
  root.addEventListener("keydown", e => {
    if (e.key === "ArrowLeft") show(cur - 1, -1);
    if (e.key === "ArrowRight") show(cur + 1, 1);
  });
  let x0 = null;
  root.addEventListener("touchstart", e => { x0 = e.touches[0].clientX; }, { passive: true });
  root.addEventListener("touchend", e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 40) show(cur + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
  });
  if (!reduce) root.addEventListener("mousemove", e => {
    const r = root.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
    stage.style.transform = `rotateY(${px * 12}deg) rotateX(${-py * 8}deg)`;
  });
  document.addEventListener("visibilitychange", () => { paused = document.hidden; restart(); });
  // refresh the price once the shop data has loaded
  loadShop().then(() => { const el = card.querySelector(".sk-price"); if (el) el.textContent = priceOf(SLIDES[cur]); });

  show(0);
  // for the home page: stop it when the owner's slideshow takes its place
  return () => { stopped = true; clearTimeout(timer); stage.querySelectorAll("video").forEach(v => v.pause()); };
};
