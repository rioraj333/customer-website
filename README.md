# Bakery website (demo)

Online shop for a bakery: menu with search and an eggless filter, cake options (weight, eggless, message on the cake),
order box, delivery or pickup with date and time, and the order written out for WhatsApp.

> **Sample data.** The shop name "Butterbell Bakery", the menu, prices, address, delivery areas and pictures are placeholders.

This branch (`bakery`) is separate from the other shops in this repository. They share no files.

Plain HTML, CSS and JavaScript, with no build step and no server. There is no admin panel yet, and orders are not saved.

| File | What it is |
|---|---|
| `index.html` | the page |
| `js/config.js` | shop name, WhatsApp number, address, delivery areas and charges, times |
| `js/products.js` | menu, prices and photo credits |
| `js/shop.js` | how the shop works |
| `js/motion.js` | everything that moves: the cakes in the top section, sprinkles, flying items |
| `css/style.css` | the look |
| `img/` | pictures |

## Try it
Open `index.html` in a browser, or run `python3 -m http.server 8003` in this folder and open http://localhost:8003/.

## Take real orders
Put the bakery's WhatsApp number in `js/config.js`. While it is empty, the order button only shows the message.
Replace the pictures with the bakery's own photos first: the cake pictures are computer-generated samples.

## Put it on the server
For a server that already runs Nginx, such as the one with the other shops:
```bash
git clone --single-branch -b bakery https://github.com/rioraj333/customer-website.git ~/bakery
cd ~/bakery
sudo bash deploy/publish.sh bakery.15-206-201-64.sslip.io
sudo certbot --nginx -d bakery.15-206-201-64.sslip.io
```
To update it later:
```bash
cd ~/bakery && git pull && sudo bash deploy/publish.sh bakery.15-206-201-64.sslip.io
```
