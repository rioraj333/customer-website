"""Tests for the bigger admin: reports, categories, slides, delivery, customers, users, stitching, bulk prices.
Run from the server folder:  python -m pytest -q"""
import datetime
import io
import json
import os

import pytest
from PIL import Image

from test_api import PASSWORD, app_mod, customer, login, stock_of  # noqa: F401  (app_mod is a fixture)

SAREE, COTTON, SUIT = 1, 5, 6   # a saree without sizes, a saree in two colours, a suit in sizes S to XXL


@pytest.fixture
def client(app_mod):
    """The sample shop with plenty of stock, bulk prices and delivery by PIN code, so every rule can be tried."""
    import db
    c = db.connect(app_mod.DB_PATH)
    c.execute("UPDATE products SET price=100, mrp=NULL, weight_g=150, tiers=? WHERE id=?",
              ('[{"min": 25, "price": 85}, {"min": 50, "price": 78}, {"min": 100, "price": 70}]', SAREE))
    c.execute("UPDATE products SET price=55, mrp=NULL, weight_g=40, tiers=?, sized=1, option_kind='colour', custom=1, custom_extra=3 WHERE id=?",
              ('[{"min": 50, "price": 45}, {"min": 100, "price": 40}]', COTTON))
    c.execute("DELETE FROM stock WHERE product_id=?", (COTTON,))
    c.executemany("INSERT INTO stock (product_id, size, qty, sort) VALUES (?,?,500,?)", [(COTTON, "Natural", 0), (COTTON, "Brown", 1)])
    c.execute("UPDATE stock SET qty=500")
    zones = dict(db.DEFAULT_SETTINGS["shipping"], shopPincode="627001", minCharge=40)
    for k, v in (("deliveryMode", "zones"), ("shipping", zones), ("freeShippingAbove", 5000)):
        c.execute("UPDATE settings SET value=? WHERE key=?", (json.dumps(v), k))
    c.close()
    return app_mod.app.test_client()


@pytest.fixture
def plain(app_mod):
    """The shop exactly as it is installed."""
    return app_mod.app.test_client()


def order(client, items, **cust):
    return client.post("/api/orders", json={"customer": customer(**cust), "items": items})


def set_settings(client, h, **changes):
    s = client.get("/api/admin/settings", headers=h).get_json()
    s.update(changes)
    return client.put("/api/admin/settings", json=s, headers=h)


def test_unit_price_levels(app_mod):
    tiers = [{"min": 1, "price": 100}, {"min": 25, "price": 85}, {"min": 50, "price": 78}, {"min": 100, "price": 70}]
    assert app_mod.unit_price(tiers, 1) == 100
    assert app_mod.unit_price(tiers, 24) == 100
    assert app_mod.unit_price(tiers, 25) == 85
    assert app_mod.unit_price(tiers, 49) == 85
    assert app_mod.unit_price(tiers, 50) == 78
    assert app_mod.unit_price(tiers, 1000) == 70


# ---------------------------------------------------------------- orders

# ---------------------------------------------------------------- payments

def test_order_list_pages(client):
    for _ in range(5):
        assert order(client, [{"id": SAREE, "qty": 30}]).status_code == 201
    h = login(client)
    d = client.get("/api/admin/orders?per=2&page=1", headers=h).get_json()
    assert (d["total"], d["pages"], d["page"]) == (5, 3, 1)
    assert [o["number"] for o in d["orders"]] == ["SB-1005", "SB-1004"] and d["orders"][0]["itemCount"] == 30
    d = client.get("/api/admin/orders?per=2&page=3", headers=h).get_json()
    assert [o["number"] for o in d["orders"]] == ["SB-1001"]
    assert client.get("/api/admin/orders?per=2&page=9", headers=h).get_json()["page"] == 3  # past the end: last page
    d = client.get("/api/admin/orders", headers=h).get_json()
    assert d["per"] == 20 and len(d["orders"]) == 5


def test_sales_report(client, app_mod):
    import db
    h = login(client)
    report = lambda a, b: client.get(f"/api/admin/reports/sales?from={a}&to={b}", headers=h)
    pay = lambda oid, st="Paid": client.post(f"/api/admin/orders/{oid}/payment", json={"paymentStatus": st, "method": "UPI"}, headers=h)
    now = datetime.date.today()
    month = now.replace(day=1)
    last_end = month - datetime.timedelta(days=1)
    last_start = last_end.replace(day=1)

    # a new order is not a sale until it is paid
    assert order(client, [{"id": SAREE, "qty": 30}]).status_code == 201
    total = client.get("/api/admin/orders/1", headers=h).get_json()["total"]
    d = report(now, now).get_json()
    assert d["totals"]["amount"] == 0 and d["top"] == [] and d["unpaid"] == {"orders": 1, "amount": total}
    dash = client.get("/api/admin/dashboard", headers=h).get_json()
    assert dash["today"] == dash["month"] == dash["year"] == {"orders": 0, "amount": 0}
    assert pay(1).get_json()["paid_at"] > 0
    d = report(now, now).get_json()
    assert d["totals"]["amount"] == total and d["unpaid"]["orders"] == 0 and d["top"][0]["pieces"] == 30
    assert client.get("/api/admin/dashboard", headers=h).get_json()["today"] == {"orders": 1, "amount": total}
    assert pay(1, "Pending").get_json()["paid_at"] == 0
    assert report(now, now).get_json()["totals"]["amount"] == 0

    for _ in range(6):
        assert order(client, [{"id": SAREE, "qty": 30}]).status_code == 201
    at = lambda d, hh, mm: int(datetime.datetime(d.year, d.month, d.day, hh, mm).timestamp())
    c = db.connect(app_mod.DB_PATH)
    # paid in the first and last minute of last month, the minute before and after it, a cancelled one, and 2 years ago
    times = [at(last_start, 0, 0), at(last_end, 23, 59), at(last_start - datetime.timedelta(days=1), 23, 59), at(month, 0, 0),
             at(last_end, 12, 0), at(now - datetime.timedelta(days=730), 12, 0)]
    for i, t in enumerate(times, 2):
        c.execute("UPDATE orders SET payment_status='Paid', paid_at=?, subtotal=1000, shipping=50, total=1050 WHERE id=?", (t, i))
    c.execute("UPDATE orders SET status='Cancelled' WHERE id=6")
    c.close()
    assert pay(2).get_json()["paid_at"] == times[0]  # already paid: the day of the sale stays
    d = report(last_start, last_end).get_json()
    assert d["totals"] == {"orders": 2, "pieces": 60, "amount": 2100, "items": 2000, "delivery": 100}
    assert d["by"] == "day" and len(d["rows"]) == last_end.day
    assert d["rows"][0]["amount"] == d["rows"][-1]["amount"] == 1050
    assert d["top"][0]["id"] == SAREE and d["top"][0]["pieces"] == 60
    dash = client.get("/api/admin/dashboard", headers=h).get_json()
    assert dash["lastMonth"] == {"orders": 2, "amount": 2100}
    assert dash["month"] == {"orders": 1, "amount": 1050} and dash["year"] == {"orders": 4, "amount": 4200}
    year = report(app_mod.months_back(month, 11), now).get_json()
    assert year["by"] == "month" and len(year["rows"]) == 12 and year["totals"]["orders"] == 4
    assert report(now, last_start).status_code == 400 and report("", now).status_code == 400
    assert report("2001-01-01", now).status_code == 400  # too long


def test_payment_date_and_refund(client, app_mod):
    import db
    h = login(client)
    today = datetime.date.today()
    ago = lambda n: today - datetime.timedelta(days=n)
    report = lambda d: client.get(f"/api/admin/reports/sales?from={d}&to={d}", headers=h).get_json()
    pay = lambda oid, **kw: client.post(f"/api/admin/orders/{oid}/payment", json={"paymentStatus": "Paid", "method": "Cash", **kw}, headers=h)
    for _ in range(3):
        assert order(client, [{"id": SAREE, "qty": 30}]).status_code == 201
    c = db.connect(app_mod.DB_PATH)
    c.execute("UPDATE orders SET created_at=created_at-10*86400")
    c.close()
    # the money came 3 days ago, but the owner marks it today
    r = pay(1, paidOn=ago(3).isoformat()).get_json()
    total = r["total"]
    assert "Marked as paid on" in r["events"][-1]["text"]
    d = report(ago(3))
    assert d["totals"]["amount"] == total and d["methods"] == [["Cash", total]] and report(today)["totals"]["amount"] == 0
    for bad in (today + datetime.timedelta(days=1), ago(11), "x", 5):
        assert pay(2, paidOn=bad if isinstance(bad, int) else str(bad)).status_code == 400
    # marking it again changes nothing; choosing another day moves the sale
    assert pay(1).get_json()["paid_at"] == r["paid_at"]
    pay(1, paidOn=today.isoformat())
    assert report(ago(3))["totals"]["amount"] == 0 and report(today)["totals"]["amount"] == total
    # cancelled after payment: out of the sales, shown as money to return until it is returned
    client.post("/api/admin/orders/1/status", json={"status": "Cancelled"}, headers=h)
    d = report(today)
    assert d["totals"]["amount"] == 0 and d["top"] == [] and d["methods"] == [] and d["refund"] == {"orders": 1, "amount": total}
    r = client.post("/api/admin/orders/1/payment", json={"paymentStatus": "Pending"}, headers=h).get_json()
    assert r["events"][-1]["text"] == "Money returned to the customer"
    assert report(today)["refund"]["orders"] == 0
    assert pay(1).status_code == 400   # a cancelled order can't be paid


