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
         "pincode": "600017"}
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
    assert bag["tiers"][0] == {"min": 1, "price": 55} and bag["price"] == 55 and bag["bestPrice"] == 36
    assert "moq" not in bag
    assert bag["variants"] == ["Natural", "Brown", "Mixed colours"]
    assert bag["custom"] is True and bag["customMax"] == 40
    assert d["products"][KUMKUM - 1]["variants"] is None
    assert "lowStockAt" not in d["settings"]
    assert "payOptions" not in d


def test_unit_price_levels(app_mod):
    tiers = [{"min": 1, "price": 100}, {"min": 25, "price": 85}, {"min": 50, "price": 78}, {"min": 100, "price": 70}]
    assert app_mod.unit_price(tiers, 1) == 100
    assert app_mod.unit_price(tiers, 24) == 100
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
    # delivery: 30 × 150 g = 4.5 kg; Chennai (600017) is in the shop's state
    # (shop 627001, Tirunelveli): 4.5 kg × ₹60 = ₹270
    assert d["shipping"] == 270 and d["total"] == 30 * 85 + 270
    assert d["delivery"]["zone"] == "Same state" and d["delivery"]["weightG"] == 4500 and d["delivery"]["kg"] == 4.5
    assert "RG-1001" in d["whatsappText"] and "@ ₹85" in d["whatsappText"]
    assert "Delivery (Same state, 4.5 kg × ₹60): ₹270" in d["whatsappText"]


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


def test_any_number_of_pieces_can_be_ordered(client):
    h = login(client)
    set_settings(client, h, minOrderValue=0)
    r = order(client, [{"id": JUTE_BAG, "variant": "Natural", "qty": 1}])
    assert r.status_code == 201, r.get_json()
    assert r.get_json()["subtotal"] == 55  # the price for 1 piece
    r = order(client, [{"id": JUTE_BAG, "variant": "Natural", "qty": 30}])
    assert r.get_json()["subtotal"] == 30 * 55  # below the first bulk discount (50)
    assert stock_of(client, JUTE_BAG, "Natural") == 469


def test_old_prices_without_a_one_piece_price_still_work(app_mod):
    old = [{"min": 25, "price": 85}, {"min": 50, "price": 78}]
    assert app_mod.unit_price(old, 3) == 85 and app_mod.unit_price(old, 60) == 78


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
    assert order(client, []).status_code == 400


def test_orders_are_rate_limited(client, app_mod):
    for _ in range(app_mod.MAX_ORDERS_PER_HOUR):
        assert order(client, [{"id": KUMKUM, "qty": 25}]).status_code == 201
    assert order(client, [{"id": KUMKUM, "qty": 25}]).status_code == 429


# ---------------------------------------------------------------- payments

def test_no_payment_step_for_customers(client):
    d = order(client, [{"id": KUMKUM, "qty": 30}], payPref="UPI").get_json()
    assert "payment" not in d and "Payment:" not in d["whatsappText"]
    assert "Phone: 9876543210" in d["whatsappText"] and "600017" in d["whatsappText"]
    assert client.get("/api/upi-qr?amount=100&note=RG-1001").status_code == 404
    h = login(client)
    o = client.get("/api/admin/orders/1", headers=h).get_json()
    assert o["pay_pref"] == "" and o["payment_status"] == "Pending"
    assert set_settings(client, h, upiId="not a upi").status_code == 400
    assert set_settings(client, h, upiId="giftshop@okaxis").status_code == 200


