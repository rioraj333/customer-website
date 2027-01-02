// Sai Boutique admin: orders, products, stock, reports, customers, slides, delivery and settings.
"use strict";

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const rupee = n => "₹" + Number(n || 0).toLocaleString("en-IN");
const money2 = n => { n = Math.round(Number(n || 0) * 100) / 100; return "₹" + n.toLocaleString("en-IN", n % 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {}); };   // purchase prices may have paise
const when = t => new Date(t * 1000).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const day = t => new Date(t * 1000).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const dateText = iso => iso ? new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "";
const ONE = "ONE";
const STATUSES = ["New", "Confirmed", "Stitching", "Packed", "Shipped", "Delivered", "Cancelled"];
const NEXT = { New: ["Confirmed", "Cancelled"], Confirmed: ["Packed", "Stitching", "Shipped", "New", "Cancelled"], Stitching: ["Packed", "Confirmed", "Cancelled"],
               Packed: ["Shipped", "Delivered", "Stitching", "Cancelled"], Shipped: ["Delivered", "Packed", "Cancelled"], Delivered: ["Shipped"], Cancelled: [] };
const kgText = g => `${+(g / 1000).toFixed(2)} kg`;  // weights are kept in grams, shown in kg
const PAY_METHODS = ["Cash", "COD", "UPI", "Bank", "Card", "Online"];
const PAY_PREF_TEXT = { COD: "Cash on delivery", UPI: "UPI", Bank: "Bank transfer" };
const SIZE_PRESETS = { "S – XXL": ["S", "M", "L", "XL", "XXL"], "XS – XXXL": ["XS", "S", "M", "L", "XL", "XXL", "XXXL"], "32 – 42": ["32", "34", "36", "38", "40", "42"], "Free size": ["FREE SIZE"] };
const COLOUR_PRESETS = { "Maroon / Navy / Green": ["Maroon", "Navy", "Green"], "Black / White": ["Black", "White"] };

let ME = null, CSRF = "", CATS = [], SETTINGS = {}, NEW_COUNT = 0, TODAY = "";   // TODAY = the shop server's date
let ROLE = "staff", PAGES = [];   // who is logged in: "owner" sees everything; staff see only PAGES
const can = k => k === "users" || k === "password" ? ROLE === "owner" : PAGES.includes(k);
const setMe = d => { ME = d.username; CSRF = d.csrf; ROLE = d.role || "owner"; PAGES = d.pages || []; };

// ---------------------------------------------------------------- icons (Lucide line icons, lucide.dev, ISC licence; the hanger is our own)
const I = Object.fromEntries(Object.entries({
  edit: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
  home: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
  orders: '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
  contact: '<path d="M16 2v2"/><path d="M17.915 21a6 6 0 1 0-12 0"/><path d="M8 2v2"/><circle cx="12" cy="11" r="4"/><rect x="3" y="3" width="18" height="18" rx="2"/>',
  chart: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
  hanger: '<path d="M12 7.5V7a2.2 2.2 0 1 0-2.2-2.2"/><path d="M12 7.5 2.9 15.4A1.5 1.5 0 0 0 3.9 18h16.2a1.5 1.5 0 0 0 1-2.6z"/>',
  box: '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><polyline points="3.29 7 12 12 20.71 7"/><path d="m7.5 4.27 9 5.15"/>',
  tag: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>',
  images: '<path d="m22 11-1.296-1.296a2.4 2.4 0 0 0-3.408 0L11 16"/><path d="M4 8a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2"/><circle cx="13" cy="7" r="1" fill="currentColor"/><rect x="8" y="2" width="14" height="14" rx="2"/>',
  truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  settings: '<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/>',
  users: '<path d="M14 21a6 6 0 0 0-12 0"/><path d="M22 17a6 6 0 0 0-6-6 4 4 0 1 0-3.2-6.4"/><circle cx="8" cy="11" r="4"/>',
  external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  key: '<path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z"/><circle cx="16.5" cy="7.5" r=".5" fill="currentColor"/>',
  logout: '<path d="m16 17 5-5-5-5"/><path d="M21 12H9"/><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>',
  printer: '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
  mail: '<path d="m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7"/><rect x="2" y="4" width="20" height="16" rx="2"/>',
  phone: '<path d="M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  trash: '<path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  camera: '<path d="M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z"/><circle cx="12" cy="13" r="3"/>',
  image: '<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
  download: '<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>',
  upload: '<path d="M12 3v12"/><path d="m17 8-5-5-5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>',
  megaphone: '<path d="M11 6a13 13 0 0 0 8.4-2.8A1 1 0 0 1 21 4v12a1 1 0 0 1-1.6.8A13 13 0 0 0 11 14H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"/><path d="M6 14a12 12 0 0 0 2.4 7.2 2 2 0 0 0 3.2-2.4A8 8 0 0 1 10 14"/><path d="M8 6v8"/>',
  chat: '<path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  star: '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z"/>',
  festival: '<path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"/><path d="M20 2v4"/><path d="M22 4h-4"/><circle cx="4" cy="20" r="2"/>',
  warn: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
}).map(([k, d]) => [k, `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`]));

// ---------------------------------------------------------------- api
// answers that come from the web server in front of the shop server, without a message of their own
const BUSY = "The shop server isn't answering, so this was not saved. Wait a minute and try again.";
const HTTP_ERRORS = { 413: "This photo file is too big. It must be under 12 MB.", 502: BUSY, 503: BUSY, 504: BUSY };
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
  if (!r.ok) throw new Error(d.error || HTTP_ERRORS[r.status] || `The shop server could not do this (error ${r.status}). Please try again.`);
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

// ---------------------------------------------------------------- adding photos
const PHOTO_MAX_BYTES = 12 * 1024 * 1024 - 10000;   // the server's limit is for the whole message, a little more than the file
// Uploads photos one after another. Returns the last good answer, how many were added, and why the others were not.
async function uploadPhotos(files, path, room, progress) {
  const out = { last: null, added: 0, errors: [] };
  for (let k = 0; k < files.length; k++) {
    const f = files[k];
    try {
      if (out.added >= room) throw new Error("There is no space for more pictures here. Delete one first.");
      if (f.size > PHOTO_MAX_BYTES) throw new Error(`This photo file is too big (${(f.size / 1048576).toFixed(1)} MB). It must be under 12 MB.`);
      progress(files.length > 1 ? `Uploading ${k + 1} of ${files.length}…` : "Uploading…");
      const fd = new FormData(); fd.append("photo", f);
      out.last = await api("POST", path, fd, true);
      out.added++;
    } catch (e) { out.errors.push([f.name, e.message]); }
  }
  return out;
}
// after the photos are drawn again: say what was added, and list each photo that was not, with the reason
function photoResult(box, { added, errors }) {
  if (added && !errors.length) return toast(added === 1 ? "Photo added ✓" : `${added} photos added ✓`);
  if (!errors.length || !box) return;
  box.insertAdjacentHTML("beforeend", `<div class="photo-errs" role="alert"><b>${errors.length === 1 ? "This photo was not added" : `${errors.length} photos were not added`}:</b>
    <ul>${errors.map(([n, m]) => `<li><b>${esc(n)}</b><br>${esc(m)}</li>`).join("")}</ul></div>`);
  box.lastElementChild.scrollIntoView({ block: "nearest" });
  if (added) toast(added === 1 ? "The other photo was added ✓" : `The other ${added} photos were added ✓`);
}

// ---------------------------------------------------------------- unsaved changes
// Each view guards its forms after drawing them. Leaving a page asks first if a guarded form differs from what was drawn or saved.
let GUARDS = [], HERE = "";   // HERE = address of the page on screen
const controls = g => [...g.el.querySelectorAll("input,select,textarea")].filter(x => x.type !== "file" && !g.skip.includes(x.id));
const formState = g => JSON.stringify(controls(g).map(x => [x.id, (x.type === "checkbox" || x.type === "radio") ? x.checked : x.value]));
const isDirty = g => g.el.isConnected && formState(g) !== g.saved;
const unsaved = () => GUARDS.some(isDirty);
function guard(el, skip = []) { if (el) { const g = { el, skip }; g.saved = formState(g); GUARDS.push(g); } }
function markSaved(el) { GUARDS.filter(g => g.el === el).forEach(g => g.saved = formState(g)); }

let asking = false;
// true if nothing is unsaved, or the owner chooses to lose it
function okToLeave() {
  if (!unsaved()) return Promise.resolve(true);
  if (asking) return Promise.resolve(false);
  asking = true;
  return new Promise(resolve => {
    const dlg = document.createElement("dialog");
    dlg.className = "card confirm";
    dlg.id = "leaveDlg";
    dlg.innerHTML = `
      <h2>You have unsaved changes</h2>
      <p>If you leave this page now, the changes you made here will be lost. To keep them, go back and click Save.</p>
      <div class="btns" style="margin-top:16px"><button class="btn" id="stay">Keep editing</button>
        <button class="btn danger" id="leave">Leave without saving</button></div>`;
    document.body.appendChild(dlg);
    const done = ok => { asking = false; dlg.close(); dlg.remove(); if (ok) GUARDS = []; resolve(ok); };
    dlg.addEventListener("cancel", e => { e.preventDefault(); done(false); });
    dlg.querySelector("#stay").onclick = () => done(false);
    dlg.querySelector("#leave").onclick = () => done(true);
    dlg.showModal();
  });
}
const goTo = async hash => { if (await okToLeave()) location.hash = hash || "#/"; };
// menu and other links inside the admin
document.addEventListener("click", e => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || a.target || e.ctrlKey || e.metaKey || e.shiftKey || a.getAttribute("href") === location.hash || !unsaved()) return;
  e.preventDefault();
  goTo(a.getAttribute("href"));
});
// closing the tab or refreshing: the browser shows its own message
window.addEventListener("beforeunload", e => { if (unsaved()) { e.preventDefault(); e.returnValue = ""; } });

// Redraw the page after an action (a photo, a status) without losing what is typed in its other forms.
// saved = the form that was just saved, if any
async function redraw(view, saved) {
  const typed = GUARDS.filter(g => g.el !== saved && isDirty(g)).flatMap(controls).filter(x => x.id)
    .map(x => [x.id, (x.type === "checkbox" || x.type === "radio") ? x.checked : x.value]);
  await view();
  typed.forEach(([id, v]) => {
    const x = document.getElementById(id);
    if (!x) return;
    if ((x.type === "checkbox" || x.type === "radio")) x.checked = v; else x.value = v;
    x.dispatchEvent(new Event("change"));
    const box = x.closest("details"); if (box) box.open = true;
  });
}

// ---------------------------------------------------------------- login
const savedShopName = () => { try { return localStorage.getItem("sai_shop_name") || "Shop admin"; } catch (e) { return "Shop admin"; } };
const lineIcon = d => `<svg class="li" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const LOGIN_ICONS = {
  user: lineIcon('<circle cx="12" cy="8" r="4"/><path d="M4.500 20c.6-4 3.600-6 7.500-6s6.900 2 7.500 6"/>'),
  lock: lineIcon('<rect x="5" y="10.500" width="14" height="10" rx="2"/><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3"/>'),
};
function showLogin(msg) {
  document.title = "Log in | Shop admin";
  $("#app").innerHTML = `
    <div class="login">
      <form class="glass" id="loginForm">
        <div class="lbrand"><img src="../images/brand/logo-round.png" alt=""><b id="lshop">${esc(savedShopName())}</b></div>
        <div><h1>Welcome back</h1><p class="lsub">Sign in to manage your shop.</p></div>
        <label class="lbox">${LOGIN_ICONS.user}<input id="lu" autocomplete="username" autocapitalize="none" spellcheck="false" value="owner" placeholder="Username" aria-label="Username" required></label>
        <label class="lbox">${LOGIN_ICONS.lock}${pwBox(`id="lp" autocomplete="current-password" placeholder="Password" aria-label="Password" required`)}</label>
        <p class="err" id="lerr" role="alert">${esc(msg || "")}</p>
        <button class="lbtn" id="lbtn">Sign in</button>
        <a class="lback" href="../">← Back to the website</a>
      </form>
    </div>`;
  $("#lp").focus();
  // the shop's name comes from the public shop data, and is remembered for next time
  fetch("/api/shop").then(r => r.json()).then(d => {
    const name = d.settings && d.settings.shopName, el = $("#lshop");
    if (!name) return;
    try { localStorage.setItem("sai_shop_name", name); } catch (e) {}
    if (el) el.textContent = name;
  }).catch(() => {});
  $("#loginForm").onsubmit = async e => {
    e.preventDefault();
    $("#lerr").textContent = "";
    $("#lbtn").disabled = true;
    try {
      const d = await api("POST", "/login", { username: $("#lu").value, password: $("#lp").value });
      setMe(d);
      await start();
    } catch (x) { $("#lerr").textContent = x.message; }
    finally { const b = $("#lbtn"); if (b) b.disabled = false; }
  };
}

async function logout() {
  if (!await okToLeave()) return;
  await api("POST", "/logout").catch(() => {});
  ME = null; CSRF = ""; location.hash = ""; showLogin("You have logged out.");
}

// A password box with an eye button that shows or hides what was typed.
function pwBox(attrs) {
  return `<span class="pw"><input type="password" ${attrs}><button type="button" class="eye" aria-label="Show password" title="Show password">
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/><path class="off" d="M4 4l16 16"/></svg></button></span>`;
}
document.addEventListener("click", e => {
  const b = e.target.closest(".eye");
  if (!b) return;
  const input = b.previousElementSibling, show = input.type === "password";
  input.type = show ? "text" : "password";
  b.classList.toggle("on", show);
  b.title = show ? "Hide password" : "Show password";
  b.setAttribute("aria-label", b.title);
  input.focus();
});

// ---------------------------------------------------------------- shell
const NAV = [["#/", I.home, "Dashboard", "dash"], ["#/orders", I.orders, "Orders", "orders"], ["#/customers", I.contact, "Customers", "customers"], ["#/reports", I.chart, "Sales report", "reports"], ["#/products", I.hanger, "Products", "products"],
             ["#/inventory", I.box, "Stock", "inventory"], ["#/categories", I.tag, "Categories", "categories"], ["#/slides", I.images, "Slides", "slides"],
             ["#/delivery", I.truck, "Delivery", "delivery"], ["#/settings", I.settings, "Settings", "settings"], ["#/users", I.users, "Users", "users"]];
const ADMIN_PAGE_NAMES = Object.fromEntries(NAV.map(([, i, t, k]) => [k, `${i}${t}`]));
const firstPage = () => (NAV.find(n => can(n[3])) || ["#/"])[0];

function shell(active, html) {
  GUARDS = [];
  $("#app").innerHTML = `
    <div class="shell">
      <aside class="side">
        <a class="brand" href="${firstPage()}"><img src="../images/brand/logo-round.png" alt=""><span><b>${esc(SETTINGS.shopName || "Shop")}</b><small>Shop admin</small></span></a>
        <nav class="nav">${NAV.filter(n => can(n[3])).map(([h, i, t, k]) => `<a href="${h}" class="${k === active ? "on" : ""}${k === "reports" || k === "users" || k === "customers" ? " side-only" : ""}"><i>${i}</i>${t}${k === "orders" && NEW_COUNT ? `<span class="badge">${NEW_COUNT}</span>` : ""}</a>`).join("")}</nav>
        <div class="bottom">
          <a href="../" target="_blank" rel="noopener">${I.external}View website</a>
          ${can("password") ? `<a href="#/password">${I.key}My password</a>` : ""}
          <button id="logoutBtn">${I.logout}Log out (${esc(ME)})</button>
        </div>
      </aside>
      <div>
        <div class="mtop"><img src="../images/brand/logo-round.png" alt=""><span class="btns">${can("customers") ? `<a class="btn ghost sm" href="#/customers" title="Customers">${I.contact}</a>` : ""}${can("users") ? `<a class="btn ghost sm" href="#/users" title="Users">${I.users}</a>` : ""}${can("password") ? `<a class="btn ghost sm" href="#/password" title="My password">${I.key}</a>` : ""}<a class="btn ghost sm" href="../" target="_blank" rel="noopener">Website ↗</a><button id="logoutBtnM">Log out</button></span></div>
        <main id="view">${html}</main>
      </div>
    </div>`;
  $("#logoutBtn").onclick = logout;
  $("#logoutBtnM").onclick = logout;
  const on = $(".nav a.on");
  if (on) on.scrollIntoView({ block: "nearest" });  // on a short screen the menu scrolls: keep the open page in view
  scrollTo(0, 0);
}

async function start() {
  [CATS, SETTINGS] = await Promise.all([api("GET", "/categories").then(d => d.categories), api("GET", "/settings")]);
  route();
}

window.addEventListener("hashchange", () => {
  if (!ME) return;
  if (unsaved()) {   // the Back button: keep this page's address while asking
    const to = location.hash;
    history.pushState(null, "", HERE || "#/");
    goTo(to);
  } else route();
});

async function route() {
  HERE = location.hash;
  const h = location.hash.replace(/^#/, "") || "/";
  const parts = h.split("?")[0].split("/").filter(Boolean);
  try {
    const page = parts[0] || "dash";
    if (!can(page)) {
      if (!parts.length) { location.hash = firstPage(); return; }   // no dashboard: open their first page
      return shell("", `<div class="card empty"><h2>No access</h2><p>You don't have access to this page. Ask the shop owner if you need it.</p><a class="btn" href="${firstPage()}">Go to my pages</a></div>`);
    }
    const d = await api("GET", "/dashboard");  // keeps the "new orders" badge fresh
    NEW_COUNT = d.counts.New;
    TODAY = d.todayDate;
    if (!parts.length) return viewDashboard(d);
    if (parts[0] === "users" && parts[1]) return viewUser(parts[1] === "new" ? null : +parts[1]);
    if (parts[0] === "users") return viewUsers();
    if (parts[0] === "password") return viewPassword();
    if (parts[0] === "customers" && parts[1] === "import") return viewCustomerImport();
    if (parts[0] === "customers" && parts[1] === "broadcast") return viewBroadcast();
    if (parts[0] === "customers" && parts[1]) return viewCustomer(parts[1] === "new" ? null : +parts[1]);
    if (parts[0] === "customers") return viewCustomers(new URLSearchParams(h.split("?")[1] || ""));
    if (parts[0] === "orders" && parts[1] && parts[2] === "print") return viewSlip(+parts[1]);
    if (parts[0] === "orders" && parts[1]) return viewOrder(+parts[1]);
    if (parts[0] === "orders") return viewOrders(new URLSearchParams(h.split("?")[1] || ""), d);
    if (parts[0] === "reports") return viewReport(new URLSearchParams(h.split("?")[1] || ""), d.todayDate);
    if (parts[0] === "products" && parts[1]) return viewProduct(parts[1] === "new" ? null : +parts[1]);
    if (parts[0] === "products") return viewProducts();
    if (parts[0] === "inventory") return viewInventory();
    if (parts[0] === "categories" && parts[1]) return viewCategory(decodeURIComponent(parts[1]));
    if (parts[0] === "categories") return viewCategories();
    if (parts[0] === "slides" && parts[1]) return viewSlide(parts[1] === "new" ? null : +parts[1]);
    if (parts[0] === "slides") return viewSlides();
    if (parts[0] === "delivery") return viewDelivery();
    if (parts[0] === "settings") return viewSettings();
    location.hash = "#/";
  } catch (e) {
    if (ME) shell("", `<p class="empty">${esc(e.message)}</p>`);
  }
}

