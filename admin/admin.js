// Sai Boutique shop admin: orders, products, stock and settings.
"use strict";

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const rupee = n => "₹" + Number(n || 0).toLocaleString("en-IN");
const when = t => new Date(t * 1000).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const day = t => new Date(t * 1000).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const ONE = "ONE";
const STATUSES = ["New", "Confirmed", "Packed", "Shipped", "Delivered", "Cancelled"];
const NEXT = { New: ["Confirmed", "Cancelled"], Confirmed: ["Packed", "Shipped", "New", "Cancelled"], Packed: ["Shipped", "Confirmed", "Cancelled"],
               Shipped: ["Delivered", "Packed", "Cancelled"], Delivered: ["Shipped"], Cancelled: [] };
const PAY_METHODS = ["COD", "UPI", "Bank", "Cash", "Card"];
const SIZE_PRESETS = { "S – XXL": ["S", "M", "L", "XL", "XXL"], "XS – XXXL": ["XS", "S", "M", "L", "XL", "XXL", "XXXL"], "Free size": ["FREE SIZE"],
                       "Numbers 32–44": ["32", "34", "36", "38", "40", "42", "44"] };

let ME = null, CSRF = "", CATS = [], SETTINGS = {}, NEW_COUNT = 0;

// ---------------------------------------------------------------- api
async function api(method, path, data, isForm) {
  const opts = { method, headers: {}, credentials: "same-origin" };
  if (method !== "GET") opts.headers["X-CSRF-Token"] = CSRF;
  if (isForm) opts.body = data;
  else if (data !== undefined) { opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(data); }
  let r;
  try { r = await fetch("/api/admin" + path, opts); }
  catch (e) { throw new Error("Can't reach the shop server. Check your internet connection."); }
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== "/login") { ME = null; showLogin(); throw new Error(d.error || "Please log in."); }
  if (!r.ok) throw new Error(d.error || `Something went wrong (${r.status}).`);
  return d;
}

function toast(text, bad) {
  const t = $("#toast");
  t.textContent = text; t.className = "show" + (bad ? " bad" : "");
  clearTimeout(t._h); t._h = setTimeout(() => t.className = "", bad ? 4500 : 2200);
}
// run an async action, show errors as a toast, disable the button while busy
async function act(btn, fn, okMsg) {
  if (btn) btn.disabled = true;
  try { const r = await fn(); if (okMsg) toast(okMsg); return r; }
  catch (e) { toast(e.message, true); }
  finally { if (btn) btn.disabled = false; }
}

// ---------------------------------------------------------------- login
function showLogin(msg) {
  document.title = "Log in | Shop admin";
  $("#app").innerHTML = `
    <div class="login">
      <form class="card" id="loginForm">
        <img src="../images/brand/logo-header.svg" alt="Sai Boutique">
        <h1>Shop admin</h1>
        <label class="field"><span>Username</span><input id="lu" autocomplete="username" value="owner" required></label>
        <label class="field"><span>Password</span><input id="lp" type="password" autocomplete="current-password" required></label>
        <p class="err" id="lerr">${esc(msg || "")}</p>
        <button class="btn" id="lbtn">Log in</button>
        <a class="small muted" href="../" style="text-align:center">← Back to the website</a>
      </form>
    </div>`;
  $("#lp").focus();
  $("#loginForm").onsubmit = async e => {
    e.preventDefault();
    $("#lerr").textContent = "";
    $("#lbtn").disabled = true;
    try {
      const d = await api("POST", "/login", { username: $("#lu").value, password: $("#lp").value });
      ME = d.username; CSRF = d.csrf;
      await start();
    } catch (x) { $("#lerr").textContent = x.message; }
    finally { const b = $("#lbtn"); if (b) b.disabled = false; }
  };
}

async function logout() {
  await api("POST", "/logout").catch(() => {});
  ME = null; CSRF = ""; location.hash = ""; showLogin("You have logged out.");
}

// ---------------------------------------------------------------- shell
const NAV = [["#/", "🏠", "Dashboard", "dash"], ["#/orders", "🧾", "Orders", "orders"], ["#/products", "👗", "Products", "products"],
             ["#/inventory", "📦", "Stock", "inventory"], ["#/settings", "⚙️", "Settings", "settings"]];

function shell(active, html) {
  $("#app").innerHTML = `
    <div class="shell">
      <aside class="side">
        <a class="brand" href="#/"><img src="../images/brand/logo-header.svg" alt="Sai Boutique"><small>Shop admin</small></a>
        <nav class="nav">${NAV.map(([h, i, t, k]) => `<a href="${h}" class="${k === active ? "on" : ""}"><i>${i}</i>${t}${k === "orders" && NEW_COUNT ? `<span class="badge">${NEW_COUNT}</span>` : ""}</a>`).join("")}</nav>
        <div class="bottom">
          <a href="../" target="_blank" rel="noopener">↗ View website</a>
          <button id="logoutBtn">⎋ Log out (${esc(ME)})</button>
        </div>
      </aside>
      <div>
        <div class="mtop"><img src="../images/brand/logo-header.svg" alt="Sai Boutique"><span class="btns"><a class="btn ghost sm" href="../" target="_blank" rel="noopener">Website ↗</a><button id="logoutBtnM">Log out</button></span></div>
        <main id="view">${html}</main>
      </div>
    </div>`;
  $("#logoutBtn").onclick = logout;
  $("#logoutBtnM").onclick = logout;
  scrollTo(0, 0);
}

async function start() {
  [CATS, SETTINGS] = await Promise.all([api("GET", "/categories").then(d => d.categories), api("GET", "/settings")]);
  route();
}

