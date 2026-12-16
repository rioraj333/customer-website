"""API tests. Run from the server folder:  python -m pytest -q"""
import datetime
import importlib
import io
import os
import sys

import pytest
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

PASSWORD = "secret-pass-1"
# sample products from seed.json (ids in file order)
# 1-11 keep the old prices and rules; 12-20 are extra photo products
JUTE_BAG, POTLI, KUMKUM, DIYA, PLATE, SWEET_BOX, FRAME, STATIONERY, BOTTLE, FESTIVE, COMBO = range(1, 12)


@pytest.fixture
def app_mod(tmp_path, monkeypatch):
    monkeypatch.setenv("GIFT_DATA_DIR", str(tmp_path))
    import db
    import app as app_module
    importlib.reload(db)
    mod = importlib.reload(app_module)
    from werkzeug.security import generate_password_hash
    c = db.connect(mod.DB_PATH)
    c.execute("INSERT INTO admins (username, pw_hash, created_at) VALUES ('owner', ?, 0)", (generate_password_hash(PASSWORD),))
    c.close()
    return mod


@pytest.fixture
def client(app_mod):
    return app_mod.app.test_client()


def login(client):
    r = client.post("/api/admin/login", json={"username": "owner", "password": PASSWORD})
    assert r.status_code == 200, r.get_json()
    return {"X-CSRF-Token": r.get_json()["csrf"]}


def customer(**kw):
    c = {"name": "Priya", "phone": "98765 43210", "address": "12 Temple Street", "city": "Chennai",
         "pincode": "600017", "payPref": "COD"}
    c.update(kw)
    return c


def order(client, items, **cust):
    return client.post("/api/orders", json={"customer": customer(**cust), "items": items})


def stock_of(client, pid, variant="ONE"):
    return client.get(f"/api/products/{pid}").get_json()["stock"][variant]


def set_settings(client, h, **changes):
    s = client.get("/api/admin/settings", headers=h).get_json()
    s.update(changes)
    r = client.put("/api/admin/settings", json=s, headers=h)
    return r


# ---------------------------------------------------------------- shop

def test_shop_lists_seeded_products(client):
    d = client.get("/api/shop").get_json()
    assert len(d["categories"]) == 6
    assert len(d["products"]) == 20
    combo = d["products"][COMBO - 1]
    assert combo["cat"] == "combos" and combo["festival"] and combo["assorted"] and combo["makeDays"] == 2
    bag = d["products"][0]
    assert bag["moq"] == 50 and bag["price"] == 45 and bag["bestPrice"] == 36
    assert bag["variants"] == ["Natural", "Brown", "Mixed colours"]
    assert bag["custom"] is True and bag["customMax"] == 40
    assert d["products"][KUMKUM - 1]["variants"] is None
    assert "lowStockAt" not in d["settings"]
    assert set(d["payOptions"]) == {"COD", "UPI"}


def test_unit_price_levels(app_mod):
    tiers = [{"min": 25, "price": 85}, {"min": 50, "price": 78}, {"min": 100, "price": 70}]
    assert app_mod.unit_price(tiers, 24) is None
    assert app_mod.unit_price(tiers, 25) == 85
    assert app_mod.unit_price(tiers, 49) == 85
    assert app_mod.unit_price(tiers, 50) == 78
    assert app_mod.unit_price(tiers, 1000) == 70


# ---------------------------------------------------------------- orders

def test_order_uses_server_bulk_price_not_browser_price(client):
    r = order(client, [{"id": KUMKUM, "qty": 30, "price": 1}])
    assert r.status_code == 201, r.get_json()
    d = r.get_json()
    assert d["number"] == "RG-1001"
    assert d["subtotal"] == 30 * 85
    assert d["shipping"] == 150 and d["total"] == 30 * 85 + 150
    assert "RG-1001" in d["whatsappText"] and "@ ₹85" in d["whatsappText"]


def test_bigger_quantity_gets_lower_price(client):
    d = order(client, [{"id": KUMKUM, "qty": 120}]).get_json()
    assert d["subtotal"] == 120 * 70
    assert d["shipping"] == 0  # above the free delivery limit


def test_price_level_counts_all_colours_together(client):
    # 60 natural + 50 brown = 110 bags, so every bag gets the 100+ price
    r = order(client, [{"id": JUTE_BAG, "variant": "Natural", "qty": 60}, {"id": JUTE_BAG, "variant": "Brown", "qty": 50}])
    assert r.status_code == 201, r.get_json()
    assert r.get_json()["subtotal"] == 110 * 40
    assert stock_of(client, JUTE_BAG, "Natural") == 440
    assert stock_of(client, JUTE_BAG, "Brown") == 450