const catName = slug => (CATS.find(c => c.slug === slug) || {}).name || slug;
const statusPill = s => `<span class="pill st-${esc(s)}">${esc(s)}</span>`;
const payPill = o => o.payment_status === "Paid" ? `<span class="pill pay-Paid">Paid${o.payment_method ? " · " + esc(o.payment_method) : ""}</span>` : `<span class="pill pay-Pending">Unpaid${o.pay_pref ? " · " + esc(o.pay_pref) : ""}</span>`;
const printPill = o => o.has_custom ? ` <span class="pill print" title="Has pieces to stitch to measure">✂ Stitch</span>` : "";
const imgUrl = p => p ? (p.startsWith("/") || p.startsWith("http") ? p : "/" + p) : "../images/brand/icon.svg";
const sizeLabel = (v, kind) => v === ONE ? "" : kind === "colour" ? v : `Size ${v}`;
const daysLeft = iso => iso ? Math.round((new Date(iso + "T00:00:00") - new Date(new Date().toDateString())) / 864e5) : null;
function eventCell(o) {
  if (!o.event_date) return `<span class="muted">–</span>`;
  const d = daysLeft(o.event_date);
  const open = !["Delivered", "Cancelled"].includes(o.status);
  const cls = open && d < 0 ? "late" : open && d <= 3 ? "soon" : "";
  const left = !open ? "" : d < 0 ? "date passed" : d === 0 ? "today" : d === 1 ? "tomorrow" : `in ${d} days`;
  return `<span class="${cls}">${esc(new Date(o.event_date + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" }))}</span>${left ? `<div class="small muted">${left}</div>` : ""}`;
}
const tierText = p => rupee(p.tiers[0].price) + (p.tiers.length > 1 ? `<div class="small muted">bulk ${rupee(p.tiers[p.tiers.length - 1].price)} for ${p.tiers[p.tiers.length - 1].min}+</div>` : "");

function waNumber(phone) {
  let d = String(phone).replace(/\D/g, "");
  if (d.length === 10) d = "91" + d;
  return d;
}
const waUrl = (phone, text) => `https://wa.me/${waNumber(phone)}?text=${encodeURIComponent(text)}`;

// ---------------------------------------------------------------- dashboard
function viewDashboard(d) {
  document.title = "Dashboard | Shop admin";
  const orderRows = list => list.map(o => `
    <tr class="click" data-href="#/orders/${o.id}"><td><b>${esc(o.number)}</b>${printPill(o)}<div class="small muted">${esc(o.customer_name)}</div></td>
      <td>${eventCell(o)}</td><td class="right">${rupee(o.total)}</td><td>${statusPill(o.status)}</td></tr>`).join("");
  shell("dash", `
    <div class="top"><h1>Hello, ${esc(ME)} 👋</h1>${can("products") ? `<a class="btn" href="#/products/new">+ Add product</a>` : ""}</div>
    <div class="stats six">
      <a class="stat ${d.counts.New ? "hl" : ""}" href="#/orders?status=New"><small>New orders</small><b>${d.counts.New}</b><span>waiting for you to confirm</span></a>
      <a class="stat" href="#/orders?status=Unpaid"><small>Not paid yet</small><b>${rupee(d.unpaid.amount)}</b><span>${orderCount(d.unpaid.orders)}</span></a>
      ${[["Today's sales", d.today, "today"], ["This month", d.month, "month"], ["Last month", d.lastMonth, "last-month"], ["Last 12 months", d.year, "year"]].map(([t, s, r]) =>
        `<a class="stat" href="#/reports?range=${r}"><small>${t}</small><b>${rupee(s.amount)}</b><span>${s.orders} paid · see report →</span></a>`).join("")}
    </div>
    <div class="grid2">
      <div class="stack">
        <div class="card">
          <h2>Needed soon <span class="small muted">(next 14 days, not delivered yet)</span></h2>
          ${d.upcoming.length ? `<table><tbody>${orderRows(d.upcoming)}</tbody></table>` : `<p class="empty">No orders have a needed-by date in the next 14 days.</p>`}
        </div>
        <div class="card">
          <div class="top" style="margin-bottom:8px"><h2 style="margin:0">Latest orders</h2><a class="btn ghost sm" href="#/orders">All orders →</a></div>
          ${d.recent.length ? `<table><tbody>${orderRows(d.recent)}</tbody></table>` : `<p class="empty">No orders yet. They'll appear here as soon as customers check out.</p>`}
          <div class="tabs" style="margin:16px 0 0">${STATUSES.map(s => `<a class="tab" href="#/orders?status=${s}">${s} <em>${d.counts[s]}</em></a>`).join("")}</div>
        </div>
      </div>
      <div class="card">
        <h2>Low stock <span class="small muted">(${d.lowStockAt} or fewer)</span></h2>
        ${d.lowStock.length ? `<table><tbody>${d.lowStock.map(s => `
          <tr class="click" data-href="#/products/${s.id}"><td>${esc(s.name)}${s.size !== ONE ? ` <span class="muted">· ${esc(s.size)}</span>` : ""}</td>
          <td class="right ${s.qty ? "low" : "zero"}">${s.qty ? s.qty + " left" : "Out of stock"}</td></tr>`).join("")}</tbody></table>`
          : `<p class="empty">All products are well stocked 👍</p>`}
        <a class="btn ghost sm" href="#/inventory" style="margin-top:12px">Update stock →</a>
      </div>
    </div>`);
  bindRowLinks();
}

function bindRowLinks() {
  document.querySelectorAll("tr[data-href]").forEach(tr => tr.onclick = e => {
    if (e.target.closest("a,button,input,select")) return;  // links and buttons in the row do their own thing
    location.hash = tr.dataset.href;
  });
}

// ---------------------------------------------------------------- sales report
const orderCount = n => `${n} order${n === 1 ? "" : "s"}`;
const isoDate = (y, m, d) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);  // m counts from 0 and may go below it
const REPORT_RANGES = [["today", "Today"], ["month", "This month"], ["last-month", "Last month"], ["year", "Last 12 months"]];
function reportRange(name, today) {
  const [y, m] = [+today.slice(0, 4), +today.slice(5, 7) - 1];
  return { today: [today, today], month: [isoDate(y, m, 1), today], "last-month": [isoDate(y, m - 1, 1), isoDate(y, m, 0)],
           year: [isoDate(y, m - 11, 1), today] }[name];
}
const reportDay = (iso, opts) => new Date(iso + (iso.length === 7 ? "-01" : "") + "T00:00:00").toLocaleDateString("en-IN", opts);

async function viewReport(qs, today) {
  document.title = "Sales report | Shop admin";
  const own = qs.get("from") && qs.get("to");
  const range = own ? "" : reportRange(qs.get("range"), today) ? qs.get("range") : "month";
  const [from, to] = own ? [qs.get("from"), qs.get("to")] : reportRange(range, today);
  let d = null, problem = "";
  try { d = await api("GET", `/reports/sales?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`); }
  catch (e) { if (!ME) return; problem = e.message; }
  const long = { day: "numeric", month: "short", year: "numeric" };
  const rowName = r => d.by === "month" ? reportDay(r.date, { month: "long", year: "numeric" }) : reportDay(r.date, { weekday: "short", ...long });
  const t = d && d.totals;
  shell("reports", `
    <div class="top"><h1>Sales report</h1>${t && t.orders ? `<button class="btn ghost" id="csv">${I.download}Download for Excel</button>` : ""}</div>
    <div class="tabs">${REPORT_RANGES.map(([k, n]) => `<a class="tab ${k === range ? "on" : ""}" href="#/reports?range=${k}">${n}</a>`).join("")}</div>
    <form class="filters dates" id="rf">
      <label>From <input type="date" id="rfrom" value="${esc(from)}" max="${esc(today)}" required></label>
      <label>To <input type="date" id="rto" value="${esc(to)}" max="${esc(today)}" required></label>
      <button class="btn">Show report</button>
    </form>
    ${problem ? `<div class="card"><p class="empty">${esc(problem)}</p></div>` : `
    <p class="muted report-dates">${d.from === d.to ? reportDay(d.from, long) : `${reportDay(d.from, long)} to ${reportDay(d.to, long)}`}</p>
    <div class="stats six">
      <div class="stat"><small>Sales</small><b>${rupee(t.amount)}</b><span>items ${rupee(t.items)} + delivery ${rupee(t.delivery)}</span></div>
      <div class="stat"><small>Paid orders</small><b>${t.orders}</b><span>${t.pieces.toLocaleString("en-IN")} pieces</span></div>
      <div class="stat"><small>Not paid yet</small><b>${rupee(d.unpaid.amount)}</b><span>${orderCount(d.unpaid.orders)} placed on these dates, not in the sales</span></div>
    </div>
    ${d.methods.length ? `<p class="report-dates">Received by: ${d.methods.map(([m, a]) => `${esc(m || "Not given")} <b>${rupee(a)}</b>`).join(" · ")}</p>` : ""}
    ${d.refund.orders ? `<p class="box report-dates">${I.warn}${orderCount(d.refund.orders)} (${rupee(d.refund.amount)}) paid on these dates ${d.refund.orders === 1 ? "was" : "were"} cancelled later. Not in the sales. Return the money, then click "Money returned to customer" on the order.</p>` : ""}
    ${t.orders ? `
    ${d.rows.length > 1 ? `<div class="card" style="margin-bottom:20px"><h2>Sales by ${d.by}</h2>${salesChart(d, rowName)}</div>` : ""}
    <div class="grid2">
      <div class="card table-wrap"><h2>${d.by === "month" ? "Each month" : "Days with sales"}</h2>
        <table><thead><tr><th>${d.by === "month" ? "Month" : "Date"}</th><th class="right">Paid orders</th><th class="right hide-m">Pieces</th><th class="right">Sales</th></tr></thead>
        <tbody>${d.rows.filter(r => d.by === "month" || r.orders).reverse().map(r => `<tr><td>${rowName(r)}</td><td class="right">${r.orders}</td><td class="right hide-m">${r.pieces.toLocaleString("en-IN")}</td><td class="right"><b>${rupee(r.amount)}</b></td></tr>`).join("")}</tbody></table>
      </div>
      <div class="card table-wrap"><h2>Best sellers <span class="small muted">(without delivery)</span></h2>
        <table><tbody>${d.top.map(p => `<tr class="click" data-href="#/products/${p.id}"><td>${esc(p.name)}<div class="small muted">${p.pieces.toLocaleString("en-IN")} pieces</div></td><td class="right"><b>${rupee(p.amount)}</b></td></tr>`).join("")}</tbody></table>
      </div>
    </div>` : `<div class="card"><p class="empty">No payments on these dates.</p></div>`}
    <p class="small muted" style="margin-top:14px">An order counts as a sale on its "Paid on" day. Unpaid and cancelled orders are not counted.</p>`}`);
  $("#rf").onsubmit = e => {
    e.preventDefault();
    const [a, b] = [$("#rfrom").value, $("#rto").value];
    if (a > b) return toast("The From date must be before the To date.", true);
    location.hash = `#/reports?from=${a}&to=${b}`;
  };
  if ($("#csv")) $("#csv").onclick = () => {
    const lines = [[d.by === "month" ? "Month" : "Date", "Paid orders", "Pieces", "Sales (Rs)"], ...d.rows.map(r => [r.date, r.orders, r.pieces, r.amount]), ["Total", t.orders, t.pieces, t.amount]];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([lines.map(l => l.join(",")).join("\r\n")], { type: "text/csv" }));
    a.download = `sales-${d.from}-to-${d.to}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  bindRowLinks();
}

// one bar for each day or month; point at a bar (or tap it) to see its numbers
function salesChart(d, rowName) {
  const most = Math.max(...d.rows.map(r => r.amount), 1);
  const size = 10 ** Math.floor(Math.log10(most / 2));
  const step = Math.max(1, [1, 2, 2.5, 5, 10].map(n => n * size).find(s => s * 3 >= most) || most);
  const top = Math.ceil(most / step) * step;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const short = n => n >= 1e7 ? `₹${+(n / 1e7).toFixed(2)} Cr` : n >= 1e5 ? `₹${+(n / 1e5).toFixed(2)} L` : rupee(n);
  const n = d.rows.length, every = Math.ceil(n / 6);
  const label = r => d.by === "month" ? reportDay(r.date, { month: "short", year: "2-digit" }) : reportDay(r.date, { day: "numeric", month: "short" });
  return `<div class="chart" role="group" aria-label="Sales by ${d.by}">
    ${ticks.map(v => `<div class="tick" style="bottom:${v / top * 100}%"><span>${short(v)}</span></div>`).join("")}
    <div class="bars">${d.rows.map((r, i) => `<div class="col" tabindex="0" aria-label="${esc(`${rowName(r)}: ${rupee(r.amount)}, ${orderCount(r.orders)}`)}">
      ${r.amount ? `<i style="height:${r.amount / top * 100}%"></i>` : ""}
      <div class="tip ${i < n / 3 ? "l" : i >= n * 2 / 3 ? "r" : ""}"><b>${rupee(r.amount)}</b>${rowName(r)}<br>${orderCount(r.orders)}</div>
      ${i % every === 0 ? `<em class="${i && i > n - 1 - every / 2 ? "end" : ""}">${label(r)}</em>` : ""}</div>`).join("")}</div>
  </div>`;
}

// ---------------------------------------------------------------- orders
async function viewOrders(qs, dash) {
  document.title = "Orders | Shop admin";
  const status = qs.get("status") || "", q = qs.get("q") || "";
  const d = await api("GET", `/orders?status=${encodeURIComponent(status)}&q=${encodeURIComponent(q)}&page=${parseInt(qs.get("page"), 10) || 1}&per=${perPage()}`);
  const base = `#/orders?status=${status}${q ? "&q=" + encodeURIComponent(q) : ""}`;
  const from = (d.page - 1) * d.per;
  const pg = { page: d.page, pages: d.pages, total: d.total, from: d.total ? from + 1 : 0, to: Math.min(d.total, from + d.per) };
  const tabs = [["", "All"], ...STATUSES.map(s => [s, s]), ["Custom", "✂ To stitch"], ["Unpaid", "Not paid"]];
  shell("orders", `
    <div class="top"><h1>Orders</h1></div>
    <div class="tabs">${tabs.map(([v, t]) => `<a class="tab ${v === status ? "on" : ""}" href="#/orders?status=${v}${q ? "&q=" + encodeURIComponent(q) : ""}">${t}${STATUSES.includes(v) ? ` <em>${dash.counts[v]}</em>` : ""}</a>`).join("")}</div>
    <form class="filters" id="of"><input type="search" id="oq" placeholder="Search order no., name, phone, city or occasion" value="${esc(q)}"><button class="btn ghost">Search</button></form>
    <div class="card table-wrap" style="padding:6px 14px">
      ${d.orders.length ? `<table>
        <thead><tr><th>Order</th><th>Customer</th><th>Needed by</th><th class="hide-m">Pieces</th><th class="right">Total</th><th>Status</th><th class="hide-m">Payment</th></tr></thead>
        <tbody>${d.orders.map(o => `
          <tr class="click" data-href="#/orders/${o.id}">
            <td><b>${esc(o.number)}</b>${printPill(o)}<div class="small muted">${when(o.created_at)}</div></td>
            <td>${esc(o.customer_name)}<div class="small muted">${esc(o.city)}</div></td>
            <td>${eventCell(o)}${o.occasion ? `<div class="small muted">${esc(o.occasion)}</div>` : ""}</td>
            <td class="hide-m">${o.itemCount}</td>
            <td class="right"><b>${rupee(o.total)}</b></td>
            <td>${statusPill(o.status)}</td>
            <td class="hide-m">${payPill(o)}</td>
          </tr>`).join("")}</tbody></table>` : `<p class="empty">No orders here.</p>`}
    </div>
    ${pager(pg, base, "orders")}`);
  bindPager(base);
  $("#of").onsubmit = e => { e.preventDefault(); location.hash = `#/orders?status=${status}&q=${encodeURIComponent($("#oq").value.trim())}`; };
  bindRowLinks();
}

function customerMessage(o, status) {
  const shop = SETTINGS.shopName || "our shop";
  const first = o.customer_name.split(" ")[0];
  const upi = SETTINGS.upiId || "[UPI ID]";
  const pay = o.payment_status === "Paid" ? "" :
    o.pay_pref === "Bank" ? `\nPlease transfer ${rupee(o.total)} to our bank account: [bank details] and send us the screenshot.` :
    o.pay_pref === "COD" ? `\nPlease keep ${rupee(o.total)} ready for cash on delivery.` :
    SETTINGS.upiId ? `\nPlease pay ${rupee(o.total)} by UPI to: ${upi} and send us the screenshot.` :
    `\nAmount to pay: ${rupee(o.total)}. We'll share the payment details.`;
  const print = o.has_custom ? "\nPlease reply with your measurements if you want to change anything, before we start stitching." : "";
  const fn = o.event_date ? ` to reach you by ${dateText(o.event_date)}` : "";
  const m = {
    New: `Hi ${first}, thank you for your order ${o.number} at ${shop}! We'll confirm it shortly.`,
    Confirmed: `Hi ${first}, your ${shop} order ${o.number} is confirmed ✅${fn}\nTotal: ${rupee(o.total)}${pay}${print}`,
    Stitching: `Hi ${first}, we've started stitching your ${shop} order ${o.number} 🧵`,
    Packed: `Hi ${first}, your ${shop} order ${o.number} is packed and will be sent soon 📦`,
    Shipped: `Hi ${first}, your ${shop} order ${o.number} is on the way 🚚\nTracking: [courier name and tracking number]`,
    Delivered: `Hi ${first}, your ${shop} order ${o.number} has been delivered. Thank you for shopping with us! 💖\nWe'd love to see a photo of you wearing it!`,
    Cancelled: `Hi ${first}, your ${shop} order ${o.number} has been cancelled. Please message us if you have any questions.`,
  };
  return m[status] || m.New;
}