def test_order_list_pages(client):
    for _ in range(5):
        assert order(client, [{"id": KUMKUM, "qty": 30}]).status_code == 201
    h = login(client)
    d = client.get("/api/admin/orders?per=2&page=1", headers=h).get_json()
    assert (d["total"], d["pages"], d["page"]) == (5, 3, 1)
    assert [o["number"] for o in d["orders"]] == ["RG-1005", "RG-1004"] and d["orders"][0]["itemCount"] == 30
    d = client.get("/api/admin/orders?per=2&page=3", headers=h).get_json()
    assert [o["number"] for o in d["orders"]] == ["RG-1001"]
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
    assert order(client, [{"id": KUMKUM, "qty": 30}]).status_code == 201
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
        assert order(client, [{"id": KUMKUM, "qty": 30}]).status_code == 201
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
    assert d["totals"] == {"orders": 2, "pieces": 60, "amount": 2100, "gifts": 2000, "delivery": 100}
    assert d["by"] == "day" and len(d["rows"]) == last_end.day
    assert d["rows"][0]["amount"] == d["rows"][-1]["amount"] == 1050
    assert d["top"][0]["id"] == KUMKUM and d["top"][0]["pieces"] == 60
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
        assert order(client, [{"id": KUMKUM, "qty": 30}]).status_code == 201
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
        c.execute("INSERT INTO order_items (order_id, product_id, name, variant, price, qty) VALUES (?,?,'x','ONE',1,?)", (oid, rnd.randint(1, 5), qty))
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
        assert t["gifts"] + t["delivery"] == t["amount"] == sum(m[1] for m in d["methods"])
        assert sum(p["pieces"] for p in d["top"]) == t["pieces"]
        assert d["unpaid"]["amount"] == sum(m[4] for m in made if m[0] != "Cancelled" and m[1] == "Pending" and a <= m[2] <= b)
        if name:
            assert dash[name] == {"orders": t["orders"], "amount": t["amount"]}


def test_v8_paid_orders_get_their_payment_day(tmp_path):
    import db
    c = db.connect(str(tmp_path / "old.db"))
    for sql in db.MIGRATIONS[:7]:
        for stmt in [x.strip() for x in sql.split(";") if x.strip()]:
            c.execute(stmt)
    c.execute("PRAGMA user_version = 7")
    for oid, st in ((1, "Paid"), (2, "Pending"), (3, "Paid")):
        c.execute("""INSERT INTO orders (id, customer_name, phone, address, city, pincode, payment_status, subtotal, shipping, total,
                     created_at, updated_at) VALUES (?,'A','9','x','y','600017',?,100,0,100,10,99)""", (oid, st))
    for t, txt in ((20, "Marked as paid (UPI)"), (30, "Marked as payment pending"), (40, "Marked as paid (Cash)"), (50, "Order moved to Packed")):
        c.execute("INSERT INTO order_events (order_id, text, created_at) VALUES (1,?,?)", (txt, t))
    db.migrate(c, seed=False)
    db.migrate(c, seed=False)
    assert [r["paid_at"] for r in c.execute("SELECT paid_at FROM orders ORDER BY id")] == [40, 0, 99]
    c.close()


def test_months_back(app_mod):
    assert app_mod.months_back(datetime.date(2026, 12, 1), 11) == datetime.date(2026, 1, 1)
    assert app_mod.months_back(datetime.date(2026, 1, 1), 1) == datetime.date(2025, 12, 1)


def test_sales_report_needs_login(client):
    assert client.get("/api/admin/reports/sales?from=2026-01-01&to=2026-01-31").status_code == 401