window.addEventListener("hashchange", () => ME && route());

async function route() {
  const h = location.hash.replace(/^#/, "") || "/";
  const parts = h.split("?")[0].split("/").filter(Boolean);
  try {
    const d = await api("GET", "/dashboard");  // keeps the "new orders" badge fresh
    NEW_COUNT = d.counts.New;
    if (!parts.length) return viewDashboard(d);
    if (parts[0] === "orders" && parts[1] && parts[2] === "print") return viewSlip(+parts[1]);
    if (parts[0] === "orders" && parts[1]) return viewOrder(+parts[1]);
    if (parts[0] === "orders") return viewOrders(new URLSearchParams(h.split("?")[1] || ""));
    if (parts[0] === "products" && parts[1]) return viewProduct(parts[1] === "new" ? null : +parts[1]);
    if (parts[0] === "products") return viewProducts();
    if (parts[0] === "inventory") return viewInventory();
    if (parts[0] === "settings") return viewSettings();
    location.hash = "#/";
  } catch (e) {
    if (ME) shell("", `<p class="empty">${esc(e.message)}</p>`);
  }
}

const catName = slug => (CATS.find(c => c.slug === slug) || {}).name || slug;
const statusPill = s => `<span class="pill st-${esc(s)}">${esc(s)}</span>`;
const payPill = o => o.payment_status === "Paid" ? `<span class="pill pay-Paid">Paid${o.payment_method ? " · " + esc(o.payment_method) : ""}</span>` : `<span class="pill pay-Pending">Unpaid · ${esc(o.pay_pref)}</span>`;
const imgUrl = p => p ? (p.startsWith("/") || p.startsWith("http") ? p : "/" + p) : "../images/brand/icon.svg";
const sizeLabel = s => s === ONE ? "" : s;

function waNumber(phone) {
  let d = String(phone).replace(/\D/g, "");
  if (d.length === 10) d = "91" + d;
  return d;
}
const waUrl = (phone, text) => `https://wa.me/${waNumber(phone)}?text=${encodeURIComponent(text)}`;

// ---------------------------------------------------------------- dashboard
function viewDashboard(d) {
  document.title = "Dashboard | Shop admin";
  const orderRows = d.recent.map(o => `
    <tr class="click" data-href="#/orders/${o.id}"><td><b>${esc(o.number)}</b><div class="small muted">${when(o.created_at)}</div></td>
      <td>${esc(o.customer_name)}<div class="small muted hide-m">${esc(o.city)}</div></td>
      <td class="right">${rupee(o.total)}</td><td>${statusPill(o.status)}</td></tr>`).join("");
  shell("dash", `
    <div class="top"><h1>Hello, ${esc(ME)} 👋</h1><a class="btn" href="#/products/new">+ Add product</a></div>
    <div class="stats">
      <a class="stat ${d.counts.New ? "hl" : ""}" href="#/orders?status=New"><small>New orders</small><b>${d.counts.New}</b><span>waiting for you to confirm</span></a>
      <div class="stat"><small>Today</small><b>${rupee(d.today.amount)}</b><span>${d.today.orders} order${d.today.orders === 1 ? "" : "s"}</span></div>
      <div class="stat"><small>This month</small><b>${rupee(d.month.amount)}</b><span>${d.month.orders} order${d.month.orders === 1 ? "" : "s"}</span></div>
      <a class="stat" href="#/orders?status=Unpaid"><small>Not paid yet</small><b>${rupee(d.unpaid.amount)}</b><span>${d.unpaid.orders} order${d.unpaid.orders === 1 ? "" : "s"}</span></a>
    </div>
    <div class="grid2">
      <div class="card">
        <div class="top" style="margin-bottom:8px"><h2 style="margin:0">Latest orders</h2><a class="btn ghost sm" href="#/orders">All orders →</a></div>
        ${d.recent.length ? `<table><tbody>${orderRows}</tbody></table>` : `<p class="empty">No orders yet. They'll appear here as soon as customers check out.</p>`}
        <div class="tabs" style="margin:16px 0 0">${STATUSES.map(s => `<a class="tab" href="#/orders?status=${s}">${s} <em>${d.counts[s]}</em></a>`).join("")}</div>
      </div>
      <div class="card">
        <h2>Low stock <span class="small muted">(${d.lowStockAt} or fewer)</span></h2>
        ${d.lowStock.length ? `<table><tbody>${d.lowStock.map(s => `
          <tr class="click" data-href="#/products/${s.id}"><td>${esc(s.name)}${sizeLabel(s.size) ? ` <span class="muted">· ${esc(s.size)}</span>` : ""}</td>
          <td class="right ${s.qty ? "low" : "zero"}">${s.qty ? s.qty + " left" : "Sold out"}</td></tr>`).join("")}</tbody></table>`
          : `<p class="empty">All products are well stocked 👍</p>`}
        <a class="btn ghost sm" href="#/inventory" style="margin-top:12px">Update stock →</a>
      </div>
    </div>`);
  bindRowLinks();
}

function bindRowLinks() {
  document.querySelectorAll("tr[data-href]").forEach(tr => tr.onclick = () => location.hash = tr.dataset.href);
}

// ---------------------------------------------------------------- orders
async function viewOrders(qs) {
  document.title = "Orders | Shop admin";
  const status = qs.get("status") || "", q = qs.get("q") || "";
  const [d, dash] = await Promise.all([api("GET", `/orders?status=${encodeURIComponent(status)}&q=${encodeURIComponent(q)}`), api("GET", "/dashboard")]);
  const tabs = [["", "All"], ...STATUSES.map(s => [s, s]), ["Unpaid", "Not paid"]];
  shell("orders", `
    <div class="top"><h1>Orders</h1></div>
    <div class="tabs">${tabs.map(([v, t]) => `<a class="tab ${v === status ? "on" : ""}" href="#/orders?status=${v}${q ? "&q=" + encodeURIComponent(q) : ""}">${t}${STATUSES.includes(v) ? ` <em>${dash.counts[v]}</em>` : ""}</a>`).join("")}</div>
    <form class="filters" id="of"><input type="search" id="oq" placeholder="Search order no., name, phone or city" value="${esc(q)}"><button class="btn ghost">Search</button></form>
    <div class="card" style="padding:6px 14px">
      ${d.orders.length ? `<table>
        <thead><tr><th>Order</th><th>Customer</th><th class="hide-m">Items</th><th class="right">Total</th><th>Status</th><th class="hide-m">Payment</th></tr></thead>
        <tbody>${d.orders.map(o => `
          <tr class="click" data-href="#/orders/${o.id}">
            <td><b>${esc(o.number)}</b><div class="small muted">${when(o.created_at)}</div></td>
            <td>${esc(o.customer_name)}<div class="small muted">${esc(o.city)}</div></td>
            <td class="hide-m">${o.itemCount}</td>
            <td class="right"><b>${rupee(o.total)}</b></td>
            <td>${statusPill(o.status)}</td>
            <td class="hide-m">${payPill(o)}</td>
          </tr>`).join("")}</tbody></table>` : `<p class="empty">No orders here.</p>`}
    </div>`);
  $("#of").onsubmit = e => { e.preventDefault(); location.hash = `#/orders?status=${status}&q=${encodeURIComponent($("#oq").value.trim())}`; };
  bindRowLinks();
}

function customerMessage(o, status) {
  const shop = SETTINGS.shopName || "Sai Boutique";
  const first = o.customer_name.split(" ")[0];
  const pay = o.payment_status === "Paid" ? "" :
    o.pay_pref === "UPI" ? `\nPlease pay ${rupee(o.total)} by UPI to: [UPI ID] and send us the screenshot.` :
    o.pay_pref === "Bank" ? `\nPlease transfer ${rupee(o.total)} to: [bank details] and send us the screenshot.` :
    `\nPlease keep ${rupee(o.total)} ready for cash on delivery.`;
  const m = {
    New: `Hi ${first}, thank you for your order ${o.number} at ${shop}! We'll confirm it shortly.`,
    Confirmed: `Hi ${first}, your ${shop} order ${o.number} is confirmed ✅\nTotal: ${rupee(o.total)}${pay}`,
    Packed: `Hi ${first}, your ${shop} order ${o.number} is packed and will be shipped soon 📦`,
    Shipped: `Hi ${first}, your ${shop} order ${o.number} has been shipped 🚚\nTracking: [courier name and tracking number]`,
    Delivered: `Hi ${first}, your ${shop} order ${o.number} has been delivered. Thank you for shopping with us! 💖\nWe'd love to see a photo of you wearing it!`,
    Cancelled: `Hi ${first}, your ${shop} order ${o.number} has been cancelled. Please message us if you have any questions.`,
  };
  return m[status] || m.New;
}

async function viewOrder(id) {
  const o = await api("GET", `/orders/${id}`);
  document.title = `${o.number} | Shop admin`;
  const nexts = NEXT[o.status] || [];
  shell("orders", `
    <a class="back" href="#/orders">← All orders</a>
    <div class="top">
      <div><h1>${esc(o.number)} ${statusPill(o.status)}</h1><div class="muted small">Placed ${when(o.created_at)}</div></div>
      <div class="btns no-print"><a class="btn ghost" href="#/orders/${o.id}/print">🖨️ Packing slip / bill</a></div>
    </div>
    <div class="card" style="margin-bottom:20px">
      <div class="status-bar">
        <b style="margin-right:6px">Move to:</b>
        ${nexts.length ? nexts.map(s => `<button class="btn ${s === "Cancelled" ? "danger" : s === nexts[0] ? "" : "line"} sm" data-st="${s}">${s === "Cancelled" ? "✕ Cancel order" : s === "New" ? "↩ Back to New" : "→ " + s}</button>`).join("") : `<span class="muted">This order is cancelled.</span>`}
        <a class="btn wa sm" style="margin-left:auto" target="_blank" rel="noopener" href="${waUrl(o.phone, customerMessage(o, o.status))}">💬 WhatsApp customer</a>
      </div>
    </div>
    <div class="grid2">
      <div class="stack">
        <div class="card">
          <h2>Items</h2>
          <div class="items">${o.items.map(it => `
            <div class="it"><span class="thumb" style="background-image:url('${esc(imgUrl(it.img))}')"></span>
              <span><a href="#/products/${it.product_id}"><b>${esc(it.name)}</b></a><div class="small muted">${sizeLabel(it.size) ? "Size " + esc(it.size) + " · " : ""}${rupee(it.price)} × ${it.qty}</div></span>
              <b>${rupee(it.price * it.qty)}</b></div>`).join("")}</div>
          <div class="totals">
            <div><span>Subtotal</span><span>${rupee(o.subtotal)}</span></div>
            <div><span>Shipping</span><span>${o.shipping ? rupee(o.shipping) : "Free"}</span></div>
            <div class="grand"><span>Total</span><span>${rupee(o.total)}</span></div>
          </div>
        </div>
        <div class="card">
          <h2>History</h2>
          <div class="timeline">${o.events.slice().reverse().map(e => `<div>${esc(e.text)}<small>${when(e.created_at)}</small></div>`).join("")}</div>
          <form id="noteForm" class="btns" style="margin-top:14px"><input id="note" placeholder="Add a note (e.g. courier tracking no.)" style="flex:1;min-width:200px"><button class="btn ghost">Add note</button></form>
        </div>
      </div>
      <div class="stack">
        <div class="card">
          <h2>Customer</h2>
          <dl class="kv">
            <dt>Name</dt><dd><b>${esc(o.customer_name)}</b></dd>
            <dt>Phone</dt><dd><a href="tel:${esc(o.phone)}">${esc(o.phone)}</a></dd>
            <dt>Address</dt><dd>${esc(o.address).replace(/\n/g, "<br>")}<br>${esc(o.city)} – ${esc(o.pincode)}</dd>
            ${o.notes ? `<dt>Notes</dt><dd>${esc(o.notes)}</dd>` : ""}
          </dl>
          <div class="btns" style="margin-top:14px"><a class="btn ghost sm" href="tel:${esc(o.phone)}">📞 Call</a>
            <button class="btn ghost sm" id="copyAddr">📋 Copy address</button></div>
        </div>
        <div class="card">
          <h2>Payment ${payPill(o)}</h2>
          <p class="small muted" style="margin-bottom:12px">Customer chose: <b>${esc(o.pay_pref === "COD" ? "Cash on delivery" : o.pay_pref)}</b></p>
          ${o.payment_status === "Paid"
            ? `<button class="btn ghost sm" id="unpay">Mark as not paid</button>`
            : `<div class="btns"><select id="pm" style="width:auto">${PAY_METHODS.map(m => `<option ${m === o.pay_pref ? "selected" : ""}>${m}</option>`).join("")}</select>
               <button class="btn sm" id="pay">✓ Mark as paid</button></div>`}
        </div>
      </div>
    </div>`);

  document.querySelectorAll("[data-st]").forEach(b => b.onclick = async () => {
    const st = b.dataset.st;
    if (st === "Cancelled" && !confirm(`Cancel order ${o.number}? The items will go back into stock.`)) return;
    const done = await act(b, () => api("POST", `/orders/${o.id}/status`, { status: st }), `Order moved to ${st}`);
    if (done) {
      viewOrder(o.id);
      if (st !== "New" && confirm(`Send ${o.customer_name} a WhatsApp message that the order is ${st.toLowerCase()}?`))
        window.open(waUrl(o.phone, customerMessage(done, st)), "_blank");
    }
  });
  const pay = $("#pay"), unpay = $("#unpay");
  if (pay) pay.onclick = async () => { if (await act(pay, () => api("POST", `/orders/${o.id}/payment`, { paymentStatus: "Paid", method: $("#pm").value }), "Marked as paid")) viewOrder(o.id); };
  if (unpay) unpay.onclick = async () => { if (await act(unpay, () => api("POST", `/orders/${o.id}/payment`, { paymentStatus: "Pending" }), "Marked as not paid")) viewOrder(o.id); };
  $("#noteForm").onsubmit = async e => {
    e.preventDefault();
    if (!$("#note").value.trim()) return;
    if (await act(null, () => api("POST", `/orders/${o.id}/note`, { note: $("#note").value }), "Note added")) viewOrder(o.id);
  };
  $("#copyAddr").onclick = () => {
    const t = `${o.customer_name}\n${o.address}\n${o.city} - ${o.pincode}\nPhone: ${o.phone}`;
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast("Address copied"), () => prompt("Copy the address:", t));
  };
}

async function viewSlip(id) {
  const o = await api("GET", `/orders/${id}`);
  document.title = `Bill ${o.number}`;
  const s = SETTINGS;
  shell("orders", `
    <div class="top no-print"><a class="back" href="#/orders/${o.id}">← Back to order</a><button class="btn" onclick="print()">🖨️ Print</button></div>
    <div class="slip">
      <header>
        <img src="../images/brand/logo-header.svg" alt="${esc(s.shopName)}">
        <div style="text-align:right"><b style="font-size:18px">${o.payment_status === "Paid" ? "INVOICE" : "BILL / PACKING SLIP"}</b>
          <div>Order <b>${esc(o.number)}</b></div><div>${day(o.created_at)}</div></div>
      </header>
      <div class="two">
        <div><h3>From</h3><b>${esc(s.shopName)}</b><br>${(s.address || []).map(esc).join("<br>")}<br>${esc(s.phone || "")}</div>
        <div><h3>Ship to</h3><b>${esc(o.customer_name)}</b><br>${esc(o.address).replace(/\n/g, "<br>")}<br>${esc(o.city)} – ${esc(o.pincode)}<br>Phone: ${esc(o.phone)}</div>
      </div>
      <table>
        <thead><tr><th>Item</th><th>Size</th><th class="right">Price</th><th class="right">Qty</th><th class="right">Amount</th></tr></thead>
        <tbody>${o.items.map(it => `<tr><td>${esc(it.name)}</td><td>${esc(sizeLabel(it.size) || "–")}</td><td class="right">${rupee(it.price)}</td><td class="right">${it.qty}</td><td class="right">${rupee(it.price * it.qty)}</td></tr>`).join("")}</tbody>
      </table>
      <div class="totals" style="max-width:280px;margin-left:auto">
        <div><span>Subtotal</span><span>${rupee(o.subtotal)}</span></div>
        <div><span>Shipping</span><span>${o.shipping ? rupee(o.shipping) : "Free"}</span></div>
        <div class="grand"><span>Total</span><span>${rupee(o.total)}</span></div>
        <div><span>Payment</span><span>${o.payment_status === "Paid" ? "Paid (" + esc(o.payment_method) + ")" : esc(o.pay_pref) + " – not paid yet"}</span></div>
      </div>
      ${o.notes ? `<p style="margin-top:16px"><b>Customer notes:</b> ${esc(o.notes)}</p>` : ""}
      <p class="foot">Thank you for shopping with ${esc(s.shopName)}! ${esc(s.tagline || "")}</p>
    </div>`);
}

// ---------------------------------------------------------------- products
async function viewProducts() {
  document.title = "Products | Shop admin";
  const qs = new URLSearchParams(location.hash.split("?")[1] || "");
  const q = qs.get("q") || "", cat = qs.get("cat") || "";
  const d = await api("GET", `/products?q=${encodeURIComponent(q)}&cat=${encodeURIComponent(cat)}`);
  const low = +SETTINGS.lowStockAt || 2;
  shell("products", `
    <div class="top"><h1>Products <span class="muted small">(${d.products.length})</span></h1><a class="btn" href="#/products/new">+ Add product</a></div>
    <form class="filters" id="pf">
      <input type="search" id="pq" placeholder="Search name, colour or fabric" value="${esc(q)}">
      <select id="pc"><option value="">All categories</option>${CATS.map(c => `<option value="${esc(c.slug)}" ${c.slug === cat ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select>
      <button class="btn ghost">Search</button>
    </form>
    <div class="card" style="padding:6px 14px">
      ${d.products.length ? `<table>
        <thead><tr><th>Product</th><th class="hide-m">Category</th><th class="right">Price</th><th>Stock</th><th class="hide-m">On website</th></tr></thead>
        <tbody>${d.products.map(p => `
          <tr class="click" data-href="#/products/${p.id}">
            <td><div class="namecell"><span class="thumb" style="background-image:url('${esc(imgUrl(p.img))}')"></span><span><b>${esc(p.name)}</b>${p.featured ? ' <span title="Shown on home page">⭐</span>' : ""}<div class="small muted">${esc(p.colour)}</div></span></div></td>
            <td class="hide-m">${esc(catName(p.cat))}</td>
            <td class="right">${rupee(p.price)}</td>
            <td><div class="stockchips">${Object.entries(p.stock).map(([s, n]) => `<span class="${n === 0 ? "zero" : n <= low ? "low" : ""}">${s === ONE ? "" : esc(s) + ": "}${n}</span>`).join("")}</div></td>
            <td class="hide-m">${p.active ? (p.soldOut ? '<span class="pill st-Cancelled">Sold out</span>' : '<span class="pill st-Delivered">Showing</span>') : '<span class="pill hidden-pill">Hidden</span>'}</td>
          </tr>`).join("")}</tbody></table>` : `<p class="empty">No products found.</p>`}
    </div>`);
  $("#pf").onsubmit = e => { e.preventDefault(); location.hash = `#/products?q=${encodeURIComponent($("#pq").value.trim())}&cat=${$("#pc").value}`; };
  $("#pc").onchange = () => $("#pf").requestSubmit();
  bindRowLinks();
}

async function viewProduct(id) {
  const p = id ? await api("GET", `/products/${id}`) : {
    name: "", cat: CATS[0] && CATS[0].slug, price: "", mrp: "", tag: "", featured: false, active: true,
    colour: "", fabric: "", desc: "", details: [], sizes: null, stock: { [ONE]: 1 }, images: [] };
  document.title = (id ? p.name : "New product") + " | Shop admin";
  let sized = !!p.sizes;
  let rows = sized ? p.sizes.map(s => [s, p.stock[s]]) : [];
  let single = sized ? 0 : (p.stock[ONE] ?? 0);

  shell("products", `
    <a class="back" href="#/products">← All products</a>
    <div class="top"><h1>${id ? esc(p.name) : "Add a product"}</h1>
      ${id ? `<div class="btns"><a class="btn ghost" href="../product.html?id=${p.id}" target="_blank" rel="noopener">View on website ↗</a></div>` : ""}</div>
    <form id="prodForm" class="grid2" novalidate>
      <div class="stack">
        <div class="card">
          <h2>Details</h2>
          <label class="field"><span>Product name *</span><input id="f_name" value="${esc(p.name)}" maxlength="120" placeholder="e.g. Kanchipuram Pure Silk Saree"></label>
          <div class="row">
            <label class="field"><span>Category *</span><select id="f_cat">${CATS.map(c => `<option value="${esc(c.slug)}" ${c.slug === p.cat ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>
            <label class="field"><span>Tag</span><input id="f_tag" value="${esc(p.tag)}" maxlength="20" placeholder="New, Bestseller, Festive…" list="tags"><datalist id="tags"><option>New</option><option>Bestseller</option><option>Trending</option><option>Festive</option><option>Limited</option></datalist></label>
          </div>
          <div class="row">
            <label class="field"><span>Selling price (₹) *</span><input id="f_price" type="number" min="1" value="${esc(p.price)}"></label>
            <label class="field"><span>Original price / MRP (₹)</span><input id="f_mrp" type="number" min="1" value="${esc(p.mrp ?? "")}"><small>Optional. Shows as crossed-out with "% off".</small></label>
          </div>
          <div class="row">
            <label class="field"><span>Colour</span><input id="f_colour" value="${esc(p.colour)}" maxlength="80" placeholder="e.g. Red with green border"></label>
            <label class="field"><span>Fabric</span><input id="f_fabric" value="${esc(p.fabric)}" maxlength="80" placeholder="e.g. Pure silk"></label>
          </div>
          <label class="field"><span>Description</span><textarea id="f_desc" maxlength="2000" placeholder="A few lines about the product, the occasion it suits, the feel of the fabric…">${esc(p.desc)}</textarea></label>
          <label class="field"><span>Details (one per line)</span><textarea id="f_details" placeholder="Saree length 5.5 m&#10;Blouse piece included&#10;Dry clean only">${esc((p.details || []).join("\n"))}</textarea></label>
        </div>
        <div class="card">
          <h2>Photos</h2>
          ${id ? `<p class="small muted" style="margin-bottom:12px">The first photo is the main one. Photos are cropped to portrait (3:4) automatically. Up to 8.</p>
            <div class="photos" id="photos"></div>`
            : `<p class="muted small">Save the product first, then you can add photos.</p>`}
        </div>
      </div>
      <div class="stack">
        <div class="card">
          <h2>Stock</h2>
          <label class="check"><input type="checkbox" id="f_sized" ${sized ? "checked" : ""}> Sold in sizes (chudithar, kurti, lehenga…)</label>
          <div id="stockEd"></div>
        </div>
        <div class="card">
          <h2>On the website</h2>
          <label class="check"><input type="checkbox" id="f_active" ${p.active ? "checked" : ""}> Show on the website</label>
          <label class="check"><input type="checkbox" id="f_featured" ${p.featured ? "checked" : ""}> Feature on the home page ⭐</label>
        </div>
        <div class="card">
          <p class="err" id="perr"></p>
          <div class="btns"><button class="btn" id="saveBtn" type="submit">${id ? "Save changes" : "Save product"}</button>
            ${id ? `<button class="btn danger" type="button" id="delBtn">Delete</button>` : ""}</div>
        </div>
      </div>
    </form>`);

  function stockEditor() {
    const ed = $("#stockEd");
    if (!sized) {
      ed.innerHTML = `<label class="field"><span>Pieces in stock</span><input type="number" min="0" id="f_single" value="${single}"></label>`;
      $("#f_single").oninput = e => single = e.target.value;
      return;
    }
    ed.innerHTML = `
      <div class="small muted" style="margin-bottom:8px">Quick sizes: ${Object.keys(SIZE_PRESETS).map(k => `<button type="button" class="btn ghost sm" data-preset="${esc(k)}">${esc(k)}</button>`).join(" ")}</div>
      <div class="sizes-ed">${rows.map(([s, n], i) => `
        <div class="size-row"><input value="${esc(s)}" data-i="${i}" data-k="s" placeholder="Size" maxlength="12"><input type="number" min="0" value="${n}" data-i="${i}" data-k="n" placeholder="Qty"><button type="button" class="btn ghost sm" data-del="${i}" title="Remove size">✕</button></div>`).join("")}
      </div>
      <button type="button" class="btn line sm" id="addSize" style="margin-top:10px">+ Add size</button>`;
    ed.querySelectorAll("[data-i]").forEach(inp => inp.oninput = () => { const r = rows[inp.dataset.i]; if (inp.dataset.k === "s") r[0] = inp.value; else r[1] = inp.value; });
    ed.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { rows.splice(+b.dataset.del, 1); stockEditor(); });
    ed.querySelectorAll("[data-preset]").forEach(b => b.onclick = () => {
      const have = Object.fromEntries(rows.map(([s, n]) => [String(s).toUpperCase(), n]));
      rows = SIZE_PRESETS[b.dataset.preset].map(s => [s, have[s] ?? 0]); stockEditor();
    });
    $("#addSize").onclick = () => { rows.push(["", 0]); stockEditor(); ed.querySelector(".size-row:last-child input").focus(); };
  }
  $("#f_sized").onchange = e => {
    sized = e.target.checked;
    if (sized && !rows.length) rows = SIZE_PRESETS["S – XXL"].map(s => [s, 0]);
    stockEditor();
  };
  stockEditor();

  function photos(prod) {
    const el = $("#photos");
    if (!el) return;
    el.innerHTML = prod.images.map((im, i) => `
      <div class="ph"><div class="img" style="background-image:url('${esc(imgUrl(im.path))}')">${i ? "" : "<b>Main</b>"}</div>
        <div class="acts"><button type="button" data-mv="${i}" data-d="-1" title="Move left" ${i ? "" : "disabled"}>◀</button>
          <button type="button" data-rm="${im.id}" title="Delete photo">🗑</button>
          <button type="button" data-mv="${i}" data-d="1" title="Move right" ${i < prod.images.length - 1 ? "" : "disabled"}>▶</button></div></div>`).join("")
      + (prod.images.length < 8 ? `<label class="upload" id="up">📷<br>Add photos<input type="file" accept="image/*" multiple id="file"></label>` : "");
    el.querySelectorAll("[data-rm]").forEach(b => b.onclick = async () => {
      if (!confirm("Delete this photo?")) return;
      const r = await act(b, () => api("DELETE", `/products/${prod.id}/images/${b.dataset.rm}`), "Photo deleted");
      if (r) photos(r);
    });
    el.querySelectorAll("[data-mv]").forEach(b => b.onclick = async () => {
      const ids = prod.images.map(x => x.id), i = +b.dataset.mv, j = i + +b.dataset.d;
      [ids[i], ids[j]] = [ids[j], ids[i]];
      const r = await act(b, () => api("POST", `/products/${prod.id}/images/order`, { ids }));
      if (r) photos(r);
    });
    const file = $("#file");
    if (file) file.onchange = async () => {
      const files = [...file.files].slice(0, 8 - prod.images.length);
      let latest = prod;
      for (let k = 0; k < files.length; k++) {
        $("#up").innerHTML = `Uploading ${k + 1} of ${files.length}…`;
        const fd = new FormData(); fd.append("photo", files[k]);
        try { latest = await api("POST", `/products/${prod.id}/images`, fd, true); }
        catch (e) { toast(`${files[k].name}: ${e.message}`, true); }
      }
      photos(latest);
      if (files.length) toast(files.length === 1 ? "Photo added" : `${files.length} photos added`);
    };
  }
  if (id) photos(p);

  $("#prodForm").onsubmit = async e => {
    e.preventDefault();
    $("#perr").textContent = "";
    const stock = {};
    if (sized) {
      for (const [s, n] of rows) { if (String(s).trim()) stock[String(s).trim()] = n === "" ? 0 : Number(n); }
      if (!Object.keys(stock).length) { $("#perr").textContent = "Please add at least one size."; return; }
    } else stock[ONE] = single === "" ? 0 : Number(single);
    const v = k => $("#f_" + k).value;
    const data = { name: v("name"), cat: v("cat"), price: v("price"), mrp: v("mrp"), tag: v("tag"), colour: v("colour"), fabric: v("fabric"),
                   desc: v("desc"), details: v("details"), sized, stock, active: $("#f_active").checked, featured: $("#f_featured").checked };
    try {
      $("#saveBtn").disabled = true;
      const r = await api(id ? "PUT" : "POST", id ? `/products/${id}` : "/products", data);
      toast(id ? "Saved ✓" : "Product added ✓ Now add photos.");
      if (!id) location.hash = `#/products/${r.id}`; else viewProduct(id);
    } catch (x) { $("#perr").textContent = x.message; }
    finally { const b = $("#saveBtn"); if (b) b.disabled = false; }
  };
  const del = $("#delBtn");
  if (del) del.onclick = async () => {
    if (!confirm(`Delete "${p.name}"? This can't be undone.`)) return;
    const r = await act(del, () => api("DELETE", `/products/${id}`));
    if (r) { toast(r.deleted ? "Product deleted" : r.message); location.hash = "#/products"; }
  };
}

// ---------------------------------------------------------------- inventory
async function viewInventory() {
  document.title = "Stock | Shop admin";
  const qs = new URLSearchParams(location.hash.split("?")[1] || "");
  const onlyLow = qs.get("low") === "1";
  const d = await api("GET", "/products");
  const low = +SETTINGS.lowStockAt || 2;
  const rows = [];
  d.products.forEach(p => Object.entries(p.stock).forEach(([s, n]) => { if (!onlyLow || n <= low) rows.push({ p, s, n }); }));
  shell("inventory", `
    <div class="top"><h1>Stock</h1>
      <div class="tabs" style="margin:0"><a class="tab ${onlyLow ? "" : "on"}" href="#/inventory">All</a><a class="tab ${onlyLow ? "on" : ""}" href="#/inventory?low=1">Low &amp; sold out</a></div></div>
    <p class="muted small" style="margin-bottom:14px">Use + and − for quick changes, or "Adjust" to add a new delivery with a note. Orders reduce stock automatically, and cancelled orders put it back.</p>
    <div class="card" style="padding:6px 14px">
      ${rows.length ? `<table>
        <thead><tr><th>Product</th><th>Size</th><th>In stock</th><th class="right hide-m"></th></tr></thead>
        <tbody>${rows.map(({ p, s, n }) => `
          <tr><td><div class="namecell"><span class="thumb" style="background-image:url('${esc(imgUrl(p.img))}')"></span><a href="#/products/${p.id}"><b>${esc(p.name)}</b>${p.active ? "" : ' <span class="pill hidden-pill">Hidden</span>'}</a></div></td>
            <td>${s === ONE ? '<span class="muted">–</span>' : esc(s)}</td>
            <td><span class="adj"><button data-p="${p.id}" data-s="${esc(s)}" data-c="-1" ${n ? "" : "disabled"} aria-label="Remove one">−</button><b class="${n === 0 ? "zero" : n <= low ? "low" : ""}">${n}</b><button data-p="${p.id}" data-s="${esc(s)}" data-c="1" aria-label="Add one">+</button></span></td>
            <td class="right hide-m"><button class="btn ghost sm" data-adj="${p.id}" data-s="${esc(s)}" data-name="${esc(p.name)}">Adjust…</button> <button class="btn ghost sm" data-hist="${p.id}">History</button></td></tr>`).join("")}</tbody></table>`
        : `<p class="empty">${onlyLow ? "Nothing is low on stock 👍" : "No products yet."}</p>`}
    </div>
    <div id="hist"></div>`);
  document.querySelectorAll("[data-c]").forEach(b => b.onclick = async () => {
    const r = await act(b, () => api("POST", "/stock/adjust", { productId: +b.dataset.p, size: b.dataset.s, change: +b.dataset.c,
                                                                 reason: +b.dataset.c > 0 ? "Added (quick +1)" : "Removed (quick −1)" }));
    if (r) { const n = r.stock[b.dataset.s]; const cell = b.parentElement.querySelector("b"); cell.textContent = n;
             cell.className = n === 0 ? "zero" : n <= low ? "low" : ""; b.parentElement.querySelector("[data-c='-1']").disabled = !n; }
  });
  document.querySelectorAll("[data-adj]").forEach(b => b.onclick = async () => {
    const label = b.dataset.name + (b.dataset.s === ONE ? "" : ` (size ${b.dataset.s})`);
    const ch = prompt(`${label}\n\nHow many to add? Use a minus for removing, e.g. -2 for damaged pieces.`, "5");
    if (ch === null || !ch.trim()) return;
    const reason = prompt("Reason (optional):", +ch > 0 ? "New stock arrived" : "Damaged / given away");
    if (await act(b, () => api("POST", "/stock/adjust", { productId: +b.dataset.adj, size: b.dataset.s, change: ch.trim(), reason: reason || "" }), "Stock updated")) viewInventory();
  });
  document.querySelectorAll("[data-hist]").forEach(b => b.onclick = async () => {
    const h = await act(b, () => api("GET", `/stock/moves?productId=${b.dataset.hist}`));
    if (!h) return;
    $("#hist").innerHTML = `<div class="card" style="margin-top:20px"><h2>Stock history: ${esc(h.moves[0] ? h.moves[0].name : "")}</h2>
      <table><thead><tr><th>When</th><th>Size</th><th class="right">Change</th><th>Reason</th></tr></thead><tbody>
      ${h.moves.map(m => `<tr><td>${when(m.created_at)}</td><td>${m.size === ONE ? "–" : esc(m.size)}</td><td class="right ${m.change < 0 ? "low" : ""}">${m.change > 0 ? "+" : ""}${m.change}</td>
        <td>${m.order_id ? `<a href="#/orders/${m.order_id}"><u>${esc(m.reason)}</u></a>` : esc(m.reason)}</td></tr>`).join("")}</tbody></table></div>`;
    $("#hist").scrollIntoView({ behavior: "smooth" });
  });
}

// ---------------------------------------------------------------- settings
async function viewSettings() {
  document.title = "Settings | Shop admin";
  const s = SETTINGS = await api("GET", "/settings");
  const f = (k, label, extra = "", hint = "") => `<label class="field"><span>${label}</span><input id="s_${k}" value="${esc(s[k] ?? "")}" ${extra}>${hint ? `<small>${hint}</small>` : ""}</label>`;
  shell("settings", `
    <div class="top"><h1>Settings</h1></div>
    <div class="grid2">
      <form class="card" id="sf">
        <h2>Shop details</h2>
        <div class="row">${f("shopName", "Shop name")}${f("tagline", "Tagline")}</div>
        ${f("whatsapp", "WhatsApp number for orders *", 'inputmode="tel"', "With country code, e.g. 919876543210. Customers' orders and messages go here.")}
        <div class="row">${f("phone", "Phone (shown on website)")}${f("email", "Email")}</div>
        <label class="field"><span>Address (one line each)</span><textarea id="s_address">${esc((s.address || []).join("\n"))}</textarea></label>
        <label class="field"><span>Store hours (one line each)</span><textarea id="s_hours">${esc((s.hours || []).join("\n"))}</textarea></label>
        ${f("mapQuery", "Google Maps location", "", 'Shop name and area as you\'d type it in Google Maps, e.g. "Sai Boutique, T Nagar, Chennai".')}
        <div class="row3">${f("freeShippingAbove", "Free shipping above (₹)", 'type="number" min="0"')}${f("shippingFee", "Shipping charge (₹)", 'type="number" min="0"', "Below the free limit")}${f("lowStockAt", "Low stock warning at", 'type="number" min="0"')}</div>
        <div class="row">${f("instagram", "Instagram link", 'placeholder="https://instagram.com/…"')}${f("facebook", "Facebook link", 'placeholder="https://facebook.com/…"')}</div>
        <p class="err" id="serr"></p>
        <button class="btn" id="sbtn">Save settings</button>
      </form>
      <form class="card" id="pwf">
        <h2>Change password</h2>
        <label class="field"><span>Current password</span><input type="password" id="pw0" autocomplete="current-password"></label>
        <label class="field"><span>New password</span><input type="password" id="pw1" autocomplete="new-password"><small>At least 8 characters.</small></label>
        <label class="field"><span>New password again</span><input type="password" id="pw2" autocomplete="new-password"></label>
        <p class="err" id="pwerr"></p>
        <button class="btn" id="pwbtn">Change password</button>
      </form>
    </div>`);
  $("#sf").onsubmit = async e => {
    e.preventDefault(); $("#serr").textContent = "";
    const data = {};
    ["shopName", "tagline", "whatsapp", "phone", "email", "mapQuery", "freeShippingAbove", "shippingFee", "lowStockAt", "instagram", "facebook", "address", "hours"]
      .forEach(k => data[k] = $("#s_" + k).value);
    try { $("#sbtn").disabled = true; SETTINGS = await api("PUT", "/settings", data); toast("Settings saved ✓"); viewSettings(); }
    catch (x) { $("#serr").textContent = x.message; }
    finally { const b = $("#sbtn"); if (b) b.disabled = false; }
  };
  $("#pwf").onsubmit = async e => {
    e.preventDefault(); $("#pwerr").textContent = "";
    if ($("#pw1").value !== $("#pw2").value) { $("#pwerr").textContent = "The new passwords don't match."; return; }
    try { $("#pwbtn").disabled = true; await api("POST", "/password", { current: $("#pw0").value, new: $("#pw1").value }); toast("Password changed ✓"); $("#pwf").reset(); }
    catch (x) { $("#pwerr").textContent = x.message; }
    finally { $("#pwbtn").disabled = false; }
  };
}

// ---------------------------------------------------------------- go
(async () => {
  try {
    const d = await api("GET", "/me");
    ME = d.username; CSRF = d.csrf;
    await start();
  } catch (e) {
    if (!ME) showLogin(/reach/.test(e.message) ? e.message : "");
  }
})();
