"""SQLite database: connection, schema and first-run sample data."""
import json
import os
import sqlite3
import time

import shipping

HERE = os.path.dirname(os.path.abspath(__file__))
NO_SIZE = "ONE"  # stock key for products without sizes (sarees, materials)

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
    id          INTEGER PRIMARY KEY,
    name        TEXT NOT NULL,
    cat         TEXT NOT NULL REFERENCES categories(slug),
    price       INTEGER NOT NULL,
    mrp         INTEGER,
    tag         TEXT NOT NULL DEFAULT '',
    featured    INTEGER NOT NULL DEFAULT 0,
    active      INTEGER NOT NULL DEFAULT 1,
    colour      TEXT NOT NULL DEFAULT '',
    fabric      TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    details     TEXT NOT NULL DEFAULT '[]',  -- JSON list of strings
    sized       INTEGER NOT NULL DEFAULT 0,  -- 1 = sold in sizes (S, M, L...)
    created_at  INTEGER NOT NULL,
    updated_at  INTEGER NOT NULL
);
CREATE TABLE product_images (
    id         INTEGER PRIMARY KEY,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    path       TEXT NOT NULL,
    sort       INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE stock (
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    size       TEXT NOT NULL,
    qty        INTEGER NOT NULL DEFAULT 0 CHECK (qty >= 0),
    sort       INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (product_id, size)
);
CREATE TABLE stock_moves (
    id         INTEGER PRIMARY KEY,
    product_id INTEGER NOT NULL,
    size       TEXT NOT NULL,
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
    notes           TEXT NOT NULL DEFAULT '',
    pay_pref        TEXT NOT NULL DEFAULT 'COD',
    payment_status  TEXT NOT NULL DEFAULT 'Pending',
    payment_method  TEXT NOT NULL DEFAULT '',
    subtotal        INTEGER NOT NULL,
    shipping        INTEGER NOT NULL,
    total           INTEGER NOT NULL,
    created_at      INTEGER NOT NULL,
    updated_at      INTEGER NOT NULL
);
CREATE TABLE order_items (
    id         INTEGER PRIMARY KEY,
    order_id   INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL,
    name       TEXT NOT NULL,
    size       TEXT NOT NULL,
    price      INTEGER NOT NULL,
    qty        INTEGER NOT NULL,
    img        TEXT NOT NULL DEFAULT ''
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
CREATE INDEX idx_moves_product ON stock_moves(product_id, created_at);
CREATE INDEX idx_images_product ON product_images(product_id, sort);
"""

# V2: the bigger admin. Only adds tables and columns, so orders, products, stock and photos stay as they are.
# products: bulk prices, stitching, days to make, weight, purchase price, festival section, colours instead of sizes
# orders: needed-by date, email, payment reference and day, delivery zone and weight
SCHEMA_V2 = """
ALTER TABLE categories ADD COLUMN active INTEGER NOT NULL DEFAULT 1;
ALTER TABLE products ADD COLUMN tiers TEXT NOT NULL DEFAULT '[]';
ALTER TABLE products ADD COLUMN option_kind TEXT NOT NULL DEFAULT 'size';
ALTER TABLE products ADD COLUMN custom INTEGER NOT NULL DEFAULT 0;
ALTER TABLE products ADD COLUMN custom_label TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN custom_max INTEGER NOT NULL DEFAULT 120;
ALTER TABLE products ADD COLUMN custom_extra INTEGER NOT NULL DEFAULT 0;
ALTER TABLE products ADD COLUMN make_days INTEGER NOT NULL DEFAULT 0;
ALTER TABLE products ADD COLUMN festival INTEGER NOT NULL DEFAULT 0;
ALTER TABLE products ADD COLUMN weight_g INTEGER NOT NULL DEFAULT 500;
ALTER TABLE products ADD COLUMN cost REAL;
ALTER TABLE product_images ADD COLUMN size TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN occasion TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN event_date TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN has_custom INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN payment_ref TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN email TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN weight_g INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN ship_zone TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN paid_at INTEGER NOT NULL DEFAULT 0;
ALTER TABLE order_items ADD COLUMN custom_text TEXT NOT NULL DEFAULT '';
ALTER TABLE order_items ADD COLUMN option_kind TEXT NOT NULL DEFAULT 'size';
UPDATE orders SET paid_at = COALESCE((SELECT MAX(e.created_at) FROM order_events e
    WHERE e.order_id = orders.id AND e.text LIKE 'Marked as paid%'), updated_at) WHERE payment_status = 'Paid';
CREATE INDEX idx_orders_paid ON orders(paid_at);
CREATE INDEX idx_orders_event ON orders(event_date);
ALTER TABLE admins ADD COLUMN role TEXT NOT NULL DEFAULT 'owner';
ALTER TABLE admins ADD COLUMN pages TEXT NOT NULL DEFAULT '[]';
CREATE TABLE slides (
    id          INTEGER PRIMARY KEY,
    kind        TEXT NOT NULL DEFAULT 'season',
    title       TEXT NOT NULL,
    subtitle    TEXT NOT NULL DEFAULT '',
    button_text TEXT NOT NULL DEFAULT '',
    link        TEXT NOT NULL DEFAULT '',
    start_date  TEXT NOT NULL DEFAULT '',
    end_date    TEXT NOT NULL DEFAULT '',
    active      INTEGER NOT NULL DEFAULT 1,
    sort        INTEGER NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL,
    updated_at  INTEGER NOT NULL
);
CREATE TABLE slide_images (
    id       INTEGER PRIMARY KEY,
    slide_id INTEGER NOT NULL REFERENCES slides(id) ON DELETE CASCADE,
    path     TEXT NOT NULL,
    sort     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_slides_sort ON slides(sort, id);
CREATE INDEX idx_slide_images ON slide_images(slide_id, sort);
INSERT INTO slides (title, kind, active, sort, created_at, updated_at)
    VALUES ('', 'default', 1, -1, CAST(strftime('%s','now') AS INTEGER), CAST(strftime('%s','now') AS INTEGER));
CREATE TABLE customers (
    id            INTEGER PRIMARY KEY,
    phone         TEXT NOT NULL UNIQUE,
    name          TEXT NOT NULL DEFAULT '',
    email         TEXT NOT NULL DEFAULT '',
    city          TEXT NOT NULL DEFAULT '',
    notes         TEXT NOT NULL DEFAULT '',
    source        TEXT NOT NULL DEFAULT 'website',
    no_offers     INTEGER NOT NULL DEFAULT 0,
    offer_sent_at INTEGER NOT NULL DEFAULT 0,
    created_at    INTEGER NOT NULL,
    updated_at    INTEGER NOT NULL
);
CREATE TABLE insta_posts (
    id         INTEGER PRIMARY KEY,
    url        TEXT NOT NULL UNIQUE,
    kind       TEXT NOT NULL DEFAULT 'post',
    img        TEXT NOT NULL DEFAULT '',
    handle     TEXT NOT NULL DEFAULT '',
    sort       INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
);
UPDATE settings SET value = '0' WHERE key = 'shippingFee'
    AND (SELECT value FROM settings WHERE key = 'freeShippingAbove') = '0'
"""
# The last line: "free delivery above 0" used to mean every order ships free. Now 0 means "no free delivery",
# so such a shop gets a delivery charge of 0 and its customers still pay nothing.

MIGRATIONS = [SCHEMA_V1, SCHEMA_V2]  # add new SQL strings here for future changes; never edit old ones

DEFAULT_SETTINGS = {
    "shopName": "Sai Boutique",
    "tagline": "Style that speaks you",
    "whatsapp": "919999999999",
    "phone": "+91 [phone number]",
    "email": "[email address]",
    "address": ["[Shop number, street]", "[Area, city, PIN code]"],
    "hours": ["Mon–Sat: 10:00 AM – 9:00 PM", "Sunday: 11:00 AM – 7:00 PM"],
    "mapQuery": "",
    "upiId": "",                 # e.g. shopname@okaxis, put in the WhatsApp messages to customers
    "minOrderValue": 0,          # smallest order total accepted (0 = no limit)
    "deliveryMode": "flat",      # "flat" = shippingFee for every order, "zones" = by PIN code and weight
    "freeShippingAbove": 1999,   # 0 = no free delivery
    "shippingFee": 99,
    "shipping": shipping.DEFAULT_SHIPPING,  # prices by PIN code zone and weight (admin: Delivery)
    "customDays": 3,             # extra days when a piece is stitched to measure
    "festivalTitle": "",         # home page festival section, empty = hidden
    "festivalNote": "",
    "lowStockAt": 2,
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
        swap_drawings(conn)
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise


# Real photos for the products that first shipped with placeholder drawings.
# Only rows that still show the old drawing are changed, so edits made in admin are kept.
PHOTO_SWAPS = [
    ("/images/kurti-black.svg", "/images/products/straight-kurti-teal.jpg",
     {"Straight Cut Kurti, Black": {"name": "Straight Cut Kurti, Peacock Teal",
                                    "colour": "Peacock teal with ivory embroidery",
                                    "description": "A peacock teal straight-cut kurti with ivory floral embroidery on the neckline and sleeve hems. Pairs with jeans, leggings or palazzos."}}),
    ("/images/festive-lehenga.svg", "/images/products/festive-lehenga-raspberry.jpg",
     {"Festive Lehenga Choli": {"colour": "Raspberry pink with gold",
                                "description": "Twirl-ready raspberry pink lehenga with gold floral embroidery, a matching choli and a soft blush net dupatta."}}),
]


def swap_drawings(conn):
    for old, new, texts in PHOTO_SWAPS:
        conn.execute("UPDATE categories SET img=? WHERE img=?", (new, old))
        for (pid, name) in conn.execute(
                "SELECT p.id, p.name FROM products p JOIN product_images i ON i.product_id=p.id WHERE i.path=?", (old,)).fetchall():
            conn.execute("UPDATE product_images SET path=? WHERE product_id=? AND path=?", (new, pid, old))
            for col, val in texts.get(name, {}).items():
                conn.execute(f"UPDATE products SET {col}=? WHERE id=?", (val, pid))


def load_seed(conn):
    """First run: the six categories and the sample products, 5 in stock per size. Runs inside migrate's transaction."""
    with open(os.path.join(HERE, "seed.json"), encoding="utf-8") as f:
        seed = json.load(f)
    for i, c in enumerate(seed["categories"]):
        conn.execute("INSERT INTO categories (slug, name, note, img, sort) VALUES (?,?,?,?,?)",
                     (c["slug"], c["name"], c["note"], c["img"], i))
    t = now()
    for p in seed["products"]:
        sizes = p.get("sizes") or []
        cur = conn.execute(
            """INSERT INTO products (name, cat, price, mrp, tag, featured, active, colour, fabric,
               description, details, sized, created_at, updated_at) VALUES (?,?,?,?,?,?,1,?,?,?,?,?,?,?)""",
            (p["name"], p["cat"], p["price"], p.get("mrp"), p.get("tag", ""), int(p.get("featured", False)),
             p.get("colour", ""), p.get("fabric", ""), p.get("desc", ""), json.dumps(p.get("details", [])),
             1 if sizes else 0, t, t))
        pid = cur.lastrowid
        for j, img in enumerate(p.get("images") or [p["img"]]):
            conn.execute("INSERT INTO product_images (product_id, path, sort) VALUES (?,?,?)", (pid, img, j))
        for j, s in enumerate(sizes or [NO_SIZE]):
            conn.execute("INSERT INTO stock (product_id, size, qty, sort) VALUES (?,?,5,?)", (pid, s, j))
            conn.execute("INSERT INTO stock_moves (product_id, size, change, reason, created_at) VALUES (?,?,5,?,?)",
                         (pid, s, "Opening stock", t))


def get_settings(conn):
    return {r["key"]: json.loads(r["value"]) for r in conn.execute("SELECT key, value FROM settings")}