const orderDay = o => { const d = new Date(o.created_at * 1000); return isoDate(d.getFullYear(), d.getMonth(), d.getDate()); };
async function viewOrder(id) {
  const o = await api("GET", `/orders/${id}`);
  document.title = `${o.number} | Shop admin`;
  const nexts = NEXT[o.status] || [];
  shell("orders", `
    <a class="back" href="#/orders">← All orders</a>
    <div class="top">
      <div><h1>${esc(o.number)} ${statusPill(o.status)}${printPill(o)}</h1><div class="muted small">Placed ${when(o.created_at)}</div></div>
      <div class="btns no-print"><a class="btn ghost" href="#/orders/${o.id}/print">${I.printer}Packing slip / bill</a>
        <button class="btn ghost" id="mailBill">${I.mail}Email bill</button></div>
    </div>
    <div class="card" style="margin-bottom:20px">
      <div class="status-bar">
        <b style="margin-right:6px">Move to:</b>
        ${nexts.length ? nexts.map(s => `<button class="btn ${s === "Cancelled" ? "danger" : s === nexts[0] ? "" : "line"} sm" data-st="${s}">${s === "Cancelled" ? "✕ Cancel order" : s === "New" ? "↩ Back to New" : "→ " + s}</button>`).join("") : `<span class="muted">This order is cancelled.</span>`}
        <a class="btn wa sm" style="margin-left:auto" target="_blank" rel="noopener" href="${waUrl(o.phone, customerMessage(o, o.status))}">${I.chat}WhatsApp customer</a>
      </div>
    </div>
    <div class="grid2">
      <div class="stack">
        <div class="card">
          <h2>Items</h2>
          <div class="items">${o.items.map(it => `
            <div class="it"><span class="thumb" style="background-image:url('${esc(imgUrl(it.img))}')"></span>
              <span><a href="#/products/${it.product_id}"><b>${esc(it.name)}</b></a>
                <div class="small muted">${sizeLabel(it.size, it.option_kind) ? esc(sizeLabel(it.size, it.option_kind)) + " · " : ""}${it.qty} × ${rupee(it.price)}</div>
                ${it.custom_text ? `<span class="printtext">✂ Stitch: "${esc(it.custom_text)}"</span>` : ""}</span>
              <b>${rupee(it.price * it.qty)}</b></div>`).join("")}</div>
          <div class="totals">
            <div><span>Items</span><span>${rupee(o.subtotal)}</span></div>
            <div><span>Delivery${o.ship_zone ? ` <span class="muted small">(${esc(o.ship_zone)}, ${kgText(o.weight_g)})</span>` : ""}</span><span>${o.shipping ? rupee(o.shipping) : "Free"}</span></div>
            <div class="grand"><span>Total</span><span>${rupee(o.total)}</span></div>
          </div>
        </div>
        <div class="card">
          <h2>History</h2>
          <div class="timeline">${o.events.slice().reverse().map(e => `<div>${esc(e.text)}<small>${when(e.created_at)}</small></div>`).join("")}</div>
          <form id="noteForm" class="btns" style="margin-top:14px"><input id="note" placeholder="Add a note (e.g. measurements confirmed, courier tracking no.)" style="flex:1;min-width:200px"><button class="btn ghost">Add note</button></form>
        </div>
      </div>
      <div class="stack">
        <div class="card">
          <h2>Needed by</h2>
          <dl class="kv">
            <dt>Occasion</dt><dd>${esc(o.occasion) || '<span class="muted">Not given</span>'}</dd>
            <dt>Date</dt><dd>${o.event_date ? `<b>${esc(dateText(o.event_date))}</b><br>${eventCell(o)}` : '<span class="muted">Not given</span>'}</dd>
          </dl>
        </div>
        <div class="card">
          <h2>Customer</h2>
          <dl class="kv">
            <dt>Name</dt><dd><b>${esc(o.customer_name)}</b></dd>
            <dt>Phone</dt><dd><a href="tel:${esc(o.phone)}">${esc(o.phone)}</a></dd>
            <dt>Email</dt><dd>${o.email ? `<a href="mailto:${esc(o.email)}">${esc(o.email)}</a>` : '<span class="muted">Not given</span>'}</dd>
            <dt>Address</dt><dd>${esc(o.address).replace(/\n/g, "<br>")}<br>${esc(o.city)} – ${esc(o.pincode)}</dd>
            ${o.notes ? `<dt>Notes</dt><dd>${esc(o.notes)}</dd>` : ""}
          </dl>
          <div class="btns" style="margin-top:14px"><a class="btn ghost sm" href="tel:${esc(o.phone)}">${I.phone}Call</a>
            <button class="btn ghost sm" id="copyAddr">${I.copy}Copy address</button></div>
        </div>
        <div class="card">
          <h2>Payment ${payPill(o)}</h2>
          <p class="small muted" style="margin-bottom:12px">${o.pay_pref ? `Customer chose: <b>${esc(PAY_PREF_TEXT[o.pay_pref] || o.pay_pref)}</b>` : "Agree the payment with the customer, then mark it here when the money comes in."}${o.payment_ref ? `<br>Reference: <b>${esc(o.payment_ref)}</b>` : ""}${o.paid_at ? `<br>Paid on: <b>${day(o.paid_at)}</b>` : ""}</p>
          ${o.payment_status === "Paid"
            ? `${o.status === "Cancelled" ? `<p class="box" style="margin-bottom:10px">This paid order was cancelled. After you give ${rupee(o.total)} back to the customer, click the button.</p>` : ""}
               <button class="btn ghost sm" id="unpay">${o.status === "Cancelled" ? "Money returned to customer" : "Mark as not paid"}</button>`
            : o.status === "Cancelled" ? `<p class="small muted">Nothing to pay: this order is cancelled.</p>`
            : `<div class="btns" id="payBox"><select id="pm" style="width:auto">${PAY_METHODS.map(m => `<option ${m === (o.pay_pref || "UPI") ? "selected" : ""}>${m}</option>`).join("")}</select>
               <input id="pref" placeholder="UPI ref no. (optional)" maxlength="60" style="max-width:200px">
               <label class="small" style="display:flex;align-items:center;gap:6px">Paid on <input type="date" id="pdate" value="${TODAY}" min="${orderDay(o)}" max="${TODAY}"></label>
               <button class="btn sm" id="pay">✓ Mark as paid</button></div>
               <p class="small muted" style="margin-top:8px">The sale is counted on the "Paid on" day.</p>`}
        </div>
      </div>
    </div>`);

  document.querySelectorAll("[data-st]").forEach(b => b.onclick = async () => {
    const st = b.dataset.st;
    if (st === "Cancelled" && !confirm(`Cancel order ${o.number}? The items will go back into stock.${o.payment_status === "Paid" ? `\n\nThis order is already paid. ${rupee(o.total)} will come out of the sales, and you need to return the money to the customer.` : ""}`)) return;
    const done = await act(b, () => api("POST", `/orders/${o.id}/status`, { status: st }), `Order moved to ${st}`);
    if (done) {
      redraw(() => viewOrder(o.id));
      if (st !== "New" && confirm(`Send ${o.customer_name} a WhatsApp message that the order is ${st.toLowerCase()}?`))
        window.open(waUrl(o.phone, customerMessage(done, st)), "_blank");
    }
  });
  const pay = $("#pay"), unpay = $("#unpay");
  if (pay) pay.onclick = async () => { if (await act(pay, () => api("POST", `/orders/${o.id}/payment`, { paymentStatus: "Paid", method: $("#pm").value, ref: $("#pref").value, paidOn: $("#pdate").value }), "Marked as paid")) redraw(() => viewOrder(o.id), $("#payBox")); };
  if (unpay) unpay.onclick = async () => { if (await act(unpay, () => api("POST", `/orders/${o.id}/payment`, { paymentStatus: "Pending" }), o.status === "Cancelled" ? "Money returned ✓" : "Marked as not paid")) redraw(() => viewOrder(o.id)); };
  $("#noteForm").onsubmit = async e => {
    e.preventDefault();
    if (!$("#note").value.trim()) return;
    if (await act(null, () => api("POST", `/orders/${o.id}/note`, { note: $("#note").value }), "Note added")) redraw(() => viewOrder(o.id), $("#noteForm"));
  };
  $("#mailBill").onclick = () => emailBill(o, () => redraw(() => viewOrder(o.id)));
  guard($("#noteForm"));
  guard($("#payBox"));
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
    <div class="top no-print"><a class="back" href="#/orders/${o.id}">← Back to order</a>
      <div class="btns"><button class="btn ghost" id="mailBill">${I.mail}Email bill</button><button class="btn" onclick="print()">${I.printer}Print</button></div></div>
    <div class="slip">
      <header>
        <div style="display:flex;gap:12px;align-items:center"><img src="../images/brand/logo-round.png" alt="" style="height:70px"><b style="font-size:20px">${esc(s.shopName)}</b></div>
        <div style="text-align:right"><b style="font-size:18px">${o.payment_status === "Paid" ? "INVOICE" : "BILL / PACKING SLIP"}</b>
          <div>Order <b>${esc(o.number)}</b></div><div>${day(o.created_at)}</div></div>
      </header>
      <div class="two">
        <div><h3>From</h3><b>${esc(s.shopName)}</b><br>${(s.address || []).map(esc).join("<br>")}<br>${esc(s.phone || "")}</div>
        <div><h3>Deliver to</h3><b>${esc(o.customer_name)}</b><br>${esc(o.address).replace(/\n/g, "<br>")}<br>${esc(o.city)} – ${esc(o.pincode)}<br>Phone: ${esc(o.phone)}
          ${o.event_date ? `<br><b>Needed by: ${esc(o.occasion ? o.occasion + ", " : "")}${esc(dateText(o.event_date))}</b>` : ""}</div>
      </div>
      <table>
        <thead><tr><th>Item</th><th>Size / colour / stitching</th><th class="right">Price</th><th class="right">Qty</th><th class="right">Amount</th></tr></thead>
        <tbody>${o.items.map(it => `<tr><td>${esc(it.name)}</td><td>${esc(sizeLabel(it.size, it.option_kind))}${it.custom_text ? `${sizeLabel(it.size, it.option_kind) ? "<br>" : ""}✂ "${esc(it.custom_text)}"` : ""}${!sizeLabel(it.size, it.option_kind) && !it.custom_text ? "–" : ""}</td>
          <td class="right">${rupee(it.price)}</td><td class="right">${it.qty}</td><td class="right">${rupee(it.price * it.qty)}</td></tr>`).join("")}</tbody>
      </table>
      <div class="totals" style="max-width:300px;margin-left:auto">
        <div><span>Items</span><span>${rupee(o.subtotal)}</span></div>
        <div><span>Delivery${o.ship_zone ? ` (${esc(o.ship_zone)}, ${kgText(o.weight_g)})` : ""}</span><span>${o.shipping ? rupee(o.shipping) : "Free"}</span></div>
        <div class="grand"><span>Total</span><span>${rupee(o.total)}</span></div>
        <div><span>Payment</span><span>${o.payment_status === "Paid" ? "Paid (" + esc(o.payment_method) + ")" : (o.pay_pref ? esc(PAY_PREF_TEXT[o.pay_pref] || o.pay_pref) + " – not paid yet" : "Not paid yet")}</span></div>
      </div>
      ${o.notes ? `<p style="margin-top:16px"><b>Customer notes:</b> ${esc(o.notes)}</p>` : ""}
      <p class="foot">Thank you for shopping with ${esc(s.shopName)}! ${esc(s.tagline || "")}</p>
    </div>`);
  $("#mailBill").onclick = () => emailBill(o, () => {});
}

// Email the bill to the customer: asks for (or confirms) the address, then the shop server sends it.
function emailBill(o, after) {
  const dlg = document.createElement("dialog");
  dlg.className = "confirm";
  dlg.innerHTML = `
    <form method="dialog" id="mailForm">
      <h2 style="margin-bottom:8px">Email the bill</h2>
      <p class="small muted">Order ${esc(o.number)} · ${esc(o.customer_name)} · ${rupee(o.total)}</p>
      ${SETTINGS.mailReady ? "" : `<p class="err" style="margin:8px 0">Email is not set up on the shop server yet, so this can't send. Ask your web person to add the email account (see DEPLOY.md).</p>`}
      <label class="field" style="margin-top:10px"><span>Customer's email</span>
        <input id="mailTo" type="email" maxlength="120" value="${esc(o.email || "")}" placeholder="name@gmail.com" required></label>
      <p class="err" id="mailErr"></p>
      <div class="btns" style="margin-top:12px"><button class="btn" id="mailGo" value="go">${I.mail}Send bill</button>
        <button class="btn ghost" value="cancel" formnovalidate>Cancel</button></div>
    </form>`;
  document.body.appendChild(dlg);
  const done = () => { dlg.close(); dlg.remove(); };
  dlg.addEventListener("cancel", done);
  dlg.querySelector("#mailForm").onsubmit = async e => {
    e.preventDefault();
    if (e.submitter && e.submitter.value === "cancel") return done();
    const go = dlg.querySelector("#mailGo"), to = dlg.querySelector("#mailTo").value.trim();
    dlg.querySelector("#mailErr").textContent = "";
    if (!to) { dlg.querySelector("#mailErr").textContent = "Please enter the customer's email address."; return; }
    go.disabled = true; go.textContent = "Sending…";
    try {
      await api("POST", `/orders/${o.id}/email`, { email: to });
      done(); toast(`Bill emailed to ${to} ✓`); after();
    } catch (x) { dlg.querySelector("#mailErr").textContent = x.message; go.disabled = false; go.innerHTML = `${I.mail}Send bill`; }
  };
  dlg.showModal();
  dlg.querySelector("#mailTo").focus();
}

// ---------------------------------------------------------------- pages of a long list
// The page and page size live in the address (#/products?page=2), so Back returns to the same page.
const PER_PAGE_CHOICES = [20, 50, 100];
function perPage() {
  try { const n = +localStorage.getItem("admin_per_page"); return PER_PAGE_CHOICES.includes(n) ? n : 20; } catch (e) { return 20; }
}
function paginate(list, qs) {
  const per = perPage(), total = list.length, pages = Math.max(1, Math.ceil(total / per));
  const page = Math.min(pages, Math.max(1, parseInt(qs.get("page"), 10) || 1));
  const from = (page - 1) * per;
  return { items: list.slice(from, from + per), page, pages, total, from: total ? from + 1 : 0, to: Math.min(total, from + per) };
}
// base = the list's address without the page, e.g. "#/products?q=silk&cat="
function pager(pg, base, noun) {
  const link = n => `${base}${base.includes("?") ? "&" : "?"}page=${n}`;
  const nums = [];
  for (let n = 1; n <= pg.pages; n++) {
    if (n === 1 || n === pg.pages || Math.abs(n - pg.page) <= 1) nums.push(n);
    else if (nums[nums.length - 1] !== "…") nums.push("…");
  }
  return `<div class="pager">
    <span class="small muted">${pg.total ? `Showing ${pg.from}–${pg.to} of ${pg.total} ${noun}` : `No ${noun}`}</span>
    ${pg.pages > 1 ? `<nav class="pages" aria-label="Pages">
      ${pg.page > 1 ? `<a class="btn ghost sm" href="${link(pg.page - 1)}">‹ Previous</a>` : `<span class="btn ghost sm" aria-disabled="true">‹ Previous</span>`}
      ${nums.map(n => n === "…" ? `<span class="gap">…</span>` : `<a class="pg ${n === pg.page ? "on" : ""}" href="${link(n)}" ${n === pg.page ? 'aria-current="page"' : ""}>${n}</a>`).join("")}
      ${pg.page < pg.pages ? `<a class="btn ghost sm" href="${link(pg.page + 1)}">Next ›</a>` : `<span class="btn ghost sm" aria-disabled="true">Next ›</span>`}
    </nav>` : ""}
    <label class="small muted per">Show <select data-per>${PER_PAGE_CHOICES.map(n => `<option ${n === perPage() ? "selected" : ""}>${n}</option>`).join("")}</select> per page</label>
  </div>`;
}
function bindPager(base) {
  document.querySelectorAll("[data-per]").forEach(sel => sel.onchange = () => {
    try { localStorage.setItem("admin_per_page", sel.value); } catch (e) {}
    const to = base.includes("?") ? `${base}&page=1` : `${base}?page=1`;
    if (location.hash === to) route(); else location.hash = to;  // a new address re-draws by itself
  });
}

// ---------------------------------------------------------------- products
async function viewProducts() {
  document.title = "Products | Shop admin";
  const qs = new URLSearchParams(location.hash.split("?")[1] || "");
  const q = qs.get("q") || "", cat = qs.get("cat") || "";
  const d = await api("GET", `/products?q=${encodeURIComponent(q)}&cat=${encodeURIComponent(cat)}`);
  const low = +SETTINGS.lowStockAt || 0;
  const base = `#/products?q=${encodeURIComponent(q)}&cat=${encodeURIComponent(cat)}`;
  const pg = paginate(d.products, qs);
  shell("products", `
    <div class="top"><h1>Products <span class="muted small">(${d.products.length})</span></h1><a class="btn" href="#/products/new">+ Add product</a></div>
    <form class="filters" id="pf">
      <input type="search" id="pq" placeholder="Search name, colour or fabric" value="${esc(q)}">
      <select id="pc"><option value="">All categories</option>${CATS.map(c => `<option value="${esc(c.slug)}" ${c.slug === cat ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select>
      <button class="btn ghost">Search</button>
    </form>
    <div class="card table-wrap" style="padding:6px 14px">
      ${d.products.length ? `<table>
        <thead><tr><th>Product</th><th class="hide-m">Category</th><th class="right">Price / piece</th><th class="hide-m">Stock</th><th class="hide-m">On website</th><th class="right"><span class="sr">Edit</span></th></tr></thead>
        <tbody>${pg.items.map(p => `
          <tr class="click" data-href="#/products/${p.id}">
            <td><div class="namecell"><span class="thumb" style="background-image:url('${esc(imgUrl(p.img))}')"></span><span><a href="#/products/${p.id}"><b>${esc(p.name)}</b></a>${p.featured ? ` <span title="Shown on home page">${I.star}</span>` : ""}${p.custom ? ' <span class="pill print" title="Can be stitched to measure">✂</span>' : ""}${p.festival ? ` <span title="Festival section">${I.festival}</span>` : ""}<div class="small muted">${esc([p.colour, p.fabric].filter(Boolean).join(" · "))}</div></span></div></td>
            <td class="hide-m">${esc(catName(p.cat))}</td>
            <td class="right">${tierText(p)}${p.cost ? `<div class="small muted" title="Purchase price (only in the admin)" style="white-space:nowrap">${I.lock}${money2(p.cost)}</div>` : ""}</td>
            <td class="hide-m"><div class="stockchips">${Object.entries(p.stock).map(([s, n]) => `<span class="${n === 0 ? "zero" : n <= low ? "low" : ""}">${s === ONE ? "" : esc(s) + ": "}${n}</span>`).join("")}</div></td>
            <td class="hide-m">${p.active ? (p.soldOut ? '<span class="pill st-Cancelled">Out of stock</span>' : '<span class="pill st-Delivered">Showing</span>') : '<span class="pill hidden-pill">Hidden</span>'}</td>
            <td class="right"><a class="btn ghost sm" href="#/products/${p.id}">${I.edit}Edit</a></td>
          </tr>`).join("")}</tbody></table>` : `<p class="empty">No products found.</p>`}
    </div>
    ${pager(pg, base, "products")}`);
  bindPager(base);
  $("#pf").onsubmit = e => { e.preventDefault(); location.hash = `#/products?q=${encodeURIComponent($("#pq").value.trim())}&cat=${$("#pc").value}`; };
  $("#pc").onchange = () => $("#pf").requestSubmit();
  bindRowLinks();
}

async function viewProduct(id) {
  const p = id ? await api("GET", `/products/${id}`) : {
    name: "", cat: CATS[0] && CATS[0].slug, tiers: [{ min: 1, price: "" }], mrp: "", weightG: "", tag: "",
    featured: false, active: true, fabric: "", colour: "", desc: "", details: [], sizes: null, optionKind: "size", stock: { [ONE]: 1 }, images: [],
    custom: false, customLabel: "", customMax: 120, customExtra: 0, makeDays: 0, festival: false };
  document.title = (id ? p.name : "New product") + " | Shop admin";
  let onePrice = p.tiers[0] ? p.tiers[0].price : "";                 // price for 1 piece
  let discounts = p.tiers.slice(1).map(t => [t.min, t.price]);       // [pieces or more, price each]
  let sized = !!p.sizes, kind = p.optionKind || "size";
  let images = p.images || [];   // current photos (kept up to date by photos())
  const photoOf = v => (images.find(im => im.size === v) || {}).id || "";
  let rows = sized ? p.sizes.map(v => [v, p.stock[v], photoOf(v)]) : [];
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
            <label class="field"><span>Category *</span><select id="f_cat">${CATS.map(c => `<option value="${esc(c.slug)}" ${c.slug === p.cat ? "selected" : ""}>${esc(c.name)}${c.active === false ? " (hidden)" : ""}</option>`).join("")}</select><small><a href="#/categories"><u>Add or change categories</u></a></small></label>
            <label class="field"><span>Tag</span><input id="f_tag" value="${esc(p.tag)}" maxlength="20" placeholder="New, Bestseller, Festive…" list="tags"><datalist id="tags"><option>New</option><option>Bestseller</option><option>Trending</option><option>Festive</option><option>Limited</option></datalist></label>
          </div>
          <div class="row">
            <label class="field"><span>Colour</span><input id="f_colour" value="${esc(p.colour)}" maxlength="80" placeholder="e.g. Red with green border"></label>
            <label class="field"><span>Fabric</span><input id="f_fabric" value="${esc(p.fabric)}" maxlength="80" placeholder="e.g. Pure silk"></label>
          </div>
          <label class="field"><span>Weight of one piece (grams)</span><input id="f_weightG" type="number" min="1" step="1" inputmode="numeric" value="${esc(p.weightG ?? "")}" placeholder="500" style="max-width:200px">
            <small>Weigh one piece as you pack it. Empty = 500 g. Used only when the <a href="#/delivery"><u>delivery charge</u></a> is by PIN code and weight.</small></label>
          <label class="field"><span>Description</span><textarea id="f_desc" maxlength="2000" placeholder="A few lines about the product, the occasion it suits, the feel of the fabric…">${esc(p.desc)}</textarea></label>
          <label class="field"><span>Details (one per line)</span><textarea id="f_details" placeholder="Saree length 5.5 m&#10;Blouse piece included&#10;Dry clean only">${esc((p.details || []).join("\n"))}</textarea></label>
        </div>
        <div class="card">
          <h2>Price *</h2>
          <div class="row">
            <label class="field"><span>Price for 1 piece (₹) *</span><input id="f_one" type="number" min="1" value="${esc(onePrice)}" placeholder="e.g. 2499"><small>What a customer pays for a single piece.</small></label>
            <label class="field"><span>Original price / MRP (₹)</span><input id="f_mrp" type="number" min="1" value="${esc(p.mrp ?? "")}"><small>Optional. Shown crossed out with "% off".</small></label>
          </div>
          ${ROLE === "owner" ? `<div class="row">
            <label class="field"><span>${I.lock}Purchase price (₹ per piece)</span><input id="f_cost" type="number" min="0.01" step="0.01" inputmode="decimal" value="${esc(p.cost ?? "")}" placeholder="e.g. 1450">
              <small>What you pay for one piece. <b>Only you see this</b>: not on the website, not for staff users.</small></label>
            <div></div>
          </div>` : ""}
          <h3 class="sub">Bulk discounts <span class="muted small">(optional)</span></h3>
          <p class="small muted" style="margin-bottom:10px">A lower price per piece when a customer buys more, for example for a wedding or an office group. Each row needs more pieces and a lower price than the row above.</p>
          <div id="discEd"></div>
          <button type="button" class="btn line sm" id="addDisc">+ Add a bulk discount</button>
          <div class="price-preview" id="pricePreview"></div>
        </div>
        <div class="card">
          <h2>Photos</h2>
          ${id ? `<p class="small muted" style="margin-bottom:12px">The first photo is the main one. Photos are cropped to portrait (3:4) automatically. Up to 8. JPG, PNG or WebP, at least 300 × 400 pixels, best 1200 × 1600, under 12 MB.</p>
            <div class="photos" id="photos"></div>`
            : `<p class="muted small">Save the product first, then you can add photos.</p>`}
        </div>
      </div>
      <div class="stack">
        <div class="card">
          <h2>Stitching to measure</h2>
          <label class="check"><input type="checkbox" id="f_custom" ${p.custom ? "checked" : ""}> Customers can give measurements for stitching</label>
          <div id="customEd"></div>
        </div>
        <div class="card">
          <h2>Stock</h2>
          <label class="field"><span>How is it sold?</span><select id="f_kind"><option value="" ${sized ? "" : "selected"}>One size (sarees)</option>
            <option value="size" ${sized && kind === "size" ? "selected" : ""}>In sizes (chudithar, kurti, lehenga…)</option>
            <option value="colour" ${sized && kind === "colour" ? "selected" : ""}>In colours (the same piece in different colours)</option></select></label>
          <div id="stockEd"></div>
        </div>
        <div class="card">
          <h2>On the website</h2>
          <label class="check"><input type="checkbox" id="f_active" ${p.active ? "checked" : ""}> Show on the website</label>
          <label class="check"><input type="checkbox" id="f_featured" ${p.featured ? "checked" : ""}> Feature on the home page ${I.star}</label>
          <label class="check"><input type="checkbox" id="f_festival" ${p.festival ? "checked" : ""}> Show in the festival section ${I.festival}${SETTINGS.festivalTitle ? ` <span class="muted small">(${esc(SETTINGS.festivalTitle)})</span>` : ` <span class="muted small">(set a festival title in Settings)</span>`}</label>
          <label class="field" style="margin-top:6px"><span>Days to get ready</span><input id="f_makeDays" type="number" min="0" max="90" value="${esc(p.makeDays || 0)}"><small>0 = ready stock. Shown on the product page and used to warn customers who need it sooner.</small></label>
        </div>
        <div class="card">
          <p class="err" id="perr"></p>
          <div class="btns"><button class="btn" id="saveBtn" type="submit">${id ? "Save changes" : "Save product"}</button>
            ${id ? `<button class="btn danger" type="button" id="delBtn">Delete</button>` : ""}</div>
        </div>
      </div>
    </form>`);

  // Bulk discounts: rows of "Buy [50] or more pieces → ₹[75] each", with a live preview of the customer's price table
  function discEditor() {
    const ed = $("#discEd");
    ed.innerHTML = discounts.map(([m, pr], i) => `
      <div class="disc-row"><span>Buy</span><input type="number" min="2" value="${esc(m)}" data-i="${i}" data-k="0" placeholder="5" aria-label="Number of pieces">
        <span>or more pieces →</span><span class="rs">₹<input type="number" min="1" value="${esc(pr)}" data-i="${i}" data-k="1" placeholder="price" aria-label="Price per piece"></span><span>each</span>
        <button type="button" class="btn ghost sm" data-del="${i}" title="Remove this discount" aria-label="Remove this discount">✕</button></div>`).join("")
      || `<p class="small muted" style="margin-bottom:10px">No bulk discounts: every piece costs the same.</p>`;
    ed.querySelectorAll("[data-i]").forEach(inp => inp.oninput = () => { discounts[inp.dataset.i][inp.dataset.k] = inp.value; pricePreview(); });
    ed.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { discounts.splice(+b.dataset.del, 1); discEditor(); });
    $("#addDisc").disabled = discounts.length >= 5;
    pricePreview();
  }
  $("#addDisc").onclick = () => {
    const last = discounts.length ? +discounts[discounts.length - 1][0] : 0;
    discounts.push([last ? last * 2 : 5, ""]); discEditor();
    $("#discEd").querySelector(".disc-row:last-child input[data-k='1']").focus();
  };
  $("#f_one").oninput = () => { onePrice = $("#f_one").value; pricePreview(); };
  if ($("#f_cost")) $("#f_cost").oninput = () => pricePreview();

  // the price table as customers will see it, plus problems to fix before saving
  function pricePreview() {
    const box = $("#pricePreview"), one = Math.floor(+onePrice);
    if (!(one > 0)) { box.innerHTML = `<p class="small muted">Type the price for 1 piece to see what customers will see.</p>`; return; }
    const rows = discounts.map(([m, pr], i) => ({ i, min: Math.floor(+m), price: Math.floor(+pr) }))
      .filter(r => r.min || r.price).sort((a, b) => (a.min || 0) - (b.min || 0));
    const notes = [], levels = [{ min: 1, price: one }];
    for (const r of rows) {
      const last = levels[levels.length - 1];
      if (!(r.min >= 2) || !(r.price >= 1)) { notes.push(["bad", `A discount needs a number of pieces (2 or more) and a price.`]); continue; }
      if (r.min === last.min) { notes.push(["bad", `Two discounts are both for ${r.min} or more pieces. Remove one.`]); continue; }
      if (r.price > last.price) { notes.push(["bad", `${r.min} or more at ${rupee(r.price)} costs more than ${rupee(last.price)} for fewer pieces. A bulk price should be lower.`]); continue; }
      if (r.price === last.price) { notes.push(["info", `${r.min} or more at ${rupee(r.price)} is the same price as fewer pieces, so it changes nothing. It is left out when you save.`]); continue; }
      levels.push(r);
    }
    const save = pr => Math.round((1 - pr / one) * 100);
    const cost = $("#f_cost") && +$("#f_cost").value > 0 ? +$("#f_cost").value : 0;
    const profit = pr => { const g = pr - cost; return `<span class="${g < 0 ? "loss" : "gain"}">${g < 0 ? "−" : ""}${money2(Math.abs(g))}</span> <span class="muted small">(${Math.round(g / pr * 100)}%)</span>`; };
    if (cost && cost >= one) notes.push(["bad", `The price for 1 piece (${rupee(one)}) is not more than the purchase price (${money2(cost)}). You would sell at a loss.`]);
    else if (cost && levels.some(l => l.price <= cost)) notes.push(["bad", `A bulk price is not more than the purchase price (${money2(cost)}). You would sell at a loss.`]);
    const big = levels[levels.length - 1], ex = levels.length > 1 ? big.min : 2;
    const exPrice = levels.reduce((p, l) => ex >= l.min ? l.price : p, one);
    box.innerHTML = `
      <h3 class="sub">What customers will see</h3>
      <table class="ptable"><thead><tr><th>Pieces</th><th class="right">Price per piece</th><th class="right"></th>${cost ? `<th class="right" title="Only you see this">${I.lock}Your profit / piece</th>` : ""}</tr></thead><tbody>
      ${levels.map((l, i) => { const nx = levels[i + 1];
        const range = nx ? (nx.min - 1 === l.min ? `${l.min}` : `${l.min} – ${nx.min - 1}`) : (levels.length > 1 ? `${l.min} or more` : "Any number");
        return `<tr><td>${range}</td><td class="right"><b>${rupee(l.price)}</b> each</td><td class="right">${i ? `<span class="pill st-Delivered">Save ${save(l.price)}%</span>` : ""}</td>${cost ? `<td class="right">${profit(l.price)}</td>` : ""}</tr>`; }).join("")}
      </tbody></table>
      <p class="small" style="margin-top:8px">Example: ${ex} pieces × ${rupee(exPrice)} = <b>${rupee(ex * exPrice)}</b>${exPrice < one ? ` (${rupee(ex * (one - exPrice))} less than at the single price)` : ""}.</p>
      ${notes.map(([k, t]) => `<p class="pnote ${k}">${k === "bad" ? I.warn : "ℹ"} ${esc(t)}</p>`).join("")}`;
  }
  discEditor();

  function customEditor() {
    const on = $("#f_custom").checked;
    $("#customEd").innerHTML = on ? `
      <label class="field"><span>What the customer types</span><input id="f_customLabel" value="${esc(p.customLabel)}" maxlength="60" placeholder="Blouse / sleeve / length measurements"></label>
      <label class="field"><span>Longest text allowed (letters)</span><input id="f_customMax" type="number" min="5" max="200" value="${esc(p.customMax || 120)}"></label>
      <label class="field"><span>Stitching charge (₹ per piece)</span><input id="f_customExtra" type="number" min="0" value="${esc(p.customExtra || 0)}"><small>Added to the price when a customer fills in measurements. 0 = free.</small></label>
      <p class="box">Customers can still buy it without stitching. Orders with measurements are marked ✂ Stitch, so you can confirm them before cutting.</p>` : "";
  }
  $("#f_custom").onchange = customEditor;
  customEditor();

  const presets = () => kind === "size" ? SIZE_PRESETS : COLOUR_PRESETS;
  function stockEditor() {
    const ed = $("#stockEd");
    if (!sized) {
      ed.innerHTML = `<label class="field"><span>Pieces in stock</span><input type="number" min="0" id="f_single" value="${single}"></label>`;
      $("#f_single").oninput = e => single = e.target.value;
      return;
    }
    ed.innerHTML = `
      <div class="small muted" style="margin-bottom:8px">Quick fill: ${Object.keys(presets()).map(k => `<button type="button" class="btn ghost sm" data-preset="${esc(k)}">${esc(k)}</button>`).join(" ")}</div>
      <div class="sizes-ed">${rows.map(([s, n], i) => `
        <div class="size-row ${images.length && kind === "colour" ? "ph4" : ""}"><input value="${esc(s)}" data-i="${i}" data-k="s" placeholder="${kind === "size" ? "Size" : "Colour"}" maxlength="${kind === "size" ? 12 : 30}"><input type="number" min="0" value="${n}" data-i="${i}" data-k="n" placeholder="Pieces">${images.length && kind === "colour" ? `<select data-i="${i}" data-k="ph" title="Photo shown when the customer picks this colour"><option value="">No photo</option>${images.map((im, k) => `<option value="${im.id}" ${String(im.id) === String(rows[i][2] || "") ? "selected" : ""}>Photo ${k + 1}</option>`).join("")}</select>` : ""}<button type="button" class="btn ghost sm" data-del="${i}" title="Remove">✕</button></div>`).join("")}
      </div>
      ${id && kind === "colour" ? `<p class="small muted" style="margin-top:6px">${images.length ? "Photo = which photo (numbered under Photos) the shop shows when this colour is picked. Click Save after choosing." : "Add photos, then pick a photo for each colour here."}</p>` : ""}
      <button type="button" class="btn line sm" id="addVar" style="margin-top:10px">+ Add ${kind}</button>`;
    ed.querySelectorAll("[data-i]").forEach(inp => inp.oninput = () => { const r = rows[inp.dataset.i]; if (inp.dataset.k === "s") r[0] = inp.value; else if (inp.dataset.k === "ph") r[2] = inp.value; else r[1] = inp.value; });
    ed.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { rows.splice(+b.dataset.del, 1); stockEditor(); });
    ed.querySelectorAll("[data-preset]").forEach(b => b.onclick = () => {
      const have = Object.fromEntries(rows.map(([s, n]) => [kind === "size" ? String(s).toUpperCase() : String(s), n]));
      rows = presets()[b.dataset.preset].map(s => [s, have[s] ?? 0, ""]); stockEditor();
    });
    $("#addVar").onclick = () => { rows.push(["", 0, ""]); stockEditor(); ed.querySelector(".size-row:last-child input").focus(); };
  }
  $("#f_kind").onchange = e => {
    sized = !!e.target.value;
    if (sized && e.target.value !== kind) rows = [];   // sizes and colours are different lists
    if (sized) kind = e.target.value;
    if (sized && !rows.length) rows = kind === "size" ? SIZE_PRESETS["S – XXL"].map(x => [x, 0, ""]) : [["", single || 0, ""]];
    stockEditor();
  };
  stockEditor();

  function photos(prod) {
    const el = $("#photos");
    if (!el) return;
    const clean = !unsaved();   // photos save by themselves, so they don't count as unsaved changes
    const keep = rows.map(r => r[2]);   // photo ids chosen in the colour list (not saved yet)
    images = prod.images;
    rows.forEach((r, k) => { if (keep[k] && !images.some(im => String(im.id) === String(keep[k]))) r[2] = ""; });
    if (sized) stockEditor();
    el.innerHTML = prod.images.map((im, i) => `
      <div class="ph"><div class="img" style="background-image:url('${esc(imgUrl(im.path))}')">${i ? "" : "<b>Main</b>"}</div>
        <div class="ph-no">Photo ${i + 1}${im.size ? ` · <span>${esc(im.size)}</span>` : ""}</div>
        <div class="acts"><button type="button" data-mv="${i}" data-d="-1" title="Move left" ${i ? "" : "disabled"}>◀</button>
          <button type="button" data-rm="${im.id}" title="Delete photo">${I.trash}</button>
          <button type="button" data-mv="${i}" data-d="1" title="Move right" ${i < prod.images.length - 1 ? "" : "disabled"}>▶</button></div></div>`).join("")
      + (prod.images.length < 8 ? `<label class="upload" id="up">${I.camera}<br>Add photos<input type="file" accept="image/*" multiple id="file"></label>` : "");
    if (clean) markSaved($("#prodForm"));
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
      const up = $("#up");
      const res = await uploadPhotos([...file.files], `/products/${prod.id}/images`, 8 - prod.images.length, t => up.textContent = t);
      if (!up.isConnected) return;   // the owner has gone to another page
      photos(res.last || prod);
      photoResult(el, res);
    };
  }
  if (id) photos(p);
  guard($("#prodForm"));

  $("#prodForm").onsubmit = async e => {
    e.preventDefault();
    $("#perr").textContent = "";
    const stock = {};
    if (sized) {
      for (const [s, n] of rows) { if (String(s).trim()) stock[String(s).trim()] = n === "" ? 0 : Number(n); }
      if (!Object.keys(stock).length) { $("#perr").textContent = "Please add at least one size or colour."; return; }
    } else stock[ONE] = single === "" ? 0 : Number(single);
    const cleanTiers = [{ min: 1, price: onePrice },
      ...discounts.filter(([m, pr]) => String(m).trim() || String(pr).trim()).map(([m, pr]) => ({ min: m, price: pr }))];
    const v = k => { const el = $("#f_" + k); return el ? el.value : ""; };
    const data = { name: v("name"), cat: v("cat"), tiers: cleanTiers, mrp: v("mrp"), cost: v("cost"), tag: v("tag"), fabric: v("fabric"), colour: v("colour"), weightG: v("weightG"),
                   desc: v("desc"), details: v("details"), sized, optionKind: kind, stock, active: $("#f_active").checked, featured: $("#f_featured").checked,
                   custom: $("#f_custom").checked, customLabel: v("customLabel"), customMax: v("customMax") || 120,
                   customExtra: v("customExtra") || 0, makeDays: v("makeDays") || 0,
                   festival: $("#f_festival").checked };
    if (id && sized && kind === "colour") data.photoFor = Object.fromEntries(rows.filter(([s]) => String(s).trim()).map(([s, , ph]) => [String(s).trim().replace(/\s+/g, " "), ph ? Number(ph) : null]));
    try {
      $("#saveBtn").disabled = true;
      const r = await api(id ? "PUT" : "POST", id ? `/products/${id}` : "/products", data);
      toast(id ? "Saved ✓" : "Product added ✓ Now add photos.");
      GUARDS = [];
      if (!id) location.hash = `#/products/${r.id}`; else viewProduct(id);
    } catch (x) { $("#perr").textContent = x.message; }
    finally { const b = $("#saveBtn"); if (b) b.disabled = false; }
  };
  const del = $("#delBtn");
  if (del) del.onclick = async () => {
    if (!confirm(`Delete "${p.name}"? This can't be undone.`)) return;
    const r = await act(del, () => api("DELETE", `/products/${id}`));
    if (r) { GUARDS = []; toast(r.deleted ? "Product deleted" : r.message); location.hash = "#/products"; }
  };
}

