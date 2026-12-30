// =====================================================================
//  SAI BOUTIQUE: SHOP DETAILS AND PRODUCTS
//  This is the only file you need to edit to update the website.
// =====================================================================

const SETTINGS = {
  shopName: "Sai Boutique",
  tagline: "Style that speaks you",
  whatsapp: "919999999999",          // country code + number, digits only
  phone: "+91 [phone number]",
  email: "[email address]",
  address: ["[Shop number, street]", "[Area, city, PIN code]"],
  hours: ["Mon–Sat: 10:00 AM – 9:00 PM", "Sunday: 11:00 AM – 7:00 PM"],
  mapQuery: "",                      // e.g. "Sai Boutique, T Nagar, Chennai" to show a Google map
  freeShippingAbove: 1999,
  shippingFee: 99,                   // charged when the order is below freeShippingAbove
  instagram: "",                     // full link, e.g. "https://instagram.com/..."
  facebook: "",
};

// slug is used in links like shop.html?cat=silk-sarees
const CATEGORIES = [
  { slug: "silk-sarees",   name: "Silk Sarees",   note: "Wedding & festive", img: "images/products/kanchipuram-silk-maroon.jpg" },
  { slug: "cotton-sarees", name: "Cotton Sarees", note: "Everyday comfort",  img: "images/products/chettinad-cotton-checks.jpg" },
  { slug: "chudithar",     name: "Chudithar",     note: "Ready to wear",     img: "images/products/anarkali-maroon.jpg" },
  { slug: "salwar-suits",  name: "Salwar Suits",  note: "Elegant sets",      img: "images/products/patiala-dusty-rose.jpg" },
  { slug: "kurtis",        name: "Kurtis",        note: "Casual & office",   img: "images/products/straight-kurti-teal.jpg" },
  { slug: "lehenga",       name: "Lehenga",       note: "Party wear",        img: "images/products/festive-lehenga-raspberry.jpg" },
];

const DRESS_SIZES = ["S", "M", "L", "XL", "XXL"];

