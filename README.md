# Amuthan Elite Rooms: website and booking system

- `public/` the website (`index.html`, `app.js`) and staff page (`admin.html`, `admin.js`)
- `src/worker.js` bookings, availability and staff login
- `migrations/` the database

Runs on Cloudflare Workers with a D1 database.

## Put it online

You need Node.js 22 or newer and a Cloudflare account. In this folder run:

1. `npm install`
2. `npx wrangler login`
3. `npx wrangler d1 create amuthan`, then copy the `database_id` it prints into `wrangler.jsonc`. If it offers to edit the config for you, answer no.
4. `npm run setup:live`
5. `npm run deploy`. It prints the website address.
6. `npx wrangler secret put ADMIN_PASSWORD` and type a long staff password.
7. `npx wrangler secret put SESSION_SECRET` and type any long random text.

The staff page is the website address followed by `/admin`. Changing ADMIN_PASSWORD signs everyone out.
Before sharing the link, open Rooms and rates and enter the real rooms, rates and number of rooms.

## Try it on your own computer

Copy `.dev.vars.example` to `.dev.vars`, set a password, then run `npm install`, `npm run setup:local` and `npm run dev`.

## Good to know

- A website booking holds the room at once with the status Waiting, until staff confirm or cancel it.
- Bookings from Booking.com, Agoda, phone and walk-ins are not imported. Enter them under Add or block.
- The hotel's WhatsApp number is at the top of `public/app.js`. The phone number is also in `public/index.html`.
- Google is told not to list the site yet. When the rooms and photos are final, remove the `X-Robots-Tag` line from `public/_headers` and deploy again. Then add it back for `/admin` only.
- The photos are not in this public repository. Keep `public/photos` from the computer that deploys, or the site shows plain panels instead. Real photos go in `public/photos`. Name them in `PHOTOS` at the top of `public/app.js`; `page` takes `hero`, `temple`, `well`, `beach` and `festival`, `rooms` takes the exact room name, and `gallery` the "Take a look inside" gallery.
- `design/` holds the page template. To change the page, edit `design/page.html` and run `python3 design/build.py`.
