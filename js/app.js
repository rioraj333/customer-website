// Shared code for every page: shop data, header, footer, bag, product cards.

const rupee = n => "₹" + Number(n).toLocaleString("en-IN");
const param = k => new URLSearchParams(location.search).get(k);
const catBySlug = s => CATEGORIES.find(c => c.slug === s);
const productById = id => PRODUCTS.find(p => p.id == id);
const off = p => p.mrp ? Math.round((1 - p.price / p.mrp) * 100) : 0;
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const waLink = text => `https://wa.me/${SETTINGS.whatsapp}?text=${encodeURIComponent(text)}`;

// ---------- Shop data ----------
// LIVE = products, prices and stock come from the shop server (admin panel).
// Without a server (a static preview, GitHub Pages) the site uses js/data.js and orders go by WhatsApp only.
let LIVE = false;
let SLIDES = [], DEFAULT_SLIDES = { images: [] };   // home page slideshows from the admin (Slides)
let INSTA = { posts: [] };                          // footer posts from the admin (Settings)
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
          SLIDES = d.slides || [];
          DEFAULT_SLIDES = d.defaultSlides || DEFAULT_SLIDES;
          INSTA = d.instagram || INSTA;
          LIVE = true;
        }
      } catch (e) { /* no server: keep the built-in data */ }
      clearTimeout(timer);
    }
    try { cart = JSON.parse(localStorage.getItem("sc_bag") || "{}"); } catch (e) { cart = {}; }
    fixCart();
    localStorage.setItem("sc_bag", JSON.stringify(cart));
  })();
  return _shopLoading;
}

// How many are in stock (no stock info = not tracked, treat as available)
function stockOf(p, size) {
  if (!p.stock) return 99;
  return p.stock[size || "ONE"] ?? 0;
}

// ---------- Prices ----------
// Bulk prices (set per product in the admin): the lowest price whose number of pieces is reached.
function unitPrice(p, pieces) {
  let price = p.price;
  for (const t of p.tiers || []) if (pieces >= t.min) price = t.price;
  return price;
}
const nextLevel = (p, pieces) => (p.tiers || []).find(t => t.min > pieces);
const stitchCharge = (p, custom) => custom ? (p.customExtra || 0) : 0;
const optionText = (p, size) => !size ? "" : p.optionKind === "colour" ? `Colour: ${size}` : `Size: ${size}`;
// the photo of the chosen colour, or the main photo
function photoFor(p, size) {
  const i = (p.photoOf || {})[size];
  const im = i === undefined ? null : (p.images || [])[i];
  return im ? (typeof im === "string" ? im : im.path) : p.img;
}