def test_below_minimum_order_quantity_is_refused(client):
    r = order(client, [{"id": JUTE_BAG, "variant": "Natural", "qty": 30}])
    assert r.status_code == 409
    d = r.get_json()
    assert d["moq"] == 50 and "minimum order" in d["error"]
    assert stock_of(client, JUTE_BAG, "Natural") == 500  # nothing was taken


def test_minimum_order_value(client):
    r = order(client, [{"id": POTLI, "variant": "Pink", "qty": 25}])  # 25 x 38 = 950
    assert r.status_code == 400
    assert "minimum order value" in r.get_json()["error"]


def test_variant_is_required_and_must_exist(client):
    assert order(client, [{"id": BOTTLE, "qty": 30}]).status_code == 409
    r = order(client, [{"id": BOTTLE, "variant": "Purple", "qty": 30}])
    assert r.status_code == 409 and "Purple" in r.get_json()["error"]


def test_custom_text_saved_per_line(client):
    h = login(client)
    r = order(client, [{"id": SWEET_BOX, "qty": 25, "custom": "Thank you – Baby Anya, 12 Jan"},
                       {"id": SWEET_BOX, "qty": 25, "custom": "With love – Kavya"}])
    assert r.status_code == 201, r.get_json()
    d = r.get_json()
    assert d["subtotal"] == 50 * 50  # 50 boxes in total reach the 50+ price
    assert d["hasCustom"] is True
    assert 'print: "With love – Kavya"' in d["whatsappText"]
    o = client.get("/api/admin/orders/1", headers=h).get_json()
    assert o["has_custom"] == 1
    assert sorted(i["custom_text"] for i in o["items"]) == ["Thank you – Baby Anya, 12 Jan", "With love – Kavya"]
    assert len(client.get("/api/admin/orders?status=Custom", headers=h).get_json()["orders"]) == 1


def test_custom_text_rules(client):
    r = order(client, [{"id": KUMKUM, "qty": 30, "custom": "Ravi"}])
    assert r.status_code == 400 and "can't have a printed" in r.get_json()["error"]
    r = order(client, [{"id": FRAME, "qty": 20, "custom": "A very long baby name indeed!!"}])  # max 25
    assert r.status_code == 400 and "too long" in r.get_json()["error"]


def test_not_enough_stock(client):
    r = order(client, [{"id": KUMKUM, "qty": 501}])
    assert r.status_code == 409
    d = r.get_json()
    assert d["available"] == 500 and "only 500" in d["error"]


def test_event_date(client):
    past = (datetime.date.today() - datetime.timedelta(days=1)).isoformat()
    assert order(client, [{"id": KUMKUM, "qty": 30}], eventDate=past).status_code == 400
    assert order(client, [{"id": KUMKUM, "qty": 30}], eventDate="31-12-2026").status_code == 400
    soon = (datetime.date.today() + datetime.timedelta(days=5)).isoformat()
    r = order(client, [{"id": KUMKUM, "qty": 30}], eventDate=soon, occasion="Housewarming")
    assert r.status_code == 201
    assert f"Housewarming on {soon}" in r.get_json()["whatsappText"]
    h = login(client)
    up = client.get("/api/admin/dashboard", headers=h).get_json()["upcoming"]
    assert [o["event_date"] for o in up] == [soon]


def test_bad_customer_details(client):
    assert order(client, [{"id": KUMKUM, "qty": 30}], phone="123").status_code == 400
    assert order(client, [{"id": KUMKUM, "qty": 30}], pincode="12").status_code == 400
    assert order(client, [{"id": KUMKUM, "qty": 30}], payPref="Bitcoin").status_code == 400
    assert order(client, []).status_code == 400


def test_orders_are_rate_limited(client, app_mod):
    for _ in range(app_mod.MAX_ORDERS_PER_HOUR):
        assert order(client, [{"id": KUMKUM, "qty": 25}]).status_code == 201
    assert order(client, [{"id": KUMKUM, "qty": 25}]).status_code == 429


# ---------------------------------------------------------------- payments

def test_upi_payment_details(client):
    d = order(client, [{"id": KUMKUM, "qty": 30}], payPref="UPI").get_json()
    assert d["payment"]["method"] == "UPI" and "upiLink" not in d["payment"]  # no UPI ID set yet
    h = login(client)
    assert set_settings(client, h, upiId="not a upi").status_code == 400
    assert set_settings(client, h, upiId="giftshop@okaxis").status_code == 200
    d = order(client, [{"id": KUMKUM, "qty": 30}], payPref="UPI").get_json()
    p = d["payment"]
    assert p["upiId"] == "giftshop@okaxis"
    assert p["upiLink"].startswith("upi://pay?pa=giftshop@okaxis&") and "am=2700.00" in p["upiLink"]
    r = client.get(p["qr"])
    assert r.status_code == 200 and r.mimetype == "image/png"
    assert client.get("/api/upi-qr?amount=100&note=<script>").status_code == 400


