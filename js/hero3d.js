/* Home page hero: one outfit at a time inside a temple-arch frame. The whole
   background takes the outfit's colour, the arch turns in 3D to the next outfit,
   and the colour swatches on the right jump straight to any outfit. */
(function () {
  const SLIDES = [
    { id: 1, t1: "Woven for", t2: "your big day.",  img: "images/products/kanchipuram-silk-maroon.jpg", video: "video/kanchipuram-maroon.mp4",      bg: "#7a1424", cat: "Wedding silk",  name: "Kanchipuram Pure Silk, Maroon", price: 8999, sw: "#9b1b30" },
    { id: 2, t1: "Light as", t2: "a peacock feather.",  img: "images/products/soft-silk-teal.jpg", video: "video/soft-silk-teal.mp4",               bg: "#0f4a4a", cat: "Soft silk",     name: "Soft Silk Saree, Peacock Teal", price: 3499, sw: "#13706b" },
    { id: 3, t1: "Mirrors that", t2: "catch the light.",  img: "images/products/mirror-work-patiala-mustard.jpg", video: "video/mirror-work-mustard.mp4",  bg: "#a8661a", cat: "Festive suit",  name: "Mirror Work Patiala, Mustard",  price: 2799, sw: "#d99a2b" },
    { id: 9, t1: "Blush pink,", t2: "pure charm.",  img: "images/products/patiala-dusty-rose.jpg",           bg: "#a64c62", cat: "Salwar set",    name: "Patiala Salwar Set, Dusty Rose", price: 1799, sw: "#d88a98" },
    { id: 12, t1: "Threads of", t2: "fresh mint.", img: "images/products/chikankari-patiala-mint.jpg",      bg: "#3f7a68", cat: "Chikankari",    name: "Chikankari Patiala, Mint Green", price: 2299, sw: "#9fd3bd" },
    { id: 8, t1: "Navy nights,", t2: "golden threads.",  img: "images/products/embroidered-suit-navy.jpg",        bg: "#1d2a52", cat: "Embroidered",   name: "Embroidered Salwar Suit, Navy", price: 2499, sw: "#2c3f7a" },
  ];
  const root = document.getElementById("silk");
  if (!root) return;
  const stage = root.querySelector(".sk-stage"), card = root.querySelector(".sk-card");
  const sws = root.querySelector(".sk-swatches"), title = root.querySelector(".sk-title");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const N = SLIDES.length, DELAY = 5000;
  let cur = 0, timer = null, paused = false;

  // live prices from the shop, if it has them
  const priceOf = s => {
    const p = (window.PRODUCTS || []).find(p => p.id === s.id);
    return "₹" + (p ? p.price : s.price).toLocaleString("en-IN");
  };

  stage.innerHTML = SLIDES.map((s, i) =>
    `<div class="sk-arch" data-i="${i}">${s.video && !reduce
      ? `<video src="${s.video}" poster="${s.img}" muted loop playsinline preload="${i ? "none" : "auto"}"></video>`
      : `<img src="${s.img}" alt="" width="900" height="1200" ${i ? 'loading="lazy"' : ""}>`}</div>`).join("");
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
    if (!reduce && !paused) timer = setTimeout(() => show(cur + 1, 1), SLIDES[cur].video ? 8200 : DELAY);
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
  window.addEventListener("load", () => setTimeout(() => show(cur, 1), 300), { once: true });

  show(0);
})();