def test_sales_add_up_for_any_mix_of_orders(client, app_mod):
    """Random orders in every state: the report equals a plain count by hand, for many date ranges."""
    import random
    import db
    rnd = random.Random(7)
    h = login(client)
    today = datetime.date.today()
    c = db.connect(app_mod.DB_PATH)
    made = []
    for oid in range(1, 301):
        placed = today - datetime.timedelta(days=rnd.randint(0, 420))
        paid = placed + datetime.timedelta(days=rnd.randint(0, (today - placed).days))
        st, ps = rnd.choice(["New", "Confirmed", "Packed", "Delivered", "Cancelled"]), rnd.choice(["Paid", "Paid", "Pending"])
        hh, mm = rnd.choice([(0, 0), (23, 59), (12, 0)])
        at = lambda d: int(datetime.datetime(d.year, d.month, d.day, hh, mm).timestamp())
        sub, ship, qty = rnd.randint(1, 5000), rnd.choice([0, 90]), rnd.randint(1, 200)
        c.execute("""INSERT INTO orders (id, status, customer_name, phone, address, city, pincode, payment_status, payment_method, paid_at,
                     subtotal, shipping, total, created_at, updated_at) VALUES (?,?,'A','9','x','y','600017',?,?,?,?,?,?,?,0)""",
                  (oid, st, ps, "UPI" if ps == "Paid" else "", at(paid) if ps == "Paid" else 0, sub, ship, sub + ship, at(placed)))
        c.execute("INSERT INTO order_items (order_id, product_id, name, size, price, qty) VALUES (?,?,'x','ONE',1,?)", (oid, rnd.randint(1, 5), qty))
        made.append((st, ps, placed, paid, sub + ship, qty))
    c.close()
    month = today.replace(day=1)
    last = month - datetime.timedelta(days=1)
    presets = {"today": (today, today), "month": (month, today), "lastMonth": (last.replace(day=1), last),
               "year": (app_mod.months_back(month, 11), today)}
    dash = client.get("/api/admin/dashboard", headers=h).get_json()
    ranges = list(presets.items()) + [("", tuple(sorted(today - datetime.timedelta(days=rnd.randint(0, 420)) for _ in "ab"))) for _ in range(25)]
    for name, (a, b) in ranges:
        d = client.get(f"/api/admin/reports/sales?from={a}&to={b}", headers=h).get_json()
        sold = [m for m in made if m[0] != "Cancelled" and m[1] == "Paid" and a <= m[3] <= b]
        t = d["totals"]
        assert (t["orders"], t["amount"], t["pieces"]) == (len(sold), sum(m[4] for m in sold), sum(m[5] for m in sold))
        for k in ("orders", "amount", "pieces"):
            assert sum(r[k] for r in d["rows"]) == t[k]
        assert t["items"] + t["delivery"] == t["amount"] == sum(m[1] for m in d["methods"])
        assert sum(p["pieces"] for p in d["top"]) == t["pieces"]
        assert d["unpaid"]["amount"] == sum(m[4] for m in made if m[0] != "Cancelled" and m[1] == "Pending" and a <= m[2] <= b)
        if name:
            assert dash[name] == {"orders": t["orders"], "amount": t["amount"]}


def test_months_back(app_mod):
    assert app_mod.months_back(datetime.date(2026, 12, 1), 11) == datetime.date(2026, 1, 1)
    assert app_mod.months_back(datetime.date(2026, 1, 1), 1) == datetime.date(2025, 12, 1)


def test_sales_report_needs_login(client):
    assert client.get("/api/admin/reports/sales?from=2026-01-01&to=2026-01-31").status_code == 401


def test_email_bill(client, tmp_path, monkeypatch):
    import email
    h = login(client)
    # an order with an email from checkout
    assert order(client, [{"id": SAREE, "qty": 30}], email="bad@").status_code == 400
    assert order(client, [{"id": SAREE, "qty": 30}], email="priya@example.com").status_code == 201
    # email not set up on the server: a clear message, nothing sent
    for k in ("SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD", "SAI_MAIL_DIR"):
        monkeypatch.delenv(k, raising=False)
    assert client.get("/api/admin/settings", headers=h).get_json()["mailReady"] is False
    r = client.post("/api/admin/orders/1/email", json={}, headers=h)
    assert r.status_code == 503 and "not set up" in r.get_json()["error"]
    # set up (test mode writes the email to a folder)
    mails = tmp_path / "mails"
    monkeypatch.setenv("SAI_MAIL_DIR", str(mails))
    assert client.get("/api/admin/settings", headers=h).get_json()["mailReady"] is True
    r = client.post("/api/admin/orders/1/email", json={}, headers=h)
    assert r.status_code == 200 and r.get_json()["events"][-1]["text"] == "Bill emailed to priya@example.com"
    msg = email.message_from_bytes(next(mails.iterdir()).read_bytes(), policy=email.policy.default)
    assert msg["To"] == "priya@example.com" and "SB-1001" in msg["Subject"]
    body = msg.get_body(("html",)).get_content()
    assert "₹2,820" in body and "Kanchipuram" in body
    # no email on the order: the owner types one, and it is saved
    order(client, [{"id": SAREE, "qty": 30}], name="<b>Ravi</b>")
    assert client.post("/api/admin/orders/2/email", json={}, headers=h).status_code == 400
    assert client.post("/api/admin/orders/2/email", json={"email": "not an email"}, headers=h).status_code == 400
    r = client.post("/api/admin/orders/2/email", json={"email": "ravi@example.com"}, headers=h)
    assert r.status_code == 200 and r.get_json()["email"] == "ravi@example.com"
    newest = sorted(mails.iterdir())[-1]
    html = email.message_from_bytes(newest.read_bytes(), policy=email.policy.default).get_body(("html",)).get_content()
    assert "<b>Ravi</b>" not in html and "&lt;b&gt;Ravi" in html   # customer text is escaped
    assert client.post("/api/orders/1/email", json={}).status_code in (404, 405)


def test_mark_paid(client):
    order(client, [{"id": SAREE, "qty": 30}])
    h = login(client)
    r = client.post("/api/admin/orders/1/payment", json={"paymentStatus": "Paid", "method": "UPI", "ref": "412345678901"}, headers=h)
    assert r.status_code == 200
    o = r.get_json()
    assert o["payment_status"] == "Paid" and o["payment_ref"] == "412345678901"
    assert client.post("/api/admin/orders/1/payment", json={"paymentStatus": "Paid", "method": "Gold"}, headers=h).status_code == 400


# ---------------------------------------------------------------- admin

def test_status_flow_and_cancel_restores_stock(client):
    order(client, [{"id": COTTON, "size": "Natural", "qty": 60}])
    h = login(client)
    assert client.post("/api/admin/orders/1/status", json={"status": "Shipped"}, headers=h).status_code == 400
    for st in ("Confirmed", "Stitching", "Packed"):
        r = client.post("/api/admin/orders/1/status", json={"status": st}, headers=h)
        assert r.status_code == 200 and r.get_json()["status"] == st
    assert stock_of(client, COTTON, "Natural") == 440
    client.post("/api/admin/orders/1/status", json={"status": "Cancelled"}, headers=h)
    assert stock_of(client, COTTON, "Natural") == 500


def product_body(**kw):
    p = {"name": "Kalamkari Cotton Saree", "cat": "kurtis", "tiers": [{"min": 1, "price": 120}, {"min": 24, "price": 99}, {"min": 48, "price": 89}],
         "sized": False, "stock": {"ONE": 200}, "custom": False, "weightG": 120}
    p.update(kw)
    return p


