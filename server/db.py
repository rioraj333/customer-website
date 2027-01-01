"""SQLite database: connection, schema and first-run sample data."""
import json
import os
import sqlite3
import time

import shipping

HERE = os.path.dirname(os.path.abspath(__file__))
NO_VARIANT = "ONE"  # stock key for products without options (colours / designs)

SCHEMA_V1 = """
CREATE TABLE settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL                -- JSON
);
CREATE TABLE categories (
    slug TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    img  TEXT NOT NULL DEFAULT '',
    sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE products (
    id           INTEGER PRIMARY KEY,
    name         TEXT NOT NULL,
    cat          TEXT NOT NULL REFERENCES categories(slug),
    tiers        TEXT NOT NULL,               -- JSON [{"min": 25, "price": 40}, ...], lowest min first
    mrp          INTEGER,                     -- optional "was" price per piece
    tag          TEXT NOT NULL DEFAULT '',
    featured     INTEGER NOT NULL DEFAULT 0,
    active       INTEGER NOT NULL DEFAULT 1,
    material     TEXT NOT NULL DEFAULT '',
    size_info    TEXT NOT NULL DEFAULT '',    -- e.g. "8 x 10 inches"
    description  TEXT NOT NULL DEFAULT '',
    details      TEXT NOT NULL DEFAULT '[]',  -- JSON list of strings
    has_variants INTEGER NOT NULL DEFAULT 0,  -- 1 = sold in options (colours, designs)
    custom       INTEGER NOT NULL DEFAULT 0,  -- 1 = customer can add a name or message
    custom_label TEXT NOT NULL DEFAULT '',    -- e.g. "Name and date on the tag"
    custom_max   INTEGER NOT NULL DEFAULT 40, -- longest name / message allowed
    created_at   INTEGER NOT NULL,
    updated_at   INTEGER NOT NULL
);
CREATE TABLE product_images (
    id         INTEGER PRIMARY KEY,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    path       TEXT NOT NULL,
    sort       INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE stock (
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    variant    TEXT NOT NULL,
    qty        INTEGER NOT NULL DEFAULT 0 CHECK (qty >= 0),
    sort       INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (product_id, variant)
);
CREATE TABLE stock_moves (
    id         INTEGER PRIMARY KEY,
    product_id INTEGER NOT NULL,
    variant    TEXT NOT NULL,
    change     INTEGER NOT NULL,
    reason     TEXT NOT NULL,
    order_id   INTEGER,
    created_at INTEGER NOT NULL
);
CREATE TABLE orders (
    id              INTEGER PRIMARY KEY,
    number          TEXT UNIQUE,
    status          TEXT NOT NULL DEFAULT 'New',
    customer_name   TEXT NOT NULL,
    phone           TEXT NOT NULL,
    address         TEXT NOT NULL,
    city            TEXT NOT NULL,
    pincode         TEXT NOT NULL,
    occasion        TEXT NOT NULL DEFAULT '',
    event_date      TEXT NOT NULL DEFAULT '',  -- YYYY-MM-DD, the day of the function
    notes           TEXT NOT NULL DEFAULT '',
    has_custom      INTEGER NOT NULL DEFAULT 0, -- 1 = some items need a name / message printed
    pay_pref        TEXT NOT NULL DEFAULT 'COD',
    payment_status  TEXT NOT NULL DEFAULT 'Pending',
    payment_method  TEXT NOT NULL DEFAULT '',
    payment_ref     TEXT NOT NULL DEFAULT '',   -- UPI reference / gateway payment id
    subtotal        INTEGER NOT NULL,
    shipping        INTEGER NOT NULL,
    total           INTEGER NOT NULL,
    created_at      INTEGER NOT NULL,
    updated_at      INTEGER NOT NULL
);
CREATE TABLE order_items (
    id          INTEGER PRIMARY KEY,
    order_id    INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id  INTEGER NOT NULL,
    name        TEXT NOT NULL,
    variant     TEXT NOT NULL,
    custom_text TEXT NOT NULL DEFAULT '',
    price       INTEGER NOT NULL,              -- price per piece after the bulk discount
    qty         INTEGER NOT NULL,
    img         TEXT NOT NULL DEFAULT ''
);
CREATE TABLE order_events (
    id         INTEGER PRIMARY KEY,
    order_id   INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    text       TEXT NOT NULL,
    created_at INTEGER NOT NULL
);
CREATE TABLE admins (
    id         INTEGER PRIMARY KEY,
    username   TEXT NOT NULL UNIQUE,
    pw_hash    TEXT NOT NULL,
    created_at INTEGER NOT NULL
);
CREATE TABLE throttle (
    key      TEXT PRIMARY KEY,
    count    INTEGER NOT NULL,
    reset_at INTEGER NOT NULL
);
CREATE INDEX idx_orders_status ON orders(status, created_at);
CREATE INDEX idx_orders_event ON orders(event_date);
CREATE INDEX idx_moves_product ON stock_moves(product_id, created_at);
CREATE INDEX idx_images_product ON product_images(product_id, sort);
"""

