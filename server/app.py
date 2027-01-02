"""Sai Boutique backend: shop data, orders, and the owner's admin API.

Run in production with gunicorn (see deploy/saiboutique.service).
For a local try-out that also serves the website:  SAI_DEV=1 python app.py
"""
import csv
import datetime
import io
import json
import os
import re
import secrets
import time
import uuid
from functools import wraps

from flask import Flask, abort, g, jsonify, request, send_from_directory, session
from PIL import Image, ImageOps, UnidentifiedImageError
from werkzeug.datastructures import FileStorage
from werkzeug.exceptions import HTTPException
from werkzeug.security import check_password_hash, generate_password_hash

import customers as cust
import db
import instagram
import mailer
import payments
import shipping as delivery

os.environ.setdefault("TZ", "Asia/Kolkata")   # sales days, slide dates and needed-by dates follow Indian time
if hasattr(time, "tzset"):
    time.tzset()

HERE = os.path.dirname(os.path.abspath(__file__))
SITE_DIR = os.path.dirname(HERE)
DATA_DIR = os.path.abspath(os.environ.get("SAI_DATA_DIR", os.path.join(HERE, "data")))
UPLOAD_DIR = os.path.abspath(os.environ.get("SAI_UPLOAD_DIR", os.path.join(DATA_DIR, "uploads")))
DB_PATH = os.path.join(DATA_DIR, "shop.db")

ORDER_PREFIX = "SB-"
STATUSES = ["New", "Confirmed", "Stitching", "Packed", "Shipped", "Delivered", "Cancelled"]
NEXT_STATUS = {  # which status changes are allowed
    "New": {"Confirmed", "Cancelled"},
    "Confirmed": {"Stitching", "Packed", "Shipped", "New", "Cancelled"},
    "Stitching": {"Packed", "Confirmed", "Cancelled"},
    "Packed": {"Shipped", "Delivered", "Stitching", "Confirmed", "Cancelled"},
    "Shipped": {"Delivered", "Packed", "Cancelled"},
    "Delivered": {"Shipped"},
    "Cancelled": set(),
}
OPEN_STATUSES = ("New", "Confirmed", "Stitching", "Packed", "Shipped")
MAX_QTY = 500               # pieces in one order line
MAX_TIERS = 6
PHOTO_SIZE = (1200, 1600)   # portrait photos show the whole outfit
CATEGORY_PHOTO_SIZE = (800, 800)
SLIDE_PHOTO_SIZE = (1600, 640)  # wide banner, 5:2
MAX_SLIDE_IMAGES = 10       # pictures in one slideshow
# where a slide's button may point: a page of this site (e.g. shop.html?cat=silk-sarees) or a full https:// link
SLIDE_LINK_RE = re.compile(r"^(https://[^\s<>\"']+|/?[a-z0-9_\-]+\.html(\?[A-Za-z0-9_\-=&%.,]*)?(#[A-Za-z0-9_\-]*)?)$")
MAX_ORDERS_PER_HOUR = 10
LOGIN_TRIES, LOGIN_LOCK_SECONDS = 5, 15 * 60

# smallest picture that still looks sharp on the website (width, height)
PHOTO_MIN, CATEGORY_PHOTO_MIN, SLIDE_PHOTO_MIN = (300, 400), (300, 300), (1000, 400)
SLIDE_MIN_RATIO = 1.3       # a slide's picture must be at least this much wider than high
MAX_PIXELS = 60_000_000     # refuse absurdly large images
Image.MAX_IMAGE_PIXELS = MAX_PIXELS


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
        raise ApiError(f"Please enter {label.lower().replace('pin code', 'PIN code')}.")
    if len(v) > max_len:
        raise ApiError(f"{label} is too long (max {max_len} characters).")
    return v


def integer(data, key, label, lo=0, hi=10_000_000, required=True):
    v = data.get(key)
    if v in (None, ""):
        if required:
            raise ApiError(f"Please enter {label.lower().replace('pin code', 'PIN code')}.")
        return None
    try:
        n = int(v)
        if isinstance(v, float) and v != n:
            raise ValueError
    except (TypeError, ValueError, OverflowError):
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


def kg(grams):
    """Weight in kg for people: 150 g -> "0.15 kg", 4500 g -> "4.5 kg"."""
    return f"{grams / 1000:.2f}".rstrip("0").rstrip(".") + " kg"


def purchase_price(data):
    """What the shop pays for one piece: empty, or rupees with up to 2 decimals (e.g. 12.50)."""
    v = str(data.get("cost") if data.get("cost") is not None else "").strip().replace("₹", "").replace(",", "")
    if not v:
        return None
    if not re.fullmatch(r"\d{1,7}(\.\d{1,2})?", v) or float(v) <= 0:
        raise ApiError("Purchase price must be a number like 45 or 12.50.")
    return round(float(v), 2)


def customer_email(data, key="email"):
    """An optional email address: empty, or one that looks right."""
    v = text(data, key, "Email", 0, 120, required=False).replace(" ", "")
    if v and not mailer.EMAIL_RE.match(v):
        raise ApiError("The email address doesn't look right. Please check it.")
    return v


def delivery_quote_for(s, pin, weight_g, subtotal):
    """The delivery charge for an order, the way the owner set it: one fixed charge, or by PIN code and weight."""
    free = int(s.get("freeShippingAbove", 0) or 0)
    if s.get("deliveryMode") == "zones":
        return delivery.quote(shipping_config(s), pin, weight_g, subtotal, free)
    return delivery.flat_quote(int(s.get("shippingFee", 0) or 0), weight_g, subtotal, free)


def shipping_config(s):
    """The saved delivery settings, with the defaults for anything missing."""
    return delivery.normalize(s.get("shipping"))


# A sale counts once the money is in, on the day it was marked as paid. Cancelled orders don't count.
SOLD = "status!='Cancelled' AND payment_status='Paid' AND paid_at>=? AND paid_at<?"
REPORT_DAILY_DAYS = 62      # shorter reports show each day, longer ones each month
REPORT_MAX_DAYS = 5 * 366


def day_range(first, last):
    """The times from the start of the first day up to the start of the day after the last one."""
    return tuple(int(time.mktime(d.timetuple())) for d in (first, last + datetime.timedelta(days=1)))


def months_back(month_start, n):
    y, m = divmod(month_start.year * 12 + month_start.month - 1 - n, 12)
    return datetime.date(y, m + 1, 1)


def report_date(key, label, data=None):
    try:
        d = datetime.date.fromisoformat((request.args if data is None else data).get(key, ""))
    except (TypeError, ValueError):
        raise ApiError(f"{label}: please choose a date.")
    if not 2000 <= d.year <= 2100:
        raise ApiError(f"{label}: please choose a date.")
    return d


def today():
    return datetime.date.today()


# ---------------------------------------------------------------- bulk prices

def unit_price(tiers, qty):
    """Price per piece for this many pieces: the lowest price whose quantity is reached.
    """
    price = tiers[0]["price"]
    for t in tiers:
        if qty >= t["min"]:
            price = t["price"]
    return price


def price_levels(p):
    """[{"min": 1, "price": price for 1 piece}, then the bulk discounts]"""
    return [{"min": 1, "price": p["price"]}] + json.loads(p["tiers"] or "[]")


def clean_tiers(raw):
    """The owner's prices: the price for 1 piece, then up to 5 bulk discounts ("50 or more: ₹75 each").
    Discounts must be for more pieces and a lower price; one with the same price as the row before
    changes nothing, so it is left out."""
    if not isinstance(raw, list) or not raw:
        raise ApiError("Please enter the price for 1 piece.")
    if len(raw) > MAX_TIERS:
        raise ApiError(f"Up to {MAX_TIERS - 1} bulk discounts are allowed.")
    tiers = []
    for i, t in enumerate(raw):
        if not isinstance(t, dict):
            raise ApiError("Prices are not valid.")
        label = "the price for 1 piece" if i == 0 else f"bulk discount {i}"
        tiers.append({"min": integer(t, "min", f"Number of pieces in {label}", 1, MAX_QTY),
                      "price": integer(t, "price", f"Price in {label}", 1, 1_000_000)})
    tiers.sort(key=lambda t: t["min"])
    if tiers[0]["min"] != 1:
        raise ApiError("Please enter the price for 1 piece.")
    kept = [tiers[0]]
    for t in tiers[1:]:
        last = kept[-1]
        if t["min"] == last["min"]:
            raise ApiError(f"Two prices are both for {t['min']} pieces or more.")
        if t["price"] > last["price"]:
            raise ApiError(f"The price for {t['min']} or more pieces (₹{t['price']}) should be lower than "
                           f"₹{last['price']}, the price for fewer pieces.")
        if t["price"] < last["price"]:
            kept.append(t)
    return kept


# ---------------------------------------------------------------- data shaping

def product_rows(where="1=1", args=()):
    c = conn()
    rows = c.execute(f"SELECT * FROM products WHERE {where} ORDER BY id", args).fetchall()
    if not rows:
        return []
    ids = [r["id"] for r in rows]
    marks = ",".join("?" * len(ids))
    images, stock = {}, {}
    for r in c.execute(f"SELECT id, product_id, path, size FROM product_images WHERE product_id IN ({marks}) ORDER BY sort, id", ids):
        images.setdefault(r["product_id"], []).append({"id": r["id"], "path": r["path"], "size": r["size"]})
    for r in c.execute(f"SELECT product_id, size, qty FROM stock WHERE product_id IN ({marks}) ORDER BY sort, size", ids):
        stock.setdefault(r["product_id"], []).append((r["size"], r["qty"]))
    out = []
    for r in rows:
        st = stock.get(r["id"], [])
        imgs = images.get(r["id"], [])
        tiers = price_levels(r)
        out.append({
            "id": r["id"], "name": r["name"], "cat": r["cat"],
            # price = the price for 1 piece; bestPrice = the lowest bulk price
            "tiers": tiers, "price": tiers[0]["price"], "bestPrice": tiers[-1]["price"], "mrp": r["mrp"],
            "tag": r["tag"], "featured": bool(r["featured"]), "active": bool(r["active"]),
            "fabric": r["fabric"], "colour": r["colour"], "desc": r["description"],
            "details": json.loads(r["details"] or "[]"),
            "sizes": [v for v, _ in st] if r["sized"] else None, "optionKind": r["option_kind"],
            "stock": {v: q for v, q in st},
            "soldOut": sum(q for _, q in st) == 0,
            "custom": bool(r["custom"]), "customLabel": r["custom_label"], "customMax": r["custom_max"],
            "customExtra": r["custom_extra"], "makeDays": r["make_days"], "festival": bool(r["festival"]),
            "weightG": r["weight_g"],
            "cost": r["cost"],   # purchase price: admin only (public_product removes it)
            "img": imgs[0]["path"] if imgs else "/images/brand/icon.svg",
            "images": imgs,
            "createdAt": r["created_at"], "updatedAt": r["updated_at"],
        })
    return out


