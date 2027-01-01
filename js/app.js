// Shared code for every page: shop data, bulk prices, header, footer, cart.

const rupee = n => "₹" + Number(n).toLocaleString("en-IN");
const param = k => new URLSearchParams(location.search).get(k);
const catBySlug = s => CATEGORIES.find(c => c.slug === s);
const productById = id => PRODUCTS.find(p => p.id == id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const waLink = text => `https://wa.me/${SETTINGS.whatsapp}?text=${encodeURIComponent(text)}`;
const NO_VARIANT = "ONE";
const MAX_QTY = 100000;

// ---------- Shop data ----------
// LIVE = products, prices and stock come from the shop server (admin panel).
// Without a server (a static preview) the site uses js/data.js and orders go by WhatsApp only.
let LIVE = false;
let INSTA = { handle: "", profile: "", posts: [] };   // Instagram posts shown in the footer (from the shop server)
let _shopLoading = null;
function loadShop() {
  if (_shopLoading) return _shopLoading;
  _shopLoading = (async () => {
    if (location.protocol.startsWith("http")) {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 6000);
      try {
        const r = await fetch("/api/shop", { cache: "no-store", signal: ctl.signal });
        if (r.ok) {
          const d = await r.json();
          Object.assign(SETTINGS, d.settings);
          CATEGORIES.splice(0, CATEGORIES.length, ...d.categories);
          PRODUCTS.splice(0, PRODUCTS.length, ...d.products);
          SLIDES.splice(0, SLIDES.length, ...(d.slides || []));
          if (d.defaultSlides) Object.assign(DEFAULT_SLIDES, d.defaultSlides);
          if (d.instagram) INSTA = d.instagram;
          LIVE = true;
        }
      } catch (e) { /* no server: keep the built-in data */ }
      clearTimeout(timer);
    }
    loadCart();
    loadWish();
  })();
  return _shopLoading;
}

// ---------- Bulk prices ----------
// Each product has prices: [{min: 1, price: 100}, {min: 50, price: 75}, {min: 200, price: 60}]
// = ₹100 for 1 piece, ₹75 each from 50 pieces, ₹60 each from 200. Any quantity can be bought.
// The price per piece depends on how many pieces of that product are in the cart in total (all colours together).
function unitPrice(p, qty) {
  let price = p.tiers[0].price;
  for (const t of p.tiers) if (qty >= t.min) price = t.price;
  return price;
}
// 450 g, 1.2 kg
const kg = g => `${+(g / 1000).toFixed(2)} kg`;  // weights are kept in grams, shown in kg
// "Save 25%" against the price for 1 piece
const savePct = (p, price) => Math.round((1 - price / p.price) * 100);
// Seasonal slideshows whose dates include today (the shop server already filters; this also covers the built-in copy)
function liveSlides() {
  const d = new Date(), t = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return SLIDES.filter(s => (s.images || []).length && (!s.startDate || s.startDate <= t) && (!s.endDate || s.endDate >= t));
}
function nextLevel(p, qty) { return p.tiers.find(t => t.min > qty) || null; }
// pieces with a printed name pay the bulk price plus the product's printing charge
const printExtra = (p, custom) => custom ? (p.customExtra || 0) : 0;
// working days before the order can be sent: the slowest gift, plus printing time if any name is printed
function daysNeeded(lines) {
  const make = Math.max(0, ...lines.map(l => l.p.makeDays || 0));
  return make + (lines.some(l => l.custom) ? (SETTINGS.customDays || 0) : 0);
}
function stockOf(p, variant) {
  if (!p.stock) return MAX_QTY;
  return p.stock[variant || NO_VARIANT] ?? 0;
}

