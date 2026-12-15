# Sai Boutique admin: guide for the shop owner

The admin is where you add products and photos, keep stock up to date, and handle every order. It works on a phone or a computer.

**Open it:** `https://YOUR-SITE/admin/` (until there is a domain: `http://SERVER-IP/admin/`)
Log in with the username and password you were given. Tip: on your phone, use **Add to Home Screen** so it opens like an app.

The menu has **Dashboard, Orders, Products, Stock, Settings** (at the bottom of the screen on a phone).

---

## How an order comes in

1. A customer picks products and sizes, and taps **Checkout**.
2. They fill in their name, phone, address and how they want to pay: **Cash on delivery, UPI or bank transfer**. There is no online payment on the site.
3. They tap **Place order**. The order is saved with a number like **SB-1001**, and the stock goes down at once, so the same piece can't be sold twice.
4. The customer can tap **Send order on WhatsApp** to message you the order. Whether they do or not, **every order is in the admin**.

---

## Handling an order, step by step

Open **Orders**. The tabs show New, Confirmed, Packed, Shipped, Delivered, Cancelled and **Unpaid**. Tap an order to open it.

1. **Check the order:** items, sizes, total, address and the customer's notes.
2. Tap **💬 WhatsApp customer**. A message opens ready to send, e.g. *"Your order SB-1001 is confirmed ✅"*.
   Before sending, **replace the parts in [square brackets]**, such as `[UPI ID]`, `[bank details]` or `[courier name and tracking number]`.
3. Under **Move to:**, tap the next step: **Confirmed → Packed → Shipped → Delivered**. Each change offers a matching WhatsApp message.
4. When the money arrives, tap **Mark as paid** and choose how it was paid (COD, UPI, Bank, Cash, Card).
5. **🖨️ Packing slip / bill** opens a page to print and put in the parcel. **Copy address** copies it for the courier.
6. Use **notes** to write anything you need to remember, e.g. "paid ₹500 advance". Everything is kept in the order's history.

**Cancel an order:** move it to **Cancelled**. The items go **back into stock** automatically. A cancelled order can't be reopened.

---

## Adding a product

1. **Products → New product.**
2. Fill in the name, category, price and (optionally) the original price (MRP, shown crossed out), colour, fabric, description and details.
3. **Sizes:**
   - sarees and dupattas: no sizes, just enter how many pieces you have
   - dresses: pick a size set (**S – XXL**, **XS – XXXL**, **Free size**…) and enter the stock for each size
4. Tick **Show on the website** (untick it to hide a product without deleting it), and **Feature on the home page ⭐** for your best pieces. **Tag** adds a small label like "New" or "Bestseller".
5. Tap **Save product**.
6. Then **Add photos**: up to 8 per product, taken straight from your phone. The first photo is the main one; you can change the order. Photos are cropped to portrait (3:4) automatically, so keep the dress in the middle of the picture.

**Photo tips:** daylight near a window, a plain wall behind, the whole outfit in the frame, and one close-up of the fabric or border.

**Delete a product:** a product that has never been ordered is deleted. One that has orders is only hidden, so old orders stay correct.

---

## Stock

Open **Stock** to see every product and size. **Low stock** shows only those running out.
- **+ / −** changes the count by one, e.g. a piece sold in the shop.
- **Adjust…** sets a bigger change with a reason, e.g. "new stock arrived +10" or "damaged −1".
- Every change is listed in the **history** at the bottom.

When a size reaches 0 it shows **Sold out** on the website and can't be ordered. Customers can still ask about it on WhatsApp.

---

## Dashboard

New orders waiting, today's and this month's sales, unpaid orders, low-stock items and the latest orders, all on one screen.

---

## Settings

Shop name, tagline, **WhatsApp number** (where orders are sent), phone, email, address, opening hours, map, Instagram and Facebook links, **delivery charge** and the **free delivery above** amount, and when to warn about low stock.
Changes show on the website straight away.

**Change password** is at the bottom of Settings. Forgot it? Ask the person who set up the server to run `sudo saiboutique-admin reset-password owner`.

---

## Good to know

- **Log out** on a shared computer.
- After 5 wrong passwords the login is locked for 15 minutes.
- Everything is backed up every night automatically.
- If the admin says it can't reach the server, contact the person who manages the server.