def public_product(p):
    p = {k: v for k, v in p.items() if k not in ("active", "createdAt", "updatedAt", "cost")}   # cost = purchase price, never public
    # photoOf: colour -> index of its first photo, so the shop can show it when that colour is picked
    p["photoOf"] = {}
    for n, i in enumerate(p["images"]):
        if i["size"] and i["size"] in (p["sizes"] or []):
            p["photoOf"].setdefault(i["size"], n)
    p["images"] = [i["path"] for i in p["images"]]
    return p


def public_settings(s):
    return {k: s[k] for k in db.DEFAULT_SETTINGS if k not in ("lowStockAt", "upiId", "shipping")}


MAX_INSTA = 8   # Instagram posts in the footer
INSTA_PHOTO_SIZE, INSTA_PHOTO_MIN = (480, 480), (150, 150)


def insta_rows(c):
    return [dict(r) for r in c.execute("SELECT * FROM insta_posts ORDER BY sort, id")]


def public_insta(c):
    """The footer's posts, plus the shop's Instagram page and YouTube channel read from them."""
    rows = insta_rows(c)
    handle = next((r["handle"] for r in rows if r["handle"] and r["kind"] != "youtube"), "")
    channel = next((r["handle"] for r in rows if r["handle"] and r["kind"] == "youtube"), "")
    return {"handle": handle, "profile": f"https://www.instagram.com/{handle}/" if handle else "",
            "channel": channel, "youtube": f"https://www.youtube.com/{channel}" if channel else "",
            "posts": [{"url": r["url"], "img": r["img"], "kind": r["kind"]} for r in rows if r["img"]]}


def slide_images(sid, admin=False):
    rows = conn().execute("SELECT id, path FROM slide_images WHERE slide_id=? ORDER BY sort, id", (sid,))
    return [{"id": r["id"], "path": r["path"]} if admin else r["path"] for r in rows]


def slide_dict(r, admin=False):
    """A slideshow: one title, line, button and dates, shown over each of its pictures in turn."""
    d = {"id": r["id"], "title": r["title"], "subtitle": r["subtitle"], "buttonText": r["button_text"],
         "link": r["link"], "startDate": r["start_date"], "endDate": r["end_date"],
         "images": slide_images(r["id"], admin)}
    if admin:
        t = today().isoformat()
        d["active"] = bool(r["active"])
        d["kind"] = r["kind"]
        d["status"] = ("Default" if r["kind"] == "default" else "Hidden" if not r["active"] else
                       "Scheduled" if r["start_date"] and r["start_date"] > t else
                       "Ended" if r["end_date"] and r["end_date"] < t else "Showing")
    return d


def live_slides():
    """Seasonal slideshows switched on whose dates include today (an empty date = no limit on that side)."""
    t = today().isoformat()
    rows = conn().execute("""SELECT * FROM slides WHERE kind='season' AND active=1 AND (start_date='' OR start_date<=?)
                             AND (end_date='' OR end_date>=?) ORDER BY sort, id""", (t, t))
    return [d for d in (slide_dict(r) for r in rows) if d["images"]]


def default_slides():
    """The slideshow shown when no seasonal one is on."""
    r = conn().execute("SELECT * FROM slides WHERE kind='default' ORDER BY id LIMIT 1").fetchone()
    return slide_dict(r) if r else None


def slugify(name):
    s = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return s[:40].strip("-") or "category"


def order_dict(o, items=True, events=False):
    d = {k: o[k] for k in o.keys()}
    if items:
        d["items"] = [dict(r) for r in conn().execute("SELECT * FROM order_items WHERE order_id=? ORDER BY id", (o["id"],))]
    if events:
        d["events"] = [dict(r) for r in conn().execute(
            "SELECT text, created_at FROM order_events WHERE order_id=? ORDER BY id", (o["id"],))]
    return d


def option_text(size, kind="size"):
    return "" if size == db.NO_SIZE else f"Size {size}" if kind == "size" else size


def line_label(name, size, custom_text="", kind="size"):
    out = name + ("" if size == db.NO_SIZE else f" ({option_text(size, kind)})")
    return out + (f' – stitching: "{custom_text}"' if custom_text else "")


# ---------------------------------------------------------------- admin auth

# Admin pages a staff user can be given (the same keys as the admin menu). The owner has all of them plus Users.
PAGES = ["dash", "orders", "customers", "reports", "products", "inventory", "categories", "slides", "delivery", "settings"]
ANY = "any"          # every logged-in user
OWNER = "owner"      # owners only


def page_needed(path, method):
    """Which page an admin API call belongs to: a set of pages (any one of them is enough), ANY or OWNER."""
    part = path[len("/api/admin/"):].split("/")[0]
    read = method in ("GET", "HEAD")
    if part in ("me", "dashboard"):   # the dashboard answer is cut down to what the user may see
        return ANY
    if part in ("users", "password"):   # only the owner changes passwords (staff get theirs from the owner)
        return OWNER
    if part in ("categories", "settings") and read:   # shop name and category names are needed on every page
        return ANY
    if part == "categories":
        return {"categories"}
    if part == "products":
        return {"products", "inventory"} if read else {"products"}
    if part == "stock":
        return {"inventory"}
    if part == "instagram":   # the footer posts are set on the Settings page
        return {"settings"}
    if part == "reports":
        return {"reports"}
    return {part} if part in PAGES else OWNER


def admin_pages(row):
    """The pages this admin may open."""
    if row["role"] == "owner":
        return list(PAGES)
    try:
        pages = json.loads(row["pages"] or "[]")
    except ValueError:
        pages = []
    return [p for p in PAGES if p in pages]


def current_admin():
    aid = session.get("admin_id")
    return conn().execute("SELECT * FROM admins WHERE id=?", (aid,)).fetchone() if aid else None


def is_owner():
    row = current_admin()
    return bool(row) and row["role"] == "owner"


def can(page):
    row = current_admin()
    return bool(row) and page in admin_pages(row)


def admin_required(f):
    @wraps(f)
    def wrapper(*a, **kw):
        row = current_admin()
        if not row:
            session.clear()
            raise ApiError("Please log in.", 401)
        if request.method not in ("GET", "HEAD") and request.headers.get("X-CSRF-Token") != session.get("csrf"):
            raise ApiError("Your session has expired. Please refresh the page.", 403)
        need = page_needed(request.path, request.method)
        if need == OWNER and row["role"] != "owner" or isinstance(need, set) and not need & set(admin_pages(row)):
            raise ApiError("You don't have access to this page. Ask the shop owner.", 403)
        return f(*a, **kw)
    return wrapper


# ---------------------------------------------------------------- photos

TOO_MANY_PIXELS = "This picture has too many pixels{0}. Please make it smaller, for example 4000 × 3000, and add it again."


