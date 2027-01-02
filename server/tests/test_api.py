"""API tests. Run from the server folder:  python -m pytest -q"""
import importlib
import io
import os
import sys

import pytest
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

PASSWORD = "secret-pass-1"


@pytest.fixture
def app_mod(tmp_path, monkeypatch):
    monkeypatch.setenv("SAI_DATA_DIR", str(tmp_path))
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


def stock_of(client, pid, size="ONE"):
    return client.get(f"/api/products/{pid}").get_json()["stock"][size]


# ---------------------------------------------------------------- shop

def test_shop_lists_seeded_products(client):
    d = client.get("/api/shop").get_json()
    assert len(d["categories"]) == 6
    assert not any(p["img"].endswith(".svg") for p in d["products"])
    assert len(d["products"]) == 12
    saree = d["products"][0]
    assert saree["stock"] == {"ONE": 5} and saree["sizes"] is None
    chudi = next(p for p in d["products"] if p["sizes"])
    assert chudi["sizes"] == ["S", "M", "L", "XL", "XXL"]
    assert "lowStockAt" not in d["settings"]


# ---------------------------------------------------------------- orders

def test_order_uses_database_prices_not_browser_prices(client):
    r = client.post("/api/orders", json={"customer": customer(),
                                         "items": [{"id": 1, "qty": 1, "price": 1}, {"id": 6, "size": "M", "qty": 2}]})
    assert r.status_code == 201, r.get_json()
    d = r.get_json()
    assert d["number"] == "SB-1001"
    assert d["subtotal"] == 8999 + 2 * 1899
    assert d["shipping"] == 0 and d["total"] == d["subtotal"]
    assert "SB-1001" in d["whatsappText"] and "Size M" in d["whatsappText"]


def test_shipping_fee_below_free_limit(client):
    d = client.post("/api/orders", json={"customer": customer(), "items": [{"id": 10, "size": "M", "qty": 1}]}).get_json()
    assert d["subtotal"] == 749 and d["shipping"] == 99 and d["total"] == 848


def test_stock_goes_down_and_comes_back_on_cancel(client):
    assert stock_of(client, 6, "M") == 5
    oid_num = client.post("/api/orders", json={"customer": customer(), "items": [{"id": 6, "size": "M", "qty": 3}]}).get_json()
    assert stock_of(client, 6, "M") == 2
    h = login(client)
    orders = client.get("/api/admin/orders").get_json()["orders"]
    oid = next(o["id"] for o in orders if o["number"] == oid_num["number"])
    r = client.post(f"/api/admin/orders/{oid}/status", json={"status": "Cancelled"}, headers=h)
    assert r.status_code == 200 and r.get_json()["status"] == "Cancelled"
    assert stock_of(client, 6, "M") == 5
    # cancelled is final
    r = client.post(f"/api/admin/orders/{oid}/status", json={"status": "New"}, headers=h)
    assert r.status_code == 400


def test_order_beyond_stock_is_refused_and_changes_nothing(client):
    r = client.post("/api/orders", json={"customer": customer(),
                                         "items": [{"id": 2, "qty": 1}, {"id": 1, "qty": 6}]})
    assert r.status_code == 409
    d = r.get_json()
    assert d["productId"] == 1 and d["available"] == 5 and "only 5" in d["error"]
    assert stock_of(client, 2) == 5  # the other item wasn't taken either


def test_same_item_twice_is_counted_together(client):
    r = client.post("/api/orders", json={"customer": customer(), "items": [{"id": 1, "qty": 3}, {"id": 1, "qty": 3}]})
    assert r.status_code == 409


def test_sized_product_needs_a_size(client):
    r = client.post("/api/orders", json={"customer": customer(), "items": [{"id": 6, "qty": 1}]})
    assert r.status_code == 409 and "size" in r.get_json()["error"]


@pytest.mark.parametrize("field,value", [("phone", "12345"), ("pincode", "6000"), ("name", ""), ("payPref", "Crypto")])
def test_order_validation(client, field, value):
    r = client.post("/api/orders", json={"customer": customer(**{field: value}), "items": [{"id": 1, "qty": 1}]})
    assert r.status_code == 400


def test_order_rate_limit(client, app_mod):
    sizes = ["S", "M", "L", "XL", "XXL"] * 2
    for i in range(app_mod.MAX_ORDERS_PER_HOUR):
        r = client.post("/api/orders", json={"customer": customer(), "items": [{"id": 6, "size": sizes[i], "qty": 1}]})
        assert r.status_code == 201, r.get_json()
    r = client.post("/api/orders", json={"customer": customer(), "items": [{"id": 1, "qty": 1}]})
    assert r.status_code == 429
    assert stock_of(client, 1) == 5  # the refused order took nothing


def test_hidden_product_cannot_be_ordered(client):
    h = login(client)
    p = client.get("/api/admin/products/3").get_json()
    p["active"] = False
    assert client.put("/api/admin/products/3", json=p, headers=h).status_code == 200
    assert client.get("/api/products/3").status_code == 404
    assert all(x["id"] != 3 for x in client.get("/api/shop").get_json()["products"])
    assert client.post("/api/orders", json={"customer": customer(), "items": [{"id": 3, "qty": 1}]}).status_code == 409


