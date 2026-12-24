# Details to get from the client

Everything below is sample data right now. Tick each one when the real details are in.

## Shop
- [ ] Shop name and tagline: admin **Settings** (also the default in `server/db.py` → `DEFAULT_SETTINGS`)
- [ ] Logo: replace `images/brand/icon.svg` (square), then remake `icon-32.png`, `icon-64.png`, `apple-touch-icon.png`
- [ ] Brand colours: top of `css/style.css` (`--brand`, `--accent`) and `admin/admin.css` (`--rose`, `--gold`)
- [ ] WhatsApp number, phone, email, address, hours, Google Maps location: admin **Settings**
- [ ] Instagram / Facebook links: admin **Settings**
- [ ] Shop story for the About page: `about.html` (marked "SAMPLE TEXT")

## Selling rules
- [ ] Occasions and a photo for each: admin **Occasions**
- [ ] Latest shop pictures for the default slideshow: admin **Slides** → Default slideshow
- [ ] Festival slideshows for the year (words, dates, pictures): admin **Slides** (the sample Pongal one can be deleted)
- [ ] Products: name, photos, price for 1 piece, bulk discounts (e.g. 50+ at ₹75 each), colours, can a name be printed?: admin **Products**
- [ ] Minimum order value (now ₹1,000): admin **Settings**
- [ ] Minimum delivery charge (now ₹40): admin **Delivery**
- [ ] Shop PIN code (now 627001), delivery prices for each zone, zones they deliver to, free delivery above (now ₹5,000): admin **Delivery**
- [ ] Weight of one packed piece for every product: admin **Products** → Edit
- [ ] Extra days for printed gifts (now 3): admin **Settings**
- [ ] Per product: printing charge, printing minimum, days to make, assorted or not: admin **Products**
- [ ] Festival section title (now "Pongal & Sankranti Special") and which gifts go in it: admin **Settings** + **Products**
- [ ] Combos / hampers they sell: admin **Products** → "Combos & Hampers"
- [ ] Advance payment for big orders? (now only mentioned in the About questions)

## Payment
- [ ] Email account to send bills from (Gmail with an app password, or Brevo): set up on the server, see `deploy/DEPLOY.md`
- [ ] UPI ID: admin **Settings** (put in the confirmation message to customers; there is no payment on the website)
- [ ] Later: Razorpay or PhonePe PG account (KYC done), then add the gateway (see `server/payments.py`)

## Hosting
- [ ] Domain name, VPS: `deploy/DEPLOY.md`
- [ ] Separate GitHub repo? This code is on the `return-gifts` branch and can be moved as-is.