// ---------------------------------------------------------------- inventory
async function viewInventory() {
  document.title = "Stock | Shop admin";
  const qs = new URLSearchParams(location.hash.split("?")[1] || "");
  const onlyLow = qs.get("low") === "1", q = qs.get("q") || "";
  const d = await api("GET", `/products?q=${encodeURIComponent(q)}`);
  const low = +SETTINGS.lowStockAt || 0;
  const rows = [];
  d.products.forEach(p => Object.entries(p.stock).forEach(([s, n]) => { if (!onlyLow || n <= low) rows.push({ p, s, n }); }));
  const base = `#/inventory?q=${encodeURIComponent(q)}${onlyLow ? "&low=1" : ""}`;
  const pg = paginate(rows, qs);
  shell("inventory", `
    <div class="top"><h1>Stock</h1>
      <div class="tabs" style="margin:0"><a class="tab ${onlyLow ? "" : "on"}" href="#/inventory?q=${encodeURIComponent(q)}">All</a><a class="tab ${onlyLow ? "on" : ""}" href="#/inventory?q=${encodeURIComponent(q)}&low=1">Low &amp; out of stock</a></div></div>
    <form class="filters" id="sf2"><input type="search" id="sq" placeholder="Search product name" value="${esc(q)}"><button class="btn ghost">Search</button></form>
    <p class="muted small" style="margin-bottom:14px">Use + and − for quick changes, or "Add / remove" when new stock arrives. Orders reduce stock automatically, and cancelled orders put it back.</p>
    <div class="card table-wrap" style="padding:6px 14px">
      ${rows.length ? `<table>
        <thead><tr><th>Product</th><th>Size / colour</th><th>In stock</th><th class="right hide-m"></th></tr></thead>
        <tbody>${pg.items.map(({ p, s, n }) => `
          <tr><td><div class="namecell"><span class="thumb" style="background-image:url('${esc(imgUrl(p.img))}')"></span><a href="#/products/${p.id}"><b>${esc(p.name)}</b>${p.active ? "" : ' <span class="pill hidden-pill">Hidden</span>'}</a></div></td>
            <td>${s === ONE ? '<span class="muted">–</span>' : esc(s)}</td>
            <td><span class="adj"><button data-p="${p.id}" data-s="${esc(s)}" data-c="-1" ${n ? "" : "disabled"} aria-label="Remove one">−</button><b class="${n === 0 ? "zero" : n <= low ? "low" : ""}">${n}</b><button data-p="${p.id}" data-s="${esc(s)}" data-c="1" aria-label="Add one">+</button></span>
              <button class="btn ghost sm only-m" data-adj="${p.id}" data-s="${esc(s)}" data-name="${esc(p.name)}">Add / remove…</button></td>
            <td class="right hide-m"><button class="btn ghost sm" data-adj="${p.id}" data-s="${esc(s)}" data-name="${esc(p.name)}">Add / remove…</button> <button class="btn ghost sm" data-hist="${p.id}">History</button></td></tr>`).join("")}</tbody></table>`
        : `<p class="empty">${q ? "No products match your search." : onlyLow ? "Nothing is low on stock 👍" : "No products yet."}</p>`}
    </div>
    ${pager(pg, base, "stock lines")}
    <div id="hist"></div>`);
  bindPager(base);
  $("#sf2").onsubmit = e => { e.preventDefault(); location.hash = `#/inventory?q=${encodeURIComponent($("#sq").value.trim())}${onlyLow ? "&low=1" : ""}`; };
  document.querySelectorAll("[data-c]").forEach(b => b.onclick = async () => {
    const r = await act(b, () => api("POST", "/stock/adjust", { productId: +b.dataset.p, size: b.dataset.s, change: +b.dataset.c,
                                                                 reason: +b.dataset.c > 0 ? "Added (quick +1)" : "Removed (quick −1)" }));
    if (!r) return;
    const n = r.stock[b.dataset.s], cell = b.parentElement.querySelector("b");
    cell.textContent = n; cell.className = n === 0 ? "zero" : n <= low ? "low" : "";
    b.parentElement.querySelector('[data-c="-1"]').disabled = !n;
  });
  document.querySelectorAll("[data-adj]").forEach(b => b.onclick = async () => {
    const label = b.dataset.name + (b.dataset.s === ONE ? "" : ` (${b.dataset.s})`);
    const ch = prompt(`${label}\n\nHow many pieces to add? Use a minus to remove, e.g. -1 for a damaged piece.`, "1");
    if (ch === null || !ch.trim()) return;
    const reason = prompt("Reason (optional):", +ch > 0 ? "New stock arrived" : "Damaged / sold in the shop");
    if (await act(b, () => api("POST", "/stock/adjust", { productId: +b.dataset.adj, size: b.dataset.s, change: ch.trim(), reason: reason || "" }), "Stock updated")) viewInventory();
  });
  document.querySelectorAll("[data-hist]").forEach(b => b.onclick = async () => {
    const h = await act(b, () => api("GET", `/stock/moves?productId=${b.dataset.hist}`));
    if (!h) return;
    $("#hist").innerHTML = `<div class="card" style="margin-top:20px"><h2>Stock history: ${esc(h.moves[0] ? h.moves[0].name : "")}</h2>
      <table><thead><tr><th>When</th><th>Size / colour</th><th class="right">Change</th><th>Reason</th></tr></thead><tbody>
      ${h.moves.map(m => `<tr><td>${when(m.created_at)}</td><td>${m.size === ONE ? "–" : esc(m.size)}</td><td class="right ${m.change < 0 ? "low" : ""}">${m.change > 0 ? "+" : ""}${m.change}</td>
        <td>${m.order_id ? `<a href="#/orders/${m.order_id}"><u>${esc(m.reason)}</u></a>` : esc(m.reason)}</td></tr>`).join("")}</tbody></table></div>`;
    $("#hist").scrollIntoView({ behavior: "smooth" });
  });
}