SCHEMA_V2 = """
ALTER TABLE products ADD COLUMN custom_moq INTEGER NOT NULL DEFAULT 0;   -- min pieces with printing (0 = same as normal)
ALTER TABLE products ADD COLUMN custom_extra INTEGER NOT NULL DEFAULT 0; -- extra ₹ per piece when a name is printed
ALTER TABLE products ADD COLUMN make_days INTEGER NOT NULL DEFAULT 0;    -- working days to make / pack (0 = ready stock)
ALTER TABLE products ADD COLUMN assorted INTEGER NOT NULL DEFAULT 0;     -- 1 = designs / colours come in a mix
ALTER TABLE products ADD COLUMN festival INTEGER NOT NULL DEFAULT 0;     -- 1 = shown in the festival section
"""

SCHEMA_V3 = """
ALTER TABLE categories ADD COLUMN active INTEGER NOT NULL DEFAULT 1;  -- 0 = hidden from the website
CREATE TABLE slides (
    id          INTEGER PRIMARY KEY,
    title       TEXT NOT NULL,
    subtitle    TEXT NOT NULL DEFAULT '',
    button_text TEXT NOT NULL DEFAULT '',
    link        TEXT NOT NULL DEFAULT '',       -- where the button goes, e.g. shop.html?cat=pooja
    img         TEXT NOT NULL DEFAULT '',
    start_date  TEXT NOT NULL DEFAULT '',       -- YYYY-MM-DD, empty = from now
    end_date    TEXT NOT NULL DEFAULT '',       -- YYYY-MM-DD, empty = no end
    active      INTEGER NOT NULL DEFAULT 1,
    sort        INTEGER NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL,
    updated_at  INTEGER NOT NULL
);
CREATE INDEX idx_slides_sort ON slides(sort, id)
"""

SCHEMA_V4 = """
CREATE TABLE slide_images (
    id       INTEGER PRIMARY KEY,
    slide_id INTEGER NOT NULL REFERENCES slides(id) ON DELETE CASCADE,
    path     TEXT NOT NULL,
    sort     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_slide_images ON slide_images(slide_id, sort);
INSERT INTO slide_images (slide_id, path, sort) SELECT id, img, 0 FROM slides WHERE img != '';
ALTER TABLE slides ADD COLUMN kind TEXT NOT NULL DEFAULT 'season';
INSERT INTO slides (title, kind, active, sort, created_at, updated_at)
    VALUES ('', 'default', 1, -1, CAST(strftime('%s','now') AS INTEGER), CAST(strftime('%s','now') AS INTEGER))
"""
# V4: a slide is now a slideshow with many pictures. kind 'season' = shown between its dates,
# kind 'default' = the one slideshow shown when no seasonal one is on (the old single picture moves to slide_images)

SCHEMA_V5 = """
ALTER TABLE products ADD COLUMN weight_g INTEGER NOT NULL DEFAULT 100;
ALTER TABLE orders ADD COLUMN weight_g INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN ship_zone TEXT NOT NULL DEFAULT ''
"""
# V5: weight of one piece (grams) for the delivery charge; each order keeps its weight and delivery zone

# V6: the customer's email, for sending the bill (optional at checkout, the owner can add it later)
SCHEMA_V6 = """
ALTER TABLE orders ADD COLUMN email TEXT NOT NULL DEFAULT ''
"""

# V7: a product photo can belong to one colour / design (the shop shows it when that colour is picked)
SCHEMA_V7 = """
ALTER TABLE product_images ADD COLUMN variant TEXT NOT NULL DEFAULT ''
"""