// ---------- Header / footer ----------
function renderChrome(active) {
  const links = [["index.html", "Home", "home"], ["shop.html", "Shop", "shop"], ["about.html", "About", "about"], ["contact.html", "Contact", "contact"]];
  const shipNote = LIVE && SETTINGS.deliveryMode !== "zones" && !SETTINGS.shippingFee ? `${icon("sparkle", 13)} Free shipping on every order &nbsp;|&nbsp; ` : SETTINGS.freeShippingAbove ? `${icon("sparkle", 13)} Free shipping on orders above ${rupee(SETTINGS.freeShippingAbove)} &nbsp;|&nbsp; ` : `${icon("sparkle", 13)} `;
  document.body.insertAdjacentHTML("afterbegin", `
    <div class="strip">${shipNote}Order easily on WhatsApp ${icon("sparkle", 13)}</div>
    <header>
      <div class="wrap nav">
        <a href="index.html" class="logo" aria-label="Home" onclick="return goHome(event)"><img src="images/brand/logo-round.png" alt="${esc(SETTINGS.shopName)}" width="58" height="58"></a>
        <nav class="links" id="links">
          ${links.map(([h, t, k]) => `<a href="${h}" class="${k === active ? "on" : ""}">${t}</a>`).join("")}
        </nav>
        <div class="nav-right">
          <button class="cart-btn" onclick="toggleCart(true)" aria-label="Open cart"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2.5 3h2.6l2.4 12h11.2l2.3-8.5H6.2"/></svg> Cart <em id="count">0</em></button>
          <button class="menu-toggle" aria-label="Menu" onclick="document.getElementById('links').classList.toggle('show')">☰</button>
        </div>
      </div>
    </header>`);

  // the Instagram link goes to the shop's page; a link to one post in Settings is replaced by the page read from the posts
  const igLink = SETTINGS.instagram && !/instagram\.com\/(?:[^/]+\/)?(?:p|reel|reels|tv)\//.test(SETTINGS.instagram) ? SETTINGS.instagram : (INSTA.profile || SETTINGS.instagram);
  const social = [["Instagram", igLink], ["Facebook", SETTINGS.facebook], ["YouTube", INSTA.youtube]].filter(s => s[1]);
  const posts = (INSTA.posts || []).slice(0, 8);
  const instaStrip = posts.length ? `
      <div class="wrap insta">
        <div class="insta-head"><h4>See us on social media</h4>
          <span class="insta-links">${social.map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${SOCIAL_ICONS[n]}<span>${n}</span></a>`).join("")}</span></div>
        <div class="insta-grid">${posts.map(p => `<a href="${esc(p.url)}" target="_blank" rel="noopener" class="ig ${esc(p.kind)}"
            aria-label="${p.kind === "youtube" ? "Watch this video on YouTube" : `Open this ${p.kind === "reel" ? "reel" : "post"} on Instagram`}"><img src="${esc(p.img)}" alt="" loading="lazy" width="240" height="240">${p.kind !== "post" ? `<span class="play" aria-hidden="true">▶</span>` : ""}</a>`).join("")}</div>
      </div>` : "";
  document.body.insertAdjacentHTML("beforeend", `
    <footer>${instaStrip}
      <div class="wrap fgrid">
        <div>
          <a href="index.html" class="logo" aria-label="Home" onclick="return goHome(event)"><img src="images/brand/logo-round.png" alt="${esc(SETTINGS.shopName)}" width="80" height="80"></a>
          <p>Silk sarees, cotton sarees, chudithars, salwar suits and more, chosen with care for every occasion.</p>
        </div>
        <div><h4>Shop</h4>${CATEGORIES.map(c => `<a href="shop.html?cat=${encodeURIComponent(c.slug)}">${esc(c.name)}</a>`).join("")}</div>
        <div><h4>Help</h4><a href="about.html">About us</a><a href="contact.html">Contact</a><a href="${waLink("Hello! I have a question.")}" target="_blank" rel="noopener">WhatsApp us</a>
          ${social.map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${n}</a>`).join("")}</div>
        <div><h4>Visit us</h4><p>${SETTINGS.address.map(esc).join("<br>")}</p><p>${esc(SETTINGS.phone)}</p></div>
      </div>
      <div class="copy">© ${new Date().getFullYear()} ${esc(SETTINGS.shopName)}. All rights reserved.</div>
    </footer>
    <a class="float-wa" href="${waLink("Hello " + SETTINGS.shopName + "! I have a question.")}" target="_blank" rel="noopener" title="Chat on WhatsApp" aria-label="Chat on WhatsApp">${icon("whatsapp", 30)}</a>
    <div id="cartRoot">
      <div class="overlay" onclick="toggleCart(false)"></div>
      <aside class="drawer" aria-label="Your cart">
        <div class="dhead"><h3>Your cart</h3><button class="x" onclick="toggleCart(false)" aria-label="Close">×</button></div>
        <div class="items" id="items"></div>
        <div class="dfoot">
          <p class="ship" id="ship"></p>
          <p class="min-note" id="minNote" role="status"></p>
          <div class="total"><span>Total</span><b id="total">₹0</b></div>
          <button class="wa ${LIVE ? "go" : ""}" id="checkout" onclick="checkout()">${LIVE ? "Checkout →" : "Order on WhatsApp"}</button>
        </div>
      </aside>
    </div>`);
  renderCart();
}

