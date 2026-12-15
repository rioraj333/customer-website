# Shop admin guide

Open **your-website/admin/** and log in.

## Daily work: orders
1. **Dashboard** shows new orders, today's sales, unpaid orders, low stock and **functions coming up** (next 14 days).
2. Open an order. Check the gifts, the **function date** and any **✎ Print** text (names or messages to print).
3. Click **→ Confirmed**. The admin offers a ready WhatsApp message for the customer, with the total and how to pay.
4. For printed gifts: send the customer a sample on WhatsApp. When they approve, add a note ("Sample approved").
5. Move the order along: **Making → Packed → Shipped / Delivered**. Each step can send a WhatsApp message.
6. When the money comes in, choose how they paid (UPI, Cash…), type the UPI reference if you have it, and click **Mark as paid**.
7. **Cancel order** puts the pieces back into stock.

Tabs on the Orders page: **✎ To print** shows open orders that need printing. **Not paid** shows orders still waiting for money.
**Packing slip / bill** prints a bill with the print text and the function date.

## Products
- **Bulk prices**: the first row is the minimum order. Example:

  | From (pieces) | Price per piece |
  |---|---|
  | 25 | ₹85 |
  | 50 | ₹78 |
  | 100 | ₹70 |

  A customer ordering 60 pays ₹78 each. Bigger rows can't cost more than smaller rows.
- **Name / message printing**: tick it if you can print on this gift. Write what the customer should type ("Names on the bag")
  and the most letters you can print.
  You can also set an **extra price for printing** (e.g. +₹3 per piece) and a **minimum for printing**
  (e.g. 100 pieces, while plain bags start at 50).
- **Days to make / pack**: 0 for ready stock. For made-to-order gifts, type the working days you need.
  Customers see it on the product page, and checkout warns them if their function date is too close.
- **Assorted designs**: tick it when colours or designs come in a mix. The product page then says so.
- **Show in the festival section 🪔**: puts the gift in the festival section on the home page
  (set its title in Settings, e.g. "Diwali Special"; leave the title empty to hide the section).
- **Combos & Hampers**: a set of gifts sold together is just a normal product in the "Combos & Hampers" category.
- **Colours / designs**: tick it if the gift comes in options. Each option has its own stock.
  All options count together for the bulk price.
- **Photos**: save the product first, then add up to 8 photos. The first one is the main photo.
- **Delete**: a product that already has orders is hidden from the website instead.

## Stock
Orders take pieces out of stock automatically. Use **Add / remove…** when new stock arrives or pieces are damaged.
**History** shows every change.

## Settings
Shop name, WhatsApp number, address, hours, map, **UPI ID** (customers then get a QR code to pay),
**minimum order value**, **extra days for printed gifts**, delivery charge, free delivery limit and low-stock warning.

## Forgot the password?
On the server: `sudo returngifts-admin reset-password owner`
