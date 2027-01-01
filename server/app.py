"""Sai Boutique backend: shop data, orders, and the owner's admin API.

Run in production with gunicorn (see deploy/saiboutique.service).
For a local try-out that also serves the website:  SAI_DEV=1 python app.py
"""
import json
import os
import re
import secrets
import time
import uuid
from functools import wraps

from flask import Flask, abort, g, jsonify, request, send_from_directory, session
from PIL import Image, ImageOps, UnidentifiedImageError
from werkzeug.exceptions import HTTPException
from werkzeug.security import check_password_hash, generate_password_hash

import db

HERE = os.path.dirname(os.path.abspath(__file__))
SITE_DIR = os.path.dirname(HERE)
DATA_DIR = os.path.abspath(os.environ.get("SAI_DATA_DIR", os.path.join(HERE, "data")))
UPLOAD_DIR = os.path.abspath(os.environ.get("SAI_UPLOAD_DIR", os.path.join(DATA_DIR, "uploads")))
DB_PATH = os.path.join(DATA_DIR, "shop.db")

STATUSES = ["New", "Confirmed", "Packed", "Shipped", "Delivered", "Cancelled"]
NEXT_STATUS = {  # which status changes are allowed
    "New": {"Confirmed", "Cancelled"},
    "Confirmed": {"Packed", "Shipped", "New", "Cancelled"},
    "Packed": {"Shipped", "Confirmed", "Cancelled"},
    "Shipped": {"Delivered", "Packed", "Cancelled"},
    "Delivered": {"Shipped"},
    "Cancelled": set(),
}
PAY_PREFS = ["COD", "UPI", "Bank"]
PAY_METHODS = ["COD", "UPI", "Bank", "Cash", "Card"]
PHOTO_SIZE = (1200, 1600)
MAX_ORDERS_PER_HOUR = 10
LOGIN_TRIES, LOGIN_LOCK_SECONDS = 5, 15 * 60

Image.MAX_IMAGE_PIXELS = 60_000_000  # refuse absurdly large images


def _secret_key():
    path = os.path.join(DATA_DIR, "secret.key")
    if not os.path.exists(path):
        fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "w") as f:
            f.write(secrets.token_hex(32))
    with open(path) as f:
        return f.read().strip()


def create_app():
    os.makedirs(DATA_DIR, exist_ok=True)
    os.makedirs(UPLOAD_DIR, exist_ok=True)
    app = Flask(__name__)
    app.config.update(
        SECRET_KEY=_secret_key(),
        MAX_CONTENT_LENGTH=12 * 1024 * 1024,
        SESSION_COOKIE_NAME="sai_admin",
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        SESSION_COOKIE_SECURE=os.environ.get("SAI_SECURE_COOKIES") == "1",
        PERMANENT_SESSION_LIFETIME=7 * 24 * 3600,
    )
    app.json.sort_keys = False
    c = db.connect(DB_PATH)
    try:
        db.migrate(c)
    finally:
        c.close()
    register_routes(app)
    return app


# ---------------------------------------------------------------- helpers

def conn():
    if "db" not in g:
        g.db = db.connect(DB_PATH)
    return g.db


class ApiError(Exception):
    def __init__(self, message, status=400, **extra):
        super().__init__(message)
        self.message, self.status, self.extra = message, status, extra


def body():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ApiError("Please send the details as JSON.")
    return data


def text(data, key, label, min_len=0, max_len=200, required=True):
    v = data.get(key, "")
    if v is None:
        v = ""
    if not isinstance(v, (str, int, float)):
        raise ApiError(f"{label} is not valid.")
    v = re.sub(r"\s+", " ", str(v)).strip() if max_len <= 200 else str(v).strip()
    if required and len(v) < max(min_len, 1):
        raise ApiError(f"Please enter {label.lower()}.")
    if len(v) > max_len:
        raise ApiError(f"{label} is too long (max {max_len} characters).")
    return v


def integer(data, key, label, lo=0, hi=10_000_000, required=True):
    v = data.get(key)
    if v in (None, ""):
        if required:
            raise ApiError(f"Please enter {label.lower()}.")
        return None
    try:
        n = int(v)
        if isinstance(v, float) and v != n:
            raise ValueError
    except (TypeError, ValueError):
        raise ApiError(f"{label} must be a whole number.")
    if not lo <= n <= hi:
        raise ApiError(f"{label} must be between {lo:,} and {hi:,}.")
    return n


def client_ip():
    # Nginx sets X-Real-IP; anything else could be faked by the visitor
    return request.headers.get("X-Real-IP") or request.remote_addr or "?"


