# Sujatha Collections website

A static website for Sujatha Collections (sarees, chudithars, salwar suits, kurtis, lehengas). No server or database is needed, so it can be hosted on GitHub Pages, Netlify or any web host.

## Pages
- `index.html`: Home (banner, categories, featured products)
- `shop.html`: all products with search, category filter and price sort (`shop.html?cat=silk-sarees`)
- `product.html?id=1`: product details, size, quantity, Add to bag, Buy on WhatsApp
- `about.html`: the store's story
- `contact.html`: address, hours, WhatsApp enquiry form, Google map

The bag is shared across pages. Orders are sent to the shop's WhatsApp with the items, sizes and total.

## Updating the site
Almost everything is in **`js/data.js`**:
- `SETTINGS`: WhatsApp number, phone, email, address, hours, map, free-shipping amount, Instagram and Facebook links
- `CATEGORIES`: the six categories and their pictures
- `PRODUCTS`: name, category, price, original price, tag, photo, colour, fabric, description, details, sizes

The story text is in `about.html` (replace the text in square brackets).

## Photos
Put photos in `images/` and set each product's `img` to the file path. Portrait photos (3:4, at least 600×800) fit best. The current images are sample illustrations.
