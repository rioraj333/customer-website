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
          LIVE = true;
        }
      } catch (e) { /* no server: keep the built-in data */ }
      clearTimeout(timer);
    }
    cart = JSON.parse(localStorage.getItem("sc_bag") || "{}");
    for (const k in cart) {
      const [id, size] = k.split("|");
      const p = productById(id);
      if (!p || (p.sizes && !size) || stockOf(p, size) === 0) delete cart[k];
      else cart[k] = Math.min(cart[k], stockOf(p, size));
    }
    localStorage.setItem("sc_bag", JSON.stringify(cart));
  })();
  return _shopLoading;
}

// How many are in stock (no stock info = not tracked, treat as available)
function stockOf(p, size) {
  if (!p.stock) return 99;
  return p.stock[size || "ONE"] ?? 0;
}

// ---------- Header / footer ----------
function renderChrome(active) {
  const links = [["index.html", "Home", "home"], ["shop.html", "Shop", "shop"], ["about.html", "About", "about"], ["contact.html", "Contact", "contact"]];
  const shipNote = SETTINGS.freeShippingAbove ? `${icon("sparkle", 13)} Free shipping on orders above ${rupee(SETTINGS.freeShippingAbove)} &nbsp;|&nbsp; ` : `${icon("sparkle", 13)} `;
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

  const social = [["Instagram", SETTINGS.instagram], ["Facebook", SETTINGS.facebook]].filter(s => s[1]);
  document.body.insertAdjacentHTML("beforeend", `
    <footer>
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
        <span class="view">View details →</span>
      </div>
    </a>`;
}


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
// key: "id" or "id|size"
let cart = {};

function saveCart() { localStorage.setItem("sc_bag", JSON.stringify(cart)); renderCart(); }
function inCart(id, size) { return cart[size ? `${id}|${size}` : `${id}`] || 0; }
// Adds up to what's in stock. Returns how many were added.
function addToCart(id, size, qty = 1) {
  const p = productById(id);
  const key = size ? `${id}|${size}` : `${id}`;
  const room = Math.max(0, stockOf(p, size) - (cart[key] || 0));
  const add = Math.min(qty, room);
  if (add > 0) { cart[key] = (cart[key] || 0) + add; saveCart(); }
  return add;
}
function changeQty(key, d) {
  const [id, size] = key.split("|");
  if (d > 0 && cart[key] >= stockOf(productById(id), size)) { toast("No more in stock"); return; }
  cart[key] += d; if (cart[key] <= 0) delete cart[key]; saveCart();
}
function cartLines() {
  return Object.entries(cart).map(([key, qty]) => {
    const [id, size] = key.split("|");
    return { key, qty, size, p: productById(id) };
  }).filter(l => l.p);
}
function shippingFor(subtotal) {
  return !subtotal || subtotal >= (SETTINGS.freeShippingAbove || 0) ? 0 : (SETTINGS.shippingFee || 0);
}
function renderCart() {
  const lines = cartLines();
  let total = 0, count = 0;
  lines.forEach(l => { total += l.p.price * l.qty; count += l.qty; });
  const items = document.getElementById("items");
  if (!items) return;
  items.innerHTML = lines.length ? lines.map(l => `
    <div class="item">
      <a href="product.html?id=${l.p.id}" class="sw" style="background-image:url('${esc(l.p.img)}')"></a>
      <div class="t">${esc(l.p.name)}${l.size ? `<small>Size: ${esc(l.size)}</small>` : ""}<b>${rupee(l.p.price)}</b></div>
      <div class="qty"><button onclick="changeQty('${l.key}',-1)" aria-label="Less">−</button>${l.qty}<button onclick="changeQty('${l.key}',1)" aria-label="More">+</button></div>
    </div>`).join("") : `<p class="empty">Your cart is empty.<br><a href="shop.html">Start shopping →</a></p>`;
  document.getElementById("total").textContent = rupee(total);
  document.getElementById("count").textContent = count;
  document.getElementById("checkout").disabled = !lines.length;
  const left = (SETTINGS.freeShippingAbove || 0) - total;
  document.getElementById("ship").textContent = !lines.length ? "" :
    left > 0 ? `Add ${rupee(left)} more for free shipping` + (SETTINGS.shippingFee ? ` (shipping ${rupee(SETTINGS.shippingFee)})` : "")
             : `${icon("gift", 16)} You get free shipping!`;
}
function toggleCart(open) { document.getElementById("cartRoot").classList.toggle("open", open); }
function orderText(lines) {
  let msg = `Hello ${SETTINGS.shopName}! I would like to order:\n\n`, total = 0;
  lines.forEach(l => {
    msg += `• ${l.p.name}${l.size ? ` (Size ${l.size})` : ""} × ${l.qty} = ${rupee(l.p.price * l.qty)}\n`;
    total += l.p.price * l.qty;
  });
  return msg + `\nTotal: ${rupee(total)}\n\nPlease confirm availability.`;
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
  if (document.getElementById("silk")) { e.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); return false; }
  return true;
}