def throttle_hit(key, limit, window):
    """Count one hit for key. Returns (allowed, seconds_left)."""
    t = db.now()
    c = conn()
    row = c.execute("SELECT count, reset_at FROM throttle WHERE key=?", (key,)).fetchone()
    if not row or row["reset_at"] <= t:
        c.execute("INSERT OR REPLACE INTO throttle (key, count, reset_at) VALUES (?,1,?)", (key, t + window))
        return True, 0
    if row["count"] >= limit:
        return False, row["reset_at"] - t
    c.execute("UPDATE throttle SET count=count+1 WHERE key=?", (key,))
    return True, 0


def throttle_blocked(key, limit):
    row = conn().execute("SELECT count, reset_at FROM throttle WHERE key=?", (key,)).fetchone()
    if row and row["reset_at"] > db.now() and row["count"] >= limit:
        return row["reset_at"] - db.now()
    return 0


def rupee(n):
    s = str(n)
    if len(s) > 3:  # Indian grouping: 1,23,456
        head, tail = s[:-3], s[-3:]
        head = re.sub(r"(\d)(?=(\d\d)+$)", r"\1,", head)
        s = head + "," + tail
    return "₹" + s


# ---------------------------------------------------------------- data shaping

def product_rows(where="1=1", args=()):
    c = conn()
    rows = c.execute(f"SELECT * FROM products WHERE {where} ORDER BY id", args).fetchall()
    if not rows:
        return []
    ids = [r["id"] for r in rows]
    marks = ",".join("?" * len(ids))
    images, stock = {}, {}
    for r in c.execute(f"SELECT id, product_id, path FROM product_images WHERE product_id IN ({marks}) ORDER BY sort, id", ids):
        images.setdefault(r["product_id"], []).append({"id": r["id"], "path": r["path"]})
    for r in c.execute(f"SELECT product_id, size, qty FROM stock WHERE product_id IN ({marks}) ORDER BY sort, size", ids):
        stock.setdefault(r["product_id"], []).append((r["size"], r["qty"]))
    out = []
    for r in rows:
        st = stock.get(r["id"], [])
        imgs = images.get(r["id"], [])
        out.append({
            "id": r["id"], "name": r["name"], "cat": r["cat"], "price": r["price"], "mrp": r["mrp"],
            "tag": r["tag"], "featured": bool(r["featured"]), "active": bool(r["active"]),
            "colour": r["colour"], "fabric": r["fabric"], "desc": r["description"],
            "details": json.loads(r["details"] or "[]"),
            "sizes": [s for s, _ in st] if r["sized"] else None,
            "stock": {s: q for s, q in st},
            "soldOut": sum(q for _, q in st) == 0,
            "img": imgs[0]["path"] if imgs else "/images/brand/icon.svg",
            "images": imgs,
            "createdAt": r["created_at"], "updatedAt": r["updated_at"],
        })
    return out


def public_product(p):
    p = {k: v for k, v in p.items() if k not in ("active", "createdAt", "updatedAt")}
    p["images"] = [i["path"] for i in p["images"]]
    return p


def order_dict(o, items=True, events=False):
    d = {k: o[k] for k in o.keys()}
    if items:
        d["items"] = [dict(r) for r in conn().execute("SELECT * FROM order_items WHERE order_id=? ORDER BY id", (o["id"],))]
    if events:
        d["events"] = [dict(r) for r in conn().execute(
            "SELECT text, created_at FROM order_events WHERE order_id=? ORDER BY id", (o["id"],))]
    return d


# ---------------------------------------------------------------- admin auth

def admin_required(f):
    @wraps(f)
    def wrapper(*a, **kw):
        aid = session.get("admin_id")
        if not aid or not conn().execute("SELECT 1 FROM admins WHERE id=?", (aid,)).fetchone():
            session.clear()
            raise ApiError("Please log in.", 401)
        if request.method not in ("GET", "HEAD") and request.headers.get("X-CSRF-Token") != session.get("csrf"):
            raise ApiError("Your session has expired. Please refresh the page.", 403)
        return f(*a, **kw)
    return wrapper


# ---------------------------------------------------------------- photos

def save_photo(file_storage):
    try:
        im = Image.open(file_storage.stream)
        im.verify()  # checks it's a real image file
        file_storage.stream.seek(0)
        im = Image.open(file_storage.stream)
        im = ImageOps.exif_transpose(im)  # phone photos taken sideways
        im = im.convert("RGB")
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError, SyntaxError, ValueError):
        raise ApiError("That file isn't a photo we can use. Please upload a JPG, PNG or WebP image.")
    im = ImageOps.fit(im, PHOTO_SIZE, Image.LANCZOS, centering=(0.5, 0.45))
    name = uuid.uuid4().hex + ".jpg"
    tmp = os.path.join(UPLOAD_DIR, "." + name)
    im.save(tmp, "JPEG", quality=85, optimize=True, progressive=True)
    os.chmod(tmp, 0o644)
    os.replace(tmp, os.path.join(UPLOAD_DIR, name))
    return "/uploads/" + name