// ---------------------------------------------------------------- categories
const onOff = on => on ? '<span class="pill st-Delivered">Showing</span>' : '<span class="pill hidden-pill">Hidden</span>';
// move item i of a list up (-1) or down (+1)
const swapped = (list, i, d) => { const l = [...list]; [l[i], l[i + d]] = [l[i + d], l[i]]; return l; };

// Delete a category. If products still use it, the owner picks where they move to, in the same step.
// Resolves true once deleted.
function deleteCategory(c) {
  return new Promise(resolve => {
    const others = CATS.filter(x => x.slug !== c.slug);
    const n = c.products;
    const dlg = document.createElement("dialog");
    dlg.className = "card confirm";
    dlg.innerHTML = `
      <form method="dialog" id="delForm">
        <h2>Delete "${esc(c.name)}"?</h2>
        ${n ? `<p>This category has <b>${n} product${n === 1 ? "" : "s"}</b>. Move ${n === 1 ? "it" : "them"} to:</p>
          <label class="field"><select id="moveTo">${others.map(x => `<option value="${esc(x.slug)}">${esc(x.name)}${x.active === false ? " (hidden)" : ""}</option>`).join("")}</select></label>
          <p class="small muted">The products stay on the website, under the category you choose.</p>`
          : `<p>No products use this category.</p>`}
        <p class="small muted">To keep it for later instead, untick "Show on the website".</p>
        <p class="err" id="delErr"></p>
        <div class="btns" style="margin-top:12px"><button class="btn danger" id="delGo" value="go">${n ? "Move products and delete" : "Delete"}</button>
          <button class="btn ghost" value="cancel" formnovalidate>Cancel</button></div>
      </form>`;
    document.body.appendChild(dlg);
    const done = ok => { dlg.close(); dlg.remove(); resolve(ok); };
    dlg.addEventListener("cancel", () => done(false));
    dlg.querySelector("#delForm").onsubmit = async e => {
      e.preventDefault();
      if (e.submitter && e.submitter.value === "cancel") return done(false);
      const go = dlg.querySelector("#delGo"); go.disabled = true; dlg.querySelector("#delErr").textContent = "";
      try {
        const body = n ? { moveTo: dlg.querySelector("#moveTo").value } : {};
        const r = await api("DELETE", `/categories/${encodeURIComponent(c.slug)}`, body);
        CATS = r.categories;
        toast(r.moved ? `Category deleted. ${r.moved} product${r.moved === 1 ? "" : "s"} moved.` : "Category deleted");
        done(true);
      } catch (x) { dlg.querySelector("#delErr").textContent = x.message; go.disabled = false; }
    };
    dlg.showModal();
  });
}

async function viewCategories() {
  document.title = "Categories | Shop admin";
  const d = await api("GET", "/categories");
  CATS = d.categories;
  shell("categories", `
    <div class="top"><h1>Categories</h1></div>
    <p class="muted small" style="margin-bottom:14px">Categories group your products on the website: the home page, the shop filters and the footer. Use ▲ ▼ to set their order. Hide a category to take it off the website without losing anything.</p>
    <div class="grid2">
      <div class="card table-wrap" style="padding:6px 14px">
        <table><thead><tr><th>Category</th><th class="right">Products</th><th class="hide-m">On website</th><th class="right"></th></tr></thead>
        <tbody>${CATS.map((c, i) => `
          <tr><td><div class="namecell"><span class="thumb" style="background-image:url('${esc(imgUrl(c.img))}')"></span>
              <span><a href="#/categories/${encodeURIComponent(c.slug)}"><b>${esc(c.name)}</b></a><div class="small muted">${esc(c.note)}</div></span></div></td>
            <td class="right"><a href="#/products?cat=${encodeURIComponent(c.slug)}"><u>${c.products}</u></a></td>
            <td class="hide-m">${onOff(c.active)}</td>
            <td class="right row-btns"><button class="btn ghost sm" data-mv="${i}" data-d="-1" ${i ? "" : "disabled"} aria-label="Move up">▲</button>
              <button class="btn ghost sm" data-mv="${i}" data-d="1" ${i < CATS.length - 1 ? "" : "disabled"} aria-label="Move down">▼</button>
              <a class="btn ghost sm" href="#/categories/${encodeURIComponent(c.slug)}">Edit</a>
              <button class="btn danger sm" data-odel="${esc(c.slug)}" ${CATS.length > 1 ? "" : "disabled"}>Delete</button></td></tr>`).join("")}</tbody></table>
      </div>
      <form class="card" id="newOcc">
        <h2>Add a category</h2>
        <label class="field"><span>Name *</span><input id="o_name" maxlength="40" placeholder="e.g. Bridal Sarees, Blouses, Kids wear"></label>
        <label class="field"><span>Short line</span><input id="o_note" maxlength="60" placeholder="e.g. For weddings and receptions"><small>Shown under the name on the home page.</small></label>
        <p class="err" id="oerr"></p>
        <button class="btn" id="obtn">+ Add category</button>
        <p class="small muted" style="margin-top:10px">Then add a photo, and choose this category on your products.</p>
      </form>
    </div>`);
  document.querySelectorAll("[data-mv]").forEach(b => b.onclick = async () => {
    const slugs = swapped(CATS.map(c => c.slug), +b.dataset.mv, +b.dataset.d);
    if (await act(b, () => api("POST", "/categories/order", { slugs }))) redraw(viewCategories);
  });
  document.querySelectorAll("[data-odel]").forEach(b => b.onclick = async () => {
    if (await deleteCategory(CATS.find(c => c.slug === b.dataset.odel))) redraw(viewCategories);
  });
  guard($("#newOcc"));
  $("#newOcc").onsubmit = async e => {
    e.preventDefault(); $("#oerr").textContent = "";
    try {
      $("#obtn").disabled = true;
      const r = await api("POST", "/categories", { name: $("#o_name").value, note: $("#o_note").value });
      CATS = r.categories; toast("Category added ✓ Now add a photo.");
      GUARDS = [];
      location.hash = `#/categories/${encodeURIComponent(r.slug)}`;
    } catch (x) { $("#oerr").textContent = x.message; }
    finally { const b = $("#obtn"); if (b) b.disabled = false; }
  };
}

async function viewCategory(slug) {
  const d = await api("GET", "/categories");
  CATS = d.categories;
  const c = CATS.find(x => x.slug === slug);
  if (!c) { toast("Category not found", true); location.hash = "#/categories"; return; }
  document.title = `${c.name} | Shop admin`;
  shell("categories", `
    <a class="back" href="#/categories">← All categories</a>
    <div class="top"><h1>${esc(c.name)} ${onOff(c.active)}</h1>
      <div class="btns"><a class="btn ghost" href="../shop.html?cat=${encodeURIComponent(c.slug)}" target="_blank" rel="noopener">View on website ↗</a></div></div>
    <div class="grid2">
      <form class="card" id="occForm">
        <h2>Details</h2>
        <label class="field"><span>Name *</span><input id="o_name" value="${esc(c.name)}" maxlength="40"></label>
        <label class="field"><span>Short line</span><input id="o_note" value="${esc(c.note)}" maxlength="60"></label>
        <label class="check"><input type="checkbox" id="o_active" ${c.active ? "checked" : ""}> Show on the website</label>
        <p class="small muted">Link for slides or WhatsApp: <code>shop.html?cat=${esc(c.slug)}</code>. It stays the same if you rename the category.</p>
        <p class="err" id="oerr"></p>
        <div class="btns"><button class="btn" id="obtn">Save changes</button><button class="btn danger" type="button" id="odel" ${CATS.length > 1 ? "" : "disabled title=\"The shop needs at least one category\""}>Delete</button></div>
      </form>
      <div class="stack">
        <div class="card">
          <h2>Photo</h2>
          <p class="small muted" style="margin-bottom:12px">Shown on the home page. Cropped to a square, so keep the face near the top middle. JPG, PNG or WebP, at least 300 × 300 pixels, under 12 MB.</p>
          <div class="photos"><div class="ph"><div class="img" style="background-image:url('${esc(imgUrl(c.img))}')"></div></div>
            <label class="upload" id="up">${I.camera}<br>${c.img ? "Change photo" : "Add photo"}<input type="file" accept="image/*" id="file"></label></div>
        </div>
        <div class="card"><h2>Products</h2><p>${c.products} product${c.products === 1 ? "" : "s"} in this category. <a href="#/products?cat=${encodeURIComponent(c.slug)}"><u>See them</u></a></p></div>
      </div>
    </div>`);
  $("#occForm").onsubmit = async e => {
    e.preventDefault(); $("#oerr").textContent = "";
    try {
      $("#obtn").disabled = true;
      const r = await api("PUT", `/categories/${encodeURIComponent(slug)}`, { name: $("#o_name").value, note: $("#o_note").value, active: $("#o_active").checked });
      CATS = r.categories; toast("Saved ✓"); viewCategory(slug);
    } catch (x) { $("#oerr").textContent = x.message; }
    finally { const b = $("#obtn"); if (b) b.disabled = false; }
  };
  guard($("#occForm"));
  $("#odel").onclick = async () => { if (await deleteCategory(c)) { GUARDS = []; location.hash = "#/categories"; } };
  $("#file").onchange = async () => {
    const up = $("#up"), f = $("#file").files[0]; if (!f) return;
    const res = await uploadPhotos([f], `/categories/${encodeURIComponent(slug)}/image`, 1, t => up.textContent = t);
    if (!up.isConnected) return;   // the owner has gone to another page
    await redraw(() => viewCategory(slug));
    photoResult($(".photos"), res);
  };
}

// ---------------------------------------------------------------- home page slideshows
// A seasonal slideshow = one title, line, button and dates + up to 10 pictures; it plays between its dates.
// The default slideshow (below the seasonal ones) plays whenever no seasonal one is on.
const slidePill = s => `<span class="pill ${{ Showing: "st-Delivered", Scheduled: "st-Confirmed", Ended: "st-Cancelled", Hidden: "hidden-pill" }[s.status]}">${s.status === "Showing" ? "Showing now" : s.status}</span>`;
const dateRange = s => s.startDate || s.endDate
  ? `${s.startDate ? dateText(s.startDate) : "Now"} → ${s.endDate ? dateText(s.endDate) : "no end date"}` : "Always (no dates)";
const picCount = n => `${n} picture${n === 1 ? "" : "s"}`;

