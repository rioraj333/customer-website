// Shared code for every page: header, footer, bag, product cards.

const rupee = n => "₹" + n.toLocaleString("en-IN");
const param = k => new URLSearchParams(location.search).get(k);
const catBySlug = s => CATEGORIES.find(c => c.slug === s);
const productById = id => PRODUCTS.find(p => p.id == id);
const off = p => p.mrp ? Math.round((1 - p.price / p.mrp) * 100) : 0;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const waLink = text => `https://wa.me/${SETTINGS.whatsapp}?text=${encodeURIComponent(text)}`;

// ---------- Header / footer ----------
function renderChrome(active) {
  const links = [["index.html", "Home", "home"], ["shop.html", "Shop", "shop"], ["about.html", "About", "about"], ["contact.html", "Contact", "contact"]];
  document.body.insertAdjacentHTML("afterbegin", `
    <div class="strip">✨ Free shipping on orders above ${rupee(SETTINGS.freeShippingAbove)} &nbsp;|&nbsp; Order easily on WhatsApp ✨</div>
    <header>
      <div class="wrap nav">
        <a href="index.html" class="logo"><img src="images/brand/logo-header.svg" alt="Sai Boutique" width="139" height="60"></a>
        <nav class="links" id="links">
          ${links.map(([h, t, k]) => `<a href="${h}" class="${k === active ? "on" : ""}">${t}</a>`).join("")}
        </nav>
        <div class="nav-right">
          <button class="cart-btn" onclick="toggleCart(true)" aria-label="Open bag">🛍️ Bag <em id="count">0</em></button>
          <button class="menu-toggle" aria-label="Menu" onclick="document.getElementById('links').classList.toggle('show')">☰</button>
        </div>
      </div>
    </header>`);

  const social = [["Instagram", SETTINGS.instagram], ["Facebook", SETTINGS.facebook]].filter(s => s[1]);
  document.body.insertAdjacentHTML("beforeend", `
    <footer>
      <div class="wrap fgrid">
        <div>
          <a href="index.html" class="logo"><img src="images/brand/logo-header-light.svg" alt="Sai Boutique" width="186" height="80"></a>
          <p>Silk sarees, cotton sarees, chudithars, salwar suits and more, chosen with care for every occasion.</p>
        </div>
        <div><h4>Shop</h4>${CATEGORIES.map(c => `<a href="shop.html?cat=${c.slug}">${c.name}</a>`).join("")}</div>
        <div><h4>Help</h4><a href="about.html">About us</a><a href="contact.html">Contact</a><a href="${waLink("Hello! I have a question.")}" target="_blank" rel="noopener">WhatsApp us</a>
          ${social.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${n}</a>`).join("")}</div>
        <div><h4>Visit us</h4><p>${SETTINGS.address.join("<br>")}</p><p>${SETTINGS.phone}</p></div>
      </div>
      <div class="copy">© ${new Date().getFullYear()} ${SETTINGS.shopName}. All rights reserved.</div>
    </footer>
    <a class="float-wa" href="${waLink("Hello " + SETTINGS.shopName + "! I have a question.")}" target="_blank" rel="noopener" title="Chat on WhatsApp">💬</a>
    <div id="cartRoot">
      <div class="overlay" onclick="toggleCart(false)"></div>
      <aside class="drawer" aria-label="Your bag">
        <div class="dhead"><h3>Your bag</h3><button class="x" onclick="toggleCart(false)" aria-label="Close">×</button></div>
        <div class="items" id="items"></div>
        <div class="dfoot">
          <p class="ship" id="ship"></p>
          <div class="total"><span>Total</span><b id="total">₹0</b></div>
          <button class="wa" id="checkout" onclick="checkout()">Order on WhatsApp</button>
        </div>
      </aside>
    </div>`);
  renderCart();
}

// ---------- Product card ----------
function productCard(p) {
  const c = catBySlug(p.cat);
  return `
    <a class="card" href="product.html?id=${p.id}">
      <div class="thumb" style="background-image:url('${p.img}')">
        ${p.tag ? `<span class="tag">${esc(p.tag)}</span>` : ""}
        ${off(p) ? `<span class="off">${off(p)}% off</span>` : ""}
      </div>
      <div class="info">
        <span class="type">${c ? c.name : ""}</span>
        <h3>${esc(p.name)}</h3>
        <div class="price"><b>${rupee(p.price)}</b>${p.mrp ? `<s>${rupee(p.mrp)}</s>` : ""}</div>
        <span class="view">View details →</span>
      </div>
    </a>`;
}

// ---------- Bag (stored in the browser, shared across pages) ----------
// key: "id" or "id|size"
let cart = JSON.parse(localStorage.getItem("sc_bag") || "{}");
for (const k in cart) if (!productById(k.split("|")[0])) delete cart[k];

function saveCart() { localStorage.setItem("sc_bag", JSON.stringify(cart)); renderCart(); }
function addToCart(id, size, qty = 1) {
  const key = size ? `${id}|${size}` : `${id}`;
  cart[key] = (cart[key] || 0) + qty;
  saveCart();
}
function changeQty(key, d) { cart[key] += d; if (cart[key] <= 0) delete cart[key]; saveCart(); }
function cartLines() {
  return Object.entries(cart).map(([key, qty]) => {
    const [id, size] = key.split("|");
    return { key, qty, size, p: productById(id) };
  });
}
function renderCart() {
  const lines = cartLines();
  let total = 0, count = 0;
  lines.forEach(l => { total += l.p.price * l.qty; count += l.qty; });
  const items = document.getElementById("items");
  if (!items) return;
  items.innerHTML = lines.length ? lines.map(l => `
    <div class="item">
      <a href="product.html?id=${l.p.id}" class="sw" style="background-image:url('${l.p.img}')"></a>
      <div class="t">${esc(l.p.name)}${l.size ? `<small>Size: ${l.size}</small>` : ""}<b>${rupee(l.p.price)}</b></div>
      <div class="qty"><button onclick="changeQty('${l.key}',-1)" aria-label="Less">−</button>${l.qty}<button onclick="changeQty('${l.key}',1)" aria-label="More">+</button></div>
    </div>`).join("") : `<p class="empty">Your bag is empty.<br><a href="shop.html">Start shopping →</a></p>`;
  document.getElementById("total").textContent = rupee(total);
  document.getElementById("count").textContent = count;
  document.getElementById("checkout").disabled = !lines.length;
  const left = SETTINGS.freeShippingAbove - total;
  document.getElementById("ship").textContent = !lines.length ? "" :
    left > 0 ? `Add ${rupee(left)} more for free shipping` : "🎉 You get free shipping!";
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
function checkout() { window.open(waLink(orderText(cartLines())), "_blank"); }

function toast(text) {
  let t = document.getElementById("toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.appendChild(t); }
  t.textContent = text; t.classList.add("show");
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 1800);
}