# V8: when the order was marked as paid (0 = not paid). Sales are counted on this day.
# Orders already paid take the time from their history.
SCHEMA_V8 = """
ALTER TABLE orders ADD COLUMN paid_at INTEGER NOT NULL DEFAULT 0;
UPDATE orders SET paid_at = COALESCE((SELECT MAX(e.created_at) FROM order_events e
    WHERE e.order_id = orders.id AND e.text LIKE 'Marked as paid%'), updated_at) WHERE payment_status = 'Paid';
CREATE INDEX idx_orders_paid ON orders(paid_at)
"""

# V9: more admin users. role 'owner' = every page + managing users (the logins that exist become owners);
# role 'staff' = only the pages listed in `pages` (a JSON list such as ["orders","inventory"])
SCHEMA_V9 = """
ALTER TABLE admins ADD COLUMN role TEXT NOT NULL DEFAULT 'owner';
ALTER TABLE admins ADD COLUMN pages TEXT NOT NULL DEFAULT '[]'
"""

# V10: the shop's customer list: everyone who ordered on the website (added by the server) plus old customers
# the owner imports or types in. phone is the key: 10 digits for Indian numbers, else all digits with the country code.
SCHEMA_V10 = """
CREATE TABLE customers (
    id            INTEGER PRIMARY KEY,
    phone         TEXT NOT NULL UNIQUE,
    name          TEXT NOT NULL DEFAULT '',
    email         TEXT NOT NULL DEFAULT '',
    city          TEXT NOT NULL DEFAULT '',
    notes         TEXT NOT NULL DEFAULT '',
    source        TEXT NOT NULL DEFAULT 'website',  -- website | import | added
    no_offers     INTEGER NOT NULL DEFAULT 0,       -- 1 = asked not to get offers
    offer_sent_at INTEGER NOT NULL DEFAULT 0,       -- last time an offer was sent on WhatsApp from the admin
    created_at    INTEGER NOT NULL,
    updated_at    INTEGER NOT NULL
)
"""

# V11: Instagram posts and reels shown as pictures in the website footer (a click opens them on Instagram)
SCHEMA_V11 = """
CREATE TABLE insta_posts (
    id         INTEGER PRIMARY KEY,
    url        TEXT NOT NULL UNIQUE,
    kind       TEXT NOT NULL DEFAULT 'post',   -- post | reel
    img        TEXT NOT NULL DEFAULT '',       -- /uploads/... picture, '' = not found yet
    handle     TEXT NOT NULL DEFAULT '',       -- the Instagram account, read from the post
    sort       INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
)
"""

# V12: what the shop pays for one piece (₹, may have paise). Only the admin sees it, never the website.
SCHEMA_V12 = """
ALTER TABLE products ADD COLUMN cost REAL
"""

MIGRATIONS = [SCHEMA_V1, SCHEMA_V2, SCHEMA_V3, SCHEMA_V4, SCHEMA_V5, SCHEMA_V6, SCHEMA_V7, SCHEMA_V8, SCHEMA_V9, SCHEMA_V10, SCHEMA_V11, SCHEMA_V12]  # add new SQL strings here for future changes; never edit old ones

# SAMPLE DETAILS: replace in the admin panel (Settings) once the client sends the real ones.
DEFAULT_SETTINGS = {
    "shopName": "Nellai Return Gifts",
    "tagline": "Thoughtful return gifts for every function",
    "whatsapp": "919999999999",
    "phone": "+91 [phone number]",
    "email": "[email address]",
    "address": ["[Shop number, street]", "[Area, city, PIN code]"],
    "hours": ["Mon–Sat: 10:00 AM – 8:00 PM", "Sunday: on WhatsApp only"],
    "mapQuery": "",
    "upiId": "",                 # e.g. shopname@okaxis. Empty = "we'll send our UPI ID on WhatsApp"
    "minOrderValue": 1000,       # smallest order total accepted (0 = no limit)
    "freeShippingAbove": 5000,   # 0 = no free delivery
    "shipping": shipping.DEFAULT_SHIPPING,  # delivery charge by PIN code zone and weight (admin: Delivery)
    "customDays": 3,             # extra working days for gifts with a printed name / message
    "lowStockAt": 50,
    "festivalTitle": "Pongal & Sankranti Special",  # home page festival section; empty = hidden
    "festivalNote": "Brass, pooja and festive gifts for the harvest festival",
    "instagram": "",
    "facebook": "",
}


def now():
    return int(time.time())


def connect(path):
    conn = sqlite3.connect(path, timeout=15, isolation_level=None)  # autocommit; explicit BEGIN for transactions
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA busy_timeout = 15000")
    return conn