def test_mark_paid(client):
    order(client, [{"id": KUMKUM, "qty": 30}], payPref="UPI")
    h = login(client)
    r = client.post("/api/admin/orders/1/payment", json={"paymentStatus": "Paid", "method": "UPI", "ref": "412345678901"}, headers=h)
    assert r.status_code == 200
    o = r.get_json()
    assert o["payment_status"] == "Paid" and o["payment_ref"] == "412345678901"
    assert client.post("/api/admin/orders/1/payment", json={"paymentStatus": "Paid", "method": "Gold"}, headers=h).status_code == 400


# ---------------------------------------------------------------- admin

def test_admin_needs_login_and_csrf(client):
    assert client.get("/api/admin/orders").status_code == 401
    login(client)
    assert client.post("/api/admin/orders/1/note", json={"note": "x"}).status_code == 403


def test_wrong_password_locks_after_tries(client):
    for _ in range(5):
        assert client.post("/api/admin/login", json={"username": "owner", "password": "nope"}).status_code == 401
    assert client.post("/api/admin/login", json={"username": "owner", "password": PASSWORD}).status_code == 429


def test_status_flow_and_cancel_restores_stock(client):
    order(client, [{"id": JUTE_BAG, "variant": "Natural", "qty": 60}])
    h = login(client)
    assert client.post("/api/admin/orders/1/status", json={"status": "Shipped"}, headers=h).status_code == 400
    for st in ("Confirmed", "Making", "Packed"):
        r = client.post("/api/admin/orders/1/status", json={"status": st}, headers=h)
        assert r.status_code == 200 and r.get_json()["status"] == st
    assert stock_of(client, JUTE_BAG, "Natural") == 440
    client.post("/api/admin/orders/1/status", json={"status": "Cancelled"}, headers=h)
    assert stock_of(client, JUTE_BAG, "Natural") == 500


def product_body(**kw):
    p = {"name": "Brass Lotus Diya", "cat": "pooja", "tiers": [{"min": 24, "price": 99}, {"min": 48, "price": 89}],
         "hasVariants": False, "stock": {"ONE": 200}, "custom": False}
    p.update(kw)
    return p


def test_create_product_with_price_levels(client):
    h = login(client)
    r = client.post("/api/admin/products", json=product_body(tiers=[{"min": "48", "price": "89"}, {"min": 24, "price": 99}]), headers=h)
    assert r.status_code == 201, r.get_json()
    p = r.get_json()
    assert p["tiers"] == [{"min": 24, "price": 99}, {"min": 48, "price": 89}]  # sorted
    assert p["moq"] == 24 and p["stock"] == {"ONE": 200}


@pytest.mark.parametrize("tiers,msg", [
    ([], "at least one price level"),
    ([{"min": 24, "price": 99}, {"min": 24, "price": 90}], "both start at 24"),
    ([{"min": 24, "price": 90}, {"min": 48, "price": 99}], "should not be more"),
    ([{"min": 0, "price": 90}], "between"),
])
def test_bad_price_levels(client, tiers, msg):
    h = login(client)
    r = client.post("/api/admin/products", json=product_body(tiers=tiers), headers=h)
    assert r.status_code == 400 and msg in r.get_json()["error"]


def test_product_with_options_and_custom_text(client):
    h = login(client)
    r = client.post("/api/admin/products", headers=h, json=product_body(
        hasVariants=True, stock={"Red": 100, "Blue": 50}, custom=True, customLabel="", customMax=20))
    p = r.get_json()
    assert p["variants"] == ["Red", "Blue"]
    assert p["custom"] and p["customLabel"] == "Name or message to print" and p["customMax"] == 20


def test_photo_upload_is_made_square(client, app_mod):
    h = login(client)
    buf = io.BytesIO()
    Image.new("RGB", (800, 500), "orange").save(buf, "PNG")
    buf.seek(0)
    r = client.post(f"/api/admin/products/{KUMKUM}/images", data={"photo": (buf, "a.png")}, headers=h,
                    content_type="multipart/form-data")
    assert r.status_code == 201
    path = r.get_json()["images"][-1]["path"]
    with Image.open(os.path.join(app_mod.UPLOAD_DIR, os.path.basename(path))) as im:
        assert im.size == (1200, 1200)
    bad = client.post(f"/api/admin/products/{KUMKUM}/images", data={"photo": (io.BytesIO(b"nope"), "a.jpg")}, headers=h,
                      content_type="multipart/form-data")
    assert bad.status_code == 400