// ---------- Product card ----------
function productCard(p) {
  const c = catBySlug(p.cat);
  return `
    <a class="card ${p.soldOut ? "sold" : ""}" href="product.html?id=${p.id}">
      <div class="thumb" style="background-image:url('${esc(p.img)}')">
        ${p.soldOut ? `<span class="soldout">Sold out</span>` : p.tag ? `<span class="tag">${esc(p.tag)}</span>` : ""}
        ${off(p) && !p.soldOut ? `<span class="off">${off(p)}% off</span>` : ""}
      </div>
      <div class="info">
        <span class="type">${c ? esc(c.name) : ""}</span>
        <h3>${esc(p.name)}</h3>
        <div class="price"><b>${rupee(p.price)}</b>${p.mrp ? `<s>${rupee(p.mrp)}</s>` : ""}</div>
        ${p.tiers && p.tiers.length > 1 ? `<span class="bulk">${rupee(p.bestPrice)} each for ${p.tiers[p.tiers.length - 1].min} or more</span>` : ""}
        <span class="view">View details →</span>
      </div>
    </a>`;
}


// ---------- Social media logos ----------
const SOCIAL_ICONS = {
  Instagram: `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><defs><radialGradient id="igc" cx=".3" cy="1.07" r="1.1"><stop offset="0" stop-color="#fdf497"/><stop offset=".08" stop-color="#fdf497"/><stop offset=".45" stop-color="#fd5949"/><stop offset=".62" stop-color="#d6249f"/><stop offset=".95" stop-color="#285aeb"/></radialGradient></defs><rect width="24" height="24" rx="6" fill="url(#igc)"/><path transform="translate(4.2 4.2) scale(.65)" fill="#fff" d="M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077"/></svg>`,
  Facebook: `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#fff"/><path fill="#0866ff" d="M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z"/></svg>`,
  YouTube: `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="#fff" d="M8 7h9v10H8z"/><path fill="#f00" d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>`,
};