async function slideLinks() {
  if (!CATS.length || CATS[0].products === undefined) CATS = (await api("GET", "/categories")).categories;
  return [["", "No button"], ["shop.html", "All products"],
          ["shop.html?show=festival", SETTINGS.festivalTitle ? `Festival section (${SETTINGS.festivalTitle})` : "Festival section"],
          ...CATS.map(c => [`shop.html?cat=${c.slug}`, `Category: ${c.name}`]),
          ["index.html", "Home page"], ["about.html", "About us page"], ["contact.html", "Contact page"]];
}
// where a slide's button goes, in words: "Category: Silk Sarees" instead of "shop.html?cat=silk-sarees"
const PAGE_NAMES = { "index.html": "Home page", "shop.html": "All products", "about.html": "About us page", "contact.html": "Contact page",
                     "checkout.html": "Checkout page", "product.html": "A product page" };
function linkName(link, links) {
  const known = links.find(([v]) => v && v === link);
  if (known) return known[1];
  if (/^https?:\/\//i.test(link)) { try { return "Another website: " + new URL(link).hostname.replace(/^www\./, ""); } catch (e) { return link; } }
  const [page, query = ""] = link.split("?"), qs = new URLSearchParams(query);
  if (page === "shop.html") {
    const cat = CATS.find(c => c.slug === qs.get("cat"));
    if (cat) return `Category: ${cat.name}`;
    if (qs.get("q")) return `Products matching "${qs.get("q")}"`;
    if (qs.get("show") === "festival") return "Festival section";
  }
  return PAGE_NAMES[page] || link;
}
// title, second line, button words and where the button goes
function wordsFields(s, links, titleNote) {
  const custom = s.link && !links.some(([v]) => v === s.link);
  return `
    <label class="field"><span>Title${titleNote}</span><input id="s_title" value="${esc(s.title)}" maxlength="70" placeholder="e.g. Diwali collection is here"></label>
    <label class="field"><span>Second line</span><input id="s_subtitle" value="${esc(s.subtitle)}" maxlength="140" placeholder="e.g. Order by 25 October for delivery before Diwali"></label>
    <div class="row">
      <label class="field"><span>Button words</span><input id="s_btn" value="${esc(s.buttonText)}" maxlength="30" placeholder="e.g. Shop festive sarees"></label>
      <label class="field"><span>Button goes to</span><select id="s_linksel">${links.map(([v, t]) => `<option value="${esc(v)}" ${v === s.link && !custom ? "selected" : ""}>${esc(t)}</option>`).join("")}
        <option value="custom" ${custom ? "selected" : ""}>Another page or link…</option></select><small>Tapping a picture also goes here.</small></label>
    </div>
    <label class="field" id="customWrap" ${custom ? "" : "hidden"}><span>Page or link</span><input id="s_link" value="${esc(custom ? s.link : "")}" maxlength="300" placeholder="product.html?id=3 or https://…"></label>`;
}
function bindWords() { $("#s_linksel").onchange = () => { $("#customWrap").hidden = $("#s_linksel").value !== "custom"; }; }
function readWords() {
  const sel = $("#s_linksel").value;
  return { title: $("#s_title").value, subtitle: $("#s_subtitle").value, buttonText: $("#s_btn").value,
           link: sel === "custom" ? $("#s_link").value.trim() : sel };
}

// the pictures of one slideshow: add several at once, move ◀ ▶, delete
function pictureManager(el, show, max, after) {
  el.innerHTML = `<div class="slide-pics">${show.images.map((im, i) => `
      <div class="spic"><div class="img" style="background-image:url('${esc(imgUrl(im.path))}')"><b>${i + 1}</b></div>
        <div class="acts"><button type="button" data-mv="${i}" data-d="-1" title="Move left" ${i ? "" : "disabled"}>◀</button>
          <button type="button" data-rm="${im.id}" title="Delete picture">${I.trash}</button>
          <button type="button" data-mv="${i}" data-d="1" title="Move right" ${i < show.images.length - 1 ? "" : "disabled"}>▶</button></div></div>`).join("")}
      ${show.images.length < max ? `<label class="upload wide">${I.camera}<br>Add pictures<input type="file" accept="image/*" multiple></label>` : ""}</div>
    <p class="small muted" style="margin-top:8px">${picCount(show.images.length)} of up to ${max}. Use wide pictures: best 1600 × 640 pixels, at least 1000 × 400. JPG, PNG or WebP, under 12 MB. Keep the left side plain if the slideshow has words.</p>`;
  const reload = d => after(show.kind === "default" ? d.default : d.slides.find(x => x.id === show.id));
  el.querySelectorAll("[data-rm]").forEach(b => b.onclick = async () => {
    if (!confirm("Delete this picture?")) return;
    const d = await act(b, () => api("DELETE", `/slides/${show.id}/images/${b.dataset.rm}`), "Picture deleted");
    if (d) reload(d);
  });
  el.querySelectorAll("[data-mv]").forEach(b => b.onclick = async () => {
    const ids = swapped(show.images.map(x => x.id), +b.dataset.mv, +b.dataset.d);
    const d = await act(b, () => api("POST", `/slides/${show.id}/images/order`, { ids }));
    if (d) reload(d);
  });
  const file = el.querySelector("input[type=file]");
  if (file) file.onchange = async () => {
    const up = file.parentElement;
    const res = await uploadPhotos([...file.files], `/slides/${show.id}/images`, max - show.images.length, t => up.textContent = t);
    if (!up.isConnected) return;   // the owner has gone to another page
    if (res.last) reload(res.last); else after(show);
    photoResult(el, res);
  };
}
const thumbStrip = show => `<div class="strip">${show.images.slice(0, 4).map(im => `<span style="background-image:url('${esc(imgUrl(im.path))}')"></span>`).join("")}
  ${show.images.length > 4 ? `<em>+${show.images.length - 4}</em>` : ""}${show.images.length ? "" : `<em class="none">No pictures yet</em>`}</div>`;

async function viewSlides() {
  document.title = "Slideshows | Shop admin";
  const d = await api("GET", "/slides");
  const links = await slideLinks();
  const seasonOn = d.slides.some(s => s.status === "Showing" && s.images.length);
  const def = d.default;
  shell("slides", `
    <div class="top"><h1>Home page slideshows</h1><a class="btn" href="#/slides/new">+ Add seasonal slideshow</a></div>
    <p class="muted small" style="margin-bottom:16px">Wide pictures that play at the top of the home page, one after another.
      A <b>seasonal slideshow</b> (for example Diwali) plays only between its dates, so you can set it up in advance.
      When none is on, the <b>default slideshow</b> plays. With no pictures anywhere, the home page keeps its standing-models cover.</p>
    <h2>Seasonal slideshows</h2>
    <div class="stack" style="margin-bottom:28px">
      ${d.slides.length ? d.slides.map((s, i) => `
        <div class="card slide-row">
          <a href="#/slides/${s.id}">${thumbStrip(s)}</a>
          <div><a href="#/slides/${s.id}"><b>${esc(s.title)}</b></a> ${slidePill(s)}
            <div class="small muted">${esc(dateRange(s))} · ${picCount(s.images.length)}</div>
            ${s.buttonText ? `<div class="small muted">Button: ${esc(s.buttonText)} → <span title="${esc(s.link)}">${esc(linkName(s.link, links))}</span></div>` : ""}</div>
          <div class="btns" style="flex-wrap:nowrap"><button class="btn ghost sm" data-smv="${i}" data-d="-1" ${i ? "" : "disabled"} aria-label="Move up">▲</button>
            <button class="btn ghost sm" data-smv="${i}" data-d="1" ${i < d.slides.length - 1 ? "" : "disabled"} aria-label="Move down">▼</button>
            <a class="btn ghost sm" href="#/slides/${s.id}">Edit</a></div>
        </div>`).join("") : `<div class="card"><p class="empty">No seasonal slideshows yet. Add one for the next festival.</p></div>`}
    </div>
    ${def ? `
    <div class="card" id="defCard">
      <div class="top" style="margin-bottom:6px"><h2 style="margin:0">Default slideshow</h2>
        ${seasonOn ? `<span class="pill hidden-pill">Waiting: a seasonal slideshow is on</span>` : def.images.length ? `<span class="pill st-Delivered">Playing now</span>` : `<span class="pill hidden-pill">No pictures: the standing-models cover shows</span>`}</div>
      <p class="small muted" style="margin-bottom:14px">Plays whenever no seasonal slideshow is on. Add pictures of your latest collection here. Delete them all to bring back the standing-models cover.</p>
      <div id="defPics"></div>
      <details class="words" ${def.title ? "open" : ""}><summary>Words on the pictures (optional)</summary>
        <form id="defForm" style="margin-top:12px">${wordsFields(def, links, " <span class=\"muted small\">(leave empty for pictures only)</span>")}
          <p class="err" id="derr"></p><button class="btn" id="dbtn">Save words</button></form></details>
    </div>` : ""}`);
  document.querySelectorAll("[data-smv]").forEach(b => b.onclick = async () => {
    const ids = swapped(d.slides.map(s => s.id), +b.dataset.smv, +b.dataset.d);
    if (await act(b, () => api("POST", "/slides/order", { ids }))) redraw(viewSlides);
  });
  if (!def) return;
  const pics = show => pictureManager($("#defPics"), show, d.maxImages, pics);
  pics(def);
  bindWords();
  guard($("#defForm"));
  $("#defForm").onsubmit = async e => {
    e.preventDefault(); $("#derr").textContent = "";
    try { $("#dbtn").disabled = true; await api("PUT", `/slides/${def.id}`, readWords()); markSaved($("#defForm")); toast("Saved ✓"); }
    catch (x) { $("#derr").textContent = x.message; }
    finally { const b = $("#dbtn"); if (b) b.disabled = false; }
  };
}

async function viewSlide(id) {
  const d = await api("GET", "/slides");
  const s = id ? d.slides.find(x => x.id === id) : { title: "", subtitle: "", buttonText: "", link: "", images: [], startDate: "", endDate: "", active: true };
  if (!s) { toast("Slideshow not found", true); location.hash = "#/slides"; return; }
  const links = await slideLinks();
  document.title = (id ? s.title : "New slideshow") + " | Shop admin";
  shell("slides", `
    <a class="back" href="#/slides">← All slideshows</a>
    <div class="top"><h1>${id ? esc(s.title) : "Add a seasonal slideshow"} ${id ? slidePill(s) : ""}</h1></div>
    <form id="slideForm" class="grid2" novalidate>
      <div class="stack">
        <div class="card">
          <h2>Words</h2>
          <p class="small muted" style="margin-bottom:12px">Shown on every picture of this slideshow.</p>
          ${wordsFields(s, links, " *")}
        </div>
        <div class="card">
          <h2>Pictures</h2>
          ${id ? `<div id="pics"></div>` : `<p class="muted small">Save the slideshow first, then add its pictures (up to ${d.maxImages}).</p>`}
        </div>
      </div>
      <div class="stack">
        <div class="card">
          <h2>When to show it</h2>
          <div class="row">
            <label class="field"><span>Start date</span><input type="date" id="s_start" value="${esc(s.startDate)}"><small>Empty = from now</small></label>
            <label class="field"><span>End date</span><input type="date" id="s_end" value="${esc(s.endDate)}"><small>Empty = no end</small></label>
          </div>
          <label class="check"><input type="checkbox" id="s_active" ${s.active ? "checked" : ""}> Switched on</label>
          <p class="box">Example: Diwali from 1 October to the day after Diwali. Set it up any time; it starts and stops by itself, and the default slideshow comes back after.</p>
        </div>
        <div class="card">
          <p class="err" id="serr"></p>
          <div class="btns"><button class="btn" id="sbtn" type="submit">${id ? "Save changes" : "Save slideshow"}</button>
            ${id ? `<button class="btn danger" type="button" id="sdel">Delete</button>` : ""}<a class="btn ghost" href="../" target="_blank" rel="noopener">View website ↗</a></div>
        </div>
      </div>
    </form>`);
  bindWords();
  if (id) { const pics = show => pictureManager($("#pics"), show, d.maxImages, pics); pics(s); }
  guard($("#slideForm"));
  $("#slideForm").onsubmit = async e => {
    e.preventDefault(); $("#serr").textContent = "";
    const data = { ...readWords(), startDate: $("#s_start").value, endDate: $("#s_end").value, active: $("#s_active").checked };
    try {
      $("#sbtn").disabled = true;
      const r = await api(id ? "PUT" : "POST", id ? `/slides/${id}` : "/slides", data);
      toast(id ? "Saved ✓" : "Slideshow added ✓ Now add its pictures.");
      GUARDS = [];
      if (!id) location.hash = `#/slides/${r.id}`; else viewSlide(id);
    } catch (x) { $("#serr").textContent = x.message; }
    finally { const b = $("#sbtn"); if (b) b.disabled = false; }
  };
  const del = $("#sdel");
  if (del) del.onclick = async () => {
    if (!confirm(`Delete the slideshow "${s.title}" and its pictures?`)) return;
    if (await act(del, () => api("DELETE", `/slides/${id}`), "Slideshow deleted")) { GUARDS = []; location.hash = "#/slides"; }
  };
}

// ---------------------------------------------------------------- delivery charges
// The charge depends on the distance (the customer's PIN code zone) and the order's weight.
const ZONE_NOTE = {
  city: pin => `PIN codes starting ${pin.slice(0, 3)}`,
  state: (pin, st) => st ? `Rest of ${st}` : "The rest of your state",
  region: pin => `Other states with PIN codes starting ${pin[0]}`,
  india: () => "Everywhere else in India",
};
async function viewDelivery() {
  document.title = "Delivery | Shop admin";
  const d = await api("GET", "/delivery");
  const cfg = d.shipping;
  shell("delivery", `
    <div class="top"><h1>Delivery charges</h1></div>
    <form class="card" id="modeForm" novalidate style="margin-bottom:20px">
      <h2>How is delivery charged?</h2>
      <label class="check"><input type="radio" name="dmode" id="m_flat" value="flat" ${d.mode === "flat" ? "checked" : ""}> <span><b>One fixed charge</b> for every order</span></label>
      <label class="check"><input type="radio" name="dmode" id="m_zones" value="zones" ${d.mode === "zones" ? "checked" : ""}> <span><b>By PIN code and weight</b>: near orders pay less, far and heavy ones more</span></label>
      <div class="row" style="max-width:560px;margin-top:6px">
        <label class="field" id="feeWrap"><span>Delivery charge (₹)</span><input id="d_fee" type="number" min="0" value="${esc(d.shippingFee)}"><small>0 = delivery is always free</small></label>
        <label class="field"><span>Free delivery above (₹)</span><input id="d_free" type="number" min="0" value="${esc(d.freeShippingAbove)}"><small>0 = no free delivery for big orders</small></label>
      </div>
      <p class="err" id="merr"></p>
      <button class="btn" id="mbtn">Save delivery charges</button>
    </form>
    <div id="zonesBox">
    <p class="muted small" style="margin-bottom:16px">Delivery charge = <b>order weight (kg) × the price for 1 kg</b> in the customer's zone.
      The zone comes from the customer's PIN code. The exact weight is used: 1.5 kg at ₹80 = ₹120.
      Light orders pay at least the minimum delivery charge.
      Customers see the charge at checkout as soon as they type their PIN code.</p>
    <div class="grid2">
      <form class="stack" id="delForm" novalidate>
        <div class="card">
          <h2>Your shop</h2>
          <div class="row">
            <label class="field"><span>Shop PIN code *</span><input id="d_pin" inputmode="numeric" maxlength="6" value="${esc(cfg.shopPincode)}"><small>Distances are measured from here.</small></label>
            <label class="field"><span>Minimum delivery charge (₹)</span><input id="d_min" type="number" min="0" value="${esc(cfg.minCharge)}"><small>Light orders pay at least this. 0 = no minimum.</small></label>
          </div>
        </div>
        <div class="card table-wrap">
          <h2>Price for 1 kg, by distance</h2>
          <table class="zones"><thead><tr><th>Zone</th><th class="right">Price for 1 kg (₹)</th><th>Delivery time</th><th>Deliver?</th></tr></thead>
          <tbody>${cfg.zones.map(z => `
            <tr data-zone="${z.key}"><td><b>${esc(z.name)}</b><div class="small muted zone-note"></div></td>
              <td class="right"><input type="number" min="0" data-k="perKg" value="${esc(z.perKg)}"></td>
              <td><input data-k="days" value="${esc(z.days)}" maxlength="30" placeholder="2–4 days"></td>
              <td><label class="check" style="margin:0"><input type="checkbox" data-k="on" ${z.on ? "checked" : ""}> Yes</label></td></tr>`).join("")}</tbody></table>
        </div>
      </form>
      <div class="stack">
        <div class="card">
          <h2>Try it: delivery charge calculator</h2>
          <p class="small muted" style="margin-bottom:12px">Type a customer's PIN code and the order weight. Uses the prices on this page, even before you save.</p>
          <div class="row3">
            <label class="field"><span>Customer PIN code</span><input id="c_pin" inputmode="numeric" maxlength="6" placeholder="600017" value="600017"></label>
            <label class="field"><span>Order weight (kg)</span><input id="c_w" type="number" min="0" step="any" inputmode="decimal" value="2"></label>
            <label class="field"><span>Items value (₹)</span><input id="c_v" type="number" min="0" value="2000"></label>
          </div>
          <div class="quote" id="cOut" aria-live="polite"></div>
        </div>
        <div class="card table-wrap">
          <h2>What customers pay</h2>
          <p class="small muted" style="margin-bottom:8px">Before any free delivery.</p>
          <div id="grid"></div>
        </div>
      </div>
    </div>
    </div>`);

  const read = () => ({
    shopPincode: $("#d_pin").value.trim(), minCharge: $("#d_min").value || 0,
    zones: [...document.querySelectorAll("tr[data-zone]")].map(tr => ({ key: tr.dataset.zone,
      perKg: tr.querySelector("[data-k=perKg]").value, days: tr.querySelector("[data-k=days]").value,
      on: tr.querySelector("[data-k=on]").checked })),
  });
  let shopState = "";
  function notes() {
    const pin = $("#d_pin").value.trim(), ok = /^[1-9]\d{5}$/.test(pin);
    document.querySelectorAll("tr[data-zone]").forEach(tr => tr.querySelector(".zone-note").textContent = ok ? ZONE_NOTE[tr.dataset.zone](pin, shopState) : "");
  }
  function grid() {
    const c = read();
    $("#grid").innerHTML = `<table><thead><tr><th>Order weight</th>${c.zones.map(z => `<th class="right">${esc(cfg.zones.find(x => x.key === z.key).name)}</th>`).join("")}</tr></thead><tbody>
      ${[0.5, 1, 1.5, 2, 3, 5, 10].map(w => `<tr><td>${w} kg</td>${c.zones.map(z => `<td class="right">${z.on ? rupee(Math.max(Math.round(w * (+z.perKg || 0)), +c.minCharge || 0)) : '<span class="muted">No delivery</span>'}</td>`).join("")}</tr>`).join("")}
      </tbody></table>`;
  }
  let t = null, seq = 0;
  async function calc() {
    if (!$("#cOut")) return;   // the owner has already gone to another page
    const out = $("#cOut"), pin = $("#c_pin").value.trim(), w = +$("#c_w").value || 0, v = +$("#c_v").value || 0;
    if (!/^\d{6}$/.test(pin)) { out.innerHTML = `<p class="muted">Type the customer's 6-digit PIN code.</p>`; return; }
    if (!/^[1-9]\d{5}$/.test($("#d_pin").value.trim())) { out.innerHTML = `<p class="muted">Type your shop's PIN code first.</p>`; return; }
    const mine = ++seq;  // only the newest answer is shown, even if an older one arrives late
    try {
      const q = await api("POST", "/delivery/quote", { shipping: read(), pin, weightKg: w, subtotal: v, freeShippingAbove: $("#d_free").value || 0 });
      if (mine !== seq) return;
      if (q.state && pin === $("#d_pin").value.trim()) { shopState = q.state; notes(); }
      out.innerHTML = q.ok ? `
        <div><span>PIN code ${esc(pin)}</span><b>${esc(q.zone)}${q.state ? ` <span class="muted">(${esc(q.state)})</span>` : ""}</b></div>
        <div><span>Weight</span><b>${q.kg} kg</b></div>
        <div><span>Charge</span><b>${q.kg} kg × ${rupee(q.perKg)} = ${rupee(q.byWeight)}</b></div>
        ${q.minApplied ? `<div><span>Minimum charge</span><b>${rupee(q.minCharge)} (the weight charge is lower)</b></div>` : ""}
        ${q.free ? `<div><span>Free delivery</span><b class="ok">Yes: the items cost ${rupee(v)}, above ${rupee(+$("#d_free").value)}</b></div>` : ""}
        <div class="big"><span>Customer pays</span><b>${q.charge ? rupee(q.charge) : "Free"}</b></div>
        ${q.days ? `<div><span>Delivery time</span><b>${esc(q.days)}</b></div>` : ""}` : `<p class="err">${esc(q.error)}</p>`;
    } catch (x) { if (mine === seq) out.innerHTML = `<p class="err">${esc(x.message)}</p>`; }
  }
  const changed = () => { notes(); grid(); clearTimeout(t); t = setTimeout(calc, 200); };
  const showMode = () => { const z = $("#m_zones").checked; $("#zonesBox").hidden = !z; $("#feeWrap").hidden = z; };
  document.querySelectorAll("#modeForm [name=dmode]").forEach(el => el.addEventListener("change", showMode));
  showMode();
  document.querySelectorAll("#delForm input, #d_free, #c_pin, #c_w, #c_v").forEach(el => { el.addEventListener("input", changed); el.addEventListener("change", changed); });
  // the shop's own state name, for the zone notes
  if (cfg.shopPincode) api("POST", "/delivery/quote", { shipping: cfg, pin: cfg.shopPincode, weightKg: 0 }).then(q => { shopState = q.state || ""; notes(); }).catch(() => {});
  notes(); grid(); calc();
  guard($("#modeForm"));
  guard($("#delForm"));
  $("#delForm").onsubmit = e => { e.preventDefault(); $("#modeForm").requestSubmit(); };
  $("#modeForm").onsubmit = async e => {
    e.preventDefault(); $("#merr").textContent = "";
    const zones = $("#m_zones").checked;
    try {
      $("#mbtn").disabled = true;
      await api("PUT", "/delivery", { mode: zones ? "zones" : "flat", shippingFee: $("#d_fee").value || 0, freeShippingAbove: $("#d_free").value || 0, ...(zones ? { shipping: read() } : {}) });
      markSaved($("#modeForm"));
      if (zones) markSaved($("#delForm"));
      SETTINGS = await api("GET", "/settings");
      toast("Delivery charges saved ✓");
    } catch (x) { $("#merr").textContent = x.message; }
    finally { const b = $("#mbtn"); if (b) b.disabled = false; }
  };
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
        <label class="field"><span>Shop hours (one line each)</span><textarea id="s_hours">${esc((s.hours || []).join("\n"))}</textarea></label>
        ${f("mapQuery", "Google Maps location", "", 'Shop name and area as you\'d type it in Google Maps.')}
        <h2 style="margin-top:10px">Orders and payment</h2>
        ${f("upiId", "UPI ID", 'placeholder="shopname@okaxis"', "Put in the message you send customers when you confirm an order. Customers don't pay on the website.")}
        <div class="row">${f("minOrderValue", "Minimum order value (₹)", 'type="number" min="0"', "Items must cost at least this. Shown in the cart. 0 = no minimum.")}${f("customDays", "Extra days for stitching", 'type="number" min="0"', "Added to the days to get ready when a piece is stitched to measure.")}</div>
        <div class="row">${f("lowStockAt", "Low stock warning at", 'type="number" min="0"', "Warn when a size or colour has this many pieces or fewer.")}<div></div></div>
        <p class="small muted" style="margin:-4px 0 8px">Delivery charges and free delivery are on the <a href="#/delivery"><u>Delivery</u></a> page.</p>
        <p class="small" style="margin:-4px 0 14px">Bills by email: ${s.mailReady ? '<b class="ok">ready ✓</b>' : '<b>not set up yet</b> <span class="muted">(the email account is added on the shop server, see DEPLOY.md)</span>'}</p>
        <h2 style="margin-top:10px">Festival section ${I.festival}</h2>
        <div class="row">${f("festivalTitle", "Title on the home page", 'placeholder="e.g. Diwali Special"', "Leave empty to hide the section.")}${f("festivalNote", "Short line under the title", 'placeholder="e.g. Silks and festive wear for the season"')}</div>
        <p class="small muted" style="margin:-6px 0 14px">Pick the products for it on each product's page: "Show in the festival section".</p>
        <div class="row">${f("instagram", "Instagram link", 'placeholder="https://instagram.com/…"')}${f("facebook", "Facebook link", 'placeholder="https://facebook.com/…"')}</div>
        <p class="err" id="serr"></p>
        <button class="btn" id="sbtn">Save settings</button>
      </form>
      ${can("password") ? PASSWORD_FORM : ""}
    </div>
    <div class="card" style="margin-top:20px">
      <h2>${I.camera}Instagram &amp; YouTube in the footer</h2>
      <p class="small muted" style="margin:-6px 0 12px">Their pictures show at the bottom of every page of the website. A visitor clicks one and it opens on Instagram.
        In Instagram open the post or reel → ⋯ (or ✈) → <b>Copy link</b>. In YouTube open the video → <b>Share → Copy link</b>. Paste it here.</p>
      <form id="igf" class="filters" style="margin-bottom:12px"><input id="igurl" placeholder="Instagram or YouTube link" style="max-width:480px" autocomplete="off">
        <button class="btn" id="igadd">+ Add post</button></form>
      <p class="err" id="igerr"></p>
      <div id="igposts" class="photos"><p class="muted small">Loading…</p></div>
    </div>`);
  instaPosts();
  $("#igf").onsubmit = async e => {
    e.preventDefault(); $("#igerr").textContent = "";
    const url = $("#igurl").value.trim();
    if (!url) { $("#igerr").textContent = "Please paste the link of an Instagram post or reel, or a YouTube video."; return; }
    const b = $("#igadd"); b.disabled = true; b.textContent = "Getting the picture…";
    try {
      const r = await api("POST", "/instagram", { url });
      $("#igurl").value = "";
      instaPosts(r);
      if (r.note) $("#igerr").textContent = r.note; else toast("Post added ✓ It shows on the website now.");
    } catch (x) { $("#igerr").textContent = x.message; }
    finally { b.disabled = false; b.textContent = "+ Add post"; }
  };
  guard($("#sf"));
  if (can("password")) bindPasswordForm();
  $("#sf").onsubmit = async e => {
    e.preventDefault(); $("#serr").textContent = "";
    const data = {};
    ["shopName", "tagline", "whatsapp", "phone", "email", "mapQuery", "upiId", "minOrderValue", "customDays",
     "lowStockAt", "festivalTitle", "festivalNote", "instagram", "facebook", "address", "hours"].forEach(k => data[k] = $("#s_" + k).value);
    try { $("#sbtn").disabled = true; SETTINGS = await api("PUT", "/settings", data); toast("Settings saved ✓"); redraw(viewSettings, $("#sf")); }
    catch (x) { $("#serr").textContent = x.message; }
    finally { const b = $("#sbtn"); if (b) b.disabled = false; }
  };
}

// the Instagram posts card on the Settings page
async function instaPosts(d) {
  const el = $("#igposts");
  if (!el) return;
  try { d = d || await api("GET", "/instagram"); } catch (e) { el.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
  el.innerHTML = d.posts.length ? d.posts.map((p, i) => `
    <div class="ph ig"><a class="img" href="${esc(p.url)}" target="_blank" rel="noopener" title="Open on Instagram"
        style="${p.img ? `background-image:url('${esc(imgUrl(p.img))}')` : ""}">${p.kind === "reel" ? "<b>▶ Reel</b>" : p.kind === "youtube" ? '<b style="background:#e62117">▶ YouTube</b>' : ""}${p.img ? "" : `<span class="noimg">No picture yet</span>`}</a>
      <label class="btn ghost sm igpic" title="Use your own picture, e.g. a screenshot of the post">${p.img ? `${I.image}Change` : `${I.image}Add picture`}<input type="file" accept="image/*" data-igpic="${p.id}" hidden></label>
      <div class="acts"><button type="button" data-igmv="${i}" data-d="-1" title="Move left" ${i ? "" : "disabled"}>◀</button>
        <button type="button" data-igrm="${p.id}" title="Delete">${I.trash}</button>
        <button type="button" data-igmv="${i}" data-d="1" title="Move right" ${i < d.posts.length - 1 ? "" : "disabled"}>▶</button></div></div>`).join("")
    : `<p class="muted small">No posts yet. Paste a link above.</p>`;
  el.querySelectorAll("[data-igrm]").forEach(b => b.onclick = async () => {
    if (!confirm("Remove this from the website footer? (It stays on Instagram / YouTube.)")) return;
    const r = await act(b, () => api("DELETE", `/instagram/${b.dataset.igrm}`), "Removed");
    if (r) instaPosts(r);
  });
  el.querySelectorAll("[data-igmv]").forEach(b => b.onclick = async () => {
    const ids = d.posts.map(x => x.id), i = +b.dataset.igmv, j = i + +b.dataset.d;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    const r = await act(b, () => api("POST", "/instagram/order", { ids }));
    if (r) instaPosts(r);
  });
  el.querySelectorAll("[data-igpic]").forEach(inp => inp.onchange = async () => {
    const f = inp.files[0];
    if (!f) return;
    if (f.size > PHOTO_MAX_BYTES) return toast("This picture file is too big. It must be under 12 MB.", true);
    const fd = new FormData(); fd.append("photo", f);
    const r = await act(null, () => api("POST", `/instagram/${inp.dataset.igpic}/image`, fd, true), "Picture saved ✓");
    if (r) { $("#igerr").textContent = ""; instaPosts(r); }
  });
}

const PASSWORD_FORM = `
      <form class="card" id="pwf">
        <h2>Change my password</h2>
        <label class="field"><span>Current password</span>${pwBox(`id="pw0" autocomplete="current-password"`)}</label>
        <label class="field"><span>New password</span>${pwBox(`id="pw1" autocomplete="new-password"`)}<small>At least 8 characters.</small></label>
        <label class="field"><span>New password again</span>${pwBox(`id="pw2" autocomplete="new-password"`)}</label>
        <p class="err" id="pwerr"></p>
        <button class="btn" id="pwbtn">Change password</button>
      </form>`;

function bindPasswordForm() {
  guard($("#pwf"), ["pw0"]);   // browsers fill in the current password by themselves
  $("#pwf").onsubmit = async e => {
    e.preventDefault(); $("#pwerr").textContent = "";
    if ($("#pw1").value !== $("#pw2").value) { $("#pwerr").textContent = "The new passwords don't match."; return; }
    try { $("#pwbtn").disabled = true; await api("POST", "/password", { current: $("#pw0").value, new: $("#pw1").value }); toast("Password changed ✓"); $("#pwf").reset(); markSaved($("#pwf")); }
    catch (x) { $("#pwerr").textContent = x.message; }
    finally { $("#pwbtn").disabled = false; }
  };
}

function viewPassword() {
  document.title = "My password | Shop admin";
  shell("", `<div class="top"><h1>My password</h1></div>
    <p class="muted" style="margin:-8px 0 16px">Logged in as <b>${esc(ME)}</b>${ROLE === "owner" ? " (full access)" : ""}.</p>
    <div class="grid2">${PASSWORD_FORM}<div></div></div>`);
  bindPasswordForm();
}

// ---------------------------------------------------------------- users (owner only)
const pageList = u => u.role === "owner" ? "<b>Full access</b> · every page + users" : u.pages.map(k => (ADMIN_PAGE_NAMES[k] || esc(k))).join(" · ");

async function viewUsers() {
  document.title = "Users | Shop admin";
  const d = await api("GET", "/users");
  shell("users", `
    <div class="top"><h1>Users <span class="muted small">(${d.users.length})</span></h1><a class="btn" href="#/users/new">+ Add user</a></div>
    <p class="muted" style="margin:-8px 0 16px">Give your staff their own login, and choose which pages each one can open.</p>
    <div class="card table-wrap" style="padding:6px 14px"><table>
      <thead><tr><th>Username</th><th>Can open</th><th class="hide-m">Added</th><th class="right"></th></tr></thead>
      <tbody>${d.users.map(u => `
        <tr class="click" data-href="#/users/${u.id}"><td><b>${esc(u.username)}</b>${u.me ? ' <span class="muted small">(you)</span>' : ""}</td>
          <td class="small">${pageList(u)}</td><td class="small muted hide-m">${day(u.createdAt)}</td>
          <td class="right"><a class="btn ghost sm" href="#/users/${u.id}">${I.edit}Edit</a></td></tr>`).join("")}
      </tbody></table></div>`);
  bindRowLinks();
}

async function viewUser(id) {
  document.title = (id ? "Edit user" : "New user") + " | Shop admin";
  const d = await api("GET", "/users");
  const u = id ? d.users.find(x => x.id === id) : { username: "", role: "staff", pages: [] };
  if (!u) { location.hash = "#/users"; return; }
  let role = u.role;
  shell("users", `
    <a class="back" href="#/users">← All users</a>
    <div class="top"><h1>${id ? esc(u.username) : "New user"}</h1></div>
    <form class="card" id="uf" style="max-width:640px">
      ${id ? "" : `<label class="field"><span>Username *</span><input id="u_name" maxlength="30" autocomplete="off" autocapitalize="none" placeholder="e.g. ravi"><small>Letters, numbers, dot or dash. No spaces. They type this to log in.</small></label>`}
      <label class="field"><span>${id ? "New password" : "Password *"}</span><input id="u_pw" type="text" autocomplete="new-password" maxlength="100">
        <small>${id ? "Leave empty to keep the current password. " : ""}At least 8 characters. Give it to the user. Only you can change it later.</small></label>
      <h2 style="margin-top:6px">What can ${id ? esc(u.username) : "this user"} open?</h2>
      <label class="check"><input type="checkbox" id="u_owner" ${role === "owner" ? "checked" : ""} ${u.me ? "disabled" : ""}> <span><b>Full access</b>: every page, and can add or change users${u.me ? ' <span class="muted small">(you can\'t remove this from yourself)</span>' : ""}</span></label>
      <div id="u_pages" class="user-pages">${d.pages.map(k => `
        <label class="check"><input type="checkbox" value="${k}" ${role === "owner" || u.pages.includes(k) ? "checked" : ""}> ${(ADMIN_PAGE_NAMES[k] || esc(k))}</label>`).join("")}
      </div>
      <p class="small muted">The Stock page also shows the product list (read only). Every user can see the shop name and category names.</p>
      <p class="err" id="uerr"></p>
      <div class="btns" style="display:flex;gap:10px"><button class="btn" id="ubtn">${id ? "Save" : "Add user"}</button>
        ${id && !u.me ? `<button type="button" class="btn ghost" id="udel" style="margin-left:auto;color:var(--bad)">${I.trash}Delete user</button>` : ""}</div>
    </form>`);
  const boxes = () => [...document.querySelectorAll("#u_pages input")];
  const showPages = () => {
    role = $("#u_owner").checked ? "owner" : "staff";
    boxes().forEach(b => { b.disabled = role === "owner"; if (role === "owner") b.checked = true; });
    $("#u_pages").classList.toggle("off", role === "owner");
  };
  $("#u_owner").onchange = () => { if (!$("#u_owner").checked) boxes().forEach(b => b.checked = u.role === "staff" && u.pages.includes(b.value)); showPages(); };
  showPages();
  guard($("#uf"));
  $("#uf").onsubmit = async e => {
    e.preventDefault(); $("#uerr").textContent = "";
    const data = { role, pages: role === "owner" ? [] : boxes().filter(b => b.checked).map(b => b.value), password: $("#u_pw").value };
    if (!id) data.username = $("#u_name").value.trim();
    if (role === "staff" && !data.pages.length) { $("#uerr").textContent = "Please tick at least one page."; return; }
    try {
      $("#ubtn").disabled = true;
      await api(id ? "PUT" : "POST", id ? `/users/${id}` : "/users", data);
      markSaved($("#uf"));
      toast(id ? "Saved ✓" : `User added ✓ They can log in as "${data.username.toLowerCase()}".`);
      location.hash = "#/users";
    } catch (x) { $("#uerr").textContent = x.message; }
    finally { const b = $("#ubtn"); if (b) b.disabled = false; }
  };
  const del = $("#udel");
  if (del) del.onclick = async () => {
    if (!confirm(`Delete the user "${u.username}"? They won't be able to log in any more.`)) return;
    if (await act(del, () => api("DELETE", `/users/${id}`), "User deleted")) { markSaved($("#uf")); location.hash = "#/users"; }
  };
}

