# Return gift shop website

Website, online shop and admin panel for a shop that sells **return gifts in bulk** (weddings, poojas, housewarmings, baby showers, birthdays, festivals).

> **Sample data.** The shop name "Nellai Return Gifts", the colours, the products, prices and pictures are placeholders.
> See `CLIENT-DETAILS.md` for what to collect from the client and where each thing goes.

This branch (`return-gifts`) is separate from the Sai Boutique site on `main`. They share no files.

## Parts
| Folder | What it is |
|---|---|
| `index.html`, `shop.html`, `product.html`, `wishlist.html`, `checkout.html`, `about.html`, `contact.html`, `404.html`, `css/`, `js/`, `images/` | the customer website |
| `admin/` | the owner's admin panel (`/admin/`): orders, products, bulk prices, photos, stock, settings |
| `server/` | the shop server (Python, Flask + SQLite): saves orders, checks prices and stock |
| `deploy/` | hosting kit for a VPS (Nginx, gunicorn, systemd, daily backups). See `deploy/DEPLOY.md` |
| `ADMIN-GUIDE.md` | how the shop owner uses the admin |

## How it works
- **Bulk prices.** Each product has a price for 1 piece and optional bulk discounts, e.g. ₹100 for 1, ₹75 each for 50+, ₹60 each for 200+.
  Stored as price levels starting at 1 piece. Any number of pieces can be ordered (there is no minimum count).
  The price per piece depends on the total pieces of that product in the order (all colours together).
- **Custom name / message.** The owner switches it on per product. The customer types the text; it is saved on the order line,
  and the order is marked "✎ Print" in the admin.
- **Printing rules per product:** an optional extra price per printed piece, and an optional higher minimum for printed pieces.
- **Days to make / pack per product**, an **assorted designs** note, and a **festival section** on the home page
  (title in Settings, gifts picked per product). Combos are normal products in the "Combos & Hampers" category.
- **Wishlist:** customers tap a heart to save gifts (kept in their browser, no sign-up), and share the list on WhatsApp
  as a link (`wishlist.html?ids=3,7,11`) that family can open and save. Gifts without colours go to the cart in one tap.
- **Occasions** (categories) are added, renamed, ordered, hidden and deleted in the admin (Occasions).
- **Home page slideshows** are set in the admin (Slides): seasonal slideshows (title, button, start / end dates, up to 10 pictures)
  play between their dates; a default slideshow, whose pictures the owner can change, plays when none is on.
- **Function date and occasion** are asked at checkout. The admin dashboard lists functions in the next 14 days.
- **Minimum order value** (default ₹1,000) is set in the admin (Settings).
- **Delivery charge** depends on the customer's PIN code and the order weight (admin → Delivery): 4 zones from the shop's PIN code
  (same city, same state, nearby states, rest of India), each with a price for 1 kg; charge = the exact order
  weight in kg × that price, to the nearest rupee, and at least the minimum delivery charge. There is also a free-delivery limit. Each product has a weight per piece. The charge is worked out on the server
  (`server/shipping.py`, `/api/delivery-quote`) and saved on the order.
- **Checkout** saves the order (`/api/orders`). Prices, the printing minimum, the minimum order value and stock are always checked on the server.
  Order numbers look like `RG-1001`. Right after the order is saved, WhatsApp opens with the order for the shop's number
  (the customer taps Send); a button on the thank-you page does the same if it didn't open.
- **Bill by email:** customers may give an email at checkout (optional). The admin's **✉️ Email bill** button on each
  order sends the bill (`server/mailer.py`) through the shop's email account, whose SMTP login is kept in
  `/etc/returngifts.env` (see `deploy/DEPLOY.md`).
- **Payment:** there is no payment step on the website. The owner agrees the payment with the customer by hand
  (UPI, bank transfer or cash) and marks the order as paid in the admin.
  An online gateway (Razorpay / PhonePe PG) can be added later: see the notes at the top of `server/payments.py`.
- **Without the shop server** (opening the files directly, or static hosting) the site still works from `js/data.js`,
  and orders go only by WhatsApp message.

## Run it on your computer
```bash
cd server
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python admin_cli.py create-admin owner
GIFT_DEV=1 .venv/bin/python app.py
```
Open http://localhost:8002/ (shop) and http://localhost:8002/admin/.
Data is kept in `server/data/` (not in git). The first start fills it from `server/seed.json` (10 sample products).

After changing `server/seed.json` or the default settings in `server/db.py`, rebuild the built-in copy: `.venv/bin/python make_data_js.py`.

## Tests
```bash
cd server && .venv/bin/pip install pytest && .venv/bin/python -m pytest -q
```

## Hosting
Same steps as Sai Boutique: `deploy/DEPLOY.md`. Names used on the server: service `returngifts`, data in `/var/lib/returngifts`,
command `sudo returngifts-admin`, local port 8002.
If this shop goes on the **same VPS** as Sai Boutique, set a real `server_name` in both Nginx files and remove `default_server`
from one of them, otherwise Nginx won't know which site to show.

## Pictures
The pictures in `images/products/` are sample photos (small, about 640 px). Upload the client's own full-size photos in the admin;
they are cropped to a square (1200×1200).