def test_email_bill(client, tmp_path, monkeypatch):
    import email
    h = login(client)
    # an order with an email from checkout
    assert order(client, [{"id": KUMKUM, "qty": 30}], email="bad@").status_code == 400
    assert order(client, [{"id": KUMKUM, "qty": 30}], email="priya@example.com").status_code == 201
    # email not set up on the server: a clear message, nothing sent
    for k in ("SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD", "GIFT_MAIL_DIR"):
        monkeypatch.delenv(k, raising=False)
    assert client.get("/api/admin/settings", headers=h).get_json()["mailReady"] is False
    r = client.post("/api/admin/orders/1/email", json={}, headers=h)
    assert r.status_code == 503 and "not set up" in r.get_json()["error"]
    # set up (test mode writes the email to a folder)
    mails = tmp_path / "mails"
    monkeypatch.setenv("GIFT_MAIL_DIR", str(mails))
    assert client.get("/api/admin/settings", headers=h).get_json()["mailReady"] is True
    r = client.post("/api/admin/orders/1/email", json={}, headers=h)
    assert r.status_code == 200 and r.get_json()["events"][-1]["text"] == "Bill emailed to priya@example.com"
    msg = email.message_from_bytes(next(mails.iterdir()).read_bytes(), policy=email.policy.default)
    assert msg["To"] == "priya@example.com" and "RG-1001" in msg["Subject"]
    body = msg.get_body(("html",)).get_content()
    assert "₹2,820" in body and "Brass" in body
    # no email on the order: the owner types one, and it is saved
    order(client, [{"id": KUMKUM, "qty": 30}], name="<b>Ravi</b>")
    assert client.post("/api/admin/orders/2/email", json={}, headers=h).status_code == 400
    assert client.post("/api/admin/orders/2/email", json={"email": "not an email"}, headers=h).status_code == 400
    r = client.post("/api/admin/orders/2/email", json={"email": "ravi@example.com"}, headers=h)
    assert r.status_code == 200 and r.get_json()["email"] == "ravi@example.com"
    newest = sorted(mails.iterdir())[-1]
    html = email.message_from_bytes(newest.read_bytes(), policy=email.policy.default).get_body(("html",)).get_content()
    assert "<b>Ravi</b>" not in html and "&lt;b&gt;Ravi" in html   # customer text is escaped
    assert client.post("/api/orders/1/email", json={}).status_code in (404, 405)


def test_mark_paid(client):
    order(client, [{"id": KUMKUM, "qty": 30}])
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
    p = {"name": "Brass Lotus Diya", "cat": "pooja", "tiers": [{"min": 1, "price": 120}, {"min": 24, "price": 99}, {"min": 48, "price": 89}],
         "hasVariants": False, "stock": {"ONE": 200}, "custom": False, "weightG": 120}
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


# ---------------------------------------------------------------- occasions (categories) from the admin

def test_add_rename_hide_and_order_occasions(client):
    h = login(client)
    r = client.post("/api/admin/categories", json={"name": "Seemantham & Valaikappu", "note": "Bangles, sweets"}, headers=h)
    assert r.status_code == 201, r.get_json()
    slug = r.get_json()["slug"]
    assert slug == "seemantham-valaikappu"
    assert client.post("/api/admin/categories", json={"name": "seemantham & valaikappu"}, headers=h).status_code == 400
    assert any(c["slug"] == slug for c in client.get("/api/shop").get_json()["categories"])
    # a product can use the new occasion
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


def test_delete_occasion_moves_its_gifts(client):
    h = login(client)
    wedding = [p["id"] for p in client.get("/api/shop").get_json()["products"] if p["cat"] == "wedding"]
    assert wedding
    # without saying where the gifts go, nothing is deleted
    r = client.delete("/api/admin/categories/wedding", headers=h)
    assert r.status_code == 409 and r.get_json()["products"] == len(wedding) and "Choose another occasion" in r.get_json()["error"]
    assert client.delete("/api/admin/categories/wedding", json={"moveTo": "wedding"}, headers=h).status_code == 400
    assert client.delete("/api/admin/categories/wedding", json={"moveTo": "nope"}, headers=h).status_code == 400
    # move them to Pooja and delete, in one step
    r = client.delete("/api/admin/categories/wedding", json={"moveTo": "pooja"}, headers=h)
    assert r.status_code == 200 and r.get_json()["moved"] == len(wedding)
    assert all(c["slug"] != "wedding" for c in r.get_json()["categories"])
    shop = client.get("/api/shop").get_json()["products"]
    assert all(p["cat"] == "pooja" for p in shop if p["id"] in wedding)  # gifts kept, now under Pooja
    # an empty occasion is deleted straight away; the last occasion can't be
    slug = client.post("/api/admin/categories", json={"name": "Christmas"}, headers=h).get_json()["slug"]
    assert client.delete(f"/api/admin/categories/{slug}", headers=h).status_code == 200
    assert client.delete("/api/admin/categories/nope", headers=h).status_code == 404


