# Sai Boutique website

Website, online shop and admin panel for Sai Boutique (sarees, chudithars, salwar suits, kurtis, lehengas).

## Parts
| Folder | What it is |
|---|---|
| `index.html`, `shop.html`, `product.html`, `checkout.html`, `about.html`, `contact.html`, `404.html`, `css/`, `js/`, `images/` | the customer website |
| `admin/` | the owner's admin panel (`/admin/`): orders, customers, sales report, products, stock, categories, slides, delivery, settings, staff logins |
| `server/` | the shop server (Python, Flask + SQLite): saves orders, keeps stock, serves products to the site |
| `deploy/` | hosting kit for a VPS. See `deploy/DEPLOY.md` |
| `ADMIN-GUIDE.md` | how the shop owner uses the admin |

## How it works
- The website asks the shop server (`/api/shop`) for products, stock and settings.
- **Checkout** saves the order (`/api/orders`). Prices and stock are always checked on the server. The customer then gets a button to send the order on WhatsApp. Payment is COD, UPI or bank transfer, marked as paid by hand in the admin.
- **Without the shop server** (opening the files directly, or plain static hosting), the site still works from the sample data in `js/data.js`, and orders go only by WhatsApp message.

## Run it on your computer
```bash
cd server
```
```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
```
```bash
SAI_DEV=1 .venv/bin/python app.py
```
Open http://localhost:8001/ (shop) and http://localhost:8001/admin/. Create a login first with:
```bash
.venv/bin/python admin_cli.py create-admin owner
```
Data is kept in `server/data/` (not in git). The first start fills it from `server/seed.json`, the 12 sample products.

## Tests
```bash
cd server && .venv/bin/pip install pytest && .venv/bin/python -m pytest -q
```

## Photos
Upload product photos in the admin; they are cropped to 3:4 (1200×1600). The pictures in `images/` are sample illustrations.