def migrate(conn, seed=True):
    """Bring the database up to date. Safe to run any number of times, even from two processes at once."""
    conn.execute("PRAGMA journal_mode = WAL")
    conn.execute("BEGIN IMMEDIATE")  # one process at a time; the version is read inside the lock
    try:
        version = conn.execute("PRAGMA user_version").fetchone()[0]
        for i, sql in enumerate(MIGRATIONS[version:], start=version + 1):
            for stmt in [s.strip() for s in sql.split(";") if s.strip()]:
                conn.execute(stmt)
            conn.execute(f"PRAGMA user_version = {i}")
        # settings added in later versions get their default
        for k, v in DEFAULT_SETTINGS.items():
            conn.execute("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)", (k, json.dumps(v)))
        if seed and conn.execute("SELECT COUNT(*) FROM categories").fetchone()[0] == 0:
            load_seed(conn)
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise


def load_seed(conn):
    """First run: the categories and sample products from seed.json. Runs inside migrate's transaction."""
    with open(os.path.join(HERE, "seed.json"), encoding="utf-8") as f:
        seed = json.load(f)
    for i, c in enumerate(seed["categories"]):
        conn.execute("INSERT INTO categories (slug, name, note, img, sort) VALUES (?,?,?,?,?)",
                     (c["slug"], c["name"], c["note"], c["img"], i))
    t = now()
    for i, s in enumerate(seed.get("slides", [])):  # seasonal slideshows
        cur = conn.execute("""INSERT INTO slides (title, subtitle, button_text, link, start_date, end_date, active, sort,
                              kind, created_at, updated_at) VALUES (?,?,?,?,?,?,1,?,'season',?,?)""",
                           (s["title"], s.get("subtitle", ""), s.get("buttonText", ""), s.get("link", ""),
                            s.get("startDate", ""), s.get("endDate", ""), i, t, t))
        for j, path in enumerate(s.get("images", [])):
            conn.execute("INSERT INTO slide_images (slide_id, path, sort) VALUES (?,?,?)", (cur.lastrowid, path, j))
    default = seed.get("defaultSlides") or {}
    row = conn.execute("SELECT id FROM slides WHERE kind='default'").fetchone()
    if row and default:  # the default slideshow row is made by SCHEMA_V4
        conn.execute("UPDATE slides SET title=?, subtitle=?, button_text=?, link=? WHERE id=?",
                     (default.get("title", ""), default.get("subtitle", ""), default.get("buttonText", ""),
                      default.get("link", ""), row["id"]))
        for j, path in enumerate(default.get("images", [])):
            conn.execute("INSERT INTO slide_images (slide_id, path, sort) VALUES (?,?,?)", (row["id"], path, j))
    for p in seed["products"]:
        variants = p.get("variants") or []
        cur = conn.execute(
            """INSERT INTO products (name, cat, tiers, mrp, tag, featured, active, material, size_info, description,
               details, has_variants, custom, custom_label, custom_max, custom_moq, custom_extra, make_days, assorted,
               festival, created_at, updated_at)
               VALUES (?,?,?,?,?,?,1,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (p["name"], p["cat"], json.dumps(p["tiers"]), p.get("mrp"), p.get("tag", ""), int(p.get("featured", False)),
             p.get("material", ""), p.get("sizeInfo", ""), p.get("desc", ""), json.dumps(p.get("details", [])),
             1 if variants else 0, int(p.get("custom", False)), p.get("customLabel", ""), p.get("customMax", 40),
             p.get("customMoq", 0), p.get("customExtra", 0), p.get("makeDays", 0), int(p.get("assorted", False)),
             int(p.get("festival", False)), t, t))
        conn.execute("UPDATE products SET weight_g=? WHERE id=?", (p.get("weightG", 100), cur.lastrowid))
        pid = cur.lastrowid
        for j, img in enumerate(p.get("images") or [p["img"]]):
            conn.execute("INSERT INTO product_images (product_id, path, sort) VALUES (?,?,?)", (pid, img, j))
        for j, v in enumerate(variants or [NO_VARIANT]):
            qty = p.get("stock", 500)
            conn.execute("INSERT INTO stock (product_id, variant, qty, sort) VALUES (?,?,?,?)", (pid, v, qty, j))
            conn.execute("INSERT INTO stock_moves (product_id, variant, change, reason, created_at) VALUES (?,?,?,?,?)",
                         (pid, v, qty, "Opening stock", t))


def get_settings(conn):
    return {r["key"]: json.loads(r["value"]) for r in conn.execute("SELECT key, value FROM settings")}