// ---------------------------------------------------------------- customers and offers
const CUST_TABS = [["", "All", "all"], ["todo", "Offer not sent", "todo"], ["sent", "Offer sent", "sent"], ["buyers", "Ordered on website", "buyers"],
                   ["old", "Imported / added", "old"], ["stop", "No offers", "stop"]];
const SOURCE_TEXT = { website: "Website order", import: "Imported", added: "Added by hand" };
const firstName = n => String(n || "").trim().split(/\s+/)[0] || "";
// the offer text for one customer: {name} {shop} {link} are filled in
const offerText = (msg, c) => msg.replace(/\{name\}/g, firstName(c.name) || "there").replace(/\{shop\}/g, SETTINGS.shopName || "our shop")
  .replace(/\{link\}/g, location.origin + "/");
const offerCell = (c, since) => c.noOffers ? `<span class="pill" style="background:#eee;color:#666">No offers</span>` :
  `${since && c.offerSentAt >= since ? `<span class="small" style="color:var(--ok)">✓ Sent ${day(c.offerSentAt)}</span><br>` : ""}
   <a class="btn wa sm" data-offer="${c.id}" target="_blank" rel="noopener" href="${waUrl(c.wa, offerText(CUST_OFFER.message, c))}">${I.chat}${since && c.offerSentAt >= since ? "Send again" : "Send offer"}</a>`;
