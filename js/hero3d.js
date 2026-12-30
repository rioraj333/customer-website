/* Home page 3D slider: photos stand in a 3D coverflow that turns with each slide,
   the text flips in, and the whole stage tilts gently with the mouse. */
(function () {
  const SLIDES = [
    { img: "images/products/kanchipuram-silk-maroon.jpg", eyebrow: "Wedding silks", title: "Kanchipuram silks for your big day",
      text: "Pure silk with gold zari temple borders, woven for weddings and the moments you will remember forever.",
      link: "shop.html?cat=silk-sarees", cta: "Shop silk sarees", tint: ["#f6d9dd", "#fbeaec", "#f3e1c4"] },
    { img: "images/products/soft-silk-teal.jpg", eyebrow: "Soft silk", title: "Light as air, rich in colour",
      text: "Soft silk sarees in peacock teal and festive shades, easy to drape and lovely to wear all day.",
      link: "shop.html?cat=silk-sarees", cta: "See soft silks", tint: ["#d6ece9", "#eef7f5", "#f3e7cc"] },
    { img: "images/products/mirror-work-patiala-mustard.jpg", eyebrow: "Festive suits", title: "Mirror work that shines with you",
      text: "Patiala and salwar sets with mirror work and phulkari dupattas, ready for every celebration.",
      link: "shop.html?cat=salwar-suits", cta: "Shop salwar suits", tint: ["#f8e6b8", "#fdf4dc", "#f6d9dd"] },
    { img: "images/products/anarkali-maroon.jpg", eyebrow: "Ready to wear", title: "Anarkalis made to twirl in",
      text: "Flowing anarkali and chudithar sets with fine piping and finishing, in sizes S to XXL.",
      link: "shop.html?cat=chudithar", cta: "Shop chudithars", tint: ["#efd0d6", "#fbeaec", "#f1dcc0"] },
    { img: "images/products/linen-saree-ivory.jpg", eyebrow: "Everyday elegance", title: "Soft cottons and linens for every day",
      text: "Breathable linen and cotton sarees with gentle prints, made for comfort from morning to evening.",
      link: "shop.html?cat=cotton-sarees", cta: "Shop cotton sarees", tint: ["#f4ece2", "#fffaf5", "#f6dfe3"] },
    { img: "images/products/embroidered-suit-navy.jpg", eyebrow: "New arrivals", title: "Embroidered suits, freshly arrived",
      text: "Elegant navy, mint and dusty rose sets with delicate embroidery, picked by hand for this season.",
      link: "shop.html", cta: "See what's new", tint: ["#d9e0f0", "#eef2fa", "#f6dfe3"] },
  ];

  const root = document.getElementById("hero3d");
  if (!root) return;
  const ring = root.querySelector(".h3-ring"), textBox = root.querySelector(".h3-text");
  const dotsBox = root.querySelector(".h3-dots"), bar = root.querySelector(".h3-bar i");
  const bg = root.querySelector(".h3-bg"), stage = root.querySelector(".h3-stage");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const N = SLIDES.length, DELAY = 5500;
  let cur = 0, timer = null, paused = false;

  ring.innerHTML = SLIDES.map((s, i) => `
    <figure class="h3-card" data-i="${i}">
      <img src="${s.img}" alt="" width="900" height="1200" ${i > 1 ? 'loading="lazy"' : ""}>
      <span class="h3-shine"></span>
    </figure>`).join("");
  dotsBox.innerHTML = SLIDES.map((s, i) =>
    `<button role="tab" aria-label="Slide ${i + 1}: ${s.eyebrow}" data-i="${i}"></button>`).join("");
  const cards = [...ring.children], dots = [...dotsBox.children];

  function layout() {
    const narrow = window.innerWidth < 960;
    const step = narrow ? 50 : 66;            // % of card width between cards
    cards.forEach((c, i) => {
      let d = i - cur;
      if (d > N / 2) d -= N;
      if (d < -N / 2) d += N;
      const a = Math.abs(d);
      c.style.transform =
        `translateX(${d * step}%) translateZ(${-a * 180}px) rotateY(${-d * 42}deg) scale(${a ? 0.92 : 1})`;
      c.style.opacity = a > 2 ? 0 : a === 2 ? 0.45 : 1;
      c.style.zIndex = 10 - a;
      c.style.filter = a ? `brightness(${1 - a * 0.07})` : "none";
      c.classList.toggle("on", a === 0);
      c.style.pointerEvents = a === 1 ? "auto" : "none";
    });
  }

  function renderText() {
    const s = SLIDES[cur];
    textBox.innerHTML = `
      <div class="h3-in" style="--d:0"><div class="eyebrow">${s.eyebrow}</div></div>
      <h1 class="h3-in" style="--d:1">${s.title}</h1>
      <p class="h3-in" style="--d:2">${s.text}</p>
      <div class="btns h3-in" style="--d:3">
        <a href="${s.link}" class="btn btn-gold">${s.cta}</a>
        <a href="contact.html" class="btn btn-ghost">Visit our store</a>
      </div>
      <div class="h3-count h3-in" style="--d:4"><b>${String(cur + 1).padStart(2, "0")}</b> / ${String(N).padStart(2, "0")}</div>`;
    bg.style.background = `radial-gradient(circle at 78% 40%, rgba(255,255,255,.95), transparent 46%),
      linear-gradient(120deg, ${s.tint[0]}, ${s.tint[1]} 55%, ${s.tint[2]})`;
    dots.forEach((d, i) => d.setAttribute("aria-selected", i === cur));
  }

  function go(i) {
    cur = (i + N) % N;
    layout(); renderText(); restart();
  }
  function restart() {
    clearTimeout(timer);
    bar.style.transition = "none"; bar.style.width = "0";
    if (reduce || paused) return;
    void bar.offsetWidth;
    bar.style.transition = `width ${DELAY}ms linear`; bar.style.width = "100%";
    timer = setTimeout(() => go(cur + 1), DELAY);
  }

  root.querySelectorAll(".h3-arrow").forEach(b => b.onclick = () => go(cur + +b.dataset.dir));
  dots.forEach(d => d.onclick = () => go(+d.dataset.i));
  cards.forEach(c => c.onclick = () => go(+c.dataset.i));
  root.addEventListener("mouseenter", () => { paused = true; restart(); });
  root.addEventListener("mouseleave", () => { paused = false; restart(); stage.style.transform = ""; });
  root.addEventListener("keydown", e => {
    if (e.key === "ArrowLeft") go(cur - 1);
    if (e.key === "ArrowRight") go(cur + 1);
  });

  // Swipe on phones
  let x0 = null;
  root.addEventListener("touchstart", e => { x0 = e.touches[0].clientX; }, { passive: true });
  root.addEventListener("touchend", e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 40) go(cur + (dx < 0 ? 1 : -1));
  });

  // Gentle 3D tilt that follows the mouse
  if (!reduce) root.addEventListener("mousemove", e => {
    const r = root.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
    stage.style.transform = `rotateY(${px * 10}deg) rotateX(${-py * 8}deg)`;
  });

  // Don't run the timer while the tab is hidden
  document.addEventListener("visibilitychange", () => { paused = document.hidden; restart(); });
  window.addEventListener("resize", layout);

  layout(); renderText(); restart();
})();