// ---------- Header / footer ----------
function renderChrome(active) {
  const links = [["index.html", "Home", "home"], ["shop.html", "Shop", "shop"], ["about.html", "About", "about"], ["contact.html", "Contact", "contact"]];
  const icon = d => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICONS = {
    menu: icon('<path d="M3 6h18M3 12h18M3 18h18"/>'),
    search: icon('<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>'),
    chat: icon('<path d="M20 12a8 8 0 0 1-11.8 7L4 20l1.1-4A8 8 0 1 1 20 12Z"/>'),
    bag: icon('<path d="M5 8h14l-1 12H6L5 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>'),
    close: icon('<path d="M6 6l12 12M18 6 6 18"/>'),
    heart: icon('<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/>'),
    // the brands' own logos, in their own colours
    instagram: `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><defs><radialGradient id="igc" cx=".3" cy="1.07" r="1.1"><stop offset="0" stop-color="#fdf497"/><stop offset=".08" stop-color="#fdf497"/><stop offset=".45" stop-color="#fd5949"/><stop offset=".62" stop-color="#d6249f"/><stop offset=".95" stop-color="#285aeb"/></radialGradient></defs><rect width="24" height="24" rx="6" fill="url(#igc)"/><path transform="translate(4.2 4.2) scale(.65)" fill="#fff" d="M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077"/></svg>`,
    facebook: `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#fff"/><path fill="#0866ff" d="M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z"/></svg>`,
    youtube: `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="#fff" d="M8 7h9v10H8z"/><path fill="#f00" d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>`,
  };
  // the thin line above the header: smallest order and free delivery (both from the admin settings; 0 = not shown)
  const offers = [SETTINGS.minOrderValue ? `Minimum order <b>${rupee(SETTINGS.minOrderValue)}</b>` : "",
                  SETTINGS.freeShippingAbove ? `Free delivery on orders of <b>${rupee(SETTINGS.freeShippingAbove)}</b>` : ""].filter(Boolean);
  document.body.insertAdjacentHTML("afterbegin", `
    ${offers.length ? `<div class="topline">${offers.map(t => `<span>${t}</span>`).join('<i class="sep" aria-hidden="true">|</i>')}</div>` : ""}
    <header>
      <div class="wrap nav">
        <button class="icon-btn menu-toggle" aria-label="Menu" onclick="document.getElementById('links').classList.toggle('show')">${ICONS.menu}</button>
        <a href="index.html" class="logo"><img src="images/brand/logo.png" alt="" width="56" height="56"><span>${esc(SETTINGS.shopName)}</span></a>
        <nav class="links" id="links">
          ${links.map(([h, t, k]) => `<a href="${h}" class="${k === active ? "on" : ""}">${t}</a>`).join("")}
        </nav>
        <div class="nav-right">
          <button class="icon-btn" aria-label="Search" onclick="toggleSearch()">${ICONS.search}</button>
          <a class="icon-btn wish-btn ${active === "wishlist" ? "on" : ""}" href="wishlist.html" aria-label="Your wishlist" title="Your wishlist">${ICONS.heart}<em id="wishCount" hidden>0</em></a>
          <a class="icon-btn hide-sm" href="${waLink("Hello " + SETTINGS.shopName + "! I have a question about return gifts.")}" target="_blank" rel="noopener" aria-label="WhatsApp us">${ICONS.chat}</a>
          <button class="icon-btn cart-btn" onclick="toggleCart(true)" aria-label="Open cart">${ICONS.bag}<em id="count">0</em></button>
        </div>
      </div>
      <form class="search-bar" id="searchBar" action="shop.html" hidden>
        <div class="wrap">
          <input type="search" name="q" placeholder="Search gifts: brass, potli, kids, sweet box…" aria-label="Search gifts">
          <button type="submit" class="icon-btn" aria-label="Search">${ICONS.search}</button>
          <button type="button" class="icon-btn" aria-label="Close search" onclick="toggleSearch(false)">${ICONS.close}</button>
        </div>
      </form>
    </header>`);

  // the Instagram link goes to the shop's page; a link to a single post in Settings is replaced by the page read from the posts
  const igLink = SETTINGS.instagram && !/instagram\.com\/(?:[^/]+\/)?(?:p|reel|reels|tv)\//.test(SETTINGS.instagram) ? SETTINGS.instagram : (INSTA.profile || SETTINGS.instagram);
  const social = [["Instagram", igLink], ["Facebook", SETTINGS.facebook], ["YouTube", INSTA.youtube]].filter(s => s[1]);
  const igPosts = (INSTA.posts || []).slice(0, 8);
  const instaStrip = igPosts.length ? `
      <div class="wrap insta">
        <div class="insta-head"><h4>See us on social media</h4>
          <span class="insta-links">${igLink ? `<a href="${esc(igLink)}" target="_blank" rel="noopener" aria-label="${INSTA.handle ? "@" + esc(INSTA.handle) + " on " : ""}Instagram">${ICONS.instagram}${INSTA.handle ? `<span class="wide">@${esc(INSTA.handle)}</span><span class="narrow">Instagram</span>` : "<span>Instagram</span>"}</a>` : ""}${SETTINGS.facebook ? `<a href="${esc(SETTINGS.facebook)}" target="_blank" rel="noopener" aria-label="Facebook page">${ICONS.facebook}<span>Facebook</span></a>` : ""}${INSTA.youtube ? `<a href="${esc(INSTA.youtube)}" target="_blank" rel="noopener" aria-label="YouTube channel">${ICONS.youtube}<span>YouTube</span></a>` : ""}</span></div>
        <div class="insta-grid">${igPosts.map(p => `<a href="${esc(p.url)}" target="_blank" rel="noopener" class="ig ${esc(p.kind)}"
            aria-label="${p.kind === "youtube" ? "Watch this video on YouTube" : `Open this ${p.kind === "reel" ? "reel" : "post"} on Instagram`}"><img src="${esc(p.img)}" alt="" loading="lazy" width="240" height="240">${p.kind !== "post" ? `<span class="play" aria-hidden="true">▶</span>` : ""}</a>`).join("")}</div>
      </div>` : "";
  document.body.insertAdjacentHTML("beforeend", `
    <footer>${instaStrip}
      <div class="wrap fgrid">
        <div>
          <a href="index.html" class="logo"><img src="images/brand/logo.png" alt="" width="56" height="56"><span>${esc(SETTINGS.shopName)}</span></a>
          <p>${esc(SETTINGS.tagline)}. Bulk return gifts for weddings, poojas, baby showers, birthdays and every function.</p>
        </div>
        <div><h4>Shop by occasion</h4>${CATEGORIES.map(c => `<a href="shop.html?cat=${encodeURIComponent(c.slug)}">${esc(c.name)}</a>`).join("")}</div>
        <div><h4>Help</h4><a href="about.html">About us</a><a href="contact.html">Contact</a><a href="about.html#faq">Questions</a><a href="wishlist.html">Your wishlist</a><a href="${waLink("Hello! I have a question.")}" target="_blank" rel="noopener">WhatsApp us</a>
          ${social.map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${n}</a>`).join("")}</div>
        <div><h4>Visit us</h4><p>${SETTINGS.address.map(esc).join("<br>")}</p><p>${esc(SETTINGS.phone)}</p></div>
      </div>
      <div class="copy">© ${new Date().getFullYear()} ${esc(SETTINGS.shopName)}. All rights reserved.</div>
    </footer>
    <a class="float-wa" href="${waLink("Hello " + SETTINGS.shopName + "! I have a question about return gifts.")}" target="_blank" rel="noopener" title="Chat on WhatsApp" aria-label="Chat on WhatsApp">💬</a>
    <div id="cartRoot">
      <div class="overlay" onclick="toggleCart(false)"></div>
      <aside class="drawer" aria-label="Your cart">
        <div class="dhead"><h3>Your cart</h3><button class="x" onclick="toggleCart(false)" aria-label="Close">×</button></div>
        <div class="items" id="items"></div>
        <div class="dfoot">
          <p class="note" id="cartNote" role="status"></p>
          <div class="total"><span>Gifts total</span><b id="total">₹0</b></div>
          <button class="btn btn-main" id="checkout" onclick="checkout()">${LIVE ? "Checkout →" : "💬 Order on WhatsApp"}</button>
        </div>
      </aside>
    </div>`);
  renderCart();
  renderWishCount();
}

// ---------- Product card ----------
function productCard(p) {
  const c = catBySlug(p.cat);
  const bulk = p.tiers.length > 1 ? p.tiers[p.tiers.length - 1] : null;
  return `
    <div class="card-wrap">
    <a class="card" href="product.html?id=${p.id}">
      <div class="thumb" style="background-image:url('${esc(p.img)}')">
        ${p.soldOut ? `<span class="badge sold">Out of stock</span>` : p.tag ? `<span class="badge">${esc(p.tag)}</span>` : ""}
        ${p.custom ? `<span class="pers">✎ Add personalization</span>` : ""}
        ${p.festival && SETTINGS.festivalTitle ? `<span class="fest" title="${esc(SETTINGS.festivalTitle)}">🪔</span>` : ""}
      </div>
      <div class="info">
        <span class="type">${c ? esc(c.name) : ""}</span>
        <h3>${esc(p.name)}</h3>
        <div class="price"><b>${rupee(p.price)}</b><small>per piece</small>${p.mrp ? `<s>${rupee(p.mrp)}</s>` : ""}</div>
        ${bulk ? `<span class="bulk">Bulk: ${rupee(bulk.price)} each for ${bulk.min}+</span>` : ""}
      </div>
    </a>
    ${heartButton(p.id)}
    </div>`;
}

// Gift cards in this grid come up one after the other as they scroll into view.
// Without it (old browser, or animations switched off on the device) they are simply there.
function revealCards(grid) {
  if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const io = new IntersectionObserver(seen => {
    seen.filter(x => x.isIntersecting).forEach((x, i) => {
      io.unobserve(x.target);
      x.target.style.animationDelay = `${Math.min(i, 8) * 80}ms`;
      x.target.classList.replace("wait", "show");
    });
  });
  grid.querySelectorAll(".card-wrap").forEach(c => { c.classList.add("wait"); io.observe(c); });
}

// ---------- Wishlist (kept in the browser, no sign-up) ----------
// A list of product ids. Customers can share it as a link: wishlist.html?ids=3,7,11
let wish = [];
function loadWish() {
  try { wish = JSON.parse(localStorage.getItem("rg_wish") || "[]"); } catch (e) { wish = []; }
  if (!Array.isArray(wish)) wish = [];
  wish = [...new Set(wish.map(Number))].filter(id => productById(id));
  saveWish();
}
function saveWish() {
  try { localStorage.setItem("rg_wish", JSON.stringify(wish)); } catch (e) { /* private mode */ }
  renderWishCount();
}
const inWish = id => wish.includes(Number(id));
function heartButton(id, big) {
  const on = inWish(id);
  return `<button type="button" class="${big ? "save-btn" : "heart"} ${on ? "on" : ""}" data-wish="${id}" ${big ? 'data-big="1"' : ""}
    aria-pressed="${on}" aria-label="${on ? "Remove from wishlist" : "Save to wishlist"}">${heartText(on, big)}</button>`;
}
const heartText = (on, big) => big ? (on ? "♥ Saved to wishlist" : "♡ Save to wishlist") : (on ? "♥" : "♡");
function setWish(id, on) {
  id = Number(id);
  wish = on ? (inWish(id) ? wish : [...wish, id]) : wish.filter(x => x !== id);
  saveWish();
  document.querySelectorAll(`[data-wish="${id}"]`).forEach(b => {
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", on);
    b.setAttribute("aria-label", on ? "Remove from wishlist" : "Save to wishlist");
    b.textContent = heartText(on, b.dataset.big);
  });
  document.dispatchEvent(new CustomEvent("wishchange"));
}
function renderWishCount() {
  const el = document.getElementById("wishCount");
  if (el) { el.textContent = wish.length; el.hidden = !wish.length; }
}
// one click handler for every heart on every page
document.addEventListener("click", e => {
  const b = e.target.closest("[data-wish]");
  if (!b) return;
  e.preventDefault();
  const on = !inWish(b.dataset.wish);
  setWish(b.dataset.wish, on);
  toast(on ? "Saved to your wishlist ♥" : "Removed from your wishlist");
});

// ---------- Cart (kept in the browser, shared across pages) ----------
// A list of lines: {id, variant, custom, qty}. Same product + colour + printed text = one line.
let cart = [];
function loadCart() {
  try { cart = JSON.parse(localStorage.getItem("rg_cart") || "[]"); } catch (e) { cart = []; }
  if (!Array.isArray(cart)) cart = [];
  cart = cart.filter(l => {
    const p = productById(l.id);
    if (!p || p.soldOut || !(l.qty > 0)) return false;
    if (p.variants && !p.variants.includes(l.variant)) return false;
    if (!p.variants) l.variant = NO_VARIANT;
    if (!p.custom) l.custom = "";
    l.qty = Math.min(Math.floor(l.qty), stockOf(p, l.variant));
    return l.qty > 0;
  });
  saveCart(false);
}
function saveCart(render = true) {
  try { localStorage.setItem("rg_cart", JSON.stringify(cart)); } catch (e) { /* private mode */ }
  if (render) { renderCart(); document.dispatchEvent(new Event("cartchange")); }
}
const sameLine = (a, b) => a.id == b.id && a.variant === b.variant && (a.custom || "") === (b.custom || "");
// pieces of this product (and colour) already in the cart
function inCart(id, variant) {
  return cart.filter(l => l.id == id && (variant === undefined || l.variant === variant)).reduce((s, l) => s + l.qty, 0);
}
// Adds up to what's in stock. Returns how many were added.
function addToCart(id, variant, qty, custom) {
  const p = productById(id);
  variant = variant || NO_VARIANT;
  const room = Math.max(0, stockOf(p, variant) - inCart(id, variant));
  const add = Math.min(qty, room);
  if (add <= 0) return 0;
  const line = { id: p.id, variant, custom: (custom || "").trim(), qty: add };
  const have = cart.find(l => sameLine(l, line));
  if (have) have.qty += add; else cart.push(line);
  saveCart();
  return add;
}
// the cart's line for this gift, colour and printed text, if there is one
function cartLine(id, variant, custom) { return cart.find(l => sameLine(l, { id, variant, custom: (custom || "").trim() })); }
// Makes the cart hold exactly this many pieces (up to what's in stock). Returns how many it holds now.
function setInCart(id, variant, qty, custom) {
  const line = cartLine(id, variant, custom);
  const others = inCart(id, variant) - (line ? line.qty : 0);   // same colour, other printed text
  const n = Math.min(qty, MAX_QTY, stockOf(productById(id), variant) - others);
  if (n <= 0) return 0;
  if (line) line.qty = n; else cart.push({ id, variant, custom: (custom || "").trim(), qty: n });
  saveCart();
  return n;
}
function setLineQty(i, value) {
  const l = cart[i]; if (!l) return;
  const p = productById(l.id);
  let n = Math.floor(Number(value));
  if (!(n > 0)) { removeLine(i); return; }
  const room = stockOf(p, l.variant) - (inCart(l.id, l.variant) - l.qty);
  if (n > room) { n = room; toast(`Only ${room} pieces available`); }
  l.qty = n; saveCart();
}
function removeLine(i) { cart.splice(i, 1); saveCart(); }

// Works out prices for the whole cart, with the bulk price per product and any problems.
function cartSummary() {
  const totals = {}, printed = {};
  cart.forEach(l => {
    totals[l.id] = (totals[l.id] || 0) + l.qty;
    if (l.custom) printed[l.id] = (printed[l.id] || 0) + l.qty;
  });
  let subtotal = 0, count = 0, problems = [];
  const lines = cart.map((l, i) => {
    const p = productById(l.id);
    const total = totals[l.id];
    const price = unitPrice(p, total) + printExtra(p, l.custom);
    count += l.qty;
    subtotal += price * l.qty;
    return { ...l, i, p, price, productTotal: total, printedTotal: printed[l.id] || 0 };
  });
  Object.entries(totals).forEach(([id, n]) => {
    const p = productById(id);
    if (printed[id] && p.customMoq && printed[id] < p.customMoq)
      problems.push({ id: p.id, text: `${p.name}: printing needs at least ${p.customMoq} pieces (you have ${printed[id]} with printing).` });
  });
  const min = SETTINGS.minOrderValue || 0;
  if (!problems.length && subtotal && subtotal < min)
    problems.push({ text: `The minimum order value is ${rupee(min)}. Your gifts come to ${rupee(subtotal)}. Please add ${rupee(min - subtotal)} more.` });
  // delivery depends on the customer's PIN code, so it is worked out at checkout (shipping = null until then)
  const weightG = lines.reduce((w, l) => w + (l.p.weightG || 0) * l.qty, 0);
  const freeDelivery = !!SETTINGS.freeShippingAbove && subtotal >= SETTINGS.freeShippingAbove;
  return { lines, subtotal, shipping: freeDelivery ? 0 : null, total: subtotal, weightG, freeDelivery, count, problems,
           hasCustom: lines.some(l => l.custom) };
}
// the photo of the chosen colour, or the main photo
function variantPhoto(p, variant) {
  const im = (p.images || [])[(p.variantImg || {})[variant]];
  return (im && im.path) || im || p.img;
}
function variantLabel(v) { return v && v !== NO_VARIANT ? v : ""; }

function renderCart() {
  const items = document.getElementById("items");
  if (!items) return;
  const s = cartSummary();
  const hinted = new Set();  // the "add more to pay less" tip shows once per gift
  items.innerHTML = s.lines.length ? s.lines.map(l => {
    const lowPrint = l.custom && l.p.customMoq && l.printedTotal < l.p.customMoq;
    const next = !hinted.has(l.p.id) && nextLevel(l.p, l.productTotal);
    hinted.add(l.p.id);
    return `
    <div class="item">
      <a href="product.html?id=${l.p.id}" class="sw" style="background-image:url('${esc(variantPhoto(l.p, l.variant))}')" aria-label="${esc(l.p.name)}"></a>
      <div>
        <div class="t">${esc(l.p.name)}
          ${variantLabel(l.variant) ? `<small>${esc(l.variant)}</small>` : ""}
          ${l.custom ? `<small class="print">✎ Print: "${esc(l.custom)}"</small>` : ""}
          <small>${rupee(l.price)} per piece${printExtra(l.p, l.custom) ? ` (incl. ${rupee(l.p.customExtra)} printing)` : ""}</small></div>
        <div class="row"><input type="number" min="1" max="${MAX_QTY}" value="${l.qty}" aria-label="Quantity" onchange="setLineQty(${l.i}, this.value)">
          <b>${rupee(l.price * l.qty)}</b><button class="rm" onclick="removeLine(${l.i})">Remove</button></div>
      </div>
      ${next ? `<p class="tip">Add ${next.min - l.productTotal} more to pay ${rupee(next.price + printExtra(l.p, l.custom))} each.</p>` : ""}
      ${lowPrint ? `<p class="warn">Printing needs at least ${l.p.customMoq} pieces. Add ${l.p.customMoq - l.printedTotal} more with printing, or remove the print text.</p>` : ""}
    </div>`;
  }).join("") : `<p class="empty">Your cart is empty.<br><a href="shop.html">Browse return gifts →</a></p>`;
  document.getElementById("total").textContent = rupee(s.total);
  const count = document.getElementById("count");
  count.textContent = s.count > 999 ? "999+" : s.count;
  count.hidden = !s.count;
  const note = document.getElementById("cartNote");
  const minProblem = s.problems.find(p => !p.id);
  const left = (SETTINGS.freeShippingAbove || 0) - s.subtotal;
  note.className = "note" + (minProblem ? " warn" : "");
  note.textContent = !s.lines.length ? "" : minProblem ? minProblem.text : s.freeDelivery ? "🎉 Free delivery!" :
    `Delivery is added at checkout, from your PIN code and the weight (${kg(s.weightG)}).` +
    (SETTINGS.freeShippingAbove ? ` Add ${rupee(left)} more for free delivery.` : "");
  document.getElementById("checkout").disabled = !s.lines.length;  // problems are explained when it is tapped
}
function toggleCart(open) { document.getElementById("cartRoot").classList.toggle("open", open); }
function toggleSearch(open) {
  const bar = document.getElementById("searchBar");
  bar.hidden = open === undefined ? !bar.hidden : !open;
  if (!bar.hidden) bar.querySelector("input").focus();
}

function orderText(s) {
  let msg = `Hello ${SETTINGS.shopName}! I would like to order these return gifts:\n\n`;
  s.lines.forEach(l => {
    msg += `• ${l.p.name}${variantLabel(l.variant) ? ` (${l.variant})` : ""}${l.custom ? ` – print: "${l.custom}"` : ""} × ${l.qty}` +
           (l.price ? ` @ ${rupee(l.price)} = ${rupee(l.price * l.qty)}` : "") + "\n";
  });
  const delivery = s.shipping === null || s.shipping === undefined ? "to be confirmed" : s.shipping ? rupee(s.shipping) : "free";
  return msg + `\nGifts: ${rupee(s.subtotal ?? s.total)}\nDelivery: ${delivery}\n\nPlease confirm availability and the delivery charge.`;
}
// Shakes a message, so the customer sees why nothing else happened.
function nudge(el) {
  el.classList.remove("nudge");
  void el.offsetWidth;  // restarts the animation
  el.classList.add("nudge");
  el.scrollIntoView({ block: "center", behavior: "smooth" });
}
function checkout() {
  const { problems } = cartSummary();
  if (problems.length) {
    toggleCart(true);
    const note = document.getElementById("cartNote");
    note.className = "note warn";
    note.textContent = problems.map(p => p.text).join(" ");
    return nudge(note);
  }
  if (LIVE) location.href = "checkout.html";
  else window.open(waLink(orderText(cartSummary())), "_blank");
}

function toast(text) {
  let t = document.getElementById("toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
  t.textContent = text; t.classList.add("show");
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2200);
}