def remove_upload(path):
    if path.startswith("/uploads/"):
        name = os.path.basename(path)
        try:
            os.remove(os.path.join(UPLOAD_DIR, name))
        except FileNotFoundError:
            pass


# ---------------------------------------------------------------- routes

def register_routes(app):

    @app.teardown_appcontext
    def close_db(_exc):
        c = g.pop("db", None)
        if c is not None:
            c.close()

    @app.errorhandler(ApiError)
    def api_error(e):
        return jsonify(error=e.message, **e.extra), e.status

    @app.errorhandler(HTTPException)
    def http_error(e):
        if request.path.startswith("/api/"):
            msg = {413: "That file is too big (max 12 MB).", 404: "Not found.", 405: "Not allowed."}.get(e.code, e.description)
            return jsonify(error=msg), e.code
        return e

    @app.after_request
    def no_cache_api(resp):
        if request.path.startswith("/api/"):
            resp.headers["Cache-Control"] = "no-store"
        return resp

    # ---------- public ----------

    @app.get("/api/health")
    def health():
        conn().execute("SELECT 1")
        return {"ok": True}

    @app.get("/api/shop")
    def shop():
        c = conn()
        s = db.get_settings(c)
        cats = [dict(r) for r in c.execute("SELECT slug, name, note, img FROM categories ORDER BY sort")]
        prods = [public_product(p) for p in product_rows("active=1")]
        for cat in cats:   # a category drawing gives way to a real photo of one of its products
            if not cat["img"] or cat["img"].endswith(".svg"):
                photo = next((p["img"] for p in prods if p["cat"] == cat["slug"] and not p["img"].endswith(".svg")), None)
                if photo:
                    cat["img"] = photo
        # Products that only have a placeholder drawing stay hidden until a real photo is uploaded
        # (a new product with no photo yet keeps the brand icon and still shows)
        drawing = lambda img: img.endswith(".svg") and not img.startswith("/images/brand/")
        prods = [p for p in prods if not drawing(p["img"])]
        shown = {p["cat"] for p in prods}
        cats = [cat for cat in cats if cat["slug"] in shown or not (cat["img"] or "").endswith(".svg")]
        settings = {k: s[k] for k in db.DEFAULT_SETTINGS if k != "lowStockAt"}
        return {"settings": settings, "categories": cats, "products": prods}

    @app.get("/api/products/<int:pid>")
    def product(pid):
        p = product_rows("id=? AND active=1", (pid,))
        if not p:
            raise ApiError("Product not found.", 404)
        return public_product(p[0])

    @app.post("/api/orders")
    def place_order():
        data = body()
        cust = data.get("customer") or {}
        if not isinstance(cust, dict):
            raise ApiError("Customer details are missing.")
        name = text(cust, "name", "Your name", 2, 80)
        phone = re.sub(r"[\s\-()]", "", text(cust, "phone", "Phone number", 10, 20))
        if not re.fullmatch(r"\+?\d{10,13}", phone):
            raise ApiError("Please enter a valid phone number (10 digits, or with +91).")
        address = text(cust, "address", "Address", 5, 300)
        city = text(cust, "city", "City", 2, 60)
        pincode = text(cust, "pincode", "PIN code", 6, 6)
        if not re.fullmatch(r"\d{6}", pincode):
            raise ApiError("Please enter a 6-digit PIN code.")
        notes = text(cust, "notes", "Notes", 0, 500, required=False)
        pay_pref = cust.get("payPref", "COD")
        if pay_pref not in PAY_PREFS:
            raise ApiError("Please choose a payment option.")

        raw = data.get("items")
        if not isinstance(raw, list) or not raw:
            raise ApiError("Your bag is empty.")
        if len(raw) > 30:
            raise ApiError("Too many items in one order. Please contact us on WhatsApp.")
        wanted = {}
        for it in raw:
            if not isinstance(it, dict):
                raise ApiError("Bag item is not valid.")
            pid = integer(it, "id", "Product", 1)
            qty = integer(it, "qty", "Quantity", 1, 10)
            size = it.get("size") or db.NO_SIZE
            if not isinstance(size, str) or len(size) > 20:
                raise ApiError("Size is not valid.")
            wanted[(pid, size)] = wanted.get((pid, size), 0) + qty

        ok, wait = throttle_hit("order:" + client_ip(), MAX_ORDERS_PER_HOUR, 3600)
        if not ok:
            raise ApiError(f"Too many orders from this connection. Please try again in {wait // 60 + 1} minutes "
                           "or message us on WhatsApp.", 429)

        c = conn()
        s = db.get_settings(c)
        t = db.now()
        c.execute("BEGIN IMMEDIATE")  # locks stock while we check and reduce it
        try:
            lines, subtotal = [], 0
            for (pid, size), qty in wanted.items():
                p = c.execute("SELECT * FROM products WHERE id=? AND active=1", (pid,)).fetchone()
                if not p:
                    raise ApiError("A product in your bag is no longer available. Please remove it and try again.", 409,
                                   productId=pid, size=size, available=0)
                if p["sized"] and size == db.NO_SIZE:
                    raise ApiError(f"Please choose a size for {p['name']}.", 409, productId=pid, size=size, available=0)
                st = c.execute("SELECT qty FROM stock WHERE product_id=? AND size=?", (pid, size)).fetchone()
                have = st["qty"] if st else 0
                if have < qty:
                    label = p["name"] + ("" if size == db.NO_SIZE else f" (size {size})")
                    msg = (f"Sorry, {label} is sold out." if have == 0 else
                           f"Sorry, only {have} of {label} left. Please reduce the quantity.")
                    raise ApiError(msg, 409, productId=pid, size=size, available=have)
                img = c.execute("SELECT path FROM product_images WHERE product_id=? ORDER BY sort, id LIMIT 1",
                                (pid,)).fetchone()
                lines.append((p, size, qty, img["path"] if img else ""))
                subtotal += p["price"] * qty
            shipping = 0 if subtotal >= int(s.get("freeShippingAbove", 0)) else int(s.get("shippingFee", 0))
            total = subtotal + shipping
            cur = c.execute(
                """INSERT INTO orders (status, customer_name, phone, address, city, pincode, notes, pay_pref,
                   subtotal, shipping, total, created_at, updated_at) VALUES ('New',?,?,?,?,?,?,?,?,?,?,?,?)""",
                (name, phone, address, city, pincode, notes, pay_pref, subtotal, shipping, total, t, t))
            oid = cur.lastrowid
            number = f"SB-{1000 + oid}"
            c.execute("UPDATE orders SET number=? WHERE id=?", (number, oid))
            for p, size, qty, img in lines:
                c.execute("INSERT INTO order_items (order_id, product_id, name, size, price, qty, img) VALUES (?,?,?,?,?,?,?)",
                          (oid, p["id"], p["name"], size, p["price"], qty, img))
                c.execute("UPDATE stock SET qty=qty-? WHERE product_id=? AND size=?", (qty, p["id"], size))
                c.execute("INSERT INTO stock_moves (product_id, size, change, reason, order_id, created_at) VALUES (?,?,?,?,?,?)",
                          (p["id"], size, -qty, f"Order {number}", oid, t))
            c.execute("INSERT INTO order_events (order_id, text, created_at) VALUES (?,?,?)", (oid, "Order placed on the website", t))
            c.execute("COMMIT")
        except Exception:
            c.execute("ROLLBACK")
            raise

        msg = [f"Hello {s.get('shopName', 'Sai Boutique')}! I placed order {number} on the website:", ""]
        for p, size, qty, _ in lines:
            msg.append(f"• {p['name']}{'' if size == db.NO_SIZE else f' (Size {size})'} × {qty} = {rupee(p['price'] * qty)}")
        msg += ["", f"Total: {rupee(total)}" + (f" (incl. {rupee(shipping)} shipping)" if shipping else ""),
                f"Payment: {pay_pref}", f"Name: {name}", "Please confirm my order."]
        return {"number": number, "subtotal": subtotal, "shipping": shipping, "total": total,
                "whatsappText": "\n".join(msg)}, 201

    # ---------- admin: login ----------

    @app.post("/api/admin/login")
    def login():
        data = body()
        username = text(data, "username", "Username", 1, 60).lower()
        password = data.get("password") or ""
        if not isinstance(password, str):
            raise ApiError("Password is not valid.")
        keys = ["login:ip:" + client_ip(), "login:user:" + username]
        wait = max(throttle_blocked(k, LOGIN_TRIES) for k in keys)
        if wait:
            raise ApiError(f"Too many wrong attempts. Please wait {wait // 60 + 1} minutes and try again.", 429)
        row = conn().execute("SELECT * FROM admins WHERE username=?", (username,)).fetchone()
        if not row or not check_password_hash(row["pw_hash"], password):
            for k in keys:
                throttle_hit(k, LOGIN_TRIES, LOGIN_LOCK_SECONDS)
            raise ApiError("Wrong username or password.", 401)
        for k in keys:
            conn().execute("DELETE FROM throttle WHERE key=?", (k,))
        session.clear()
        session.permanent = True
        session["admin_id"] = row["id"]
        session["csrf"] = secrets.token_urlsafe(24)
        return {"username": row["username"], "csrf": session["csrf"]}

    @app.post("/api/admin/logout")
    def logout():
        session.clear()
        return {"ok": True}

    @app.get("/api/admin/me")
    @admin_required
    def me():
        row = conn().execute("SELECT username FROM admins WHERE id=?", (session["admin_id"],)).fetchone()
        return {"username": row["username"], "csrf": session["csrf"]}

    @app.post("/api/admin/password")
    @admin_required
    def change_password():
        data = body()
        row = conn().execute("SELECT * FROM admins WHERE id=?", (session["admin_id"],)).fetchone()
        if not check_password_hash(row["pw_hash"], data.get("current") or ""):
            raise ApiError("Your current password is wrong.")
        new = data.get("new") or ""
        if not isinstance(new, str) or len(new) < 8:
            raise ApiError("The new password must be at least 8 characters.")
        conn().execute("UPDATE admins SET pw_hash=? WHERE id=?", (generate_password_hash(new), row["id"]))
        return {"ok": True}

    # ---------- admin: dashboard ----------

    @app.get("/api/admin/dashboard")
    @admin_required
    def dashboard():
        c = conn()
        lt = time.localtime()
        day_start = int(time.mktime((lt.tm_year, lt.tm_mon, lt.tm_mday, 0, 0, 0, 0, 0, -1)))
        month_start = int(time.mktime((lt.tm_year, lt.tm_mon, 1, 0, 0, 0, 0, 0, -1)))
        counts = {s: 0 for s in STATUSES}
        for r in c.execute("SELECT status, COUNT(*) n FROM orders GROUP BY status"):
            counts[r["status"]] = r["n"]

        def sales(since):
            r = c.execute("SELECT COUNT(*) n, COALESCE(SUM(total),0) s FROM orders WHERE status!='Cancelled' AND created_at>=?",
                          (since,)).fetchone()
            return {"orders": r["n"], "amount": r["s"]}
        unpaid = c.execute("SELECT COUNT(*) n, COALESCE(SUM(total),0) s FROM orders WHERE status NOT IN ('Cancelled') "
                           "AND payment_status!='Paid'").fetchone()
        low_at = int(db.get_settings(c).get("lowStockAt", 2))
        low = [dict(r) for r in c.execute(
            """SELECT p.id, p.name, s.size, s.qty FROM stock s JOIN products p ON p.id=s.product_id
               WHERE p.active=1 AND s.qty<=? ORDER BY s.qty, p.name LIMIT 50""", (low_at,))]
        recent = [order_dict(r, items=False) for r in c.execute("SELECT * FROM orders ORDER BY id DESC LIMIT 6")]
        return {"counts": counts, "today": sales(day_start), "month": sales(month_start),
                "unpaid": {"orders": unpaid["n"], "amount": unpaid["s"]}, "lowStock": low, "lowStockAt": low_at,
                "recent": recent}

    # ---------- admin: orders ----------

    @app.get("/api/admin/orders")
    @admin_required
    def orders():
        status = request.args.get("status", "")
        q = request.args.get("q", "").strip()
        where, args = ["1=1"], []
        if status in STATUSES:
            where.append("status=?"); args.append(status)
        elif status == "Unpaid":
            where.append("status!='Cancelled' AND payment_status!='Paid'")
        if q:
            where.append("(number LIKE ? OR customer_name LIKE ? OR phone LIKE ? OR city LIKE ?)")
            args += [f"%{q}%"] * 4
        rows = conn().execute(f"SELECT * FROM orders WHERE {' AND '.join(where)} ORDER BY id DESC LIMIT 300", args)
        out = []
        for r in rows:
            d = order_dict(r, items=False)
            d["itemCount"] = conn().execute("SELECT COALESCE(SUM(qty),0) FROM order_items WHERE order_id=?", (r["id"],)).fetchone()[0]
            out.append(d)
        return {"orders": out}

    def get_order(oid):
        o = conn().execute("SELECT * FROM orders WHERE id=?", (oid,)).fetchone()
        if not o:
            raise ApiError("Order not found.", 404)
        return o

    @app.get("/api/admin/orders/<int:oid>")
    @admin_required
    def order_detail(oid):
        return order_dict(get_order(oid), events=True)

    @app.post("/api/admin/orders/<int:oid>/status")
    @admin_required
    def order_status(oid):
        data = body()
        new = data.get("status")
        c = conn()
        c.execute("BEGIN IMMEDIATE")
        try:
            o = get_order(oid)
            if new not in NEXT_STATUS.get(o["status"], set()):
                raise ApiError(f"An order that is {o['status']} can't be changed to {new}.")
            t = db.now()
            if new == "Cancelled":  # put the items back in stock
                for it in c.execute("SELECT * FROM order_items WHERE order_id=?", (oid,)).fetchall():
                    if c.execute("SELECT 1 FROM stock WHERE product_id=? AND size=?", (it["product_id"], it["size"])).fetchone():
                        c.execute("UPDATE stock SET qty=qty+? WHERE product_id=? AND size=?", (it["qty"], it["product_id"], it["size"]))
                        c.execute("INSERT INTO stock_moves (product_id, size, change, reason, order_id, created_at) VALUES (?,?,?,?,?,?)",
                                  (it["product_id"], it["size"], it["qty"], f"Order {o['number']} cancelled", oid, t))
            note = text(data, "note", "Note", 0, 300, required=False)
            c.execute("UPDATE orders SET status=?, updated_at=? WHERE id=?", (new, t, oid))
            c.execute("INSERT INTO order_events (order_id, text, created_at) VALUES (?,?,?)",
                      (oid, f"Status changed to {new}" + (f": {note}" if note else ""), t))
            c.execute("COMMIT")
        except Exception:
            c.execute("ROLLBACK")
            raise
        return order_dict(get_order(oid), events=True)

    @app.post("/api/admin/orders/<int:oid>/payment")
    @admin_required
    def order_payment(oid):
        data = body()
        o = get_order(oid)
        ps = data.get("paymentStatus")
        method = data.get("method") or ""
        if ps not in ("Pending", "Paid"):
            raise ApiError("Payment status must be Pending or Paid.")
        if ps == "Paid" and method not in PAY_METHODS:
            raise ApiError("Please choose how the customer paid.")
        t = db.now()
        c = conn()
        c.execute("UPDATE orders SET payment_status=?, payment_method=?, updated_at=? WHERE id=?",
                  (ps, method if ps == "Paid" else "", t, oid))
        c.execute("INSERT INTO order_events (order_id, text, created_at) VALUES (?,?,?)",
                  (oid, f"Marked as paid ({method})" if ps == "Paid" else "Marked as payment pending", t))
        return order_dict(get_order(o["id"]), events=True)

    @app.post("/api/admin/orders/<int:oid>/note")
    @admin_required
    def order_note(oid):
        get_order(oid)
        note = text(body(), "note", "Note", 1, 500)
        conn().execute("INSERT INTO order_events (order_id, text, created_at) VALUES (?,?,?)", (oid, "Note: " + note, db.now()))
        return order_dict(get_order(oid), events=True)

    # ---------- admin: products ----------

    @app.get("/api/admin/categories")
    @admin_required
    def categories():
        return {"categories": [dict(r) for r in conn().execute("SELECT slug, name FROM categories ORDER BY sort")]}

    @app.get("/api/admin/products")
    @admin_required
    def admin_products():
        q = request.args.get("q", "").strip()
        cat = request.args.get("cat", "")
        where, args = ["1=1"], []
        if q:
            where.append("(name LIKE ? OR colour LIKE ? OR fabric LIKE ?)"); args += [f"%{q}%"] * 3
        if cat:
            where.append("cat=?"); args.append(cat)
        return {"products": product_rows(" AND ".join(where), args)}

    def get_product(pid):
        p = product_rows("id=?", (pid,))
        if not p:
            raise ApiError("Product not found.", 404)
        return p[0]

    @app.get("/api/admin/products/<int:pid>")
    @admin_required
    def admin_product(pid):
        return get_product(pid)

    def product_fields(data):
        c = conn()
        f = {
            "name": text(data, "name", "Product name", 2, 120),
            "cat": data.get("cat"),
            "price": integer(data, "price", "Price", 1, 1_000_000),
            "mrp": integer(data, "mrp", "Original price (MRP)", 1, 1_000_000, required=False),
            "tag": text(data, "tag", "Tag", 0, 20, required=False),
            "featured": 1 if data.get("featured") else 0,
            "active": 0 if data.get("active") is False else 1,
            "colour": text(data, "colour", "Colour", 0, 80, required=False),
            "fabric": text(data, "fabric", "Fabric", 0, 80, required=False),
            "description": text(data, "desc", "Description", 0, 2000, required=False),
        }
        if not c.execute("SELECT 1 FROM categories WHERE slug=?", (f["cat"],)).fetchone():
            raise ApiError("Please choose a category.")
        if f["mrp"] is not None and f["mrp"] <= f["price"]:
            f["mrp"] = None  # no discount to show
        details = data.get("details") or []
        if isinstance(details, str):
            details = details.splitlines()
        if not isinstance(details, list) or len(details) > 15:
            raise ApiError("Details are not valid (max 15 lines).")
        details = [str(d).strip()[:120] for d in details if str(d).strip()]
        f["details"] = json.dumps(details, ensure_ascii=False)

        stock = data.get("stock")
        sized = bool(data.get("sized"))
        if not isinstance(stock, dict) or not stock:
            raise ApiError("Please enter the stock." if not sized else "Please add at least one size.")
        clean = {}
        for size, qty in stock.items():
            size = str(size).strip().upper() if sized else db.NO_SIZE
            if sized and (not size or len(size) > 12 or size == db.NO_SIZE):
                raise ApiError("Size names must be 1–12 characters, like S, M, XL, 32 or Free size.")
            clean[size] = integer({"q": qty}, "q", f"Stock for {size if sized else 'this product'}", 0, 100_000)
            if not sized:
                break
        f["sized"] = 1 if sized else 0
        return f, clean

    def write_stock(pid, clean, reason):
        c = conn()
        t = db.now()
        existing = {r["size"]: r["qty"] for r in c.execute("SELECT size, qty FROM stock WHERE product_id=?", (pid,))}
        for size in existing.keys() - clean.keys():
            if existing[size]:
                c.execute("INSERT INTO stock_moves (product_id, size, change, reason, created_at) VALUES (?,?,?,?,?)",
                          (pid, size, -existing[size], "Size removed", t))
            c.execute("DELETE FROM stock WHERE product_id=? AND size=?", (pid, size))
        for i, (size, qty) in enumerate(clean.items()):
            diff = qty - existing.get(size, 0)
            c.execute("INSERT INTO stock (product_id, size, qty, sort) VALUES (?,?,?,?) "
                      "ON CONFLICT(product_id, size) DO UPDATE SET qty=excluded.qty, sort=excluded.sort", (pid, size, qty, i))
            if diff:
                c.execute("INSERT INTO stock_moves (product_id, size, change, reason, created_at) VALUES (?,?,?,?,?)",
                          (pid, size, diff, reason, t))

    @app.post("/api/admin/products")
    @admin_required
    def create_product():
        f, clean = product_fields(body())
        c = conn()
        t = db.now()
        c.execute("BEGIN IMMEDIATE")
        try:
            cols = list(f.keys())
            cur = c.execute(f"INSERT INTO products ({','.join(cols)}, created_at, updated_at) VALUES "
                            f"({','.join('?' * len(cols))},?,?)", [f[k] for k in cols] + [t, t])
            pid = cur.lastrowid
            write_stock(pid, clean, "Opening stock")
            c.execute("COMMIT")
        except Exception:
            c.execute("ROLLBACK")
            raise
        return get_product(pid), 201

    @app.put("/api/admin/products/<int:pid>")
    @admin_required
    def update_product(pid):
        get_product(pid)
        f, clean = product_fields(body())
        c = conn()
        c.execute("BEGIN IMMEDIATE")
        try:
            sets = ",".join(f"{k}=?" for k in f)
            c.execute(f"UPDATE products SET {sets}, updated_at=? WHERE id=?", list(f.values()) + [db.now(), pid])
            write_stock(pid, clean, "Stock updated in product form")
            c.execute("COMMIT")
        except Exception:
            c.execute("ROLLBACK")
            raise
        return get_product(pid)

    @app.delete("/api/admin/products/<int:pid>")
    @admin_required
    def delete_product(pid):
        p = get_product(pid)
        c = conn()
        if c.execute("SELECT 1 FROM order_items WHERE product_id=? LIMIT 1", (pid,)).fetchone():
            c.execute("UPDATE products SET active=0, updated_at=? WHERE id=?", (db.now(), pid))
            return {"deleted": False, "hidden": True,
                    "message": "This product has orders, so it was hidden from the website instead of deleted."}
        c.execute("DELETE FROM products WHERE id=?", (pid,))
        for img in p["images"]:
            remove_upload(img["path"])
        return {"deleted": True}

    @app.post("/api/admin/products/<int:pid>/images")
    @admin_required
    def add_image(pid):
        get_product(pid)
        f = request.files.get("photo")
        if not f:
            raise ApiError("Please choose a photo.")
        c = conn()
        if c.execute("SELECT COUNT(*) FROM product_images WHERE product_id=?", (pid,)).fetchone()[0] >= 8:
            raise ApiError("A product can have up to 8 photos.")
        path = save_photo(f)
        nxt = c.execute("SELECT COALESCE(MAX(sort),-1)+1 FROM product_images WHERE product_id=?", (pid,)).fetchone()[0]
        c.execute("INSERT INTO product_images (product_id, path, sort) VALUES (?,?,?)", (pid, path, nxt))
        c.execute("UPDATE products SET updated_at=? WHERE id=?", (db.now(), pid))
        return get_product(pid), 201

    @app.delete("/api/admin/products/<int:pid>/images/<int:iid>")
    @admin_required
    def delete_image(pid, iid):
        c = conn()
        row = c.execute("SELECT path FROM product_images WHERE id=? AND product_id=?", (iid, pid)).fetchone()
        if not row:
            raise ApiError("Photo not found.", 404)
        c.execute("DELETE FROM product_images WHERE id=?", (iid,))
        remove_upload(row["path"])
        return get_product(pid)

    @app.post("/api/admin/products/<int:pid>/images/order")
    @admin_required
    def order_images(pid):
        ids = body().get("ids")
        p = get_product(pid)
        have = [i["id"] for i in p["images"]]
        if not isinstance(ids, list) or sorted(ids) != sorted(have):
            raise ApiError("Photo order is not valid. Please refresh and try again.")
        for i, iid in enumerate(ids):
            conn().execute("UPDATE product_images SET sort=? WHERE id=?", (i, iid))
        return get_product(pid)

    # ---------- admin: inventory ----------

    @app.post("/api/admin/stock/adjust")
    @admin_required
    def adjust_stock():
        data = body()
        pid = integer(data, "productId", "Product", 1)
        size = str(data.get("size") or db.NO_SIZE)
        change = integer(data, "change", "Change", -100_000, 100_000)
        if change == 0:
            raise ApiError("Change can't be zero.")
        reason = text(data, "reason", "Reason", 0, 120, required=False) or ("Stock added" if change > 0 else "Stock removed")
        c = conn()
        c.execute("BEGIN IMMEDIATE")
        try:
            row = c.execute("SELECT qty FROM stock WHERE product_id=? AND size=?", (pid, size)).fetchone()
            if not row:
                raise ApiError("That product size wasn't found.", 404)
            if row["qty"] + change < 0:
                raise ApiError(f"Only {row['qty']} in stock, so you can't remove {-change}.")
            c.execute("UPDATE stock SET qty=qty+? WHERE product_id=? AND size=?", (change, pid, size))
            c.execute("INSERT INTO stock_moves (product_id, size, change, reason, created_at) VALUES (?,?,?,?,?)",
                      (pid, size, change, reason, db.now()))
            c.execute("COMMIT")
        except Exception:
            c.execute("ROLLBACK")
            raise
        return get_product(pid)

    @app.get("/api/admin/stock/moves")
    @admin_required
    def stock_moves():
        pid = request.args.get("productId", type=int)
        where, args = ("m.product_id=?", (pid,)) if pid else ("1=1", ())
        rows = conn().execute(
            f"""SELECT m.*, p.name FROM stock_moves m LEFT JOIN products p ON p.id=m.product_id
                WHERE {where} ORDER BY m.id DESC LIMIT 200""", args)
        return {"moves": [dict(r) for r in rows]}

    # ---------- admin: settings ----------

    @app.get("/api/admin/settings")
    @admin_required
    def get_settings():
        return db.get_settings(conn())

    @app.put("/api/admin/settings")
    @admin_required
    def put_settings():
        data = body()
        s = {
            "shopName": text(data, "shopName", "Shop name", 2, 60),
            "tagline": text(data, "tagline", "Tagline", 0, 80, required=False),
            "whatsapp": re.sub(r"\D", "", text(data, "whatsapp", "WhatsApp number", 10, 20)),
            "phone": text(data, "phone", "Phone", 0, 40, required=False),
            "email": text(data, "email", "Email", 0, 100, required=False),
            "mapQuery": text(data, "mapQuery", "Map location", 0, 150, required=False),
            "freeShippingAbove": integer(data, "freeShippingAbove", "Free shipping above", 0, 1_000_000),
            "shippingFee": integer(data, "shippingFee", "Shipping charge", 0, 100_000),
            "lowStockAt": integer(data, "lowStockAt", "Low stock warning", 0, 1000),
            "instagram": text(data, "instagram", "Instagram link", 0, 200, required=False),
            "facebook": text(data, "facebook", "Facebook link", 0, 200, required=False),
        }
        if not 10 <= len(s["whatsapp"]) <= 13:
            raise ApiError("WhatsApp number must have 10–13 digits, with the country code (e.g. 919876543210).")
        if len(s["whatsapp"]) == 10:
            s["whatsapp"] = "91" + s["whatsapp"]
        for k in ("instagram", "facebook"):
            if s[k] and not re.match(r"https?://", s[k]):
                raise ApiError(f"The {k.title()} link must start with https://")
        for k in ("address", "hours"):
            v = data.get(k) or []
            if isinstance(v, str):
                v = v.splitlines()
            if not isinstance(v, list) or len(v) > 5:
                raise ApiError(f"{k.title()} is not valid (max 5 lines).")
            s[k] = [str(x).strip()[:100] for x in v if str(x).strip()]
        c = conn()
        for k, v in s.items():
            c.execute("INSERT OR REPLACE INTO settings (key, value) VALUES (?,?)", (k, json.dumps(v, ensure_ascii=False)))
        return db.get_settings(c)

    # ---------- local try-out only: serve the website too ----------
    if os.environ.get("SAI_DEV") == "1":
        @app.get("/uploads/<path:name>")
        def uploads(name):
            return send_from_directory(UPLOAD_DIR, name)

        @app.get("/", defaults={"path": "index.html"})
        @app.get("/<path:path>")
        def site(path):
            if path.startswith(("server/", "deploy/")) or "/." in "/" + path:
                abort(404)
            full = os.path.join(SITE_DIR, path)
            if os.path.isdir(full):
                path = path.rstrip("/") + "/index.html"
            return send_from_directory(SITE_DIR, path)


app = create_app()

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.environ.get("PORT", 8001)), debug=False)