def save_photo(file_storage, size=PHOTO_SIZE, smallest=PHOTO_MIN, min_ratio=0):
    """Checks a photo, crops it to size and saves it. Each problem has its own message, so the owner knows what to change."""
    head = file_storage.stream.read(32)
    if not head:
        raise ApiError("This file is empty. Please choose another photo.")
    if head[4:8] == b"ftyp" and head[8:12] in (b"heic", b"heix", b"hevc", b"heim", b"heis", b"mif1", b"msf1"):
        raise ApiError("This is an iPhone HEIC photo, which websites can't show. Please save it as JPG and add it again.")
    file_storage.stream.seek(0)
    try:
        im = Image.open(file_storage.stream)
    except Image.DecompressionBombError:
        raise ApiError(TOO_MANY_PIXELS.format(""))
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError):
        raise ApiError("This file isn't a photo we can use. Please choose a JPG, PNG or WebP picture.")
    if im.width * im.height > MAX_PIXELS:
        raise ApiError(TOO_MANY_PIXELS.format(f" ({im.width} × {im.height})"))
    try:
        im.verify()  # checks it's a real image file
        file_storage.stream.seek(0)
        im = ImageOps.exif_transpose(Image.open(file_storage.stream))  # phone photos taken sideways
        im = im.convert("RGB")
    except (OSError, SyntaxError, ValueError):
        raise ApiError("This photo file is damaged or incomplete. Please save the photo again, or choose another one.")
    (w, h), (min_w, min_h) = im.size, smallest
    if w < h * min_ratio:
        raise ApiError(f"This picture is {w} × {h} pixels, which is too {'tall' if h > w else 'square'} for a slide. "
                       f"Please use a wide picture, best {size[0]} × {size[1]}.")
    if w < min_w or h < min_h:
        raise ApiError(f"This picture is too small: {w} × {h} pixels. It must be at least {min_w} × {min_h}, best {size[0]} × {size[1]}.")
    im = ImageOps.fit(im, size, Image.LANCZOS, centering=(0.5, 0.45 if size == PHOTO_SIZE else 0.3 if size == CATEGORY_PHOTO_SIZE else 0.5))  # keep faces in the picture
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
            msg = {413: "This photo file is too big. It must be under 12 MB.", 404: "Not found.", 405: "Not allowed.",
                   500: "The shop server had a problem, so this was not saved. Please try again."}.get(e.code, e.description)
            return jsonify(error=msg), e.code
        return e

    @app.after_request
    def no_cache_api(resp):
        if request.path.startswith("/api/") and "Cache-Control" not in resp.headers:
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
        cats = [dict(r) for r in c.execute("SELECT slug, name, note, img FROM categories WHERE active=1 ORDER BY sort, name")]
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
        return {"settings": public_settings(db.get_settings(c)), "categories": cats, "products": prods,
                "slides": live_slides(), "defaultSlides": default_slides(), "instagram": public_insta(c)}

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
        email = customer_email(cust)
        if not re.fullmatch(r"\d{6}", pincode):
            raise ApiError("Please enter a 6-digit PIN code.")
        occasion = text(cust, "occasion", "Occasion", 0, 60, required=False)
        event_date = text(cust, "eventDate", "Needed-by date", 0, 10, required=False)
        if event_date:
            try:
                d = datetime.date.fromisoformat(event_date)
            except ValueError:
                raise ApiError("Please choose a valid needed-by date.")
            if d < today():
                raise ApiError("The needed-by date is in the past. Please check it.")
            if d > today() + datetime.timedelta(days=400):
                raise ApiError("The needed-by date is too far away. Please message us on WhatsApp.")
        notes = text(cust, "notes", "Notes", 0, 500, required=False)
        pay_pref = cust.get("payPref", "COD")
        if pay_pref not in payments.PAY_PREFS:
            raise ApiError("Please choose a payment option.")

        raw = data.get("items")
        if not isinstance(raw, list) or not raw:
            raise ApiError("Your cart is empty.")
        if len(raw) > 30:
            raise ApiError("Too many lines in one order. Please contact us on WhatsApp.")
        wanted = {}  # (pid, size, custom_text) -> qty
        for it in raw:
            if not isinstance(it, dict):
                raise ApiError("Cart item is not valid.")
            pid = integer(it, "id", "Product", 1)
            qty = integer(it, "qty", "Quantity", 1, MAX_QTY)
            size = it.get("size") or db.NO_SIZE
            if not isinstance(size, str) or len(size) > 30:
                raise ApiError("Option is not valid.")
            custom_text = text(it, "custom", "Measurements", 0, 200, required=False)
            key = (pid, size, custom_text)
            wanted[key] = wanted.get(key, 0) + qty

        ok, wait = throttle_hit("order:" + client_ip(), MAX_ORDERS_PER_HOUR, 3600)
        if not ok:
            raise ApiError(f"Too many orders from this connection. Please try again in {wait // 60 + 1} minutes "
                           "or message us on WhatsApp.", 429)

        c = conn()
        s = db.get_settings(c)
        t = db.now()
        c.execute("BEGIN IMMEDIATE")  # locks stock while we check and reduce it
        try:
            products, per_product, per_stock = {}, {}, {}
            for (pid, size, custom_text), qty in wanted.items():
                p = products.get(pid) or c.execute("SELECT * FROM products WHERE id=? AND active=1", (pid,)).fetchone()
                if not p:
                    raise ApiError("A product in your cart is no longer available. Please remove it and try again.", 409,
                                   productId=pid, size=size, available=0)
                products[pid] = p
                if p["sized"] and size == db.NO_SIZE:
                    raise ApiError(f"Please choose a {p['option_kind']} for {p['name']}.", 409, productId=pid,
                                   size=size, available=0)
                if custom_text and not p["custom"]:
                    raise ApiError(f"{p['name']} can't be stitched to measure.")
                if len(custom_text) > p["custom_max"]:
                    raise ApiError(f"The measurements for {p['name']} are too long (max {p['custom_max']} characters).")
                per_product[pid] = per_product.get(pid, 0) + qty
                per_stock[(pid, size)] = per_stock.get((pid, size), 0) + qty

            for (pid, size), qty in per_stock.items():
                p = products[pid]
                st = c.execute("SELECT qty FROM stock WHERE product_id=? AND size=?", (pid, size)).fetchone()
                if not st and size != db.NO_SIZE:
                    raise ApiError(f"{option_text(size, p['option_kind'])} is not available for {p['name']}.", 409, productId=pid, size=size, available=0)
                have = st["qty"] if st else 0
                if have < qty:
                    label = line_label(p["name"], size, kind=p["option_kind"])
                    msg = (f"Sorry, {label} is sold out." if have == 0 else
                           f"Sorry, we have only {have} pieces of {label} right now. Please reduce the quantity "
                           "or message us on WhatsApp.")
                    raise ApiError(msg, 409, productId=pid, size=size, available=have)

            # bulk price per product, from all its pieces in the order (all colours together)
            prices = {pid: unit_price(price_levels(products[pid]), n) for pid, n in per_product.items()}

            lines, subtotal = [], 0
            for (pid, size, custom_text), qty in wanted.items():
                # the chosen colour's photo, or the main one
                img = c.execute("SELECT path FROM product_images WHERE product_id=? "
                                "ORDER BY (size!='' AND size=?) DESC, sort, id LIMIT 1", (pid, size)).fetchone()
                # stitched pieces cost the bulk price plus the stitching charge
                price = prices[pid] + (products[pid]["custom_extra"] if custom_text else 0)
                lines.append((products[pid], size, custom_text, qty, price, img["path"] if img else ""))
                subtotal += price * qty
            min_value = int(s.get("minOrderValue", 0) or 0)
            if subtotal < min_value:
                raise ApiError(f"The minimum order value is {rupee(min_value)}. Your cart comes to {rupee(subtotal)}.")
            # delivery charge from the customer's PIN code zone and the order's weight
            weight = sum(p["weight_g"] * qty for p, _v, _c, qty, _pr, _i in lines)
            dq = delivery_quote_for(s, pincode, weight, subtotal)
            if not dq["ok"]:
                raise ApiError(dq["error"])
            shipping = dq["charge"]
            total = subtotal + shipping
            has_custom = 1 if any(l[2] for l in lines) else 0
            cur = c.execute(
                """INSERT INTO orders (status, customer_name, phone, address, city, pincode, occasion, event_date, notes,
                   has_custom, pay_pref, subtotal, shipping, total, weight_g, ship_zone, email, created_at, updated_at)
                   VALUES ('New',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                (name, phone, address, city, pincode, occasion, event_date, notes, has_custom, pay_pref,
                 subtotal, shipping, total, dq["weightG"], dq["zone"], email, t, t))
            oid = cur.lastrowid
            number = f"{ORDER_PREFIX}{1000 + oid}"
            c.execute("UPDATE orders SET number=? WHERE id=?", (number, oid))
            for p, size, custom_text, qty, price, img in lines:
                c.execute("""INSERT INTO order_items (order_id, product_id, name, size, custom_text, option_kind, price, qty, img)
                             VALUES (?,?,?,?,?,?,?,?,?)""", (oid, p["id"], p["name"], size, custom_text, p["option_kind"], price, qty, img))
            for (pid, size), qty in per_stock.items():
                c.execute("UPDATE stock SET qty=qty-? WHERE product_id=? AND size=?", (qty, pid, size))
                c.execute("INSERT INTO stock_moves (product_id, size, change, reason, order_id, created_at) VALUES (?,?,?,?,?,?)",
                          (pid, size, -qty, f"Order {number}", oid, t))
            c.execute("INSERT INTO order_events (order_id, text, created_at) VALUES (?,?,?)", (oid, "Order placed on the website", t))
            c.execute("COMMIT")
        except Exception:
            c.execute("ROLLBACK")
            raise

        msg = [f"Hello {s.get('shopName', 'there')}! I placed order {number} on the website:", ""]
        for p, size, custom_text, qty, price, _ in lines:
            msg.append(f"• {line_label(p['name'], size, custom_text, p['option_kind'])} × {qty} @ {rupee(price)} = {rupee(price * qty)}")
        msg += ["", f"Items: {rupee(subtotal)}",
                f"Delivery{' (' + dq['zone'] + ')' if dq['zone'] else ''}: " + (rupee(shipping) if shipping else "free"),
                f"Total: {rupee(total)}"]
        if occasion or event_date:
            msg.append("Needed for: " + " on ".join(x for x in (occasion, event_date) if x))
        msg += [f"Payment: {pay_pref}", f"Name: {name}", f"Phone: {phone}", f"Address: {address}, {city} – {pincode}", "Please confirm my order."]
        return {"number": number, "subtotal": subtotal, "shipping": shipping, "total": total, "hasCustom": bool(has_custom),
                "delivery": dq,
                "whatsappText": "\n".join(msg)}, 201

    @app.post("/api/delivery-quote")
    def delivery_quote():
        """The delivery charge for the customer's cart and PIN code, shown at checkout before the order is placed.
        The order itself is priced again on the server when it is placed."""
        data = body()
        raw = data.get("items")
        if not isinstance(raw, list) or not raw or len(raw) > 30:
            raise ApiError("Your cart is empty.")
        c = conn()
        per_product, stitched, weight = {}, {}, 0
        rows = {}
        for it in raw:
            if not isinstance(it, dict):
                raise ApiError("Cart item is not valid.")
            pid, qty = integer(it, "id", "Product", 1), integer(it, "qty", "Quantity", 1, MAX_QTY)
            p = rows.get(pid) or c.execute("SELECT * FROM products WHERE id=? AND active=1", (pid,)).fetchone()
            if not p:
                continue
            rows[pid] = p
            per_product[pid] = per_product.get(pid, 0) + qty
            if it.get("custom") and p["custom"]:
                stitched[pid] = stitched.get(pid, 0) + qty
            weight += p["weight_g"] * qty
        subtotal = sum(unit_price(price_levels(rows[pid]), n) * n + rows[pid]["custom_extra"] * stitched.get(pid, 0)
                       for pid, n in per_product.items())
        s = db.get_settings(c)
        return delivery_quote_for(s, str(data.get("pin") or "").strip(), weight, subtotal)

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
        return me_dict(row)

    @app.post("/api/admin/logout")
    def logout():
        session.clear()
        return {"ok": True}

    @app.get("/api/admin/me")
    @admin_required
    def me():
        return me_dict(current_admin())

    def me_dict(row):
        return {"username": row["username"], "csrf": session["csrf"], "role": row["role"], "pages": admin_pages(row)}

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

    # ---------- admin: users (owner only) ----------

    def user_dict(r):
        return {"id": r["id"], "username": r["username"], "role": r["role"], "pages": admin_pages(r),
                "createdAt": r["created_at"], "me": r["id"] == session.get("admin_id")}

    def user_fields(data):
        role = data.get("role", "staff")
        if role not in ("owner", "staff"):
            raise ApiError("Access is not valid.")
        pages = data.get("pages") or []
        if not isinstance(pages, list) or any(p not in PAGES for p in pages):
            raise ApiError("The pages chosen are not valid. Please refresh and try again.")
        if role == "staff" and not pages:
            raise ApiError("Please tick at least one page this user can open.")
        return role, json.dumps([p for p in PAGES if p in pages] if role == "staff" else [])

    def new_password(data, key="password"):
        pw = data.get(key) or ""
        if not isinstance(pw, str) or len(pw) < 8:
            raise ApiError("The password must be at least 8 characters.")
        return generate_password_hash(pw)

    def owners_left(c, without_id):
        return c.execute("SELECT COUNT(*) FROM admins WHERE role='owner' AND id!=?", (without_id,)).fetchone()[0]

    @app.get("/api/admin/users")
    @admin_required
    def list_users():
        return {"users": [user_dict(r) for r in conn().execute("SELECT * FROM admins ORDER BY role='staff', username")],
                "pages": PAGES}

    @app.post("/api/admin/users")
    @admin_required
    def create_user():
        data = body()
        username = text(data, "username", "Username", 3, 30).lower()
        if not re.fullmatch(r"[a-z0-9._-]{3,30}", username):
            raise ApiError("A username can use only letters, numbers, dot, dash and underscore (3 to 30), no spaces.")
        role, pages = user_fields(data)
        pw_hash = new_password(data)
        c = conn()
        if c.execute("SELECT 1 FROM admins WHERE username=?", (username,)).fetchone():
            raise ApiError(f'The username "{username}" is already used. Please pick another.')
        cur = c.execute("INSERT INTO admins (username, pw_hash, created_at, role, pages) VALUES (?,?,?,?,?)",
                        (username, pw_hash, db.now(), role, pages))
        return user_dict(c.execute("SELECT * FROM admins WHERE id=?", (cur.lastrowid,)).fetchone()), 201

    @app.put("/api/admin/users/<int:uid>")
    @admin_required
    def update_user(uid):
        data = body()
        c = conn()
        row = c.execute("SELECT * FROM admins WHERE id=?", (uid,)).fetchone()
        if not row:
            raise ApiError("User not found.", 404)
        role, pages = user_fields(data)
        if row["role"] == "owner" and role != "owner":
            if uid == session.get("admin_id"):
                raise ApiError("You can't take away your own full access. Another owner can do that.")
            if not owners_left(c, uid):
                raise ApiError("The shop needs at least one user with full access.")
        c.execute("UPDATE admins SET role=?, pages=? WHERE id=?", (role, pages, uid))
        if data.get("password"):
            c.execute("UPDATE admins SET pw_hash=? WHERE id=?", (new_password(data), uid))
        return user_dict(c.execute("SELECT * FROM admins WHERE id=?", (uid,)).fetchone())

    @app.delete("/api/admin/users/<int:uid>")
    @admin_required
    def delete_user(uid):
        c = conn()
        row = c.execute("SELECT * FROM admins WHERE id=?", (uid,)).fetchone()
        if not row:
            raise ApiError("User not found.", 404)
        if uid == session.get("admin_id"):
            raise ApiError("You can't delete yourself.")
        if row["role"] == "owner" and not owners_left(c, uid):
            raise ApiError("The shop needs at least one user with full access.")
        c.execute("DELETE FROM admins WHERE id=?", (uid,))
        return {"deleted": True}

    # ---------- admin: customers (for offers) ----------

    OFFER_DEFAULT = ("Hi {name} 🙏\nSpecial offer from {shop} 🛍️\n[Write your offer here, e.g. 10% off on silk sarees till 15 Jan]\n"
                     "See our collection: {link}\n\nReply STOP if you don't want offers.")

    def sync_customers(c):
        """Adds everyone who ordered on the website to the list, and fills empty details from their newest order."""
        known = {r["phone"]: r for r in c.execute("SELECT * FROM customers")}
        newest = {}
        for o in c.execute("SELECT customer_name, phone, email, city, created_at FROM orders ORDER BY id"):
            k = cust.phone_key(o["phone"])
            if k:
                newest[k] = o
        t = db.now()
        for k, o in newest.items():
            row = known.get(k)
            if not row:
                c.execute("""INSERT INTO customers (phone, name, email, city, source, created_at, updated_at)
                             VALUES (?,?,?,?, 'website', ?, ?)""", (k, o["customer_name"], o["email"], o["city"], o["created_at"], t))
            elif any(not row[f] and o[g] for f, g in (("name", "customer_name"), ("email", "email"), ("city", "city"))):
                c.execute("""UPDATE customers SET name=CASE WHEN name='' THEN ? ELSE name END,
                             email=CASE WHEN email='' THEN ? ELSE email END, city=CASE WHEN city='' THEN ? ELSE city END,
                             updated_at=? WHERE id=?""", (o["customer_name"], o["email"], o["city"], t, row["id"]))

    def offer_info(c):
        s = db.get_settings(c)
        return {"message": s.get("offerMessage") or OFFER_DEFAULT, "since": s.get("offerSince") or 0}

    def customer_list(c):
        """Every customer with their order count, money spent (cancelled orders left out) and last order time."""
        sync_customers(c)
        stats = {}
        for o in c.execute("SELECT id, phone, total, status, created_at FROM orders"):
            k = cust.phone_key(o["phone"])
            if not k:
                continue
            st = stats.setdefault(k, {"orders": 0, "spent": 0, "lastOrder": 0})
            if o["status"] != "Cancelled":
                st["orders"] += 1
                st["spent"] += o["total"]
            st["lastOrder"] = max(st["lastOrder"], o["created_at"])
        out = []
        for r in c.execute("SELECT * FROM customers ORDER BY name COLLATE NOCASE, phone"):
            d = {"id": r["id"], "phone": r["phone"], "wa": cust.wa_number(r["phone"]), "name": r["name"], "email": r["email"],
                 "city": r["city"], "notes": r["notes"], "source": r["source"], "noOffers": bool(r["no_offers"]),
                 "offerSentAt": r["offer_sent_at"], "createdAt": r["created_at"]}
            d.update(stats.get(r["phone"], {"orders": 0, "spent": 0, "lastOrder": 0}))
            out.append(d)
        return out

    def pick_customers(rows, show, q, since):
        if show == "todo":
            rows = [r for r in rows if not r["noOffers"] and (r["offerSentAt"] < since or not since)]
        elif show == "sent":
            rows = [r for r in rows if r["offerSentAt"] >= since and since]
        elif show == "stop":
            rows = [r for r in rows if r["noOffers"]]
        elif show == "buyers":
            rows = [r for r in rows if r["orders"]]
        elif show == "old":
            rows = [r for r in rows if r["source"] != "website"]
        if q:
            ql, qd = q.lower(), re.sub(r"\D", "", q)
            rows = [r for r in rows if ql in r["name"].lower() or ql in r["city"].lower() or ql in r["email"].lower()
                    or (qd and qd in r["phone"])]
        return rows

    @app.get("/api/admin/customers")
    @admin_required
    def list_customers():
        c = conn()
        offer = offer_info(c)
        rows = customer_list(c)
        counts = {"all": len(rows), "todo": len(pick_customers(rows, "todo", "", offer["since"])),
                  "sent": len(pick_customers(rows, "sent", "", offer["since"])), "stop": sum(r["noOffers"] for r in rows),
                  "buyers": sum(1 for r in rows if r["orders"]), "old": sum(1 for r in rows if r["source"] != "website")}
        rows = pick_customers(rows, request.args.get("show", ""), request.args.get("q", "").strip(), offer["since"])
        if request.args.get("sort") == "spent":
            rows.sort(key=lambda r: -r["spent"])
        elif request.args.get("sort") == "recent":
            rows.sort(key=lambda r: -max(r["lastOrder"], r["createdAt"]))
        per = integer(request.args, "per", "Customers per page", 1, 100, required=False) or 20
        pages = max(1, -(-len(rows) // per))
        page = min(pages, integer(request.args, "page", "Page", 1, 1_000_000, required=False) or 1)
        return {"customers": rows[(page - 1) * per:page * per], "total": len(rows), "page": page, "pages": pages, "per": per,
                "counts": counts, "offer": offer}

    @app.get("/api/admin/customers/export")
    @admin_required
    def export_customers():
        c = conn()
        offer = offer_info(c)
        rows = pick_customers(customer_list(c), request.args.get("show", ""), request.args.get("q", "").strip(), offer["since"])
        buf = io.StringIO()
        w = csv.writer(buf)
        if request.args.get("format") == "google":
            return google_contacts(rows, buf, w)
        w.writerow(["Name", "Phone", "WhatsApp", "Email", "City", "Orders", "Total spent (Rs)", "Last order", "Wants offers",
                    "Offer sent", "From", "Notes"])
        date = lambda t: datetime.datetime.fromtimestamp(t).strftime("%d-%m-%Y") if t else ""
        safe = lambda v: "'" + v if v[:1] in ("=", "+", "-", "@") else v   # Excel must not run a cell as a formula
        for r in rows:
            w.writerow([safe(r["name"]), r["phone"], r["wa"], safe(r["email"]), safe(r["city"]), r["orders"], r["spent"],
                        date(r["lastOrder"]), "No" if r["noOffers"] else "Yes", date(r["offerSentAt"]),
                        {"website": "Website order", "import": "Imported", "added": "Added by hand"}.get(r["source"], r["source"]),
                        safe(r["notes"])])
        name = f"customers-{today().isoformat()}.csv"
        return app.response_class("\ufeff" + buf.getvalue(), mimetype="text/csv",
                                  headers={"Content-Disposition": f'attachment; filename="{name}"', "Cache-Control": "no-store"})

    def google_contacts(rows, buf, w):
        """A file for contacts.google.com → Import: the customers reach the shop phone's contacts (and WhatsApp).
        Customers who don't want offers are left out. Every contact gets the label '<shop> customers'."""
        label = f"{db.get_settings(conn()).get('shopName') or 'Shop'} customers".replace(":::", " ")
        w.writerow(["First Name", "Last Name", "Notes", "Labels", "E-mail 1 - Label", "E-mail 1 - Value", "Phone 1 - Label", "Phone 1 - Value"])
        for r in rows:
            if r["noOffers"]:
                continue
            parts = r["name"].split(" ", 1) if r["name"] else ["Customer " + r["phone"][-4:]]
            w.writerow([parts[0], parts[1] if len(parts) > 1 else "", r["city"], f"* myContacts ::: {label}",
                        "Home" if r["email"] else "", r["email"], "Mobile", "+" + r["wa"]])
        name = f"google-contacts-{today().isoformat()}.csv"
        return app.response_class(buf.getvalue(), mimetype="text/csv",
                                  headers={"Content-Disposition": f'attachment; filename="{name}"', "Cache-Control": "no-store"})

    def customer_fields(data):
        name = text(data, "name", "Name", 0, 80, required=False)
        email = customer_email(data) if data.get("email") else ""
        city = text(data, "city", "City", 0, 60, required=False)
        notes = text(data, "notes", "Notes", 0, 300, required=False)
        return name, email, city, notes

    def has_orders(c, key):
        return any(cust.phone_key(o["phone"]) == key for o in c.execute("SELECT phone FROM orders"))

    def get_customer(c, cid):
        row = c.execute("SELECT * FROM customers WHERE id=?", (cid,)).fetchone()
        if not row:
            raise ApiError("Customer not found.", 404)
        return row

    def one_customer(c, cid):
        row = get_customer(c, cid)
        d = next(r for r in customer_list(c) if r["id"] == cid)
        orders = c.execute("SELECT id, number, status, total, created_at, phone FROM orders ORDER BY id DESC")
        d["orderList"] = [{"id": o["id"], "number": o["number"], "status": o["status"], "total": o["total"],
                           "created_at": o["created_at"]} for o in orders if cust.phone_key(o["phone"]) == row["phone"]]
        return d

    @app.get("/api/admin/customers/<int:cid>")
    @admin_required
    def customer_detail(cid):
        return one_customer(conn(), cid)

    @app.post("/api/admin/customers")
    @admin_required
    def add_customer():
        data = body()
        key = cust.phone_key(text(data, "phone", "Phone number", 10, 20))
        if not key:
            raise ApiError("Please enter a valid phone number (10 digits, or with the country code).")
        name, email, city, notes = customer_fields(data)
        c = conn()
        old = c.execute("SELECT id FROM customers WHERE phone=?", (key,)).fetchone()
        if old:
            raise ApiError("This phone number is already in the customer list.", 409, id=old["id"])
        t = db.now()
        cur = c.execute("""INSERT INTO customers (phone, name, email, city, notes, source, no_offers, created_at, updated_at)
                           VALUES (?,?,?,?,?, 'added', ?, ?, ?)""", (key, name, email, city, notes, int(bool(data.get("noOffers"))), t, t))
        return one_customer(c, cur.lastrowid), 201

    @app.put("/api/admin/customers/<int:cid>")
    @admin_required
    def update_customer(cid):
        data = body()
        c = conn()
        row = get_customer(c, cid)
        name, email, city, notes = customer_fields(data)
        key = row["phone"]
        if "phone" in data:
            key = cust.phone_key(text(data, "phone", "Phone number", 10, 20))
            if not key:
                raise ApiError("Please enter a valid phone number (10 digits, or with the country code).")
            if key != row["phone"] and has_orders(c, row["phone"]):
                raise ApiError("This customer has website orders, so the phone number can't be changed. Add the new number as a new customer.")
            if key != row["phone"] and c.execute("SELECT 1 FROM customers WHERE phone=?", (key,)).fetchone():
                raise ApiError("This phone number is already in the customer list.")
        c.execute("UPDATE customers SET phone=?, name=?, email=?, city=?, notes=?, no_offers=?, updated_at=? WHERE id=?",
                  (key, name, email, city, notes, int(bool(data.get("noOffers"))), db.now(), cid))
        return one_customer(c, cid)

    @app.delete("/api/admin/customers/<int:cid>")
    @admin_required
    def delete_customer(cid):
        c = conn()
        row = get_customer(c, cid)
        if has_orders(c, row["phone"]):
            raise ApiError("This customer has website orders, so they stay in the list. Tick \"Doesn't want offers\" instead.")
        c.execute("DELETE FROM customers WHERE id=?", (cid,))
        return {"deleted": True}

    @app.post("/api/admin/customers/<int:cid>/offer-sent")
    @admin_required
    def offer_sent(cid):
        c = conn()
        row = get_customer(c, cid)
        if row["no_offers"]:
            raise ApiError("This customer doesn't want offers.")
        t = db.now()
        c.execute("UPDATE customers SET offer_sent_at=? WHERE id=?", (t, cid))
        if not offer_info(c)["since"]:   # the first offer is sent before the message was ever saved: this offer starts now
            c.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('offerSince', ?)", (json.dumps(t),))
        return {"offerSentAt": t}

    @app.put("/api/admin/customers/offer")
    @admin_required
    def save_offer():
        data = body()
        msg = text(data, "message", "Offer message", 5, 1000)
        c = conn()
        old = offer_info(c)
        since = db.now() if data.get("newOffer") or not old["since"] else old["since"]
        for k, v in (("offerMessage", msg), ("offerSince", since)):
            c.execute("INSERT OR REPLACE INTO settings (key, value) VALUES (?,?)", (k, json.dumps(v, ensure_ascii=False)))
        return offer_info(c)

    @app.post("/api/admin/customers/import")
    @admin_required
    def import_customers():
        f = request.files.get("file")
        if not f or not f.filename:
            raise ApiError("Please choose an Excel (.xlsx) or CSV file.")
        try:
            people = cust.read_people(f.filename, f.read())
        except ValueError as e:
            raise ApiError(str(e))
        c = conn()
        known = {r["phone"]: r for r in c.execute("SELECT * FROM customers")}
        added = updated = 0
        skipped, seen, t = [], set(), db.now()
        for n, p in people:
            key = cust.phone_key(p.get("phone"))
            if not key:
                skipped.append([n, f'No valid phone number{": " + p["phone"] if p.get("phone") else ""}'])
                continue
            if key in seen:
                skipped.append([n, f"Same phone number as a row above ({key})"])
                continue
            seen.add(key)
            name = re.sub(r"\s+", " ", p.get("name") or "").strip()[:80]
            email = (p.get("email") or "").strip()[:100]
            email = email.replace(" ", "") if mailer.EMAIL_RE.match(email.replace(" ", "")) else ""
            city = re.sub(r"\s+", " ", p.get("city") or "").strip()[:60]
            notes = (p.get("notes") or "").strip()[:300]
            row = known.get(key)
            if row:   # already in the list: only fill what is empty, never overwrite
                if any(not row[k] and v for k, v in (("name", name), ("email", email), ("city", city), ("notes", notes))):
                    c.execute("""UPDATE customers SET name=CASE WHEN name='' THEN ? ELSE name END,
                                 email=CASE WHEN email='' THEN ? ELSE email END, city=CASE WHEN city='' THEN ? ELSE city END,
                                 notes=CASE WHEN notes='' THEN ? ELSE notes END, updated_at=? WHERE id=?""",
                              (name, email, city, notes, t, row["id"]))
                    updated += 1
                else:
                    skipped.append([n, f"Already in the list ({key})"])
                continue
            c.execute("""INSERT INTO customers (phone, name, email, city, notes, source, created_at, updated_at)
                         VALUES (?,?,?,?,?, 'import', ?, ?)""", (key, name, email, city, notes, t, t))
            added += 1
        return {"rows": len(people), "added": added, "updated": updated, "skipped": skipped[:200], "skippedCount": len(skipped)}

    # ---------- admin: Instagram posts in the footer ----------

    def insta_picture(data):
        return save_photo(FileStorage(stream=io.BytesIO(data), filename="instagram.jpg"), INSTA_PHOTO_SIZE, INSTA_PHOTO_MIN)

    def insta_answer(c, note=""):
        return {"posts": insta_rows(c), "max": MAX_INSTA, "note": note} | {k: v for k, v in public_insta(c).items() if k != "posts"}

    NO_PICTURE = "Added, but we couldn't get the picture. Click \"Add picture\" and choose a screenshot of the post."

    @app.get("/api/admin/instagram")
    @admin_required
    def list_insta():
        return insta_answer(conn())

    @app.post("/api/admin/instagram")
    @admin_required
    def add_insta():
        data = body()
        try:
            url, kind = instagram.parse(text(data, "url", "Instagram link", 10, 300))
        except instagram.NotAPost as e:
            raise ApiError(str(e))
        c = conn()
        if c.execute("SELECT 1 FROM insta_posts WHERE url=?", (url,)).fetchone():
            raise ApiError("This post is already in the list.")
        if c.execute("SELECT COUNT(*) FROM insta_posts").fetchone()[0] >= MAX_INSTA:
            raise ApiError(f"The footer shows up to {MAX_INSTA} posts. Delete an old one first.")
        got = instagram.fetch(url)
        img, note = "", NO_PICTURE
        if got["picture"]:
            try:
                img, note = insta_picture(got["picture"]), ""
            except ApiError:
                pass
        sort = c.execute("SELECT COALESCE(MIN(sort), 0) - 1 FROM insta_posts").fetchone()[0]   # newest first
        c.execute("INSERT INTO insta_posts (url, kind, img, handle, sort, created_at) VALUES (?,?,?,?,?,?)",
                  (url, kind, img, got["handle"], sort, db.now()))
        return insta_answer(c, note), 201

    def get_insta(c, iid):
        row = c.execute("SELECT * FROM insta_posts WHERE id=?", (iid,)).fetchone()
        if not row:
            raise ApiError("This post is not in the list any more.", 404)
        return row

    @app.post("/api/admin/instagram/<int:iid>/image")
    @admin_required
    def insta_image(iid):
        c = conn()
        row = get_insta(c, iid)
        f = request.files.get("photo")
        if not f:
            raise ApiError("Please choose a picture.")
        img = save_photo(f, INSTA_PHOTO_SIZE, INSTA_PHOTO_MIN)
        c.execute("UPDATE insta_posts SET img=? WHERE id=?", (img, iid))
        if row["img"]:
            remove_upload(row["img"])
        return insta_answer(c)

    @app.post("/api/admin/instagram/<int:iid>/refresh")
    @admin_required
    def insta_refresh(iid):
        c = conn()
        row = get_insta(c, iid)
        got = instagram.fetch(row["url"])
        if not got["picture"]:
            raise ApiError("We couldn't get the picture. Please add a screenshot of the post instead.")
        img = insta_picture(got["picture"])
        c.execute("UPDATE insta_posts SET img=?, handle=CASE WHEN ?='' THEN handle ELSE ? END WHERE id=?",
                  (img, got["handle"], got["handle"], iid))
        if row["img"]:
            remove_upload(row["img"])
        return insta_answer(c)

    @app.delete("/api/admin/instagram/<int:iid>")
    @admin_required
    def delete_insta(iid):
        c = conn()
        row = get_insta(c, iid)
        c.execute("DELETE FROM insta_posts WHERE id=?", (iid,))
        if row["img"]:
            remove_upload(row["img"])
        return insta_answer(c)

    @app.post("/api/admin/instagram/order")
    @admin_required
    def order_insta():
        ids = body().get("ids")
        c = conn()
        have = {r["id"] for r in c.execute("SELECT id FROM insta_posts")}
        if not isinstance(ids, list) or set(ids) != have or len(ids) != len(have):
            raise ApiError("The list changed meanwhile. Please refresh the page.")
        for n, iid in enumerate(ids):
            c.execute("UPDATE insta_posts SET sort=? WHERE id=?", (n, iid))
        return insta_answer(c)

    # ---------- admin: dashboard ----------

    @app.get("/api/admin/dashboard")
    @admin_required
    def dashboard():
        c = conn()
        now = today()
        month = now.replace(day=1)
        last_month_end = month - datetime.timedelta(days=1)
        year_start = months_back(month, 11)  # 12 months, counting this one
        counts = {s: 0 for s in STATUSES}
        for r in c.execute("SELECT status, COUNT(*) n FROM orders GROUP BY status"):
            counts[r["status"]] = r["n"]
        if not can("dash"):   # other pages only need the order counts (menu badge, order tabs) and the date
            return {"counts": counts if can("orders") else {s: 0 for s in STATUSES}, "todayDate": now.isoformat()}

        def sales(first, last):
            r = c.execute(f"SELECT COUNT(*) n, COALESCE(SUM(total),0) s FROM orders WHERE {SOLD}",
                          day_range(first, last)).fetchone()
            return {"orders": r["n"], "amount": r["s"]}
        unpaid = c.execute("SELECT COUNT(*) n, COALESCE(SUM(total),0) s FROM orders WHERE status NOT IN ('Cancelled') "
                           "AND payment_status!='Paid'").fetchone()
        low_at = int(db.get_settings(c).get("lowStockAt", 2))
        low = [dict(r) for r in c.execute(
            """SELECT p.id, p.name, s.size, s.qty FROM stock s JOIN products p ON p.id=s.product_id
               WHERE p.active=1 AND s.qty<=? ORDER BY s.qty, p.name LIMIT 50""", (low_at,))]
        marks = ",".join("?" * len(OPEN_STATUSES))
        soon = (today() + datetime.timedelta(days=14)).isoformat()
        upcoming = [order_dict(r, items=False) for r in c.execute(
            f"""SELECT * FROM orders WHERE status IN ({marks}) AND event_date!='' AND event_date<=?
                ORDER BY event_date, id LIMIT 20""", (*OPEN_STATUSES, soon))]
        recent = [order_dict(r, items=False) for r in c.execute("SELECT * FROM orders ORDER BY id DESC LIMIT 6")]
        return {"counts": counts, "today": sales(now, now), "month": sales(month, now),
                "lastMonth": sales(last_month_end.replace(day=1), last_month_end), "year": sales(year_start, now),
                "unpaid": {"orders": unpaid["n"], "amount": unpaid["s"]}, "lowStock": low, "lowStockAt": low_at,
                "upcoming": upcoming, "recent": recent, "todayDate": today().isoformat()}

    # ---------- admin: sales report ----------

    @app.get("/api/admin/reports/sales")
    @admin_required
    def sales_report():
        """Sales between two dates (both included), by the day the order was paid (see SOLD)."""
        first, last = report_date("from", "From date"), report_date("to", "To date")
        if first > last:
            raise ApiError("The From date must be before the To date.")
        if (last - first).days > REPORT_MAX_DAYS:
            raise ApiError("Please choose 5 years or less.")
        c = conn()
        span = day_range(first, last)
        by_month = (last - first).days >= REPORT_DAILY_DAYS
        rows, d = {}, first
        while d <= last:  # days and months without sales are shown too
            rows.setdefault(d.isoformat()[:7] if by_month else d.isoformat(), {"orders": 0, "pieces": 0, "amount": 0})
            d += datetime.timedelta(days=1)
        t = {"orders": 0, "pieces": 0, "amount": 0, "items": 0, "delivery": 0}
        methods = {}
        for o in c.execute(
                f"""SELECT paid_at, subtotal, shipping, total, payment_method,
                          (SELECT COALESCE(SUM(qty),0) FROM order_items WHERE order_id=orders.id) AS pieces
                   FROM orders WHERE {SOLD}""", span):
            paid = datetime.date.fromtimestamp(o["paid_at"]).isoformat()
            row = rows[paid[:7] if by_month else paid]
            for x in (t, row):
                x["orders"] += 1
                x["pieces"] += o["pieces"]
                x["amount"] += o["total"]
            t["items"] += o["subtotal"]
            t["delivery"] += o["shipping"]
            methods[o["payment_method"]] = methods.get(o["payment_method"], 0) + o["total"]
        # orders placed on these dates that are still waiting for the money: shown apart, not in the sales
        unpaid = c.execute("SELECT COUNT(*) n, COALESCE(SUM(total),0) s FROM orders WHERE status!='Cancelled' "
                           "AND payment_status!='Paid' AND created_at>=? AND created_at<?", span).fetchone()
        # paid on these dates but cancelled later, and the money is not marked as returned yet
        refund = c.execute("SELECT COUNT(*) n, COALESCE(SUM(total),0) s FROM orders WHERE status='Cancelled' "
                           "AND payment_status='Paid' AND paid_at>=? AND paid_at<?", span).fetchone()
        top = [dict(r) for r in c.execute(
            f"""SELECT i.product_id AS id, COALESCE(p.name, MAX(i.name)) AS name, SUM(i.qty) AS pieces, SUM(i.qty*i.price) AS amount
               FROM order_items i JOIN orders o ON o.id=i.order_id LEFT JOIN products p ON p.id=i.product_id
               WHERE {SOLD}
               GROUP BY i.product_id ORDER BY amount DESC, pieces DESC LIMIT 10""", span)]
        return {"from": first.isoformat(), "to": last.isoformat(), "by": "month" if by_month else "day", "totals": t,
                "unpaid": {"orders": unpaid["n"], "amount": unpaid["s"]},
                "refund": {"orders": refund["n"], "amount": refund["s"]},
                "methods": sorted(methods.items(), key=lambda m: -m[1]),
                "rows": [{"date": k, **v} for k, v in rows.items()], "top": top}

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
        elif status == "Custom":
            where.append("has_custom=1 AND status NOT IN ('Delivered','Cancelled')")
        if q:
            where.append("(number LIKE ? OR customer_name LIKE ? OR phone LIKE ? OR city LIKE ? OR occasion LIKE ?)")
            args += [f"%{q}%"] * 5
        # one page of orders, newest first
        per = integer(request.args, "per", "Orders per page", 1, 100, required=False) or 20
        total = conn().execute(f"SELECT COUNT(*) FROM orders WHERE {' AND '.join(where)}", args).fetchone()[0]
        pages = max(1, -(-total // per))
        page = min(pages, integer(request.args, "page", "Page", 1, 1_000_000, required=False) or 1)
        rows = conn().execute(
            f"""SELECT o.*, (SELECT COALESCE(SUM(qty),0) FROM order_items WHERE order_id=o.id) AS item_count
                FROM orders o WHERE {' AND '.join(where)} ORDER BY o.id DESC LIMIT ? OFFSET ?""",
            [*args, per, (page - 1) * per])
        out = []
        for r in rows:
            d = order_dict(r, items=False)
            d["itemCount"] = r["item_count"]
            d.pop("item_count", None)
            out.append(d)
        return {"orders": out, "total": total, "page": page, "pages": pages, "per": per}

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
        if ps == "Paid" and method not in payments.PAY_METHODS:
            raise ApiError("Please choose how the customer paid.")
        ref = text(data, "ref", "Payment reference", 0, 60, required=False) if ps == "Paid" else ""
        if ps == "Paid" and o["status"] == "Cancelled":
            raise ApiError("This order is cancelled, so it can't be marked as paid.")
        t = db.now()
        c = conn()
        paid_at, when = 0, ""
        if ps == "Paid":   # the day of the sale: the day the owner chose, or today. Kept if the order was already paid.
            paid_at = o["paid_at"] or t
            if data.get("paidOn"):
                d = report_date("paidOn", "Payment date", data)
                if d > today():
                    raise ApiError("The payment date can't be after today.")
                if d < datetime.date.fromtimestamp(o["created_at"]):
                    raise ApiError("The payment date can't be before the day of the order.")
                if d != datetime.date.fromtimestamp(paid_at):
                    paid_at = t if d == today() else day_range(d, d)[0] + 12 * 3600
                if d != today():
                    when = f" on {d.day} {d:%b %Y}"
        c.execute("UPDATE orders SET payment_status=?, payment_method=?, payment_ref=?, paid_at=?, updated_at=? WHERE id=?",
                  (ps, method if ps == "Paid" else "", ref, paid_at, t, oid))
        c.execute("INSERT INTO order_events (order_id, text, created_at) VALUES (?,?,?)",
                  (oid, (f"Marked as paid{when} ({method}{', ref ' + ref if ref else ''})" if ps == "Paid"
                         else "Money returned to the customer" if o["status"] == "Cancelled" and o["payment_status"] == "Paid"
                         else "Marked as payment pending"), t))
        return order_dict(get_order(o["id"]), events=True)

    @app.post("/api/admin/orders/<int:oid>/email")
    @admin_required
    def order_email(oid):
        """Email the bill to the customer. The owner can type or fix the address; it is saved on the order."""
        o = get_order(oid)
        email = customer_email(body()) or o["email"]
        if not email:
            raise ApiError("Please enter the customer's email address.")
        c = conn()
        if email != o["email"]:
            c.execute("UPDATE orders SET email=? WHERE id=?", (email, oid))
            o = get_order(oid)
        items = [dict(r) for r in c.execute("SELECT * FROM order_items WHERE order_id=? ORDER BY id", (oid,))]
        s = db.get_settings(c)
        subject, plain, html = mailer.bill(o, items, s, line_label, kg)
        try:
            mailer.send(email, subject, plain, html, s.get("shopName", ""), s.get("email", ""))
        except mailer.MailError as e:
            raise ApiError(str(e), 503 if not mailer.ready() else 502)
        c.execute("INSERT INTO order_events (order_id, text, created_at) VALUES (?,?,?)",
                  (oid, f"Bill emailed to {email}", db.now()))
        return order_dict(get_order(oid), items=True, events=True)

    @app.post("/api/admin/orders/<int:oid>/note")
    @admin_required
    def order_note(oid):
        get_order(oid)
        note = text(body(), "note", "Note", 1, 500)
        conn().execute("INSERT INTO order_events (order_id, text, created_at) VALUES (?,?,?)", (oid, "Note: " + note, db.now()))
        return order_dict(get_order(oid), events=True)

    # ---------- admin: products ----------

    # ---------- admin: categories ----------

    def category_list():
        rows = conn().execute("""SELECT c.slug, c.name, c.note, c.img, c.active, c.sort,
                                 (SELECT COUNT(*) FROM products p WHERE p.cat=c.slug) AS products
                                 FROM categories c ORDER BY c.sort, c.name""")
        return [dict(r, active=bool(r["active"])) for r in rows]

    def get_category(slug):
        r = conn().execute("SELECT * FROM categories WHERE slug=?", (slug,)).fetchone()
        if not r:
            raise ApiError("Category not found.", 404)
        return r

    def category_fields(data):
        return {"name": text(data, "name", "Category name", 2, 40),
                "note": text(data, "note", "Short line", 0, 60, required=False),
                "active": 0 if data.get("active") is False else 1}

    @app.get("/api/admin/categories")
    @admin_required
    def categories():
        return {"categories": category_list()}

    @app.post("/api/admin/categories")
    @admin_required
    def create_category():
        f = category_fields(body())
        c = conn()
        if c.execute("SELECT 1 FROM categories WHERE lower(name)=lower(?)", (f["name"],)).fetchone():
            raise ApiError(f'There is already a category called "{f["name"]}".')
        base = slugify(f["name"])
        slug, n = base, 2
        while c.execute("SELECT 1 FROM categories WHERE slug=?", (slug,)).fetchone():
            slug, n = f"{base}-{n}", n + 1
        nxt = c.execute("SELECT COALESCE(MAX(sort),-1)+1 FROM categories").fetchone()[0]
        c.execute("INSERT INTO categories (slug, name, note, img, sort, active) VALUES (?,?,?,'',?,?)",
                  (slug, f["name"], f["note"], nxt, f["active"]))
        return {"categories": category_list(), "slug": slug}, 201

    @app.put("/api/admin/categories/<slug>")
    @admin_required
    def update_category(slug):
        get_category(slug)
        f = category_fields(body())
        c = conn()
        if c.execute("SELECT 1 FROM categories WHERE lower(name)=lower(?) AND slug!=?", (f["name"], slug)).fetchone():
            raise ApiError(f'There is already a category called "{f["name"]}".')
        # the slug stays the same, so links like shop.html?cat=silk-sarees keep working
        c.execute("UPDATE categories SET name=?, note=?, active=? WHERE slug=?", (f["name"], f["note"], f["active"], slug))
        return {"categories": category_list()}

    @app.delete("/api/admin/categories/<slug>")
    @admin_required
    def delete_category(slug):
        """Delete a category. Its products are moved to the category named in moveTo, in the same step."""
        cat = get_category(slug)
        data = request.get_json(silent=True) or {}
        move_to = data.get("moveTo") if isinstance(data, dict) else None
        c = conn()
        if c.execute("SELECT COUNT(*) FROM categories").fetchone()[0] <= 1:
            raise ApiError("The shop needs at least one category.")
        c.execute("BEGIN IMMEDIATE")
        try:
            n = c.execute("SELECT COUNT(*) FROM products WHERE cat=?", (slug,)).fetchone()[0]
            if n:
                if not move_to:
                    raise ApiError(f'"{cat["name"]}" has {n} product{"" if n == 1 else "s"}. Choose another category to move '
                                   f'{"it" if n == 1 else "them"} to.', 409, products=n)
                if move_to == slug or not c.execute("SELECT 1 FROM categories WHERE slug=?", (move_to,)).fetchone():
                    raise ApiError("Please choose another category to move the products to.")
                c.execute("UPDATE products SET cat=?, updated_at=? WHERE cat=?", (move_to, db.now(), slug))
            c.execute("DELETE FROM categories WHERE slug=?", (slug,))
            c.execute("COMMIT")
        except Exception:
            c.execute("ROLLBACK")
            raise
        remove_upload(cat["img"])
        return {"categories": category_list(), "moved": n}

    @app.post("/api/admin/categories/<slug>/image")
    @admin_required
    def category_image(slug):
        cat = get_category(slug)
        f = request.files.get("photo")
        if not f:
            raise ApiError("Please choose a photo.")
        path = save_photo(f, CATEGORY_PHOTO_SIZE, CATEGORY_PHOTO_MIN)
        conn().execute("UPDATE categories SET img=? WHERE slug=?", (path, slug))
        remove_upload(cat["img"])
        return {"categories": category_list()}

    @app.post("/api/admin/categories/order")
    @admin_required
    def order_categories():
        slugs = body().get("slugs")
        have = [r["slug"] for r in conn().execute("SELECT slug FROM categories")]
        if not isinstance(slugs, list) or sorted(slugs) != sorted(have):
            raise ApiError("Category order is not valid. Please refresh and try again.")
        for i, s in enumerate(slugs):
            conn().execute("UPDATE categories SET sort=? WHERE slug=?", (i, s))
        return {"categories": category_list()}

    # ---------- admin: home page slideshows ----------
    # Seasonal slideshows (kind 'season') show between their dates, one after another; each has up to
    # MAX_SLIDE_IMAGES pictures. The default slideshow (kind 'default', exactly one) shows when none is on.

    def slide_list():
        rows = conn().execute("SELECT * FROM slides ORDER BY sort, id").fetchall()
        return {"slides": [slide_dict(r, admin=True) for r in rows if r["kind"] == "season"],
                "default": next((slide_dict(r, admin=True) for r in rows if r["kind"] == "default"), None),
                "today": today().isoformat(), "maxImages": MAX_SLIDE_IMAGES}

    def get_slide(sid):
        r = conn().execute("SELECT * FROM slides WHERE id=?", (sid,)).fetchone()
        if not r:
            raise ApiError("Slideshow not found.", 404)
        return r

    def slide_fields(data, kind="season"):
        season = kind == "season"
        f = {"title": text(data, "title", "Slideshow title", 2 if season else 0, 70, required=season),
             "subtitle": text(data, "subtitle", "Second line", 0, 140, required=False),
             "button_text": text(data, "buttonText", "Button words", 0, 30, required=False),
             "link": text(data, "link", "Button link", 0, 300, required=False)}
        if f["link"] and not SLIDE_LINK_RE.match(f["link"]):
            raise ApiError("The button link must be a page of this website (like shop.html?cat=silk-sarees) "
                           "or a full link starting with https://")
        if f["button_text"] and not f["link"]:
            raise ApiError("Please choose where the button goes, or leave the button words empty.")
        if not season:  # the default slideshow is always on and has no dates
            return f
        f.update({"start_date": text(data, "startDate", "Start date", 0, 10, required=False),
                  "end_date": text(data, "endDate", "End date", 0, 10, required=False),
                  "active": 0 if data.get("active") is False else 1})
        for k, label in (("start_date", "start date"), ("end_date", "end date")):
            if f[k]:
                try:
                    datetime.date.fromisoformat(f[k])
                except ValueError:
                    raise ApiError(f"Please choose a valid {label}.")
        if f["start_date"] and f["end_date"] and f["end_date"] < f["start_date"]:
            raise ApiError("The end date is before the start date.")
        return f

    @app.get("/api/admin/slides")
    @admin_required
    def slides():
        return slide_list()

    @app.post("/api/admin/slides")
    @admin_required
    def create_slide():
        f = slide_fields(body())
        c = conn()
        t = db.now()
        nxt = c.execute("SELECT COALESCE(MAX(sort),-1)+1 FROM slides WHERE kind='season'").fetchone()[0]
        cols = list(f.keys())
        cur = c.execute(f"INSERT INTO slides ({','.join(cols)}, kind, sort, created_at, updated_at) VALUES "
                        f"({','.join('?' * len(cols))},'season',?,?,?)", [f[k] for k in cols] + [nxt, t, t])
        return dict(slide_list(), id=cur.lastrowid), 201

    @app.put("/api/admin/slides/<int:sid>")
    @admin_required
    def update_slide(sid):
        f = slide_fields(body(), get_slide(sid)["kind"])
        sets = ",".join(f"{k}=?" for k in f)
        conn().execute(f"UPDATE slides SET {sets}, updated_at=? WHERE id=?", list(f.values()) + [db.now(), sid])
        return slide_list()

    @app.delete("/api/admin/slides/<int:sid>")
    @admin_required
    def delete_slide(sid):
        if get_slide(sid)["kind"] == "default":
            raise ApiError("The default slideshow can't be deleted. You can change its pictures.")
        paths = slide_images(sid)
        conn().execute("DELETE FROM slides WHERE id=?", (sid,))  # its pictures go with it
        for path in paths:
            remove_upload(path)
        return slide_list()

    @app.post("/api/admin/slides/<int:sid>/images")
    @admin_required
    def add_slide_image(sid):
        get_slide(sid)
        f = request.files.get("photo")
        if not f:
            raise ApiError("Please choose a picture.")
        c = conn()
        if c.execute("SELECT COUNT(*) FROM slide_images WHERE slide_id=?", (sid,)).fetchone()[0] >= MAX_SLIDE_IMAGES:
            raise ApiError(f"A slideshow can have up to {MAX_SLIDE_IMAGES} pictures.")
        path = save_photo(f, SLIDE_PHOTO_SIZE, SLIDE_PHOTO_MIN, SLIDE_MIN_RATIO)
        nxt = c.execute("SELECT COALESCE(MAX(sort),-1)+1 FROM slide_images WHERE slide_id=?", (sid,)).fetchone()[0]
        c.execute("INSERT INTO slide_images (slide_id, path, sort) VALUES (?,?,?)", (sid, path, nxt))
        c.execute("UPDATE slides SET updated_at=? WHERE id=?", (db.now(), sid))
        return slide_list(), 201

    @app.delete("/api/admin/slides/<int:sid>/images/<int:iid>")
    @admin_required
    def delete_slide_image(sid, iid):
        row = conn().execute("SELECT path FROM slide_images WHERE id=? AND slide_id=?", (iid, sid)).fetchone()
        if not row:
            raise ApiError("Picture not found.", 404)
        conn().execute("DELETE FROM slide_images WHERE id=?", (iid,))
        remove_upload(row["path"])
        return slide_list()

    @app.post("/api/admin/slides/<int:sid>/images/order")
    @admin_required
    def order_slide_images(sid):
        get_slide(sid)
        ids = body().get("ids")
        have = [r["id"] for r in conn().execute("SELECT id FROM slide_images WHERE slide_id=?", (sid,))]
        if not isinstance(ids, list) or sorted(ids) != sorted(have):
            raise ApiError("Picture order is not valid. Please refresh and try again.")
        for i, iid in enumerate(ids):
            conn().execute("UPDATE slide_images SET sort=? WHERE id=?", (i, iid))
        return slide_list()

    @app.post("/api/admin/slides/order")
    @admin_required
    def order_slides():
        ids = body().get("ids")
        have = [r["id"] for r in conn().execute("SELECT id FROM slides WHERE kind='season'")]
        if not isinstance(ids, list) or sorted(ids) != sorted(have):
            raise ApiError("Slideshow order is not valid. Please refresh and try again.")
        for i, sid in enumerate(ids):
            conn().execute("UPDATE slides SET sort=? WHERE id=?", (i, sid))
        return slide_list()

    @app.get("/api/admin/products")
    @admin_required
    def admin_products():
        q = request.args.get("q", "").strip()
        cat = request.args.get("cat", "")
        where, args = ["1=1"], []
        if q:
            where.append("(name LIKE ? OR colour LIKE ? OR fabric LIKE ? OR description LIKE ?)"); args += [f"%{q}%"] * 4
        if cat:
            where.append("cat=?"); args.append(cat)
        return {"products": [cost_for_owner(p) for p in product_rows(" AND ".join(where), args)]}

    def cost_for_owner(p):
        """The purchase price is for the owner only: staff users never get it."""
        if not is_owner():
            p.pop("cost", None)
        return p

    def get_product(pid):
        p = product_rows("id=?", (pid,))
        if not p:
            raise ApiError("Product not found.", 404)
        return cost_for_owner(p[0])

    @app.get("/api/admin/products/<int:pid>")
    @admin_required
    def admin_product(pid):
        return get_product(pid)

    def product_fields(data):
        c = conn()
        # without "tiers" it is a plain price, as the admin page sent before bulk discounts existed
        tiers = clean_tiers(data["tiers"] if "tiers" in data else [{"min": 1, "price": data.get("price")}])
        f = {
            "name": text(data, "name", "Product name", 2, 120),
            "cat": data.get("cat"),
            "price": tiers[0]["price"], "tiers": json.dumps(tiers[1:]),
            "mrp": integer(data, "mrp", "Original price (MRP)", 1, 1_000_000, required=False),
            "tag": text(data, "tag", "Tag", 0, 20, required=False),
            "featured": 1 if data.get("featured") else 0,
            "active": 0 if data.get("active") is False else 1,
            "fabric": text(data, "fabric", "Fabric", 0, 80, required=False),
            "colour": text(data, "colour", "Colour", 0, 80, required=False),
            "description": text(data, "desc", "Description", 0, 2000, required=False),
            "custom": 1 if data.get("custom") else 0,
            "custom_label": text(data, "customLabel", "What the customer types", 0, 60, required=False),
            "custom_max": integer(data, "customMax", "Longest text", 5, 200, required=False) or 120,
            "custom_extra": integer(data, "customExtra", "Extra price for stitching", 0, 100_000, required=False) or 0,
            "make_days": integer(data, "makeDays", "Days to make", 0, 90, required=False) or 0,
            "festival": 1 if data.get("festival") else 0,
            "weight_g": integer(data, "weightG", "Weight of one piece (grams)", 1, 100_000, required=False) or 500,
        }
        if is_owner():   # a staff user's save keeps the purchase price as it is
            f["cost"] = purchase_price(data)
        if not c.execute("SELECT 1 FROM categories WHERE slug=?", (f["cat"],)).fetchone():
            raise ApiError("Please choose a category.")
        if f["mrp"] is not None and f["mrp"] <= tiers[0]["price"]:
            f["mrp"] = None  # no discount to show
        if f["custom"] and not f["custom_label"]:
            f["custom_label"] = "Blouse / sleeve / length measurements"
        details = data.get("details") or []
        if isinstance(details, str):
            details = details.splitlines()
        if not isinstance(details, list) or len(details) > 15:
            raise ApiError("Details are not valid (max 15 lines).")
        details = [str(d).strip()[:120] for d in details if str(d).strip()]
        f["details"] = json.dumps(details, ensure_ascii=False)

        stock = data.get("stock")
        sized = bool(data.get("sized"))
        kind = "colour" if data.get("optionKind") == "colour" else "size"
        f["option_kind"] = kind
        if not isinstance(stock, dict) or not stock:
            raise ApiError("Please enter the stock." if not sized else "Please add at least one size." if kind == "size" else "Please add at least one colour.")
        clean = {}
        for size, qty in stock.items():
            size = re.sub(r"\s+", " ", str(size)).strip() if sized else db.NO_SIZE
            if sized and kind == "size":
                size = size.upper()
            longest = 12 if kind == "size" else 30
            if sized and (not size or len(size) > longest or size == db.NO_SIZE or "|" in size):
                raise ApiError("Size names must be 1–12 characters, like S, M, XL, 32 or Free size." if kind == "size" else
                               "Colour names must be 1–30 characters, like Maroon or Peacock blue.")
            if size in clean:
                raise ApiError(f'"{size}" is listed twice.')
            clean[size] = integer({"q": qty}, "q", f"Stock for {size if sized else 'this product'}", 0, 1_000_000)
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
                          (pid, size, -existing[size], "Option removed", t))
            c.execute("DELETE FROM stock WHERE product_id=? AND size=?", (pid, size))
        for i, (size, qty) in enumerate(clean.items()):
            diff = qty - existing.get(size, 0)
            c.execute("INSERT INTO stock (product_id, size, qty, sort) VALUES (?,?,?,?) "
                      "ON CONFLICT(product_id, size) DO UPDATE SET qty=excluded.qty, sort=excluded.sort",
                      (pid, size, qty, i))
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
            set_colour_photos(c, pid, body().get("photoFor"), clean if f.get("sized") else {})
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

    def set_colour_photos(c, pid, photo_for, colours):
        """photoFor = {colour: photo id or null} from the product form. Missing = leave as it is."""
        if photo_for is None:
            return
        if not isinstance(photo_for, dict):
            raise ApiError("Colour photos are not valid. Please refresh and try again.")
        have = {r["id"] for r in c.execute("SELECT id FROM product_images WHERE product_id=?", (pid,))}
        c.execute("UPDATE product_images SET size='' WHERE product_id=?", (pid,))
        for colour, iid in photo_for.items():
            if iid in (None, "", 0) or str(colour).strip() not in colours:
                continue
            try:
                iid = int(iid)
            except (TypeError, ValueError):
                iid = -1
            if iid not in have:
                raise ApiError("A chosen photo was deleted. Please refresh and try again.")
            c.execute("UPDATE product_images SET size=? WHERE id=? AND size=''", (str(colour).strip(), iid))

    @app.put("/api/admin/products/<int:pid>/images/<int:iid>")
    @admin_required
    def set_image_size(pid, iid):
        p = get_product(pid)
        v = str(body().get("size") or "").strip()
        if v and v not in (p["sizes"] or []):
            raise ApiError("That colour is not on this product.")
        c = conn()
        if not c.execute("SELECT 1 FROM product_images WHERE id=? AND product_id=?", (iid, pid)).fetchone():
            raise ApiError("Photo not found.", 404)
        c.execute("UPDATE product_images SET size=? WHERE id=?", (v, iid))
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
        change = integer(data, "change", "Change", -1_000_000, 1_000_000)
        if change == 0:
            raise ApiError("Change can't be zero.")
        reason = text(data, "reason", "Reason", 0, 120, required=False) or ("Stock added" if change > 0 else "Stock removed")
        c = conn()
        c.execute("BEGIN IMMEDIATE")
        try:
            row = c.execute("SELECT qty FROM stock WHERE product_id=? AND size=?", (pid, size)).fetchone()
            if not row:
                raise ApiError("That product option wasn't found.", 404)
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

    # ---------- admin: delivery charges ----------

    @app.get("/api/admin/delivery")
    @admin_required
    def get_delivery():
        s = db.get_settings(conn())
        return {"mode": "zones" if s.get("deliveryMode") == "zones" else "flat", "shippingFee": int(s.get("shippingFee", 0) or 0),
                "shipping": shipping_config(s), "freeShippingAbove": int(s.get("freeShippingAbove", 0) or 0)}

    @app.put("/api/admin/delivery")
    @admin_required
    def put_delivery():
        data = body()
        mode = data.get("mode")
        if mode not in ("flat", "zones"):
            raise ApiError("Please choose how the delivery charge is worked out.")
        new = {"deliveryMode": mode}
        if mode == "zones":
            new["shipping"] = delivery.clean_config(data.get("shipping"), integer, text, ApiError)
        else:   # the PIN code prices stay saved for later
            new["shippingFee"] = integer(data, "shippingFee", "Delivery charge", 0, 100_000)
        new["freeShippingAbove"] = integer(data, "freeShippingAbove", "Free delivery above", 0, 10_000_000)
        c = conn()
        for k, v in new.items():
            c.execute("INSERT OR REPLACE INTO settings (key, value) VALUES (?,?)", (k, json.dumps(v, ensure_ascii=False)))
        return get_delivery()

    @app.post("/api/admin/delivery/quote")
    @admin_required
    def admin_delivery_quote():
        """The calculator on the Delivery page: tries the prices on screen, saved or not."""
        data = body()
        cfg = delivery.clean_config(data.get("shipping"), integer, text, ApiError)
        try:
            weight = round(float(data.get("weightKg") or 0) * 1000)
        except (TypeError, ValueError, OverflowError):
            raise ApiError("Weight must be a number of kg.")
        if not 0 <= weight <= 10_000_000:
            raise ApiError("Weight is not valid.")
        return delivery.quote(cfg, str(data.get("pin") or "").strip(), weight,
                              integer(data, "subtotal", "Order value", 0, 100_000_000, required=False) or 0,
                              integer(data, "freeShippingAbove", "Free delivery above", 0, 10_000_000, required=False) or 0)

    # ---------- admin: settings ----------

    @app.get("/api/admin/settings")
    @admin_required
    def get_settings():
        return db.get_settings(conn()) | {"mailReady": mailer.ready()}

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
            "upiId": text(data, "upiId", "UPI ID", 0, 100, required=False).replace(" ", ""),
            "minOrderValue": integer(data, "minOrderValue", "Minimum order value", 0, 1_000_000),
            "customDays": integer(data, "customDays", "Extra days for stitching", 0, 60),
            "lowStockAt": integer(data, "lowStockAt", "Low stock warning", 0, 100_000),
            "festivalTitle": text(data, "festivalTitle", "Festival section title", 0, 60, required=False),
            "festivalNote": text(data, "festivalNote", "Festival section note", 0, 120, required=False),
            "instagram": text(data, "instagram", "Instagram link", 0, 200, required=False),
            "facebook": text(data, "facebook", "Facebook link", 0, 200, required=False),
        }
        if not 10 <= len(s["whatsapp"]) <= 13:
            raise ApiError("WhatsApp number must have 10–13 digits, with the country code (e.g. 919876543210).")
        if len(s["whatsapp"]) == 10:
            s["whatsapp"] = "91" + s["whatsapp"]
        if s["upiId"] and not payments.UPI_ID_RE.match(s["upiId"]):
            raise ApiError("The UPI ID doesn't look right. It should look like shopname@okaxis.")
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
        return get_settings()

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