def test_create_product_with_price_levels(client):
    h = login(client)
    r = client.post("/api/admin/products", json=product_body(tiers=[{"min": "48", "price": "89"}, {"min": 1, "price": 120}, {"min": 24, "price": 99}]), headers=h)
    assert r.status_code == 201, r.get_json()
    p = r.get_json()
    assert p["tiers"] == [{"min": 1, "price": 120}, {"min": 24, "price": 99}, {"min": 48, "price": 89}]  # sorted
    assert p["price"] == 120 and p["bestPrice"] == 89 and p["stock"] == {"ONE": 200}


def test_discounts_with_the_same_price_are_left_out(client):
    # the example from the owner's screen: two of these rows change nothing
    h = login(client)
    tiers = [{"min": 1, "price": 100}, {"min": 50, "price": 100}, {"min": 51, "price": 75}, {"min": 100, "price": 75}, {"min": 200, "price": 60}]
    p = client.post("/api/admin/products", json=product_body(tiers=tiers), headers=h).get_json()
    assert p["tiers"] == [{"min": 1, "price": 100}, {"min": 51, "price": 75}, {"min": 200, "price": 60}]


@pytest.mark.parametrize("tiers,msg", [
    ([], "price for 1 piece"),
    ([{"min": 24, "price": 99}], "price for 1 piece"),
    ([{"min": 1, "price": 99}, {"min": 24, "price": 90}, {"min": 24, "price": 80}], "both for 24"),
    ([{"min": 1, "price": 90}, {"min": 48, "price": 99}], "should be lower"),
    ([{"min": 0, "price": 90}], "between"),
])
def test_bad_price_levels(client, tiers, msg):
    h = login(client)
    r = client.post("/api/admin/products", json=product_body(tiers=tiers), headers=h)
    assert r.status_code == 400 and msg in r.get_json()["error"]


def test_product_with_options_and_custom_text(client):
    h = login(client)
    r = client.post("/api/admin/products", headers=h, json=product_body(
        sized=True, optionKind="colour", stock={"Red": 100, "Blue": 50}, custom=True, customLabel="", customMax=20))
    p = r.get_json()
    assert p["sizes"] == ["Red", "Blue"]
    assert p["custom"] and p["customLabel"] == "Blouse / sleeve / length measurements" and p["customMax"] == 20


def test_settings_validation(client):
    h = login(client)
    r = set_settings(client, h, whatsapp="98765 43210", minOrderValue=2000, customDays=5)
    assert r.status_code == 200
    s = r.get_json()
    assert s["whatsapp"] == "919876543210" and s["minOrderValue"] == 2000
    assert client.get("/api/shop").get_json()["settings"]["customDays"] == 5
    assert set_settings(client, h, instagram="instagram.com/x").status_code == 400


# ---------------------------------------------------------------- printing charge, printing minimum, festival

# ---------------------------------------------------------------- categories (categories) from the admin

def test_add_rename_hide_and_order_categories(client):
    h = login(client)
    r = client.post("/api/admin/categories", json={"name": "Seemantham & Valaikappu", "note": "Bangles, sweets"}, headers=h)
    assert r.status_code == 201, r.get_json()
    slug = r.get_json()["slug"]
    assert slug == "seemantham-valaikappu"
    assert client.post("/api/admin/categories", json={"name": "seemantham & valaikappu"}, headers=h).status_code == 400
    assert any(c["slug"] == slug for c in client.get("/api/shop").get_json()["categories"])
    # a product can use the new category
    assert client.post("/api/admin/products", json=product_body(cat=slug), headers=h).status_code == 201
    # rename keeps the slug, hide takes it off the website
    r = client.put(f"/api/admin/categories/{slug}", json={"name": "Seemantham", "note": "", "active": False}, headers=h)
    c = next(x for x in r.get_json()["categories"] if x["slug"] == slug)
    assert c["name"] == "Seemantham" and c["active"] is False and c["products"] == 1
    assert all(x["slug"] != slug for x in client.get("/api/shop").get_json()["categories"])
    # new order
    slugs = [x["slug"] for x in client.get("/api/admin/categories", headers=h).get_json()["categories"]]
    r = client.post("/api/admin/categories/order", json={"slugs": [slugs[-1]] + slugs[:-1]}, headers=h)
    assert r.get_json()["categories"][0]["slug"] == slug
    assert client.post("/api/admin/categories/order", json={"slugs": slugs[:2]}, headers=h).status_code == 400


def test_delete_category_moves_its_items(client):
    h = login(client)
    chudi = [p["id"] for p in client.get("/api/shop").get_json()["products"] if p["cat"] == "chudithar"]
    assert chudi
    # without saying where the items go, nothing is deleted
    r = client.delete("/api/admin/categories/chudithar", headers=h)
    assert r.status_code == 409 and r.get_json()["products"] == len(chudi) and "Choose another category" in r.get_json()["error"]
    assert client.delete("/api/admin/categories/chudithar", json={"moveTo": "chudithar"}, headers=h).status_code == 400
    assert client.delete("/api/admin/categories/chudithar", json={"moveTo": "nope"}, headers=h).status_code == 400
    # move them to Kurtis and delete, in one step
    r = client.delete("/api/admin/categories/chudithar", json={"moveTo": "kurtis"}, headers=h)
    assert r.status_code == 200 and r.get_json()["moved"] == len(chudi)
    assert all(c["slug"] != "chudithar" for c in r.get_json()["categories"])
    shop = client.get("/api/shop").get_json()["products"]
    assert all(p["cat"] == "kurtis" for p in shop if p["id"] in chudi)  # items kept, now under Kurtis
    # an empty category is deleted straight away; the last category can't be
    slug = client.post("/api/admin/categories", json={"name": "Christmas"}, headers=h).get_json()["slug"]
    assert client.delete(f"/api/admin/categories/{slug}", headers=h).status_code == 200
    assert client.delete("/api/admin/categories/nope", headers=h).status_code == 404


def test_last_category_cannot_be_deleted(client):
    h = login(client)
    slugs = [c["slug"] for c in client.get("/api/admin/categories", headers=h).get_json()["categories"]]
    for slug in slugs[1:]:
        assert client.delete(f"/api/admin/categories/{slug}", json={"moveTo": slugs[0]}, headers=h).status_code == 200
    r = client.delete(f"/api/admin/categories/{slugs[0]}", headers=h)
    assert r.status_code == 400 and "at least one category" in r.get_json()["error"]


def test_category_photo(client, app_mod):
    h = login(client)
    buf = io.BytesIO()
    Image.new("RGB", (900, 600), "teal").save(buf, "PNG")
    buf.seek(0)
    r = client.post("/api/admin/categories/kurtis/image", data={"photo": (buf, "p.png")}, headers=h, content_type="multipart/form-data")
    assert r.status_code == 200
    img = next(c for c in r.get_json()["categories"] if c["slug"] == "kurtis")["img"]
    with Image.open(os.path.join(app_mod.UPLOAD_DIR, os.path.basename(img))) as im:
        assert im.size == (800, 800)


# ---------------------------------------------------------------- home page slides

def slide_body(**kw):
    s = {"title": "Diwali sarees", "subtitle": "Order early", "buttonText": "Shop now", "link": "shop.html?cat=festive"}
    s.update(kw)
    return s


def picture(colour="orange", size=(1000, 1000)):
    buf = io.BytesIO()
    Image.new("RGB", size, colour).save(buf, "PNG")
    buf.seek(0)
    return buf


def add_picture(client, h, sid, colour="orange"):
    r = client.post(f"/api/admin/slides/{sid}/images", data={"photo": (picture(colour, (1600, 640)), "p.png")}, headers=h,
                    content_type="multipart/form-data")
    assert r.status_code == 201, r.get_json()
    return r.get_json()


def new_show(client, h, **kw):
    sid = client.post("/api/admin/slides", json=slide_body(**kw), headers=h).get_json()["id"]
    add_picture(client, h, sid)
    return sid


def test_seasonal_slideshows_show_only_between_their_dates(client):
    h = login(client)
    day = lambda n: (datetime.date.today() + datetime.timedelta(days=n)).isoformat()
    for s in client.get("/api/admin/slides", headers=h).get_json()["slides"]:  # start clean
        client.delete(f"/api/admin/slides/{s['id']}", headers=h)
    new_show(client, h, title="Now", startDate=day(-2), endDate=day(5))
    new_show(client, h, title="Later", startDate=day(10))
    new_show(client, h, title="Past", endDate=day(-1))
    new_show(client, h, title="Off", active=False)
    new_show(client, h, title="Always")
    client.post("/api/admin/slides", json=slide_body(title="No pictures"), headers=h)
    assert [s["title"] for s in client.get("/api/shop").get_json()["slides"]] == ["Now", "Always"]
    status = {s["title"]: s["status"] for s in client.get("/api/admin/slides", headers=h).get_json()["slides"]}
    assert status == {"Now": "Showing", "Later": "Scheduled", "Past": "Ended", "Off": "Hidden", "Always": "Showing",
                      "No pictures": "Showing"}