def test_last_occasion_cannot_be_deleted(client):
    h = login(client)
    slugs = [c["slug"] for c in client.get("/api/admin/categories", headers=h).get_json()["categories"]]
    for slug in slugs[1:]:
        assert client.delete(f"/api/admin/categories/{slug}", json={"moveTo": slugs[0]}, headers=h).status_code == 200
    r = client.delete(f"/api/admin/categories/{slugs[0]}", headers=h)
    assert r.status_code == 400 and "at least one occasion" in r.get_json()["error"]


def test_occasion_photo(client, app_mod):
    h = login(client)
    buf = io.BytesIO()
    Image.new("RGB", (900, 600), "teal").save(buf, "PNG")
    buf.seek(0)
    r = client.post("/api/admin/categories/pooja/image", data={"photo": (buf, "p.png")}, headers=h, content_type="multipart/form-data")
    assert r.status_code == 200
    img = next(c for c in r.get_json()["categories"] if c["slug"] == "pooja")["img"]
    with Image.open(os.path.join(app_mod.UPLOAD_DIR, os.path.basename(img))) as im:
        assert im.size == (800, 800)


# ---------------------------------------------------------------- home page slides

def slide_body(**kw):
    s = {"title": "Diwali return gifts", "subtitle": "Order early", "buttonText": "Shop now", "link": "shop.html?cat=festive"}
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
    for link in ("shop.html", "shop.html?budget=festival", "product.html?id=3", "about.html#faq", "https://wa.me/919999999999"):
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


def test_default_slideshow(client):
    h = login(client)
    d = client.get("/api/admin/slides", headers=h).get_json()
    default = d["default"]
    assert default["kind"] == "default" and len(default["images"]) == 3   # the sample pictures
    assert all(s["kind"] == "season" for s in d["slides"])
    shop = client.get("/api/shop").get_json()
    assert len(shop["defaultSlides"]["images"]) == 3
    # words are optional, dates are not used, and it can't be deleted
    r = client.put(f"/api/admin/slides/{default['id']}", json={"title": "", "buttonText": "", "link": "shop.html"}, headers=h)
    assert r.status_code == 200
    assert client.delete(f"/api/admin/slides/{default['id']}", headers=h).status_code == 400
    # the owner swaps in a new picture of the latest gifts
    add_picture(client, h, default["id"], "pink")
    assert len(client.get("/api/shop").get_json()["defaultSlides"]["images"]) == 4
    # the default slideshow never appears among the seasonal ones, and can't be re-ordered with them
    ids = [s["id"] for s in d["slides"]]
    assert client.post("/api/admin/slides/order", json={"ids": ids + [default["id"]]}, headers=h).status_code == 400


def test_v2_database_upgrades_to_slides(tmp_path):
    import db
    importlib.reload(db)
    c = db.connect(str(tmp_path / "v2.db"))
    for sql in db.MIGRATIONS[:2]:
        for stmt in [s.strip() for s in sql.split(";") if s.strip()]:
            c.execute(stmt)
    c.execute("PRAGMA user_version = 2")
    c.execute("INSERT INTO categories (slug, name) VALUES ('pooja', 'Pooja')")
    db.migrate(c)
    assert c.execute("SELECT active FROM categories").fetchone()[0] == 1
    assert c.execute("SELECT COUNT(*) FROM slides WHERE kind='season'").fetchone()[0] == 0  # no samples added to a live shop
    assert c.execute("SELECT COUNT(*) FROM slides WHERE kind='default'").fetchone()[0] == 1
    c.close()