let CUST_OFFER = { message: "", since: 0 };

// after the owner opens WhatsApp for a customer, remember that the offer went to them
function bindOfferButtons(after) {
  document.querySelectorAll("[data-offer]").forEach(a => a.addEventListener("click", () => {
    const id = +a.dataset.offer;
    api("POST", `/customers/${id}/offer-sent`).then(after).catch(e => toast(e.message, true));
  }));
}

async function viewCustomers(qs) {
  document.title = "Customers | Shop admin";
  const show = qs.get("show") || "", q = qs.get("q") || "", sort = qs.get("sort") || "";
  const query = `show=${encodeURIComponent(show)}&q=${encodeURIComponent(q)}&sort=${encodeURIComponent(sort)}`;
  const d = await api("GET", `/customers?${query}&page=${parseInt(qs.get("page"), 10) || 1}&per=${perPage()}`);
  CUST_OFFER = d.offer;
  const since = d.offer.since;
  const base = `#/customers?${query}`;
  const from = (d.page - 1) * d.per;
  const pg = { page: d.page, pages: d.pages, total: d.total, from: d.total ? from + 1 : 0, to: Math.min(d.total, from + d.per) };
  const link = (o) => { const p = new URLSearchParams({ show, q, sort, ...o }); return "#/customers?" + p.toString(); };
  shell("customers", `
    <div class="top"><h1>Customers <span class="muted small">(${d.counts.all})</span></h1>
      <span class="btns" style="display:flex;gap:8px;flex-wrap:wrap">
        <a class="btn ghost" href="#/customers/import">${I.upload}Import old customers</a>
        <a class="btn ghost" href="/api/admin/customers/export?${query}" download>${I.download}Download for Excel</a>
        <a class="btn ghost" href="#/customers/broadcast">${I.megaphone}Bulk send (broadcast)</a>
        <a class="btn" href="#/customers/new">+ Add customer</a></span></div>
    <form class="card" id="offf" style="margin-bottom:16px">
      <h2>${I.megaphone}Offer message</h2>
      <textarea id="offmsg" rows="6" maxlength="1000">${esc(d.offer.message)}</textarea>
      <p class="small muted" style="margin:6px 0 10px">Write your offer once. <b>{name}</b> becomes the customer's first name, <b>{shop}</b> the shop name and <b>{link}</b> the website link.
        Then click <b>${I.chat}Send offer</b> next to each customer: WhatsApp opens with the message ready, you tap Send.</p>
      ${since ? `<p class="small" style="margin-bottom:10px">This offer: <b>${d.counts.sent}</b> sent · <b>${d.counts.todo}</b> still to send
        <span class="muted">(started ${day(since)})</span></p>` : ""}
      <div class="btns" style="display:flex;gap:10px;flex-wrap:wrap">
        <button class="btn" id="offsave">Save message</button>
        ${since ? `<button type="button" class="btn ghost" id="offnew" title="Everyone shows as 'not sent' again">${I.festival}Start a new offer</button>` : ""}
      </div>
    </form>
    <div class="tabs">${CUST_TABS.map(([v, t, k]) => `<a class="tab ${v === show ? "on" : ""}" href="${link({ show: v })}">${t} <em>${d.counts[k]}</em></a>`).join("")}</div>
    <form class="filters" id="cf"><input type="search" id="cq" placeholder="Search name, phone, city or email" value="${esc(q)}">
      <select id="csort" style="max-width:200px"><option value="">Sort: name</option><option value="recent" ${sort === "recent" ? "selected" : ""}>Sort: newest first</option>
        <option value="spent" ${sort === "spent" ? "selected" : ""}>Sort: spent most</option></select>
      <button class="btn ghost">Search</button></form>
    <div class="card table-wrap" style="padding:6px 14px">
      ${d.customers.length ? `<table>
        <thead><tr><th>Customer</th><th class="hide-m">City</th><th class="right">Orders</th><th class="right hide-m">Spent</th><th class="hide-m">Last order</th><th class="right">Offer</th></tr></thead>
        <tbody>${d.customers.map(c => `
          <tr class="click" data-href="#/customers/${c.id}">
            <td><b>${esc(c.name || "(no name)")}</b><div class="small muted">${esc(c.phone)}${c.source !== "website" ? ` · ${SOURCE_TEXT[c.source] || ""}` : ""}</div></td>
            <td class="hide-m">${esc(c.city)}</td>
            <td class="right">${c.orders}</td>
            <td class="right hide-m">${c.spent ? rupee(c.spent) : "–"}</td>
            <td class="hide-m small">${c.lastOrder ? day(c.lastOrder) : '<span class="muted">–</span>'}</td>
            <td class="right" data-cell="${c.id}">${offerCell(c, since)}</td>
          </tr>`).join("")}</tbody></table>` : `<p class="empty">${d.counts.all ? "No customers here." : "No customers yet. They are added here when they order on the website, or import your old customers."}</p>`}
    </div>
    ${pager(pg, base, "customers")}
    <p class="small muted" style="margin-top:14px">Tip: send offers only to people who bought from you, 1–2 times a month. If someone replies STOP, open them and tick "Doesn't want offers".
      For hundreds of customers at once, download the list and use WhatsApp Business broadcast or an email tool.</p>`);
  bindPager(base);
  bindRowLinks();
  guard($("#offf"));
  const saveOffer = async (btn, newOffer) => {
    const message = $("#offmsg").value.trim();
    if (await act(btn, () => api("PUT", "/customers/offer", { message, newOffer }), newOffer ? "New offer started ✓ Everyone shows as not sent." : "Offer message saved ✓")) {
      markSaved($("#offf")); route();
    }
  };
  $("#offf").onsubmit = e => { e.preventDefault(); saveOffer($("#offsave"), false); };
  const nb = $("#offnew");
  if (nb) nb.onclick = () => { if (confirm("Start a new offer? Every customer will show as 'Offer not sent' again, so you can send them the new message.")) saveOffer(nb, true); };
  $("#cf").onsubmit = e => { e.preventDefault(); location.hash = link({ q: $("#cq").value.trim(), sort: $("#csort").value }); };
  $("#csort").onchange = () => { location.hash = link({ q: $("#cq").value.trim(), sort: $("#csort").value }); };
  // a changed offer message that is not saved yet must not be sent: ask to save first
  document.querySelectorAll("[data-offer]").forEach(a => a.addEventListener("click", e => {
    if ($("#offmsg").value.trim() !== CUST_OFFER.message.trim()) { e.preventDefault(); e.stopImmediatePropagation(); toast("Please click Save message first, then send.", true); }
  }));
  bindOfferButtons(() => { toast("Marked as sent ✓"); redraw(route); });
}

async function viewCustomer(id) {
  document.title = (id ? "Customer" : "New customer") + " | Shop admin";
  const [c, offer] = await Promise.all([
    id ? api("GET", `/customers/${id}`) : Promise.resolve({ name: "", phone: "", email: "", city: "", notes: "", noOffers: false, orderList: [], source: "added" }),
    api("GET", "/customers?per=1").then(d => d.offer)]);
  CUST_OFFER = offer;
  const fromWeb = c.source === "website" || (c.orderList || []).length;
  shell("customers", `
    <a class="back" href="#/customers">← All customers</a>
    <div class="top"><h1>${id ? esc(c.name || c.phone) : "New customer"}</h1>
      ${id ? `<span class="btns" style="display:flex;gap:8px;flex-wrap:wrap">
        ${c.noOffers ? "" : `<a class="btn wa" data-offer="${c.id}" target="_blank" rel="noopener" href="${waUrl(c.wa, offerText(offer.message, c))}">${I.chat}Send offer</a>`}
        <a class="btn ghost" target="_blank" rel="noopener" href="https://wa.me/${c.wa}">${I.chat}Chat</a>
        <a class="btn ghost" href="tel:+${c.wa}">${I.phone}Call</a></span>` : ""}</div>
    <div class="grid2">
      <form class="card" id="cuf">
        <label class="field"><span>Name</span><input id="cu_name" maxlength="80" value="${esc(c.name)}"></label>
        <label class="field"><span>Phone (WhatsApp) *</span><input id="cu_phone" maxlength="20" inputmode="tel" value="${esc(c.phone)}" ${id && fromWeb ? "readonly" : ""}>
          ${id && fromWeb ? `<small>This number has website orders, so it stays as it is.</small>` : `<small>10 digits, or with the country code for other countries.</small>`}</label>
        <label class="field"><span>Email</span><input id="cu_email" inputmode="email" maxlength="120" value="${esc(c.email)}"></label>
        <label class="field"><span>City</span><input id="cu_city" maxlength="60" value="${esc(c.city)}"></label>
        <label class="field"><span>Notes</span><textarea id="cu_notes" rows="3" maxlength="300">${esc(c.notes)}</textarea></label>
        <label class="check"><input type="checkbox" id="cu_stop" ${c.noOffers ? "checked" : ""}> <span><b>Doesn't want offers</b> (they replied STOP or asked you)</span></label>
        <p class="err" id="cuerr"></p>
        <div class="btns" style="display:flex;gap:10px"><button class="btn" id="cubtn">${id ? "Save" : "Add customer"}</button>
          ${id && !fromWeb ? `<button type="button" class="btn ghost" id="cudel" style="margin-left:auto;color:var(--bad)">${I.trash}Delete</button>` : ""}</div>
      </form>
      ${id ? `<div class="card">
        <h2>Orders <span class="muted small">(${c.orders} · ${rupee(c.spent)})</span></h2>
        ${c.orderList.length ? `<table><tbody>${c.orderList.map(o => `<tr class="click" data-href="#/orders/${o.id}"><td><b>${esc(o.number)}</b><div class="small muted">${day(o.created_at)}</div></td>
          <td class="right">${rupee(o.total)}</td><td>${statusPill(o.status)}</td></tr>`).join("")}</tbody></table>` : `<p class="empty">No website orders.</p>`}
        <p class="small muted" style="margin-top:10px">${SOURCE_TEXT[c.source] || ""} · added ${day(c.createdAt)}${c.offerSentAt ? ` · last offer sent ${day(c.offerSentAt)}` : ""}</p>
      </div>` : ""}
    </div>`);
  bindRowLinks();
  guard($("#cuf"));
  bindOfferButtons(() => { toast("Marked as sent ✓"); });
  $("#cuf").onsubmit = async e => {
    e.preventDefault(); $("#cuerr").textContent = "";
    const data = { name: $("#cu_name").value.trim(), email: $("#cu_email").value.trim(), city: $("#cu_city").value.trim(),
                   notes: $("#cu_notes").value.trim(), noOffers: $("#cu_stop").checked };
    if (!(id && fromWeb)) data.phone = $("#cu_phone").value.trim();
    try {
      $("#cubtn").disabled = true;
      const r = await api(id ? "PUT" : "POST", id ? `/customers/${id}` : "/customers", data);
      markSaved($("#cuf"));
      toast(id ? "Saved ✓" : "Customer added ✓");
      if (id) redraw(() => viewCustomer(id)); else location.hash = `#/customers/${r.id}`;
    } catch (x) { $("#cuerr").textContent = x.message; }
    finally { const b = $("#cubtn"); if (b) b.disabled = false; }
  };
  const del = $("#cudel");
  if (del) del.onclick = async () => {
    if (!confirm(`Delete ${c.name || c.phone} from the customer list?`)) return;
    if (await act(del, () => api("DELETE", `/customers/${id}`), "Customer deleted")) { markSaved($("#cuf")); location.hash = "#/customers"; }
  };
}

// sending one offer to many customers at once with a WhatsApp Business broadcast list
async function viewBroadcast() {
  document.title = "Bulk send | Shop admin";
  const d = await api("GET", "/customers?per=1");
  const ready = d.counts.all - d.counts.stop;
  const shopNo = SETTINGS.whatsapp ? "+" + SETTINGS.whatsapp.replace(/^91(\d{10})$/, "91 $1").replace(/ (\d{5})(\d{5})$/, " $1 $2") : "the shop number";
  const msg = offerText(d.offer.message, { name: "" }).replace(/^Hi there/, "Hi");
  shell("customers", `
    <a class="back" href="#/customers">← All customers</a>
    <div class="top"><h1>Send an offer to everyone</h1></div>
    <div class="card steps" style="max-width:760px">
      <p>Send one offer to all <b>${ready}</b> customers at once with a <b>WhatsApp Business broadcast</b>. It's free. One list holds up to 256 people${ready > 256 ? `, so make ${Math.ceil(ready / 256)} lists` : ""}.</p>
      <ol class="bsteps">
        <li><b>Download the contacts file</b> (customers who said STOP are left out):<br>
          <a class="btn" style="margin-top:8px" href="/api/admin/customers/export?format=google" download>${I.download}Download for Google Contacts</a></li>
        <li>On a computer, open <a href="https://contacts.google.com" target="_blank" rel="noopener"><b>contacts.google.com</b></a> with the <b>same Google account as the shop phone</b>.
          Click <b>Import</b> → choose the file → Import. They get the label "<b>${esc(SETTINGS.shopName || "Shop")} customers</b>".</li>
        <li>On the shop phone, wait a few minutes for the contacts to sync. If Google asks, <b>Merge</b> duplicates.</li>
        <li>In <b>WhatsApp Business</b>: tap ⋮ → <b>New broadcast</b> → tick the customers (up to 256) → ✓. Give the list a name like "Offers".</li>
        <li>Open the list and send your offer photo and message. Each customer gets it as a normal private chat. Next time, just open the same list again.</li>
      </ol>
      <h2 style="margin-top:18px">Your offer message</h2>
      <p class="small muted">From the Customers page. Copy it and paste it in WhatsApp. (In a broadcast every customer gets the same text, so the name is left out.)</p>
      <textarea id="bmsg" rows="6" readonly>${esc(msg)}</textarea>
      <div class="btns" style="display:flex;gap:10px;margin-top:8px"><button class="btn ghost" id="bcopy">${I.copy}Copy message</button>
        <a class="btn ghost" href="#/customers">${I.edit}Change the message</a></div>
      <div class="note" style="margin-top:18px;padding:12px 14px;border-radius:10px;background:var(--gold-soft)">
        <b>${I.warn}Important:</b> a customer receives the broadcast <b>only if they saved the shop's number (${esc(shopNo)})</b> in their phone.
        Ask customers to save it: write "Save our number for offers" on bills and packets, and say it when you confirm an order.
        Customers who haven't saved it: send them the offer one by one with the ${I.chat}Send offer button.
      </div>
      <p class="small muted" style="margin-top:12px">Send offers 1–2 times a month. Too many messages, or many people tapping "Report", can get the shop number blocked by WhatsApp.</p>
    </div>`);
  $("#bcopy").onclick = async () => {
    try { await navigator.clipboard.writeText($("#bmsg").value); toast("Message copied ✓"); }
    catch (e) { $("#bmsg").select(); toast("Press Ctrl+C (or long-press → Copy) to copy.", true); }
  };
}

function viewCustomerImport() {
  document.title = "Import customers | Shop admin";
  shell("customers", `
    <a class="back" href="#/customers">← All customers</a>
    <div class="top"><h1>Import old customers</h1></div>
    <div class="card" style="max-width:720px">
      <p>Add your existing customers from an <b>Excel (.xlsx)</b> or <b>CSV</b> file.</p>
      <ul class="small" style="margin:10px 0 14px 18px;line-height:1.8">
        <li>The first row should have titles, for example: <b>Name · Phone · City · Email</b>. Only the phone is needed.</li>
        <li>Phone numbers can be written any way: <code>98765 43210</code>, <code>+91 98765 43210</code>, <code>098765-43210</code>.</li>
        <li>Customers already in the list are not changed. Only their empty details are filled in.</li>
        <li>From phone contacts: open <b>contacts.google.com</b> → Export → <b>Google CSV</b>, then import that file here.</li>
        <li>Old Excel files (.xls): open in Excel, Save As <b>.xlsx</b> first.</li>
      </ul>
      <label class="field"><span>Choose the file</span><input type="file" id="impf" accept=".xlsx,.csv,.txt,text/csv"></label>
      <button class="btn" id="impbtn">${I.upload}Import</button>
      <div id="impres" style="margin-top:16px"></div>
    </div>`);
  $("#impbtn").onclick = async () => {
    const f = $("#impf").files[0];
    if (!f) return toast("Please choose a file first.", true);
    if (f.size > 11 * 1024 * 1024) return toast("This file is too big. It must be under 11 MB.", true);
    const fd = new FormData(); fd.append("file", f);
    $("#impres").innerHTML = `<p class="muted">Importing…</p>`;
    const r = await act($("#impbtn"), () => api("POST", "/customers/import", fd, true));
    if (!r) { $("#impres").innerHTML = ""; return; }
    $("#impres").innerHTML = `
      <p><b>${r.added}</b> new customer${r.added === 1 ? "" : "s"} added · <b>${r.updated}</b> updated · <b>${r.skippedCount}</b> skipped <span class="muted small">(${r.rows} rows in the file)</span></p>
      ${r.skipped.length ? `<details style="margin-top:8px"${r.added ? "" : " open"}><summary class="small">Rows skipped</summary><ul class="small" style="margin:6px 0 0 18px">
        ${r.skipped.map(([n, why]) => `<li>Row ${n}: ${esc(why)}</li>`).join("")}${r.skippedCount > r.skipped.length ? `<li>… and ${r.skippedCount - r.skipped.length} more</li>` : ""}</ul></details>` : ""}
      <a class="btn" href="#/customers?show=old" style="margin-top:12px">See imported customers →</a>`;
  };
}

// ---------------------------------------------------------------- go
(async () => {
  try {
    const d = await api("GET", "/me");
    setMe(d);
    await start();
  } catch (e) {
    if (!ME) showLogin(/reach/.test(e.message) ? e.message : "");
  }
})();