@pytest.mark.parametrize("changes,msg", [
    ({"title": ""}, "slideshow title"),
    ({"link": "javascript:alert(1)"}, "button link"),
    ({"link": "http://example.com"}, "button link"),
    ({"link": ""}, "where the button goes"),
    ({"startDate": "2027-02-10", "endDate": "2027-02-01"}, "before the start"),
    ({"startDate": "10-02-2027"}, "valid start date"),
])
def test_bad_slides(client, changes, msg):
    h = login(client)
    r = client.post("/api/admin/slides", json=slide_body(**changes), headers=h)
    assert r.status_code == 400 and msg in r.get_json()["error"]


def test_slide_links_allowed(client):
    h = login(client)
    for link in ("shop.html", "shop.html?show=festival", "product.html?id=3", "about.html#faq", "https://wa.me/919999999999"):
        assert client.post("/api/admin/slides", json=slide_body(link=link), headers=h).status_code == 201, link


def test_one_slideshow_has_many_pictures(client, app_mod):
    h = login(client)
    sid = client.post("/api/admin/slides", json=slide_body(title="Diwali"), headers=h).get_json()["id"]
    for colour in ("red", "gold", "green"):
        d = add_picture(client, h, sid, colour)
    show = next(s for s in d["slides"] if s["id"] == sid)
    assert len(show["images"]) == 3
    paths = [os.path.join(app_mod.UPLOAD_DIR, os.path.basename(i["path"])) for i in show["images"]]
    with Image.open(paths[0]) as im:
        assert im.size == (1600, 640)
    # on the website: one slideshow, three pictures, each shown with its words
    live = next(s for s in client.get("/api/shop").get_json()["slides"] if s["title"] == "Diwali")
    assert len(live["images"]) == 3 and live["buttonText"] == "Shop now"
    # move the last picture first, delete one, then delete the slideshow (its files go too)
    ids = [i["id"] for i in show["images"]]
    r = client.post(f"/api/admin/slides/{sid}/images/order", json={"ids": ids[::-1]}, headers=h)
    assert [i["id"] for i in next(s for s in r.get_json()["slides"] if s["id"] == sid)["images"]] == ids[::-1]
    client.delete(f"/api/admin/slides/{sid}/images/{ids[0]}", headers=h)
    assert not os.path.exists(paths[0])
    client.delete(f"/api/admin/slides/{sid}", headers=h)
    assert not any(os.path.exists(p) for p in paths)


def test_slideshow_picture_limit(client, app_mod):
    h = login(client)
    sid = client.post("/api/admin/slides", json=slide_body(), headers=h).get_json()["id"]
    for _ in range(app_mod.MAX_SLIDE_IMAGES):
        add_picture(client, h, sid)
    r = client.post(f"/api/admin/slides/{sid}/images", data={"photo": (picture(), "p.png")}, headers=h,
                    content_type="multipart/form-data")
    assert r.status_code == 400 and "up to 10 pictures" in r.get_json()["error"]