// SAMPLE PRODUCTS: replace with the client's real stock, prices and photos.
// cat must match a category slug above. Leave out mrp if there's no discount.
// tag (optional): "Bestseller", "New", "Trending", "Festive"...
// featured: true shows the product on the home page.
const PRODUCTS = [
  { id: 1, name: "Kanchipuram Pure Silk Saree, Maroon", cat: "silk-sarees", price: 8999, mrp: 11500, tag: "Bestseller", featured: true,
    img: "images/products/kanchipuram-silk-maroon.jpg", colour: "Maroon red with gold zari temple border", fabric: "Pure silk with zari",
    desc: "A classic Kanchipuram silk in deep maroon red, woven with a rich gold zari border of temple motifs and a grand pallu. Made for weddings and festivals.",
    details: ["Saree length 5.5 m", "Blouse piece 0.8 m included", "Dry clean only"] },
  { id: 2, name: "Soft Silk Saree, Peacock Teal", cat: "silk-sarees", price: 3499, mrp: 4200, featured: true,
    img: "images/products/soft-silk-teal.jpg", images: ["images/products/soft-silk-teal.jpg", "images/products/soft-silk-teal-set.jpg"], colour: "Peacock teal with gold zari border", fabric: "Soft silk",
    desc: "Lightweight soft silk in peacock teal with gold leaf butta all over, a wide floral zari border and a tasselled pallu. Easy to drape and carry all day.",
    details: ["Saree length 5.5 m", "Blouse piece included", "Dry clean recommended"] },
  { id: 3, name: "Mirror Work Patiala Suit, Mustard", cat: "salwar-suits", price: 2799, mrp: 3400, tag: "Festive", featured: true, sizes: DRESS_SIZES,
    img: "images/products/mirror-work-patiala-mustard.jpg", colour: "Mustard yellow with magenta phulkari dupatta", fabric: "Cotton silk with mirror work",
    desc: "A festive mustard kurta covered in mirror and thread work, with a matching Patiala salwar and a bright magenta phulkari dupatta.",
    details: ["3-piece set: kurta, salwar, dupatta", "Ready to wear", "Dry clean recommended"] },
  { id: 4, name: "Chettinad Cotton Saree, Black Checks", cat: "cotton-sarees", price: 1299, mrp: 1600, featured: true,
    img: "images/products/chettinad-cotton-checks.jpg", colour: "Black with red checks and copper zari border", fabric: "Pure cotton",
    desc: "Traditional Chettinad checks in black and red on breathable cotton, finished with a copper zari border and a tasselled pallu. Comfortable for daily wear and office.",
    details: ["Saree length 5.5 m", "Blouse piece included", "Gentle hand wash"] },
  { id: 5, name: "Floral Linen Saree, Ivory", cat: "cotton-sarees", price: 1899, mrp: 2400, tag: "New",
    img: "images/products/linen-saree-ivory.jpg", colour: "Ivory with pink peony print", fabric: "Linen cotton",
    desc: "Soft ivory linen saree with painted-style pink peonies and sage leaves. Light, airy and elegant for day functions.",
    details: ["Saree length 5.5 m", "Blouse piece included", "Gentle hand wash"] },
  { id: 6, name: "Anarkali Chudithar Set, Maroon", cat: "chudithar", price: 1899, mrp: 2400, tag: "New", featured: true, sizes: DRESS_SIZES,
    img: "images/products/anarkali-maroon.jpg", colour: "Maroon with gold piping", fabric: "Silk blend",
    desc: "Flared maroon Anarkali with gold piping on every panel, a matching churidar and a sheer net dupatta with a gold border.",
    details: ["3-piece set: top, churidar, dupatta", "Ready to wear", "Dry clean recommended"] },
  { id: 7, name: "Floral Cotton Chudithar, Lavender", cat: "chudithar", price: 1299, mrp: 1600, sizes: DRESS_SIZES,
    img: "images/products/floral-chudithar-lavender.jpg", colour: "Lavender floral with white churidar", fabric: "Cotton",
    desc: "Fresh lavender floral chudithar with a pin-tuck yoke, a white churidar and a light checked dupatta.",
    details: ["3-piece set: top, churidar, dupatta", "Ready to wear", "Machine wash gentle"] },
  { id: 8, name: "Embroidered Salwar Suit, Navy", cat: "salwar-suits", price: 2499, mrp: 3100, tag: "Trending", featured: true, sizes: DRESS_SIZES,
    img: "images/products/embroidered-suit-navy.jpg", images: ["images/products/embroidered-suit-navy.jpg", "images/products/embroidered-suit-navy-set.jpg"], colour: "Navy blue with ice-blue dupatta", fabric: "Cotton silk",
    desc: "Navy suit with silver thread embroidery on the neckline and hem, a matching churidar and an ice-blue embroidered dupatta.",
    details: ["3-piece set", "Ready to wear", "Dry clean recommended"] },
  { id: 9, name: "Patiala Salwar Set, Dusty Rose", cat: "salwar-suits", price: 1799, mrp: 2200, sizes: DRESS_SIZES,
    img: "images/products/patiala-dusty-rose.jpg", images: ["images/products/patiala-dusty-rose.jpg", "images/products/patiala-dusty-rose-set.jpg"], colour: "Dusty rose", fabric: "Cotton",
    desc: "Dusty rose kurta with floral embroidery, a full Patiala salwar with embroidered cuffs and a sheer matching dupatta.",
    details: ["3-piece set", "Ready to wear", "Machine wash gentle"] },
  { id: 10, name: "Straight Cut Kurti, Peacock Teal", cat: "kurtis", price: 749, mrp: 999, featured: true, sizes: DRESS_SIZES,
    img: "images/products/straight-kurti-teal.jpg", colour: "Peacock teal with ivory embroidery", fabric: "Rayon",
    desc: "A peacock teal straight-cut kurti with ivory floral embroidery on the neckline and sleeve hems. Pairs with jeans, leggings or palazzos.",
    details: ["Kurti only", "Length about 40 inches", "Machine wash cold"] },
  { id: 11, name: "Festive Lehenga Choli", cat: "lehenga", price: 4999, mrp: 6200, tag: "Festive", featured: true, sizes: DRESS_SIZES,
    img: "images/products/festive-lehenga-raspberry.jpg", colour: "Raspberry pink with gold", fabric: "Georgette",
    desc: "Twirl-ready raspberry pink lehenga with gold floral embroidery, a matching choli and a soft blush net dupatta.",
    details: ["Lehenga, choli, dupatta", "Semi-stitched choli", "Dry clean only"] },
  { id: 12, name: "Chikankari Patiala Suit, Mint Green", cat: "salwar-suits", price: 2299, mrp: 2800, tag: "New", sizes: DRESS_SIZES,
    img: "images/products/chikankari-patiala-mint.jpg", colour: "Mint green with ivory salwar", fabric: "Georgette with thread embroidery",
    desc: "Mint green kurta with fine ivory floral embroidery, an ivory Patiala salwar and a matching embroidered dupatta.",
    details: ["3-piece set", "Ready to wear", "Dry clean recommended"] },
];

// Products that only have a placeholder drawing stay hidden until a real photo is uploaded
(function hideDrawings() {
  const drawing = x => /\.svg$/i.test(x.img || "") && !/images\/brand\//.test(x.img);
  PRODUCTS.splice(0, PRODUCTS.length, ...PRODUCTS.filter(p => !drawing(p)));
  CATEGORIES.splice(0, CATEGORIES.length, ...CATEGORIES.filter(c => !drawing(c)));
})();