# ---------------------------------------------------------------- admin security

def test_admin_needs_login(client):
    for path in ["/api/admin/orders", "/api/admin/products", "/api/admin/dashboard", "/api/admin/settings"]:
        assert client.get(path).status_code == 401
    assert client.post("/api/admin/products", json={}).status_code == 401


def test_admin_writes_need_csrf_token(client):
    login(client)
    r = client.post("/api/admin/stock/adjust", json={"productId": 1, "change": 1})
    assert r.status_code == 403
    r = client.post("/api/admin/stock/adjust", json={"productId": 1, "change": 1}, headers={"X-CSRF-Token": "wrong"})
    assert r.status_code == 403


def test_login_lockout_after_5_wrong_passwords(client):
    for _ in range(5):
        assert client.post("/api/admin/login", json={"username": "owner", "password": "nope"}).status_code == 401
    r = client.post("/api/admin/login", json={"username": "owner", "password": PASSWORD})
    assert r.status_code == 429  # even the right password waits


def test_logout(client):
    login(client)
    assert client.get("/api/admin/me").status_code == 200
    client.post("/api/admin/logout")
    assert client.get("/api/admin/me").status_code == 401


def test_change_password(client):
    h = login(client)
    assert client.post("/api/admin/password", json={"current": "bad", "new": "newpass-123"}, headers=h).status_code == 400
    assert client.post("/api/admin/password", json={"current": PASSWORD, "new": "short"}, headers=h).status_code == 400
    assert client.post("/api/admin/password", json={"current": PASSWORD, "new": "newpass-123"}, headers=h).status_code == 200
    client.post("/api/admin/logout")
    assert client.post("/api/admin/login", json={"username": "owner", "password": "newpass-123"}).status_code == 200


# ---------------------------------------------------------------- products, photos, stock

def new_product(**kw):
    p = {"name": "Mysore Silk Saree", "cat": "silk-sarees", "price": 4500, "mrp": 5200, "tag": "New",
         "featured": True, "colour": "Peacock blue", "fabric": "Mysore silk", "desc": "Light and elegant.",
         "details": "Saree 5.5 m\nBlouse piece included", "sized": False, "stock": {"ONE": 3}}
    p.update(kw)
    return p


def test_create_edit_and_delete_product(client):
    h = login(client)
    r = client.post("/api/admin/products", json=new_product(), headers=h)
    assert r.status_code == 201, r.get_json()
    p = r.get_json()
    assert p["details"] == ["Saree 5.5 m", "Blouse piece included"] and p["stock"] == {"ONE": 3}
    assert any(x["id"] == p["id"] for x in client.get("/api/shop").get_json()["products"])
    # switch to sizes
    r = client.put(f"/api/admin/products/{p['id']}", json=new_product(sized=True, stock={"s": 2, "M": 0, "free size": 1}), headers=h)
    assert r.get_json()["sizes"] == ["S", "M", "FREE SIZE"]
    assert client.delete(f"/api/admin/products/{p['id']}", headers=h).get_json()["deleted"] is True
    assert client.get(f"/api/admin/products/{p['id']}").status_code == 404


def test_product_with_orders_is_hidden_not_deleted(client):
    client.post("/api/orders", json={"customer": customer(), "items": [{"id": 4, "qty": 1}]})
    h = login(client)
    d = client.delete("/api/admin/products/4", headers=h).get_json()
    assert d["hidden"] is True
    assert client.get("/api/admin/products/4").get_json()["active"] is False


def test_product_validation(client):
    h = login(client)
    assert client.post("/api/admin/products", json=new_product(cat="shoes"), headers=h).status_code == 400
    assert client.post("/api/admin/products", json=new_product(price="abc"), headers=h).status_code == 400
    assert client.post("/api/admin/products", json=new_product(stock={"ONE": -1}), headers=h).status_code == 400
    assert client.post("/api/admin/products", json=new_product(sized=True, stock={}), headers=h).status_code == 400
    # an MRP lower than the price is dropped, not shown as a discount
    assert client.post("/api/admin/products", json=new_product(mrp=100), headers=h).get_json()["mrp"] is None


def jpeg_bytes(w, h, fmt="JPEG"):
    buf = io.BytesIO()
    Image.new("RGB", (w, h), (200, 80, 100)).save(buf, fmt)
    buf.seek(0)
    return buf


def test_photo_upload_is_resized_and_bad_files_rejected(client, app_mod):
    h = login(client)
    r = client.post("/api/admin/products/1/images", data={"photo": (jpeg_bytes(4000, 3000), "wide.jpg")},
                    headers=h, content_type="multipart/form-data")
    assert r.status_code == 201, r.get_json()
    path = r.get_json()["images"][-1]["path"]
    assert path.startswith("/uploads/") and path.endswith(".jpg")
    with Image.open(os.path.join(app_mod.UPLOAD_DIR, os.path.basename(path))) as im:
        assert im.size == (1200, 1600)
    r = client.post("/api/admin/products/1/images", data={"photo": (io.BytesIO(b"<?php evil ?>"), "x.jpg")},
                    headers=h, content_type="multipart/form-data")
    assert r.status_code == 400
    # reorder: new photo first, then delete it and its file
    imgs = client.get("/api/admin/products/1").get_json()["images"]
    ids = [imgs[-1]["id"]] + [i["id"] for i in imgs[:-1]]
    assert client.post("/api/admin/products/1/images/order", json={"ids": ids}, headers=h).get_json()["img"] == path
    client.delete(f"/api/admin/products/1/images/{ids[0]}", headers=h)
    assert not os.path.exists(os.path.join(app_mod.UPLOAD_DIR, os.path.basename(path)))