def test_photo_errors_say_what_is_wrong(client):
    h = login(client)
    sid = client.get("/api/admin/slides", headers=h).get_json()["default"]["id"]
    slide, product, category = f"slides/{sid}/images", f"products/{SAREE}/images", "categories/chudithar/image"

    def error(path, data):
        r = client.post(f"/api/admin/{path}", data={"photo": (data if hasattr(data, "read") else io.BytesIO(data), "p.png")},
                        headers=h, content_type="multipart/form-data")
        assert r.status_code in (400, 413), (path, r.status_code)
        return r.get_json()["error"]
    assert "1080 × 1920" in error(slide, picture(size=(1080, 1920))) and "too tall" in error(slide, picture(size=(1080, 1920)))
    assert "too square" in error(slide, picture(size=(1000, 1000)))
    assert "at least 1000 × 400" in error(slide, picture(size=(800, 320)))
    assert "at least 300 × 400" in error(product, picture(size=(1600, 300)))
    assert "at least 300 × 300" in error(category, picture(size=(1, 5000)))
    for path in (slide, product, category):
        assert "too many pixels (11000 × 9000)" in error(path, picture(size=(11000, 9000)))
        assert "HEIC" in error(path, b"\0\0\0\x18ftypheic" + b"\0" * 100)
        assert "isn't a photo" in error(path, b"%PDF-1.4 not a photo")
        assert "empty" in error(path, b"")
        good = picture(size=(1600, 640)).read()
        assert "damaged" in error(path, good[:len(good) // 2])
        assert "under 12 MB" in error(path, b"x" * (13 * 1024 * 1024))


def test_admin_can_add_many_slideshows(client):
    """No limit on seasonal slideshows: the owner can add 4, 5 or more, and all live ones show on the website."""
    h = login(client)
    for i in range(1, 6):
        new_show(client, h, title=f"Festival slide {i}")
    titles = [s["title"] for s in client.get("/api/shop").get_json()["slides"]]
    assert [t for t in titles if t.startswith("Festival slide")] == [f"Festival slide {i}" for i in range(1, 6)]



# ---------------------------------------------------------------- delivery charge by PIN code zone and weight

def test_zones_from_pin_codes():
    import shipping
    shop = "627001"  # Tirunelveli, Tamil Nadu
    assert shipping.zone_key(shop, "627011") == "city"      # same district
    assert shipping.zone_key(shop, "600017") == "state"     # Chennai
    assert shipping.zone_key(shop, "682001") == "region"    # Kochi, Kerala (same postal region 6)
    assert shipping.zone_key(shop, "560001") == "india"     # Bengaluru
    assert shipping.zone_key(shop, "110001") == "india"     # Delhi
    assert shipping.state_of("605001") == "Puducherry" and shipping.state_of("403001") == "Goa"


def test_quote_is_kg_times_price_per_kg():
    import shipping
    cfg = dict(shipping.DEFAULT_SHIPPING, minCharge=40, shopPincode="627001")
    q = shipping.quote(cfg, "627011", 250, 500)             # 0.25 kg × ₹40 = ₹10, raised to the ₹40 minimum
    assert (q["zone"], q["kg"], q["byWeight"], q["charge"], q["minApplied"]) == ("Same city / district", 0.25, 10, 40, True)
    q = shipping.quote(dict(cfg, minCharge=0), "627011", 250, 500)  # no minimum
    assert q["charge"] == 10 and not q["minApplied"]
    q = shipping.quote(cfg, "682001", 2000, 500)            # 2 kg × ₹80 (Kochi, nearby states)
    assert (q["kg"], q["perKg"], q["charge"]) == (2, 80, 160)
    q = shipping.quote(cfg, "682001", 1500, 500)            # 1.5 kg × ₹80, the exact weight
    assert q["charge"] == 120
    q = shipping.quote(cfg, "560001", 2105, 500)            # 2.105 kg × ₹100 = ₹210.50 -> ₹211
    assert (q["kg"], q["charge"], q["days"]) == (2.105, 211, "4–7 days")
    q = shipping.quote(cfg, "560001", 2105, 6000, free_above=5000)
    assert q["free"] and q["charge"] == 0 and q["fullCharge"] == 211
    assert not shipping.quote(cfg, "012345", 100, 0)["ok"]   # not a PIN code


def test_product_weight(client):
    h = login(client)
    p = client.post("/api/admin/products", json=product_body(weightG=275), headers=h).get_json()
    assert p["weightG"] == 275
    for bad in (0, "abc", 12.5, 200_000):
        assert client.post("/api/admin/products", json=product_body(weightG=bad), headers=h).status_code == 400
    assert client.get("/api/shop").get_json()["products"][0]["weightG"] == 150


def test_photo_for_a_colour(client):
    """A photo can be tied to one colour; the shop gets colour -> photo index."""
    h = login(client)
    pid = COTTON
    for colour in ("red", "green"):
        r = client.post(f"/api/admin/products/{pid}/images", data={"photo": (picture(colour), "p.png")}, headers=h,
                        content_type="multipart/form-data")
        assert r.status_code == 201
    prod = r.get_json()
    colour = prod["sizes"][1]
    new_id = prod["images"][-1]["id"]
    r = client.put(f"/api/admin/products/{pid}/images/{new_id}", json={"size": colour}, headers=h)
    assert r.status_code == 200 and r.get_json()["images"][-1]["size"] == colour
    shop = client.get(f"/api/products/{pid}").get_json()
    assert shop["photoOf"] == {colour: len(prod["images"]) - 1}
    assert all(isinstance(i, str) for i in shop["images"])
    # a colour the product doesn't have is refused; empty clears it
    r = client.put(f"/api/admin/products/{pid}/images/{new_id}", json={"size": "Purple"}, headers=h)
    assert r.status_code == 400
    client.put(f"/api/admin/products/{pid}/images/{new_id}", json={"size": ""}, headers=h)
    assert client.get(f"/api/products/{pid}").get_json()["photoOf"] == {}


def test_colour_photos_saved_from_the_product_form(client):
    """In the colour list each colour picks a photo by number; Save stores it."""
    h = login(client)
    pid = client.post("/api/admin/products", json=product_body(sized=True, optionKind="colour", stock={"Red": 5, "Blue": 5}), headers=h).get_json()["id"]
    for colour in ("red", "blue"):
        prod = client.post(f"/api/admin/products/{pid}/images", data={"photo": (picture(colour), "p.png")}, headers=h,
                           content_type="multipart/form-data").get_json()
    one, two = [i["id"] for i in prod["images"]]
    body = product_body(sized=True, optionKind="colour", stock={"Red": 5, "Blue": 5}, photoFor={"Red": two, "Blue": None})
    r = client.put(f"/api/admin/products/{pid}", json=body, headers=h)
    assert r.status_code == 200, r.get_json()
    assert {i["id"]: i["size"] for i in r.get_json()["images"]} == {one: "", two: "Red"}
    assert client.get(f"/api/products/{pid}").get_json()["photoOf"] == {"Red": 1}
    # an order line keeps the photo of the chosen colour, or the main photo
    set_settings(client, h, minOrderValue=0)
    r = order(client, [{"id": pid, "size": "Red", "qty": 2}, {"id": pid, "size": "Blue", "qty": 1}])
    assert r.status_code == 201, r.get_json()
    items = client.get("/api/admin/orders/1", headers=h).get_json()["items"]
    paths = [i["path"] for i in prod["images"]]
    assert {i["size"]: i["img"] for i in items} == {"Red": paths[1], "Blue": paths[0]}
    client.post("/api/admin/orders/1/status", json={"status": "Cancelled"}, headers=h)
    # renamed colour + a deleted photo id
    body = product_body(sized=True, optionKind="colour", stock={"Crimson": 5, "Blue": 5}, photoFor={"Crimson": two, "Blue": one})
    r = client.put(f"/api/admin/products/{pid}", json=body, headers=h)
    assert client.get(f"/api/products/{pid}").get_json()["photoOf"] == {"Crimson": 1, "Blue": 0}
    body["photoFor"] = {"Blue": 99999}
    assert client.put(f"/api/admin/products/{pid}", json=body, headers=h).status_code == 400
    # without photoFor the links stay
    body.pop("photoFor")
    client.put(f"/api/admin/products/{pid}", json=body, headers=h)
    assert client.get(f"/api/products/{pid}").get_json()["photoOf"] == {"Crimson": 1, "Blue": 0}


# ---------------------------------------------------------------- users and page access

def login_as(client, username, password):
    client.post("/api/admin/logout")
    r = client.post("/api/admin/login", json={"username": username, "password": password})
    assert r.status_code == 200, r.get_json()
    return r.get_json()


def test_owner_creates_a_staff_user_with_some_pages(client):
    h = login(client)
    me = client.get("/api/admin/me").get_json()
    assert me["role"] == "owner" and "settings" in me["pages"]   # the first login keeps full access
    r = client.post("/api/admin/users", json={"username": "Ravi", "password": "packing-123", "role": "staff",
                                              "pages": ["orders", "inventory"]}, headers=h)
    assert r.status_code == 201, r.get_json()
    assert r.get_json()["username"] == "ravi" and r.get_json()["pages"] == ["orders", "inventory"]

    d = login_as(client, "ravi", "packing-123")
    assert d["role"] == "staff" and d["pages"] == ["orders", "inventory"]
    h2 = {"X-CSRF-Token": d["csrf"]}
    assert client.get("/api/admin/orders").status_code == 200
    assert client.get("/api/admin/products").status_code == 200          # the stock page lists products
    assert client.get("/api/admin/categories").status_code == 200        # needed on every page
    assert client.get("/api/admin/settings").status_code == 200
    # pages he wasn't given
    assert client.get("/api/admin/reports/sales").status_code == 403
    assert client.get("/api/admin/slides").status_code == 403
    assert client.get("/api/admin/delivery").status_code == 403
    assert client.put("/api/admin/settings", json={}, headers=h2).status_code == 403
    assert client.post("/api/admin/products", json=product_body(), headers=h2).status_code == 403
    assert client.get("/api/admin/users").status_code == 403
    # the dashboard only gives him the order counts, not the sales
    dash = client.get("/api/admin/dashboard").get_json()
    assert "counts" in dash and "month" not in dash and "recent" not in dash
    # only the owner changes passwords: he can't change his own
    assert client.post("/api/admin/password", json={"current": "packing-123", "new": "packing-456"}, headers=h2).status_code == 403


def test_owner_changes_pages_resets_password_and_deletes(client):
    h = login(client)
    uid = client.post("/api/admin/users", json={"username": "meena", "password": "slides-123", "role": "staff",
                                                "pages": ["slides"]}, headers=h).get_json()["id"]
    r = client.put(f"/api/admin/users/{uid}", json={"role": "staff", "pages": ["slides", "reports"], "password": "new-pass-99"}, headers=h)
    assert r.status_code == 200 and r.get_json()["pages"] == ["reports", "slides"]
    login_as(client, "meena", "new-pass-99")
    assert client.get("/api/admin/reports/sales?from=2026-12-01&to=2026-12-31").status_code == 200
    h = login(client)
    assert client.delete(f"/api/admin/users/{uid}", headers=h).get_json()["deleted"]
    r = client.post("/api/admin/login", json={"username": "meena", "password": "new-pass-99"})
    assert r.status_code == 401


def test_user_rules(client):
    h = login(client)
    users = client.get("/api/admin/users").get_json()["users"]
    me = next(u for u in users if u["me"])
    body = {"username": "x1", "password": "long-enough", "role": "staff", "pages": ["orders"]}
    assert client.post("/api/admin/users", json=dict(body, pages=[]), headers=h).status_code == 400          # no pages
    assert client.post("/api/admin/users", json=dict(body, pages=["hack"]), headers=h).status_code == 400    # unknown page
    assert client.post("/api/admin/users", json=dict(body, password="short"), headers=h).status_code == 400
    assert client.post("/api/admin/users", json=dict(body, username="has space"), headers=h).status_code == 400
    assert client.post("/api/admin/users", json=dict(body, username=me["username"]), headers=h).status_code == 400  # taken
    # the only owner can't remove their own full access or delete themselves
    assert client.put(f"/api/admin/users/{me['id']}", json={"role": "staff", "pages": ["orders"]}, headers=h).status_code == 400
    assert client.delete(f"/api/admin/users/{me['id']}", headers=h).status_code == 400
    # a second owner can be made, and has every page
    r = client.post("/api/admin/users", json=dict(body, username="partner", role="owner", pages=[]), headers=h)
    assert r.status_code == 201 and r.get_json()["role"] == "owner"
    login_as(client, "partner", "long-enough")
    assert client.get("/api/admin/users").status_code == 200


def test_access_change_works_at_once(client):
    """Taking a page away works on the user's next click, without logging them out."""
    h = login(client)
    uid = client.post("/api/admin/users", json={"username": "staff1", "password": "staff-pass-1", "role": "staff",
                                                "pages": ["orders"]}, headers=h).get_json()["id"]
    other = client.application.test_client()
    other.post("/api/admin/login", json={"username": "staff1", "password": "staff-pass-1"})
    assert other.get("/api/admin/orders").status_code == 200
    client.put(f"/api/admin/users/{uid}", json={"role": "staff", "pages": ["inventory"]}, headers=h)
    assert other.get("/api/admin/orders").status_code == 403
    client.delete(f"/api/admin/users/{uid}", headers=h)
    assert other.get("/api/admin/products").status_code == 401


# ---------------------------------------------------------------- customers (offers)

def test_phone_key_and_reading_files(app_mod):
    import customers as cust
    assert cust.phone_key("+91 98765 43210") == cust.phone_key("098765-43210") == cust.phone_key("9.87654321E+09") == "9876543210"
    assert cust.phone_key("9876543210.0") == "9876543210" and cust.phone_key("12345") is None and cust.phone_key("1234567890") is None
    assert cust.phone_key("+44 7911 123456") == "447911123456"
    rows = cust.read_people("old.csv", "Customer Name,Mobile No,City,E-mail\nRavi,98400 11111,Madurai,ravi@x.in\n".encode())
    assert rows == [(2, {"phone": "98400 11111", "email": "ravi@x.in", "city": "Madurai", "notes": "", "name": "Ravi"})]
    # no title row: the cells are guessed
    assert cust.read_people("a.csv", b"Kala,9840022222,Salem\n")[0][1] == {"name": "Kala", "phone": "9840022222", "city": "Salem"}
    # a Google Contacts file
    g = "First Name,Middle Name,Last Name,Phone 1 - Label,Phone 1 - Value\nAnu,,Raj,Mobile,+91 98400 33333\n"
    assert cust.read_people("contacts.csv", g.encode())[0][1]["name"] == "Anu Raj"
    assert cust.read_people("contacts.csv", g.encode())[0][1]["phone"] == "+91 98400 33333"


def xlsx_file(rows):
    import zipfile
    buf = io.BytesIO()
    strings = [v for r in rows for v in r if isinstance(v, str)]
    sheet = "".join("<row>" + "".join(
        f'<c r="{chr(65 + j)}{i + 1}" t="s"><v>{strings.index(v)}</v></c>' if isinstance(v, str) else f'<c r="{chr(65 + j)}{i + 1}"><v>{v}</v></c>'
        for j, v in enumerate(r)) + "</row>" for i, r in enumerate(rows))
    ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("xl/sharedStrings.xml", f"<sst {ns}>" + "".join(f"<si><t>{s}</t></si>" for s in strings) + "</sst>")
        z.writestr("xl/worksheets/sheet1.xml", f"<worksheet {ns}><sheetData>{sheet}</sheetData></worksheet>")
    return buf.getvalue()


def test_customers_from_orders_import_and_export(client):
    h = login(client)
    assert order(client, [{"id": SAREE, "qty": 30}], phone="+91 98765 43210", email="priya@x.in").status_code == 201
    d = client.get("/api/admin/customers", headers=h).get_json()
    assert d["total"] == 1 and d["customers"][0]["phone"] == "9876543210" and d["customers"][0]["orders"] == 1
    assert d["customers"][0]["source"] == "website" and d["customers"][0]["wa"] == "919876543210"
    assert "{name}" in d["offer"]["message"]

    data = xlsx_file([["Name", "Phone", "City"], ["Ravi", 9840011111, "Madurai"], ["Priya again", "98765 43210", "Salem"],
                      ["No phone", "", "Trichy"], ["Ravi twin", "9840011111", ""]])
    r = client.post("/api/admin/customers/import", data={"file": (io.BytesIO(data), "old.xlsx")}, headers=h,
                    content_type="multipart/form-data")
    res = r.get_json()
    assert r.status_code == 200, res
    assert res["added"] == 1 and res["updated"] == 0 and res["skippedCount"] == 3   # Priya is already there; her city is kept
    d = client.get("/api/admin/customers?show=old", headers=h).get_json()
    assert [c["name"] for c in d["customers"]] == ["Ravi"] and d["counts"]["all"] == 2
    priya = client.get("/api/admin/customers?q=98765", headers=h).get_json()["customers"][0]
    assert priya["city"] == "Chennai"

    csv_text = client.get("/api/admin/customers/export", headers=h).get_data(as_text=True)
    assert csv_text.startswith("\ufeffName,Phone") and "Ravi,9840011111,919840011111" in csv_text

    r = client.post("/api/admin/customers/import", data={"file": (io.BytesIO(b"x"), "old.xls")}, headers=h,
                    content_type="multipart/form-data")
    assert r.status_code == 400 and ".xlsx" in r.get_json()["error"]


def test_offer_round_and_no_offers(client):
    h = login(client)
    r = client.post("/api/admin/customers", json={"name": "Kala", "phone": "98400 22222"}, headers=h)
    assert r.status_code == 201, r.get_json()
    kala = r.get_json()["id"]
    assert client.post("/api/admin/customers", json={"phone": "9840022222"}, headers=h).status_code == 409
    assert client.post("/api/admin/customers", json={"name": "Ravi", "phone": "9840011111"}, headers=h).status_code == 201

    o = client.put("/api/admin/customers/offer", json={"message": "Hi {name}, 10% off!", "newOffer": True}, headers=h).get_json()
    assert o["since"] > 0
    assert client.get("/api/admin/customers?show=todo", headers=h).get_json()["total"] == 2
    assert client.post(f"/api/admin/customers/{kala}/offer-sent", headers=h).status_code == 200
    d = client.get("/api/admin/customers?show=todo", headers=h).get_json()
    assert d["total"] == 1 and d["counts"]["sent"] == 1

    r = client.put(f"/api/admin/customers/{kala}", json={"name": "Kala", "noOffers": True}, headers=h)
    assert r.status_code == 200 and r.get_json()["noOffers"]
    assert client.post(f"/api/admin/customers/{kala}/offer-sent", headers=h).status_code == 400
    assert client.get("/api/admin/customers?show=stop", headers=h).get_json()["total"] == 1

    # a customer with website orders can't be deleted; an added one can
    order(client, [{"id": SAREE, "qty": 30}], phone="9840011111")
    ravi = client.get("/api/admin/customers?q=Ravi", headers=h).get_json()["customers"][0]
    assert ravi["orders"] == 1 and ravi["source"] == "added"
    assert client.delete(f"/api/admin/customers/{ravi['id']}", headers=h).status_code == 400
    assert client.delete(f"/api/admin/customers/{kala}", headers=h).status_code == 200


def test_customers_page_permission(client):
    h = login(client)
    client.post("/api/admin/users", json={"username": "ravi", "password": "staffpass1", "role": "staff", "pages": ["orders"]}, headers=h)
    login_as(client, "ravi", "staffpass1")
    assert client.get("/api/admin/customers").status_code == 403
    assert client.get("/api/admin/customers/export").status_code == 403


def test_offer_counts_before_any_offer_is_saved(client):
    h = login(client)
    cid = client.post("/api/admin/customers", json={"name": "Kala", "phone": "9840022222"}, headers=h).get_json()["id"]
    assert client.get("/api/admin/customers?show=todo", headers=h).get_json()["total"] == 1
    client.post(f"/api/admin/customers/{cid}/offer-sent", headers=h)
    d = client.get("/api/admin/customers", headers=h).get_json()
    assert d["counts"]["sent"] == 1 and d["counts"]["todo"] == 0


def test_google_contacts_file_leaves_out_no_offers(client):
    h = login(client)
    client.post("/api/admin/customers", json={"name": "Anu Raj", "phone": "9840033333", "city": "Salem"}, headers=h)
    client.post("/api/admin/customers", json={"name": "Stop Me", "phone": "9840044444", "noOffers": True}, headers=h)
    client.post("/api/admin/customers", json={"phone": "9840055555"}, headers=h)
    t = client.get("/api/admin/customers/export?format=google", headers=h).get_data(as_text=True)
    lines = t.strip().splitlines()
    assert lines[0].startswith("First Name,Last Name") and len(lines) == 3
    assert "Anu,Raj,Salem,* myContacts ::: " in t and ",Mobile,+919840033333" in t
    assert "Customer 5555" in t and "9840044444" not in t


# ---------------------------------------------------------------- Instagram posts in the footer

def jpeg_bytes(size=(640, 800)):
    buf = io.BytesIO()
    Image.new("RGB", size, (200, 80, 90)).save(buf, "JPEG")
    return buf.getvalue()


def test_instagram_links_are_checked(app_mod):
    import instagram
    assert instagram.parse("https://www.instagram.com/reel/DhiFK3jNnPH/?avpt=abc") == ("https://www.instagram.com/reel/DhiFK3jNnPH/", "reel")
    assert instagram.parse("https://instagram.com/sai_boutique/p/Cabc123/") == ("https://www.instagram.com/p/Cabc123/", "post")
    for bad in ("https://www.instagram.com/sai_boutique/", "https://evil.com/reel/abcdef/", "http://127.0.0.1/p/abcdef/"):
        with pytest.raises(instagram.NotAPost):
            instagram.parse(bad)


def test_instagram_posts_in_the_footer(client, monkeypatch):
    import instagram
    got = {"picture": jpeg_bytes(), "handle": "sai_boutique"}
    monkeypatch.setattr(instagram, "fetch", lambda url: got)
    h = login(client)
    r = client.post("/api/admin/instagram", json={"url": "https://www.instagram.com/reel/DhiFK3jNnPH/?x=1"}, headers=h)
    assert r.status_code == 201, r.get_json()
    d = r.get_json()
    assert d["note"] == "" and d["posts"][0]["img"].startswith("/uploads/") and d["posts"][0]["kind"] == "reel"
    assert client.post("/api/admin/instagram", json={"url": "https://www.instagram.com/reel/DhiFK3jNnPH/"}, headers=h).status_code == 400
    assert client.post("/api/admin/instagram", json={"url": "https://example.com/p/abcdef/"}, headers=h).status_code == 400

    # no picture from Instagram: the post waits for a picture and is not shown yet
    got = {"picture": None, "handle": ""}
    d = client.post("/api/admin/instagram", json={"url": "https://www.instagram.com/p/Cabc123/"}, headers=h).get_json()
    assert "Add picture" in d["note"] and d["posts"][0]["img"] == ""
    shop = client.get("/api/shop").get_json()["instagram"]
    assert shop["handle"] == "sai_boutique" and shop["profile"] == "https://www.instagram.com/sai_boutique/"
    assert [p["url"] for p in shop["posts"]] == ["https://www.instagram.com/reel/DhiFK3jNnPH/"]

    pid = d["posts"][0]["id"]
    r = client.post(f"/api/admin/instagram/{pid}/image", data={"photo": (io.BytesIO(jpeg_bytes((500, 500))), "shot.jpg")},
                    headers=h, content_type="multipart/form-data")
    assert r.status_code == 200, r.get_json()
    assert len(client.get("/api/shop").get_json()["instagram"]["posts"]) == 2
    assert client.post(f"/api/admin/instagram/{pid}/refresh", headers=h).status_code == 400   # still no picture from Instagram

    ids = [p["id"] for p in client.get("/api/admin/instagram", headers=h).get_json()["posts"]]
    assert client.post("/api/admin/instagram/order", json={"ids": ids[::-1]}, headers=h).status_code == 200
    assert client.get("/api/shop").get_json()["instagram"]["posts"][0]["url"] == "https://www.instagram.com/reel/DhiFK3jNnPH/"
    assert client.delete(f"/api/admin/instagram/{pid}", headers=h).status_code == 200
    assert len(client.get("/api/admin/instagram", headers=h).get_json()["posts"]) == 1


def test_instagram_needs_settings_page(client):
    h = login(client)
    client.post("/api/admin/users", json={"username": "ravi", "password": "staffpass1", "role": "staff", "pages": ["orders"]}, headers=h)
    login_as(client, "ravi", "staffpass1")
    assert client.get("/api/admin/instagram").status_code == 403


def test_youtube_links_in_the_footer(client, monkeypatch):
    import instagram
    yt = "https://www.youtube.com/watch?v=CvugL0gMq4o"
    for link in ("https://youtu.be/CvugL0gMq4o?si=bZiMsqwL7ziX0NIw", "https://m.youtube.com/watch?feature=share&v=CvugL0gMq4o"):
        assert instagram.parse(link) == (yt, "youtube")
    assert instagram.parse("https://youtube.com/shorts/CvugL0gMq4o?si=x") == ("https://www.youtube.com/shorts/CvugL0gMq4o", "youtube")
    with pytest.raises(instagram.NotAPost):
        instagram.parse("https://www.youtube.com/@Paradiseofgiftz")
    monkeypatch.setattr(instagram, "fetch", lambda url: {"picture": jpeg_bytes((480, 360)), "handle": "@Paradiseofgiftz"})
    h = login(client)
    r = client.post("/api/admin/instagram", json={"url": "https://youtu.be/CvugL0gMq4o?si=bZiMsqwL7ziX0NIw"}, headers=h)
    assert r.status_code == 201, r.get_json()
    shop = client.get("/api/shop").get_json()["instagram"]
    assert shop["posts"][0] == {"url": yt, "img": shop["posts"][0]["img"], "kind": "youtube"}
    assert shop["youtube"] == "https://www.youtube.com/@Paradiseofgiftz" and shop["handle"] == "" and shop["profile"] == ""


def test_purchase_price_is_only_in_the_admin(client):
    h = login(client)
    r = client.post("/api/admin/products", json=product_body(cost="45.50"), headers=h)
    assert r.status_code == 201, r.get_json()
    pid = r.get_json()["id"]
    assert client.get(f"/api/admin/products/{pid}", headers=h).get_json()["cost"] == 45.5
    assert all("cost" not in p for p in client.get("/api/shop").get_json()["products"])
    assert "cost" not in client.get(f"/api/products/{pid}").get_json()
    assert client.put(f"/api/admin/products/{pid}", json=product_body(cost=""), headers=h).get_json()["cost"] is None
    for bad in ("abc", "-5", "1.234", 0):
        assert client.put(f"/api/admin/products/{pid}", json=product_body(cost=bad), headers=h).status_code == 400


def test_purchase_price_is_for_the_owner_only(client):
    h = login(client)
    pid = client.post("/api/admin/products", json=product_body(cost=40), headers=h).get_json()["id"]
    client.post("/api/admin/users", json={"username": "ravi", "password": "staffpass1", "role": "staff", "pages": ["products", "inventory"]}, headers=h)
    staff = {"X-CSRF-Token": login_as(client, "ravi", "staffpass1")["csrf"]}
    assert "cost" not in client.get(f"/api/admin/products/{pid}").get_json()
    assert all("cost" not in p for p in client.get("/api/admin/products").get_json()["products"])
    r = client.put(f"/api/admin/products/{pid}", json=product_body(name="Kalamkari Saree", cost=1), headers=staff)
    assert r.status_code == 200 and "cost" not in r.get_json()
    login_as(client, "owner", PASSWORD)
    p = client.get(f"/api/admin/products/{pid}").get_json()
    assert p["cost"] == 40 and p["name"] == "Kalamkari Saree"   # the staff save kept the purchase price


# ---------------------------------------------------------------- bulk prices, colours, stitching

def test_bulk_price_counts_all_colours_together(client):
    r = order(client, [{"id": COTTON, "size": "Natural", "qty": 60}, {"id": COTTON, "size": "Brown", "qty": 50, "price": 1}])
    assert r.status_code == 201, r.get_json()
    d = r.get_json()
    assert d["subtotal"] == 110 * 40   # 110 pieces reach the 100+ price, whatever the browser sent
    assert d["delivery"]["zone"] == "Same state" and d["shipping"] == 264   # 4.4 kg x Rs 60
    assert stock_of(client, COTTON, "Natural") == 440 and stock_of(client, COTTON, "Brown") == 450
    assert "(Natural)" in d["whatsappText"] and "Size Natural" not in d["whatsappText"]


def test_stitching_measurements_and_charge(client):
    h = login(client)
    items = [{"id": COTTON, "size": "Natural", "qty": 2, "custom": "Bust 36, sleeve 10"}, {"id": COTTON, "size": "Natural", "qty": 1}]
    q = client.post("/api/delivery-quote", json={"pin": "600017", "items": items}).get_json()
    d = order(client, items).get_json()
    assert d["subtotal"] == 2 * 58 + 55 and d["hasCustom"] is True and d["shipping"] == q["charge"] == 40
    assert 'stitching: "Bust 36, sleeve 10"' in d["whatsappText"]
    assert stock_of(client, COTTON, "Natural") == 497
    assert len(client.get("/api/admin/orders?status=Custom", headers=h).get_json()["orders"]) == 1
    r = order(client, [{"id": SAREE, "qty": 1, "custom": "x"}])
    assert r.status_code == 400 and "can't be stitched" in r.get_json()["error"]
    r = order(client, [{"id": COTTON, "size": "Natural", "qty": 1, "custom": "x" * 150}])
    assert r.status_code == 400 and "too long" in r.get_json()["error"]
    # the two lines share the same stock
    r = order(client, [{"id": COTTON, "size": "Natural", "qty": 300, "custom": "a"}, {"id": COTTON, "size": "Natural", "qty": 300}])
    assert r.status_code == 409 and r.get_json()["available"] == 497
    client.post("/api/admin/orders/1/status", json={"status": "Cancelled"}, headers=h)
    assert stock_of(client, COTTON, "Natural") == 500


def test_needed_by_date_and_minimum_order(client):
    h = login(client)
    day = lambda n: (datetime.date.today() + datetime.timedelta(days=n)).isoformat()
    item = [{"id": SAREE, "qty": 1}]
    assert order(client, item, eventDate=day(-1)).status_code == 400
    assert order(client, item, eventDate="31-12-2026").status_code == 400
    r = order(client, item, eventDate=day(5), occasion="Wedding")
    assert r.status_code == 201 and f"Wedding on {day(5)}" in r.get_json()["whatsappText"]
    assert [o["event_date"] for o in client.get("/api/admin/dashboard", headers=h).get_json()["upcoming"]] == [day(5)]
    assert set_settings(client, h, minOrderValue=500).status_code == 200
    r = order(client, item)
    assert r.status_code == 400 and "minimum order value" in r.get_json()["error"]


def test_product_form_fields(client):
    h = login(client)
    p = client.post("/api/admin/products", headers=h, json=product_body(
        custom=True, customExtra=650, makeDays=7, festival=True, sized=True, stock={"m": 2, "xl": 1})).get_json()
    assert (p["customExtra"], p["makeDays"], p["festival"], p["sizes"], p["optionKind"]) == (650, 7, True, ["M", "XL"], "size")
    p = client.post("/api/admin/products", headers=h, json=product_body(sized=True, optionKind="colour", stock={"Peacock blue": 2})).get_json()
    assert p["sizes"] == ["Peacock blue"] and p["optionKind"] == "colour"
    assert client.post("/api/admin/products", headers=h, json=product_body(makeDays=200)).status_code == 400


# ---------------------------------------------------------------- delivery

def test_fixed_delivery_charge_stays_until_the_owner_switches(plain):
    h = login(plain)
    d = plain.get("/api/admin/delivery", headers=h).get_json()
    assert d["mode"] == "flat" and d["shippingFee"] == 99 and d["freeShippingAbove"] == 1999
    assert order(plain, [{"id": 10, "size": "M", "qty": 1}]).get_json()["shipping"] == 99
    assert order(plain, [{"id": 1, "qty": 1}]).get_json()["shipping"] == 0
    # change the fixed charge; no free delivery
    r = plain.put("/api/admin/delivery", json={"mode": "flat", "shippingFee": 120, "freeShippingAbove": 0}, headers=h)
    assert r.status_code == 200, r.get_json()
    assert order(plain, [{"id": 1, "qty": 1}]).get_json()["shipping"] == 120
    # PIN code prices need the shop's own PIN code first
    cfg = d["shipping"]
    assert plain.put("/api/admin/delivery", json={"mode": "zones", "shipping": cfg, "freeShippingAbove": 0}, headers=h).status_code == 400
    r = plain.put("/api/admin/delivery", json={"mode": "zones", "shipping": dict(cfg, shopPincode="627001"), "freeShippingAbove": 0}, headers=h)
    assert r.status_code == 200, r.get_json()
    d = order(plain, [{"id": 1, "qty": 2}]).get_json()
    assert d["shipping"] == 60 and d["delivery"]["zone"] == "Same state"   # 1 kg x Rs 60


def test_delivery_zones_and_calculator(client):
    h = login(client)
    cfg = client.get("/api/admin/delivery", headers=h).get_json()["shipping"]
    trial = dict(cfg, zones=[dict(z, perKg=50) if z["key"] == "state" else z for z in cfg["zones"]])
    q = client.post("/api/admin/delivery/quote", json={"shipping": trial, "pin": "600017", "weightKg": 2}, headers=h).get_json()
    assert q["charge"] == 100   # the calculator uses the prices on the screen, saved or not
    new = dict(trial, zones=[dict(z, on=False) if z["key"] == "india" else z for z in trial["zones"]])
    assert client.put("/api/admin/delivery", json={"mode": "zones", "shipping": new, "freeShippingAbove": 8000}, headers=h).status_code == 200
    r = order(client, [{"id": SAREE, "qty": 30}], pincode="560001")
    assert r.status_code == 400 and "don't deliver" in r.get_json()["error"]
    assert order(client, [{"id": SAREE, "qty": 30}]).get_json()["shipping"] == 4.5 * 50
    o = client.get("/api/admin/orders/1", headers=h).get_json()
    assert o["ship_zone"] == "Same state" and o["weight_g"] == 4500
    for bad in (dict(new, shopPincode="12345"), dict(new, zones=new["zones"][:3]), dict(new, minCharge=-5),
                dict(new, zones=[dict(z, on=False) for z in new["zones"]])):
        assert client.put("/api/admin/delivery", json={"mode": "zones", "shipping": bad, "freeShippingAbove": 0}, headers=h).status_code == 400


def test_default_slideshow_starts_empty(client):
    h = login(client)
    default = client.get("/api/admin/slides", headers=h).get_json()["default"]
    assert default["kind"] == "default" and default["images"] == []
    assert client.delete(f"/api/admin/slides/{default['id']}", headers=h).status_code == 400
    add_picture(client, h, default["id"], "pink")
    assert len(client.get("/api/shop").get_json()["defaultSlides"]["images"]) == 1


# ---------------------------------------------------------------- the live shop's data after the update

def old_shop(path, free_above=1999):
    """A database as the live shop has it today (first version), with orders, a paid order and edited stock."""
    import db
    c = db.connect(path)
    for stmt in [s.strip() for s in db.SCHEMA_V1.split(";") if s.strip()]:
        c.execute(stmt)
    c.execute("PRAGMA user_version = 1")
    for k in ("shopName", "tagline", "whatsapp", "phone", "email", "address", "hours", "mapQuery", "shippingFee", "lowStockAt", "instagram", "facebook"):
        c.execute("INSERT INTO settings (key, value) VALUES (?,?)", (k, json.dumps(db.DEFAULT_SETTINGS[k])))
    c.execute("INSERT INTO settings (key, value) VALUES ('freeShippingAbove', ?)", (json.dumps(free_above),))
    db.load_seed(c)
    c.execute("INSERT INTO admins (username, pw_hash, created_at) VALUES ('raj', 'x', 1)")
    c.execute("UPDATE stock SET qty=3 WHERE product_id=1")
    c.execute("INSERT INTO product_images (product_id, path, sort) VALUES (1, '/uploads/own.jpg', 9)")
    for oid, st in ((1, "Paid"), (2, "Pending"), (3, "Paid")):
        c.execute("""INSERT INTO orders (id, number, customer_name, phone, address, city, pincode, pay_pref, payment_status, subtotal, shipping,
                     total, created_at, updated_at) VALUES (?,?,'A','9876543210','x','y','600017','COD',?,100,0,100,10,99)""", (oid, f"SB-{1000 + oid}", st))
        c.execute("INSERT INTO order_items (order_id, product_id, name, size, price, qty) VALUES (?,6,'Suit','M',100,1)", (oid,))
    for t, txt in ((20, "Marked as paid (UPI)"), (30, "Marked as payment pending"), (40, "Marked as paid (Cash)"), (50, "Status changed to Packed")):
        c.execute("INSERT INTO order_events (order_id, text, created_at) VALUES (1,?,?)", (txt, t))
    return c


def dump(c):
    tables = ("categories", "products", "product_images", "stock", "stock_moves", "orders", "order_items", "order_events", "admins")
    return {t: [dict(r) for r in c.execute(f"SELECT * FROM {t} ORDER BY rowid")] for t in tables}


def test_update_keeps_everything_in_the_live_shop(app_mod, tmp_path):
    import db
    c = old_shop(str(tmp_path / "old.db"))
    before = dump(c)
    db.migrate(c)
    db.migrate(c)   # running it twice changes nothing more
    after = dump(c)
    for table, rows in before.items():
        assert len(after[table]) == len(rows), table
        for old, new in zip(rows, after[table]):
            assert {k: new[k] for k in old} == old, table
    assert [r["paid_at"] for r in after["orders"]] == [40, 0, 99]
    assert after["admins"][0]["role"] == "owner"   # the owner's login keeps every page
    s = db.get_settings(c)
    assert s["deliveryMode"] == "flat" and s["shippingFee"] == 99 and s["freeShippingAbove"] == 1999 and s["minOrderValue"] == 0
    c.close()


def test_update_keeps_always_free_delivery(app_mod, tmp_path):
    import db
    c = old_shop(str(tmp_path / "old.db"), free_above=0)
    db.migrate(c)
    assert db.get_settings(c)["shippingFee"] == 0
    assert app_mod.delivery_quote_for(db.get_settings(c), "600017", 500, 100)["charge"] == 0
    c.close()
