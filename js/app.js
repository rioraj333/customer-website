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
  const shipNote = SETTINGS.freeShippingAbove ? `✨ Free shipping on orders above ${rupee(SETTINGS.freeShippingAbove)} &nbsp;|&nbsp; ` : "✨ ";
  document.body.insertAdjacentHTML("afterbegin", `
    <div class="strip">${shipNote}Order easily on WhatsApp ✨</div>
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
    <a class="float-wa" href="${waLink("Hello " + SETTINGS.shopName + "! I have a question.")}" target="_blank" rel="noopener" title="Chat on WhatsApp">💬</a>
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
             : "🎉 You get free shipping!";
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