def test_stock_adjust_and_history(client):
    h = login(client)
    assert client.post("/api/admin/stock/adjust", json={"productId": 6, "size": "L", "change": 4, "reason": "New delivery"},
                       headers=h).get_json()["stock"]["L"] == 9
    r = client.post("/api/admin/stock/adjust", json={"productId": 6, "size": "L", "change": -20}, headers=h)
    assert r.status_code == 400
    moves = client.get("/api/admin/stock/moves?productId=6").get_json()["moves"]
    assert moves[0]["change"] == 4 and moves[0]["reason"] == "New delivery"


# ---------------------------------------------------------------- order handling

def test_order_flow_status_payment_and_dashboard(client):
    client.post("/api/orders", json={"customer": customer(), "items": [{"id": 1, "qty": 1}]})
    h = login(client)
    d = client.get("/api/admin/dashboard").get_json()
    assert d["counts"]["New"] == 1 and d["today"]["amount"] == 0 and d["unpaid"] == {"orders": 1, "amount": 8999}
    oid = d["recent"][0]["id"]
    assert client.post(f"/api/admin/orders/{oid}/status", json={"status": "Delivered"}, headers=h).status_code == 400
    for st in ["Confirmed", "Packed", "Shipped", "Delivered"]:
        assert client.post(f"/api/admin/orders/{oid}/status", json={"status": st}, headers=h).status_code == 200
    r = client.post(f"/api/admin/orders/{oid}/payment", json={"paymentStatus": "Paid", "method": "UPI"}, headers=h)
    o = r.get_json()
    assert o["payment_status"] == "Paid" and o["payment_method"] == "UPI"
    assert any("Delivered" in e["text"] for e in o["events"])
    d = client.get("/api/admin/dashboard").get_json()
    assert d["unpaid"]["orders"] == 0 and d["today"]["amount"] == 8999  # a sale counts once it is paid
    assert client.get("/api/admin/orders?status=Delivered").get_json()["orders"][0]["id"] == oid
    assert client.get("/api/admin/orders?q=Priya").get_json()["orders"]


def test_settings_update_shows_on_shop(client):
    h = login(client)
    s = client.get("/api/admin/settings").get_json()
    s.update(whatsapp="98765 43210", address="5 Gandhi Road\nT Nagar, Chennai 600017", freeShippingAbove=2500)
    r = client.put("/api/admin/settings", json=s, headers=h)
    assert r.status_code == 200, r.get_json()
    shop = client.get("/api/shop").get_json()["settings"]
    assert shop["whatsapp"] == "919876543210" and shop["address"] == ["5 Gandhi Road", "T Nagar, Chennai 600017"]
    s["instagram"] = "instagram.com/x"
    assert client.put("/api/admin/settings", json=s, headers=h).status_code == 400


def test_old_drawings_get_real_photos(app_mod, client):
    import db
    c = db.connect(app_mod.DB_PATH)
    # a live database from before the photos: kurti still a drawing, lehenga renamed in admin
    c.execute("UPDATE categories SET img='/images/kurti-black.svg' WHERE slug='kurtis'")
    kid = c.execute("SELECT id FROM products WHERE cat='kurtis'").fetchone()[0]
    lid = c.execute("SELECT id FROM products WHERE cat='lehenga'").fetchone()[0]
    c.execute("UPDATE products SET name='Straight Cut Kurti, Black', colour='Black with red floral' WHERE id=?", (kid,))
    c.execute("UPDATE product_images SET path='/images/kurti-black.svg' WHERE product_id=?", (kid,))
    c.execute("UPDATE products SET name='My Lehenga' WHERE id=?", (lid,))
    c.execute("UPDATE product_images SET path='/images/festive-lehenga.svg' WHERE product_id=?", (lid,))
    c.commit()
    db.migrate(c)
    db.migrate(c)  # safe to run twice
    d = client.get("/api/shop").get_json()
    k = next(p for p in d["products"] if p["id"] == kid)
    l = next(p for p in d["products"] if p["id"] == lid)
    assert k["name"] == "Straight Cut Kurti, Peacock Teal" and k["img"].endswith("straight-kurti-teal.jpg")
    assert k["colour"] == "Peacock teal with ivory embroidery"
    assert l["name"] == "My Lehenga" and l["img"].endswith("festive-lehenga-raspberry.jpg")  # admin name kept
    assert next(x for x in d["categories"] if x["slug"] == "kurtis")["img"].endswith("straight-kurti-teal.jpg")