// ---------- Line icons (drawn in the site's colours, no emojis) ----------
const ICON_PATHS = {
  thread: '<path d="M6 3h12l3.5 5.5L12 21 2.5 8.5z"/><path d="M2.5 8.5h19M9 3 7.5 8.5 12 21l4.5-12.5L15 3"/>',
  rupee: '<path d="M7 4h10M7 8.5h10"/><path d="M9.5 4c3 0 4.5 1.8 4.5 4.3S12.5 13 9.5 13H7l7 7"/>',
  tag: '<path d="M3 12.6V4.5A1.5 1.5 0 0 1 4.5 3h8.1a1.5 1.5 0 0 1 1 .4l7 7a1.5 1.5 0 0 1 0 2.2l-8.1 8.1a1.5 1.5 0 0 1-2.2 0l-7-7a1.5 1.5 0 0 1-.3-1.1z"/><circle cx="7.5" cy="7.5" r="1.3"/>',
  truck: '<path d="M2 6.5h11v9.5H2z"/><path d="M13 9.5h4.5l3.5 3.5v3h-8"/><circle cx="6" cy="17.5" r="1.8"/><circle cx="16.5" cy="17.5" r="1.8"/>',
  heart: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/>',
  box: '<path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5z"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9"/><path d="m7.8 5.2 8.5 4.6"/>',
  pin: '<path d="M12 21s-6.5-6.2-6.5-11A6.5 6.5 0 0 1 18.5 10c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
  phone: '<path d="M5 3.5h3.2l1.6 4.2-2.1 1.4a11 11 0 0 0 5.2 5.2l1.4-2.1 4.2 1.6V17a2.5 2.5 0 0 1-2.7 2.5A15.5 15.5 0 0 1 2.5 6.2 2.5 2.5 0 0 1 5 3.5z"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  map: '<path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z"/><path d="M9 4v13.5M15 6.5V20"/>',
  cart: '<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2.5 3h2.6l2.4 12h11.2l2.3-8.5H6.2"/>',
  bolt: '<path d="M13 2.5 4.5 13.5H12l-1 8 8.5-11H12z"/>',
  gift: '<path d="M3.5 8.5h17v4h-17zM5 12.5h14V21H5zM12 8.5V21"/><path d="M12 8.5C10 4 6.5 4.5 7 7s5 1.5 5 1.5zM12 8.5c2-4.5 5.5-4 5-1.5s-5 1.5-5 1.5z"/>',
  sparkle: '<path d="M12 3c.6 4.2 2.6 6.4 7 7-4.4.6-6.4 2.8-7 7-.6-4.2-2.6-6.4-7-7 4.4-.6 6.4-2.8 7-7z"/>',
};
const WA_PATH = '<path fill="currentColor" stroke="none" d="M12 2.2a9.7 9.7 0 0 0-8.4 14.6L2.3 21.7l5-1.3A9.7 9.7 0 1 0 12 2.2zm0 17.7c-1.5 0-3-.4-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 1 1 12 19.9zm4.4-6c-.2-.1-1.4-.7-1.7-.8-.2-.1-.4-.1-.5.1l-.8 1c-.1.2-.3.2-.5.1a6.6 6.6 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.5-.4h-.5c-.2 0-.4.1-.6.3-.2.2-.8.8-.8 2s.8 2.3.9 2.5c.1.2 1.7 2.6 4.1 3.6 1.5.7 2.1.7 2.9.6.5-.1 1.4-.6 1.6-1.1.2-.6.2-1 .1-1.1l-.4-.4z"/>';
function icon(name, size = 22) {
  const body = name === "whatsapp" ? WA_PATH : (ICON_PATHS[name] || "");
  return `<svg class="icn" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}
// fill every <i data-icon="name"> on the page
function fillIcons(root = document) {
  root.querySelectorAll("i[data-icon]").forEach(el => { el.outerHTML = icon(el.dataset.icon, +el.dataset.size || undefined); });
}
document.addEventListener("DOMContentLoaded", () => fillIcons());

// ---------- Bag (stored in the browser, shared across pages) ----------
// key: "id", "id|size" or "id|size|measurements" (the measurements are URL-encoded, so they can't contain "|")
let cart = {};

const cartKey = (id, size, custom) => custom ? `${id}|${size || ""}|${encodeURIComponent(custom)}` : size ? `${id}|${size}` : `${id}`;
function readKey(key) {
  const [id, size = "", custom = ""] = key.split("|");
  try { return { id, size, custom: decodeURIComponent(custom) }; } catch (e) { return { id, size, custom: "" }; }
}
// Takes out what can't be bought any more, and keeps each size within what's in stock.
function fixCart() {
  const used = {};
  for (const key of Object.keys(cart)) {
    const { id, size, custom } = readKey(key), p = productById(id), stock = `${id}|${size}`;
    const left = p && !(p.sizes && !size) && !(custom && !p.custom) ? stockOf(p, size) - (used[stock] || 0) : 0;
    const qty = Math.min(Math.floor(Number(cart[key])) || 0, left);
    if (qty > 0) { cart[key] = qty; used[stock] = (used[stock] || 0) + qty; } else delete cart[key];
  }
}
function saveCart() { localStorage.setItem("sc_bag", JSON.stringify(cart)); renderCart(); }
// pieces of this size in the cart (with and without stitching)
function inCart(id, size) {
  return Object.entries(cart).reduce((n, [key, qty]) => { const k = readKey(key); return n + (k.id == id && k.size === (size || "") ? qty : 0); }, 0);
}
// pieces of this product in the cart, all sizes together: this is what the bulk price counts
function piecesOf(id) {
  return Object.entries(cart).reduce((n, [key, qty]) => n + (readKey(key).id == id ? qty : 0), 0);
}
// Adds up to what's in stock. Returns how many were added.
function addToCart(id, size, qty = 1, custom = "") {
  const p = productById(id), key = cartKey(id, size, custom);
  const add = Math.min(qty, Math.max(0, stockOf(p, size) - inCart(id, size)));
  if (add > 0) { cart[key] = (cart[key] || 0) + add; saveCart(); }
  return add;
}
function changeQty(key, d) {
  if (!cart[key]) return;
  const { id, size } = readKey(key);
  if (d > 0 && inCart(id, size) >= stockOf(productById(id), size)) { toast("No more in stock"); return; }
  cart[key] += d; if (cart[key] <= 0) delete cart[key]; saveCart();
}
function cartLines() {
  return Object.entries(cart).map(([key, qty]) => {
    const { id, size, custom } = readKey(key), p = productById(id);
    return p && { key, qty, size, custom, p, price: unitPrice(p, piecesOf(id)) + stitchCharge(p, custom) };
  }).filter(Boolean);
}
const subtotalOf = lines => lines.reduce((n, l) => n + l.price * l.qty, 0);
// The delivery charge, or null when it depends on the PIN code (the checkout asks the shop server).
function shippingFor(subtotal) {
  if (!subtotal || (SETTINGS.freeShippingAbove && subtotal >= SETTINGS.freeShippingAbove)) return 0;
  return SETTINGS.deliveryMode === "zones" ? null : (SETTINGS.shippingFee || 0);
}
// how much is missing to reach the shop's minimum order value
const minShort = subtotal => Math.max(0, (SETTINGS.minOrderValue || 0) - subtotal);
function renderCart() {
  const lines = cartLines();
  const total = subtotalOf(lines), count = lines.reduce((n, l) => n + l.qty, 0);
  const items = document.getElementById("items");
  if (!items) return;
  items.innerHTML = lines.length ? lines.map(l => `
    <div class="item">
      <a href="product.html?id=${l.p.id}" class="sw" style="background-image:url('${esc(photoFor(l.p, l.size))}')"></a>
      <div class="t">${esc(l.p.name)}${l.size ? `<small>${esc(optionText(l.p, l.size))}</small>` : ""}${l.custom ? `<small>Stitching: ${esc(l.custom)}</small>` : ""}<b>${rupee(l.price)}</b></div>
      <div class="qty"><button data-key="${esc(l.key)}" data-d="-1" aria-label="Less">−</button>${l.qty}<button data-key="${esc(l.key)}" data-d="1" aria-label="More">+</button></div>
    </div>`).join("") : `<p class="empty">Your cart is empty.<br><a href="shop.html">Start shopping →</a></p>`;
  items.onclick = e => { const b = e.target.closest("[data-key]"); if (b) changeQty(b.dataset.key, +b.dataset.d); };
  document.getElementById("total").textContent = rupee(total);
  document.getElementById("count").textContent = count;
  const short = lines.length ? minShort(total) : 0;
  document.getElementById("checkout").disabled = !lines.length || short > 0;
  document.getElementById("minNote").textContent = short ? `The minimum order is ${rupee(SETTINGS.minOrderValue)}. Please add ${rupee(short)} more.` : "";
  const ship = shippingFor(total), free = SETTINGS.freeShippingAbove || 0;
  const charge = ship === null ? "delivery charge shown at checkout" : ship ? `shipping ${rupee(ship)}` : "";
  document.getElementById("ship").innerHTML = !lines.length ? "" :
    ship === 0 ? `${icon("gift", 16)} You get free shipping!` :
    free ? `Add ${rupee(free - total)} more for free shipping${charge ? ` (${charge})` : ""}` : charge[0].toUpperCase() + charge.slice(1);
}
function toggleCart(open) { document.getElementById("cartRoot").classList.toggle("open", open); }
function orderText(lines) {
  let msg = `Hello ${SETTINGS.shopName}! I would like to order:\n\n`;
  lines.forEach(l => {
    msg += `• ${l.p.name}${l.size ? ` (${optionText(l.p, l.size).replace(": ", " ")})` : ""}${l.custom ? `, stitching: ${l.custom}` : ""} × ${l.qty} = ${rupee(l.price * l.qty)}\n`;
  });
  return msg + `\nTotal: ${rupee(subtotalOf(lines))}\n\nPlease confirm availability.`;
}
function checkout() {
  if (LIVE) location.href = "checkout.html";
  else window.open(waLink(orderText(cartLines())), "_blank");
}

function toast(text) {
  let t = document.getElementById("toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.appendChild(t); }
  t.textContent = text; t.classList.add("show");
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 1800);
}

// The logo always goes home: on the home page it glides back to the top, elsewhere it opens the home page.
function goHome(e) {
  if (document.querySelector("#silk, #cover")) { e.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); return false; }
  return true;
}
