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
  { slug: "silk-sarees",   name: "Silk Sarees",   note: "Wedding & festive", img: "images/kanchipuram-silk-red.svg" },
  { slug: "cotton-sarees", name: "Cotton Sarees", note: "Everyday comfort",  img: "images/chettinad-cotton.svg" },
  { slug: "chudithar",     name: "Chudithar",     note: "Ready to wear",     img: "images/anarkali-chudithar.svg" },
  { slug: "salwar-suits",  name: "Salwar Suits",  note: "Elegant sets",      img: "images/embroidered-salwar.svg" },
  { slug: "kurtis",        name: "Kurtis",        note: "Casual & office",   img: "images/kurti-black.svg" },
  { slug: "lehenga",       name: "Lehenga",       note: "Party wear",        img: "images/festive-lehenga.svg" },
];

const DRESS_SIZES = ["S", "M", "L", "XL", "XXL"];

// SAMPLE PRODUCTS: replace with the client's real stock, prices and photos.
// cat must match a category slug above. Leave out mrp if there's no discount.
// tag (optional): "Bestseller", "New", "Trending", "Festive"...
// featured: true shows the product on the home page.
const PRODUCTS = [
  { id: 1, name: "Kanchipuram Pure Silk Saree", cat: "silk-sarees", price: 8999, mrp: 11500, tag: "Bestseller", featured: true,
    img: "images/kanchipuram-silk-red.svg", colour: "Red with green border", fabric: "Pure mulberry silk with zari",
    desc: "A classic Kanchipuram silk in rich red with a contrast green border, gold zari temple motifs and a grand pallu. Perfect for weddings and festivals.",
    details: ["Saree length 5.5 m", "Blouse piece 0.8 m included", "Dry clean only"] },
  { id: 2, name: "Soft Silk Saree, Bottle Green", cat: "silk-sarees", price: 3499, mrp: 4200, featured: true,
    img: "images/soft-silk-green.svg", colour: "Bottle green with maroon border", fabric: "Soft silk",
    desc: "Lightweight soft silk that drapes beautifully and is easy to carry all day. Zari butta all over with a contrast maroon border.",
    details: ["Saree length 5.5 m", "Blouse piece included", "Dry clean recommended"] },
  { id: 3, name: "Banarasi Butta Silk Saree", cat: "silk-sarees", price: 5999, mrp: 7400, tag: "New", featured: true,
    img: "images/banarasi-silk-blue.svg", colour: "Royal blue", fabric: "Banarasi silk",
    desc: "Royal blue Banarasi silk with gold butta woven across the body and a rich maroon border.",
    details: ["Saree length 5.5 m", "Blouse piece included", "Dry clean only"] },
  { id: 4, name: "Chettinad Cotton Saree", cat: "cotton-sarees", price: 1299, mrp: 1600, featured: true,
    img: "images/chettinad-cotton.svg", colour: "Cream with rust checks", fabric: "Pure cotton",
    desc: "Traditional Chettinad checks on a breathable cotton base. Comfortable for daily wear and office.",
    details: ["Saree length 5.5 m", "Blouse piece included", "Gentle hand wash"] },
  { id: 5, name: "Printed Cotton Saree, Mustard", cat: "cotton-sarees", price: 899, mrp: 1150,
    img: "images/printed-cotton-mustard.svg", colour: "Mustard yellow", fabric: "Cotton",
    desc: "Cheerful mustard cotton saree with a floral print and a contrast purple border.",
    details: ["Saree length 5.5 m", "Blouse piece included", "Machine wash gentle"] },
  { id: 6, name: "Anarkali Chudithar Set", cat: "chudithar", price: 1899, mrp: 2400, tag: "New", featured: true, sizes: DRESS_SIZES,
    img: "images/anarkali-chudithar.svg", colour: "Rose pink", fabric: "Rayon with cotton lining",
    desc: "Flowing Anarkali-style chudithar with floral print, gold neckline trim, matching bottom and dupatta.",
    details: ["3-piece set: top, bottom, dupatta", "Ready to wear", "Hand wash separately"] },
  { id: 7, name: "Cotton Chudithar Material", cat: "chudithar", price: 999, mrp: 1300,
    img: "images/cotton-chudithar.svg", colour: "Lime green", fabric: "Cotton",
    desc: "Unstitched cotton chudithar material in fresh lime green with a contrast yellow dupatta. Get it stitched to your fit.",
    details: ["Top 2.5 m, bottom 2.5 m, dupatta 2.25 m", "Unstitched", "Machine wash gentle"] },
  { id: 8, name: "Embroidered Salwar Suit", cat: "salwar-suits", price: 2499, mrp: 3100, tag: "Trending", featured: true, sizes: DRESS_SIZES,
    img: "images/embroidered-salwar.svg", colour: "Teal", fabric: "Cotton silk",
    desc: "Teal salwar suit with gold butta embroidery, a cream salwar and a matching dupatta.",
    details: ["3-piece set", "Ready to wear", "Dry clean recommended"] },
  { id: 9, name: "Patiala Salwar Set, Peach", cat: "salwar-suits", price: 1799, mrp: 2200, sizes: DRESS_SIZES,
    img: "images/patiala-salwar-peach.svg", colour: "Peach", fabric: "Cotton",
    desc: "Comfortable peach kurta with a coral Patiala salwar and a light dupatta.",
    details: ["3-piece set", "Ready to wear", "Machine wash gentle"] },
  { id: 10, name: "Straight Cut Kurti, Black", cat: "kurtis", price: 749, mrp: 999, featured: true, sizes: DRESS_SIZES,
    img: "images/kurti-black.svg", colour: "Black with red floral", fabric: "Rayon",
    desc: "A versatile black straight-cut kurti with a red floral print. Pairs with jeans, leggings or palazzos.",
    details: ["Kurti only", "Length about 40 inches", "Machine wash cold"] },
  { id: 11, name: "Festive Lehenga Choli", cat: "lehenga", price: 4999, mrp: 6200, tag: "Festive", featured: true, sizes: DRESS_SIZES,
    img: "images/festive-lehenga.svg", colour: "Purple with pink", fabric: "Georgette",
    desc: "Twirl-ready purple lehenga with floral motifs, a pink choli and a soft net dupatta.",
    details: ["Lehenga, choli, dupatta", "Semi-stitched choli", "Dry clean only"] },
  { id: 12, name: "Silk Cotton Saree, Maroon", cat: "silk-sarees", price: 2199, mrp: 2700,
    img: "images/silk-cotton-maroon.svg", colour: "Maroon with orange border", fabric: "Silk cotton",
    desc: "The sheen of silk with the comfort of cotton. Deep maroon body with gold butta and an orange border.",
    details: ["Saree length 5.5 m", "Blouse piece included", "Dry clean recommended"] },
];