def test_stock_adjust(client):
    h = login(client)
    r = client.post("/api/admin/stock/adjust", json={"productId": BOTTLE, "variant": "Rose gold", "change": -20, "reason": "Damaged"}, headers=h)
    assert r.get_json()["stock"]["Rose gold"] == 480
    assert client.post("/api/admin/stock/adjust", json={"productId": BOTTLE, "variant": "Rose gold", "change": -1000}, headers=h).status_code == 400


def test_settings_validation(client):
    h = login(client)
    r = set_settings(client, h, whatsapp="98765 43210", minOrderValue=2000, customDays=5)
    assert r.status_code == 200
    s = r.get_json()
    assert s["whatsapp"] == "919876543210" and s["minOrderValue"] == 2000
    assert client.get("/api/shop").get_json()["settings"]["customDays"] == 5
    assert set_settings(client, h, instagram="instagram.com/x").status_code == 400


# ---------------------------------------------------------------- printing charge, printing minimum, festival

def test_printing_adds_extra_price_per_piece(client):
    # jute bag: 120 pieces reach the 100+ price (₹40); printed pieces cost ₹3 more
    r = order(client, [{"id": JUTE_BAG, "variant": "Natural", "qty": 100, "custom": "Ravi & Meena"},
                       {"id": JUTE_BAG, "variant": "Brown", "qty": 20}])
    assert r.status_code == 201, r.get_json()
    d = r.get_json()
    assert d["subtotal"] == 100 * 43 + 20 * 40
    assert "@ ₹43" in d["whatsappText"] and "@ ₹40" in d["whatsappText"]


def test_printing_minimum(client):
    # jute bag needs 100 printed pieces; 60 printed + 60 plain reaches the normal minimum but not the printing one
    r = order(client, [{"id": JUTE_BAG, "variant": "Natural", "qty": 60, "custom": "Ravi & Meena"},
                       {"id": JUTE_BAG, "variant": "Brown", "qty": 60}])
    assert r.status_code == 409
    d = r.get_json()
    assert d["customMoq"] == 100 and "at least 100" in d["error"]
    assert stock_of(client, JUTE_BAG, "Natural") == 500
    # the same pieces without printing are fine
    assert order(client, [{"id": JUTE_BAG, "variant": "Natural", "qty": 60}]).status_code == 201


def test_product_print_and_festival_fields(client):
    h = login(client)
    r = client.post("/api/admin/products", headers=h, json=product_body(
        custom=True, customExtra=5, customMoq=60, makeDays=7, assorted=True, festival=True))
    p = r.get_json()
    assert (p["customExtra"], p["customMoq"], p["makeDays"], p["assorted"], p["festival"]) == (5, 60, 7, True, True)
    assert client.post("/api/admin/products", headers=h, json=product_body(makeDays=200)).status_code == 400


def test_festival_settings(client):
    s = client.get("/api/shop").get_json()["settings"]
    assert s["festivalTitle"]
    h = login(client)
    assert set_settings(client, h, festivalTitle="", festivalNote="").status_code == 200
    assert client.get("/api/shop").get_json()["settings"]["festivalTitle"] == ""


def test_old_database_is_upgraded(tmp_path, monkeypatch):
    """A shop already running on the first database version keeps its data and gets the new columns."""
    import db
    importlib.reload(db)
    path = str(tmp_path / "old.db")
    c = db.connect(path)
    for stmt in [s.strip() for s in db.SCHEMA_V1.split(";") if s.strip()]:
        c.execute(stmt)
    c.execute("PRAGMA user_version = 1")
    c.execute("INSERT INTO categories (slug, name) VALUES ('pooja', 'Pooja')")
    c.execute("""INSERT INTO products (name, cat, tiers, created_at, updated_at)
                 VALUES ('Old diya', 'pooja', '[{"min": 10, "price": 50}]', 0, 0)""")
    db.migrate(c)
    assert c.execute("PRAGMA user_version").fetchone()[0] == len(db.MIGRATIONS)
    row = c.execute("SELECT name, custom_extra, make_days, festival FROM products").fetchone()
    assert tuple(row) == ("Old diya", 0, 0, 0)
    assert c.execute("SELECT COUNT(*) FROM products").fetchone()[0] == 1  # sample data not added on top
    c.close()