def test_photo_errors_say_what_is_wrong(client):
    h = login(client)
    sid = client.get("/api/admin/slides", headers=h).get_json()["default"]["id"]
    slide, product, occasion = f"slides/{sid}/images", f"products/{KUMKUM}/images", "categories/wedding/image"

    def error(path, data):
        r = client.post(f"/api/admin/{path}", data={"photo": (data if hasattr(data, "read") else io.BytesIO(data), "p.png")},
                        headers=h, content_type="multipart/form-data")
        assert r.status_code in (400, 413), (path, r.status_code)
        return r.get_json()["error"]
    assert "1080 × 1920" in error(slide, picture(size=(1080, 1920))) and "too tall" in error(slide, picture(size=(1080, 1920)))
    assert "too square" in error(slide, picture(size=(1000, 1000)))
    assert "at least 1000 × 400" in error(slide, picture(size=(800, 320)))
    assert "at least 400 × 400" in error(product, picture(size=(1600, 300)))
    assert "at least 300 × 300" in error(occasion, picture(size=(1, 5000)))
    for path in (slide, product, occasion):
        assert "too many pixels (11000 × 9000)" in error(path, picture(size=(11000, 9000)))
        assert "HEIC" in error(path, b"\0\0\0\x18ftypheic" + b"\0" * 100)
        assert "isn't a photo" in error(path, b"%PDF-1.4 not a photo")
        assert "empty" in error(path, b"")
        good = picture(size=(1600, 640)).read()
        assert "damaged" in error(path, good[:len(good) // 2])
        assert "under 12 MB" in error(path, b"x" * (13 * 1024 * 1024))


def test_v3_single_picture_slides_keep_their_picture(tmp_path):
    import db
    importlib.reload(db)
    c = db.connect(str(tmp_path / "v3.db"))
    for sql in db.MIGRATIONS[:3]:
        for stmt in [s.strip() for s in sql.split(";") if s.strip()]:
            c.execute(stmt)
    c.execute("PRAGMA user_version = 3")
    c.execute("INSERT INTO categories (slug, name) VALUES ('pooja', 'Pooja')")
    c.execute("INSERT INTO slides (title, img, created_at, updated_at) VALUES ('Diwali', '/uploads/abc.jpg', 0, 0)")
    db.migrate(c)
    row = c.execute("SELECT s.kind, i.path FROM slides s JOIN slide_images i ON i.slide_id=s.id WHERE s.title='Diwali'").fetchone()
    assert tuple(row) == ("season", "/uploads/abc.jpg")
    c.close()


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
    cfg = shipping.DEFAULT_SHIPPING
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


def test_old_saved_delivery_settings_still_work():
    import shipping
    old = {"shopPincode": "641001", "slabGrams": 500, "packingGrams": 200,
           "zones": [{"key": "city", "first": 55, "extra": 20, "days": "1 day", "on": True}]}
    cfg = shipping.normalize(old)
    assert cfg["shopPincode"] == "641001" and "slabGrams" not in cfg
    assert cfg["zones"][0]["perKg"] == 55 and cfg["zones"][1]["perKg"] == 60


def test_checkout_quote_matches_the_order(client):
    items = [{"id": KUMKUM, "qty": 30}]
    q = client.post("/api/delivery-quote", json={"pin": "600017", "items": items}).get_json()
    assert q["ok"] and q["charge"] == 270 and q["kg"] == 4.5
    d = order(client, items).get_json()
    assert d["shipping"] == q["charge"]
    assert client.post("/api/delivery-quote", json={"pin": "12", "items": items}).get_json()["ok"] is False


def test_owner_sets_delivery_prices_and_zones(client):
    h = login(client)
    d = client.get("/api/admin/delivery", headers=h).get_json()
    cfg = d["shipping"]
    assert cfg["shopPincode"] == "627001" and [z["key"] for z in cfg["zones"]] == ["city", "state", "region", "india"]
    # try prices before saving: the calculator uses what is sent, not what is saved
    trial = dict(cfg, zones=[dict(z, perKg=50) if z["key"] == "state" else z for z in cfg["zones"]])
    q = client.post("/api/admin/delivery/quote", json={"shipping": trial, "pin": "600017", "weightKg": 2}, headers=h).get_json()
    assert q["charge"] == 2 * 50
    q = client.post("/api/admin/delivery/quote", json={"shipping": dict(trial, minCharge=150), "pin": "600017", "weightKg": 2},
                    headers=h).get_json()
    assert q["charge"] == 150 and q["minApplied"]
    # save: stop delivering outside the region, raise the free delivery limit
    new = dict(trial, zones=[dict(z, on=False) if z["key"] == "india" else z for z in trial["zones"]])
    r = client.put("/api/admin/delivery", json={"shipping": new, "freeShippingAbove": 8000}, headers=h)
    assert r.status_code == 200 and r.get_json()["freeShippingAbove"] == 8000
    assert client.get("/api/shop").get_json()["settings"]["freeShippingAbove"] == 8000
    r = order(client, [{"id": KUMKUM, "qty": 30}], pincode="560001")  # Bengaluru: rest of India, now off
    assert r.status_code == 400 and "don't deliver" in r.get_json()["error"]
    assert order(client, [{"id": KUMKUM, "qty": 30}]).get_json()["shipping"] == 4.5 * 50
    # bad settings
    bad = [dict(new, shopPincode="12345"), dict(new, zones=new["zones"][:3]),
           dict(new, zones=[dict(z, on=False) for z in new["zones"]]),
           dict(new, zones=[dict(z, perKg="") for z in new["zones"]]), dict(new, minCharge=-5)]
    for b in bad:
        assert client.put("/api/admin/delivery", json={"shipping": b, "freeShippingAbove": 0}, headers=h).status_code == 400


def test_product_weight(client):
    h = login(client)
    p = client.post("/api/admin/products", json=product_body(weightG=275), headers=h).get_json()
    assert p["weightG"] == 275
    for bad in (0, "", "abc", 12.5, 200_000):
        assert client.post("/api/admin/products", json=product_body(weightG=bad), headers=h).status_code == 400
    assert client.get("/api/shop").get_json()["products"][0]["weightG"] == 40  # sample jute potli


def test_order_keeps_its_weight_and_zone(client):
    order(client, [{"id": KUMKUM, "qty": 30}], pincode="682001")
    h = login(client)
    o = client.get("/api/admin/orders/1", headers=h).get_json()
    assert o["ship_zone"] == "Nearby states" and o["weight_g"] == 4500 and o["shipping"] == 4.5 * 80


def test_photo_for_a_colour(client):
    """A photo can be tied to one colour; the shop gets colour -> photo index."""
    h = login(client)
    pid = POTLI
    for colour in ("red", "green"):
        r = client.post(f"/api/admin/products/{pid}/images", data={"photo": (picture(colour), "p.png")}, headers=h,
                        content_type="multipart/form-data")
        assert r.status_code == 201
    prod = r.get_json()
    colour = prod["variants"][1]
    new_id = prod["images"][-1]["id"]
    r = client.put(f"/api/admin/products/{pid}/images/{new_id}", json={"variant": colour}, headers=h)
    assert r.status_code == 200 and r.get_json()["images"][-1]["variant"] == colour
    shop = client.get(f"/api/products/{pid}").get_json()
    assert shop["variantImg"] == {colour: len(prod["images"]) - 1}
    assert all(isinstance(i, str) for i in shop["images"])
    # a colour the product doesn't have is refused; empty clears it
    r = client.put(f"/api/admin/products/{pid}/images/{new_id}", json={"variant": "Purple"}, headers=h)
    assert r.status_code == 400
    client.put(f"/api/admin/products/{pid}/images/{new_id}", json={"variant": ""}, headers=h)
    assert client.get(f"/api/products/{pid}").get_json()["variantImg"] == {}


def test_colour_photos_saved_from_the_product_form(client):
    """In the colour list each colour picks a photo by number; Save stores it."""
    h = login(client)
    pid = client.post("/api/admin/products", json=product_body(hasVariants=True, stock={"Red": 5, "Blue": 5}), headers=h).get_json()["id"]
    for colour in ("red", "blue"):
        prod = client.post(f"/api/admin/products/{pid}/images", data={"photo": (picture(colour), "p.png")}, headers=h,
                           content_type="multipart/form-data").get_json()
    one, two = [i["id"] for i in prod["images"]]
    body = product_body(hasVariants=True, stock={"Red": 5, "Blue": 5}, photoFor={"Red": two, "Blue": None})
    r = client.put(f"/api/admin/products/{pid}", json=body, headers=h)
    assert r.status_code == 200, r.get_json()
    assert {i["id"]: i["variant"] for i in r.get_json()["images"]} == {one: "", two: "Red"}
    assert client.get(f"/api/products/{pid}").get_json()["variantImg"] == {"Red": 1}
    # an order line keeps the photo of the chosen colour, or the main photo
    set_settings(client, h, minOrderValue=0)
    r = order(client, [{"id": pid, "variant": "Red", "qty": 2}, {"id": pid, "variant": "Blue", "qty": 1}])
    assert r.status_code == 201, r.get_json()
    items = client.get("/api/admin/orders/1", headers=h).get_json()["items"]
    paths = [i["path"] for i in prod["images"]]
    assert {i["variant"]: i["img"] for i in items} == {"Red": paths[1], "Blue": paths[0]}
    client.post("/api/admin/orders/1/status", json={"status": "Cancelled"}, headers=h)
    # renamed colour + a deleted photo id
    body = product_body(hasVariants=True, stock={"Crimson": 5, "Blue": 5}, photoFor={"Crimson": two, "Blue": one})
    r = client.put(f"/api/admin/products/{pid}", json=body, headers=h)
    assert client.get(f"/api/products/{pid}").get_json()["variantImg"] == {"Crimson": 1, "Blue": 0}
    body["photoFor"] = {"Blue": 99999}
    assert client.put(f"/api/admin/products/{pid}", json=body, headers=h).status_code == 400
    # without photoFor the links stay
    body.pop("photoFor")
    client.put(f"/api/admin/products/{pid}", json=body, headers=h)
    assert client.get(f"/api/products/{pid}").get_json()["variantImg"] == {"Crimson": 1, "Blue": 0}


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
    assert order(client, [{"id": KUMKUM, "qty": 30}], phone="+91 98765 43210", email="priya@x.in").status_code == 201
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
    order(client, [{"id": KUMKUM, "qty": 30}], phone="9840011111")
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
    assert instagram.parse("https://instagram.com/return_gifts_nellai/p/Cabc123/") == ("https://www.instagram.com/p/Cabc123/", "post")
    for bad in ("https://www.instagram.com/return_gifts_nellai/", "https://evil.com/reel/abcdef/", "http://127.0.0.1/p/abcdef/"):
        with pytest.raises(instagram.NotAPost):
            instagram.parse(bad)


def test_instagram_posts_in_the_footer(client, monkeypatch):
    import instagram
    got = {"picture": jpeg_bytes(), "handle": "return_gifts_nellai"}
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
    assert shop["handle"] == "return_gifts_nellai" and shop["profile"] == "https://www.instagram.com/return_gifts_nellai/"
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
    r = client.put(f"/api/admin/products/{pid}", json=product_body(name="Brass Diya", cost=1), headers=staff)
    assert r.status_code == 200 and "cost" not in r.get_json()
    login_as(client, "owner", PASSWORD)
    p = client.get(f"/api/admin/products/{pid}").get_json()
    assert p["cost"] == 40 and p["name"] == "Brass Diya"   # the staff save kept the purchase price
