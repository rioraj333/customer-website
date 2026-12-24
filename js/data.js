// =====================================================================
//  SHOP DETAILS AND PRODUCTS (built-in copy, SAMPLE DATA)
//  Made by server/make_data_js.py from server/seed.json. Don't edit by hand.
//  With the shop server running, the website uses the live data from the admin panel instead.
// =====================================================================

const SETTINGS = {
 "shopName": "Nellai Return Gifts",
 "tagline": "Thoughtful return gifts for every function",
 "whatsapp": "919999999999",
 "phone": "+91 [phone number]",
 "email": "[email address]",
 "address": [
  "[Shop number, street]",
  "[Area, city, PIN code]"
 ],
 "hours": [
  "Mon–Sat: 10:00 AM – 8:00 PM",
  "Sunday: on WhatsApp only"
 ],
 "mapQuery": "",
 "upiId": "",
 "minOrderValue": 1000,
 "freeShippingAbove": 5000,
 "shipping": {
  "shopPincode": "627001",
  "slabGrams": 500,
  "packingGrams": 200,
  "zones": [
   {
    "key": "city",
    "name": "Same city / district",
    "first": 40,
    "extra": 20,
    "days": "1–2 days",
    "on": true
   },
   {
    "key": "state",
    "name": "Same state",
    "first": 60,
    "extra": 30,
    "days": "2–4 days",
    "on": true
   },
   {
    "key": "region",
    "name": "Nearby states",
    "first": 80,
    "extra": 40,
    "days": "3–5 days",
    "on": true
   },
   {
    "key": "india",
    "name": "Rest of India",
    "first": 100,
    "extra": 50,
    "days": "4–7 days",
    "on": true
   }
  ]
 },
 "customDays": 3,
 "festivalTitle": "Pongal & Sankranti Special",
 "festivalNote": "Brass, pooja and festive gifts for the harvest festival",
 "instagram": "",
 "facebook": ""
};

const PAY_OPTIONS = { "COD": "Cash on delivery", "UPI": "UPI (GPay, PhonePe, Paytm)" };

const CATEGORIES = [
 {
  "slug": "wedding",
  "name": "Wedding & Engagement",
  "note": "Potlis, tote bags, plants",
  "img": "images/products/jute-potli-thank-you.jpg"
 },
 {
  "slug": "pooja",
  "name": "Pooja & Housewarming",
  "note": "Tealights, candles, incense",
  "img": "images/products/brass-tealight-holder.jpg"
 },
 {
  "slug": "baby-shower",
  "name": "Baby Shower & Naming",
  "note": "Sweet boxes, seeds, soaps",
  "img": "images/products/floral-sweet-box.jpg"
 },
 {
  "slug": "birthday",
  "name": "Kids' Birthday",
  "note": "Notebooks, fun plant pots",
  "img": "images/products/smiley-plant-pot.jpg"
 },
 {
  "slug": "festive",
  "name": "Festive & Corporate",
  "note": "Chocolates, bottles, mugs",
  "img": "images/products/chocolate-gift-box.jpg"
 },
 {
  "slug": "combos",
  "name": "Combos & Hampers",
  "note": "Ready gift boxes",
  "img": "images/products/flower-seed-gift-box.jpg"
 }
];

// Home page seasonal slideshows: each shows its pictures only between its startDate and endDate (empty = no limit).
const SLIDES = [
 {
  "title": "Pongal & Sankranti return gifts",
  "subtitle": "Brass, pooja sets and festive boxes. Order by 10 January for delivery before Bhogi.",
  "buttonText": "Shop festival gifts",
  "link": "shop.html?budget=festival",
  "images": [
   "images/slides/pongal.svg"
  ],
  "startDate": "2026-12-15",
  "endDate": "2027-01-16",
  "id": 1
 }
];

// The slideshow shown when no seasonal one is on.
const DEFAULT_SLIDES = {
 "title": "",
 "subtitle": "",
 "buttonText": "",
 "link": "shop.html",
 "images": [
  "images/slides/default-1.jpg",
  "images/slides/default-2.jpg",
  "images/slides/default-3.jpg"
 ]
};

const PRODUCTS = [
 {
  "id": 1,
  "name": "Jute Thank-You Potli with Name Tag",
  "cat": "wedding",
  "tiers": [
   {
    "min": 1,
    "price": 55
   },
   {
    "min": 50,
    "price": 45
   },
   {
    "min": 100,
    "price": 40
   },
   {
    "min": 250,
    "price": 36
   }
  ],
  "price": 55,
  "bestPrice": 36,
  "mrp": null,
  "tag": "Bestseller",
  "featured": true,
  "material": "Jute with cotton drawstring",
  "sizeInfo": "6 x 8 inches",
  "desc": "A soft jute potli with a drawstring and a round kraft tag. We print the couple's names or a short thank-you message on the tag.",
  "details": [
   "Holds sweets, dry fruits or a small gift",
   "Tag printed in black or maroon",
   "Sample photo of the tag sent on WhatsApp before printing"
  ],
  "variants": [
   "Natural",
   "Brown",
   "Mixed colours"
  ],
  "stock": {
   "Natural": 500,
   "Brown": 500,
   "Mixed colours": 500
  },
  "soldOut": false,
  "custom": true,
  "customLabel": "Names or message on the round tag",
  "customMax": 40,
  "customMoq": 100,
  "customExtra": 3,
  "makeDays": 2,
  "assorted": false,
  "festival": false,
  "weightG": 40,
  "img": "images/products/jute-potli-thank-you.jpg",
  "images": [
   "images/products/jute-potli-thank-you.jpg"
  ]
 },
 {
  "id": 2,
  "name": "Velvet Thank-You Potli",
  "cat": "wedding",
  "tiers": [
   {
    "min": 1,
    "price": 45
   },
   {
    "min": 25,
    "price": 38
   },
   {
    "min": 50,
    "price": 34
   },
   {
    "min": 100,
    "price": 30
   }
  ],
  "price": 45,
  "bestPrice": 30,
  "mrp": null,
  "tag": "",
  "featured": true,
  "material": "Velvet with gold drawstring",
  "sizeInfo": "5 x 6 inches",
  "desc": "A rich velvet potli with a gold \"Thank You\" print and gold tasselled drawstring. Looks grand on a return gift table.",
  "details": [
   "Gold foil print",
   "Tasselled drawstring",
   "Mixed colours come in a random mix"
  ],
  "variants": [
   "Emerald green",
   "Maroon",
   "Pink",
   "Mixed colours"
  ],
  "stock": {
   "Emerald green": 500,
   "Maroon": 500,
   "Pink": 500,
   "Mixed colours": 500
  },
  "soldOut": false,
  "custom": false,
  "customLabel": "",
  "customMax": 40,
  "customMoq": 0,
  "customExtra": 0,
  "makeDays": 0,
  "assorted": true,
  "festival": false,
  "weightG": 30,
  "img": "images/products/velvet-potli.jpg",
  "images": [
   "images/products/velvet-potli.jpg"
  ]
 },
 {
  "id": 3,
  "name": "Brass Jaali Tealight Holder",
  "cat": "pooja",
  "tiers": [
   {
    "min": 1,
    "price": 100
   },
   {
    "min": 25,
    "price": 85
   },
   {
    "min": 50,
    "price": 78
   },
   {
    "min": 100,
    "price": 70
   }
  ],
  "price": 100,
  "bestPrice": 70,
  "mrp": null,
  "tag": "Traditional",
  "featured": true,
  "material": "Brass-finish metal",
  "sizeInfo": "3 inches wide",
  "desc": "A small brass-finish bowl with a jaali (cut-work) pattern and a tealight inside. The light makes lovely patterns at night.",
  "details": [
   "1 tealight included",
   "Packed in a gift box"
  ],
  "variants": null,
  "stock": {
   "ONE": 500
  },
  "soldOut": false,
  "custom": false,
  "customLabel": "",
  "customMax": 40,
  "customMoq": 0,
  "customExtra": 0,
  "makeDays": 0,
  "assorted": false,
  "festival": true,
  "weightG": 150,
  "img": "images/products/brass-tealight-holder.jpg",
  "images": [
   "images/products/brass-tealight-holder.jpg"
  ]
 },
 {
  "id": 4,
  "name": "Scented Candle Jar with Thank-You Label",
  "cat": "pooja",
  "tiers": [
   {
    "min": 1,
    "price": 80
   },
   {
    "min": 25,
    "price": 65
   },
   {
    "min": 50,
    "price": 60
   },
   {
    "min": 100,
    "price": 55
   }
  ],
  "price": 80,
  "bestPrice": 55,
  "mrp": null,
  "tag": "",
  "featured": true,
  "material": "Soy wax in glass jar, gold lid",
  "sizeInfo": "100 ml jar",
  "desc": "A glass jar candle with a gold lid and a \"Thank You\" label. Burns for about 15 hours.",
  "details": [
   "Scents: vanilla, jasmine or sandal",
   "Gold lid keeps the scent in"
  ],
  "variants": null,
  "stock": {
   "ONE": 500
  },
  "soldOut": false,
  "custom": false,
  "customLabel": "",
  "customMax": 40,
  "customMoq": 0,
  "customExtra": 0,
  "makeDays": 0,
  "assorted": false,
  "festival": true,
  "weightG": 250,
  "img": "images/products/scented-candle-jar.jpg",
  "images": [
   "images/products/scented-candle-jar.jpg"
  ]
 },
 {
  "id": 5,
  "name": "Incense Sticks Gift Box",
  "cat": "pooja",
  "tiers": [
   {
    "min": 1,
    "price": 180
   },
   {
    "min": 25,
    "price": 149
   },
   {
    "min": 50,
    "price": 139
   },
   {
    "min": 100,
    "price": 129
   }
  ],
  "price": 180,
  "bestPrice": 129,
  "mrp": 220,
  "tag": "",
  "featured": false,
  "material": "Kraft box, natural incense",
  "sizeInfo": "20 sticks per box",
  "desc": "A neat kraft box of natural incense sticks with a small thank-you print. A useful gift for poojas and housewarmings.",
  "details": [
   "Scents come assorted",
   "Hand-rolled sticks"
  ],
  "variants": null,
  "stock": {
   "ONE": 500
  },
  "soldOut": false,
  "custom": false,
  "customLabel": "",
  "customMax": 40,
  "customMoq": 0,
  "customExtra": 0,
  "makeDays": 0,
  "assorted": true,
  "festival": true,
  "weightG": 120,
  "img": "images/products/incense-sticks.jpg",
  "images": [
   "images/products/incense-sticks.jpg"
  ]
 },
 {
  "id": 6,
  "name": "Floral Thank-You Sweet Box",
  "cat": "baby-shower",
  "tiers": [
   {
    "min": 1,
    "price": 65
   },
   {
    "min": 25,
    "price": 55
   },
   {
    "min": 50,
    "price": 50
   },
   {
    "min": 100,
    "price": 45
   }
  ],
  "price": 65,
  "bestPrice": 45,
  "mrp": null,
  "tag": "Personalised",
  "featured": true,
  "material": "Floral card box with 4 sweets",
  "sizeInfo": "4 x 4 inches",
  "desc": "A pretty floral box with four sweets and a printed label with your message, like \"Thank you for blessing baby Anya, 12 Jan\".",
  "details": [
   "Sweets packed fresh 1-2 days before the function",
   "Label design sent on WhatsApp first"
  ],
  "variants": null,
  "stock": {
   "ONE": 500
  },
  "soldOut": false,
  "custom": true,
  "customLabel": "Name and date on the label",
  "customMax": 40,
  "customMoq": 0,
  "customExtra": 0,
  "makeDays": 0,
  "assorted": false,
  "festival": false,
  "weightG": 200,
  "img": "images/products/floral-sweet-box.jpg",
  "images": [
   "images/products/floral-sweet-box.jpg"
  ]
 },
 {
  "id": 7,
  "name": "Wooden Thank-You Keychain",
  "cat": "wedding",
  "tiers": [
   {
    "min": 1,
    "price": 145
   },
   {
    "min": 20,
    "price": 120
   },
   {
    "min": 50,
    "price": 110
   },
   {
    "min": 100,
    "price": 99
   }
  ],
  "price": 145,
  "bestPrice": 99,
  "mrp": null,
  "tag": "",
  "featured": false,
  "material": "Wood with steel ring",
  "sizeInfo": "2.5 inches",
  "desc": "A wooden keychain with \"Thank You\" engraved on the front. We can engrave a name on the back.",
  "details": [
   "Laser engraved",
   "Steel key ring"
  ],
  "variants": null,
  "stock": {
   "ONE": 500
  },
  "soldOut": false,
  "custom": true,
  "customLabel": "Name engraved on the back",
  "customMax": 25,
  "customMoq": 0,
  "customExtra": 10,
  "makeDays": 5,
  "assorted": false,
  "festival": false,
  "weightG": 25,
  "img": "images/products/wooden-keychain.jpg",
  "images": [
   "images/products/wooden-keychain.jpg"
  ]
 },
 {
  "id": 8,
  "name": "Kraft Notebook & Pen Set",
  "cat": "birthday",
  "tiers": [
   {
    "min": 1,
    "price": 90
   },
   {
    "min": 20,
    "price": 75
   },
   {
    "min": 50,
    "price": 68
   },
   {
    "min": 100,
    "price": 62
   }
  ],
  "price": 90,
  "bestPrice": 62,
  "mrp": null,
  "tag": "Kids' favourite",
  "featured": true,
  "material": "Kraft cover notebook, gold pen",
  "sizeInfo": "A6 notebook",
  "desc": "A spiral kraft notebook with a \"Thank You\" print and a matching pen. Useful for kids and grown-ups.",
  "details": [
   "80 ruled pages",
   "Pen included"
  ],
  "variants": null,
  "stock": {
   "ONE": 500
  },
  "soldOut": false,
  "custom": true,
  "customLabel": "Birthday child's name on the cover",
  "customMax": 25,
  "customMoq": 0,
  "customExtra": 0,
  "makeDays": 0,
  "assorted": false,
  "festival": false,
  "weightG": 180,
  "img": "images/products/kraft-notebook-pen.jpg",
  "images": [
   "images/products/kraft-notebook-pen.jpg"
  ]
 },
 {
  "id": 9,
  "name": "Copper Water Bottle",
  "cat": "festive",
  "tiers": [
   {
    "min": 1,
    "price": 115
   },
   {
    "min": 25,
    "price": 95
   },
   {
    "min": 50,
    "price": 88
   },
   {
    "min": 100,
    "price": 80
   }
  ],
  "price": 115,
  "bestPrice": 80,
  "mrp": null,
  "tag": "",
  "featured": false,
  "material": "Copper-finish steel",
  "sizeInfo": "500 ml",
  "desc": "A shiny copper-finish bottle with a \"Thank You\" print. A gift guests use every day.",
  "details": [
   "Leak-proof lid",
   "Name or logo print on request"
  ],
  "variants": [
   "Copper",
   "Rose gold"
  ],
  "stock": {
   "Copper": 500,
   "Rose gold": 500
  },
  "soldOut": false,
  "custom": false,
  "customLabel": "",
  "customMax": 40,
  "customMoq": 0,
  "customExtra": 0,
  "makeDays": 0,
  "assorted": false,
  "festival": false,
  "weightG": 400,
  "img": "images/products/copper-bottle.jpg",
  "images": [
   "images/products/copper-bottle.jpg"
  ]
 },
 {
  "id": 10,
  "name": "Chocolate Gift Box with Thank-You Tag",
  "cat": "festive",
  "tiers": [
   {
    "min": 1,
    "price": 70
   },
   {
    "min": 50,
    "price": 60
   },
   {
    "min": 100,
    "price": 54
   },
   {
    "min": 250,
    "price": 49
   }
  ],
  "price": 70,
  "bestPrice": 49,
  "mrp": null,
  "tag": "Premium",
  "featured": false,
  "material": "Clear-lid box, 6 chocolates",
  "sizeInfo": "5 x 4 inches",
  "desc": "Six handmade chocolates in a clear-lid box, tied with a gold ribbon and a thank-you tag. Good for Diwali and office gifting.",
  "details": [
   "Made fresh for your order",
   "Your name printed on the tag"
  ],
  "variants": null,
  "stock": {
   "ONE": 500
  },
  "soldOut": false,
  "custom": true,
  "customLabel": "Company or family name on the tag",
  "customMax": 40,
  "customMoq": 100,
  "customExtra": 4,
  "makeDays": 4,
  "assorted": false,
  "festival": false,
  "weightG": 150,
  "img": "images/products/chocolate-gift-box.jpg",
  "images": [
   "images/products/chocolate-gift-box.jpg"
  ]
 },
 {
  "id": 11,
  "name": "Flower Seeds Gift Box",
  "cat": "combos",
  "tiers": [
   {
    "min": 1,
    "price": 180
   },
   {
    "min": 25,
    "price": 149
   },
   {
    "min": 50,
    "price": 139
   },
   {
    "min": 100,
    "price": 129
   }
  ],
  "price": 180,
  "bestPrice": 129,
  "mrp": 210,
  "tag": "Combo",
  "featured": true,
  "material": "Floral box with ribbon",
  "sizeInfo": "4 x 4 inches",
  "desc": "A floral gift box tied with a pink ribbon, with flower seed packets inside. Guests plant them and remember your function.",
  "details": [
   "3 seed packets inside",
   "Box designs come assorted",
   "Packed and ready to hand out"
  ],
  "variants": null,
  "stock": {
   "ONE": 500
  },
  "soldOut": false,
  "custom": false,
  "customLabel": "",
  "customMax": 40,
  "customMoq": 0,
  "customExtra": 0,
  "makeDays": 2,
  "assorted": true,
  "festival": true,
  "weightG": 120,
  "img": "images/products/flower-seed-gift-box.jpg",
  "images": [
   "images/products/flower-seed-gift-box.jpg"
  ]
 },
 {
  "id": 12,
  "name": "Flower Seed Packets (set of 3)",
  "cat": "baby-shower",
  "tiers": [
   {
    "min": 1,
    "price": 40
   },
   {
    "min": 50,
    "price": 35
   },
   {
    "min": 100,
    "price": 30
   },
   {
    "min": 250,
    "price": 26
   }
  ],
  "price": 40,
  "bestPrice": 26,
  "mrp": null,
  "tag": "Eco friendly",
  "featured": false,
  "material": "Paper packets with seeds",
  "sizeInfo": "3 x 4 inches each",
  "desc": "Three colourful flower seed packets with a thank-you note. An eco-friendly gift that grows.",
  "details": [
   "Marigold, zinnia and cosmos seeds",
   "Sowing steps on the back"
  ],
  "variants": null,
  "stock": {
   "ONE": 500
  },
  "soldOut": false,
  "custom": true,
  "customLabel": "Message on the packet",
  "customMax": 30,
  "customMoq": 100,
  "customExtra": 0,
  "makeDays": 3,
  "assorted": false,
  "festival": false,
  "weightG": 30,
  "img": "images/products/flower-seed-packets.jpg",
  "images": [
   "images/products/flower-seed-packets.jpg"
  ]
 },
 {
  "id": 13,
  "name": "Thank-You Coffee Mug",
  "cat": "festive",
  "tiers": [
   {
    "min": 1,
    "price": 180
   },
   {
    "min": 25,
    "price": 149
   },
   {
    "min": 50,
    "price": 139
   },
   {
    "min": 100,
    "price": 125
   }
  ],
  "price": 180,
  "bestPrice": 125,
  "mrp": null,
  "tag": "",
  "featured": false,
  "material": "Ceramic",
  "sizeInfo": "330 ml",
  "desc": "A white ceramic mug with a leafy wreath and \"Thank You\" print. Microwave safe.",
  "details": [
   "Gift box included",
   "Print does not fade in washing"
  ],
  "variants": null,
  "stock": {
   "ONE": 500
  },
  "soldOut": false,
  "custom": true,
  "customLabel": "Name printed under the wreath",
  "customMax": 25,
  "customMoq": 0,
  "customExtra": 0,
  "makeDays": 3,
  "assorted": false,
  "festival": false,
  "weightG": 350,
  "img": "images/products/thank-you-mug.jpg",
  "images": [
   "images/products/thank-you-mug.jpg"
  ]
 },
 {
  "id": 14,
  "name": "Succulent in Thank-You Pot",
  "cat": "wedding",
  "tiers": [
   {
    "min": 1,
    "price": 155
   },
   {
    "min": 25,
    "price": 129
   },
   {
    "min": 50,
    "price": 119
   },
   {
    "min": 100,
    "price": 109
   }
  ],
  "price": 155,
  "bestPrice": 109,
  "mrp": null,
  "tag": "Eco friendly",
  "featured": true,
  "material": "Live succulent, ceramic pot",
  "sizeInfo": "3 inch pot",
  "desc": "A live succulent in a white ceramic pot with a \"Thank You\" print. Needs water only once a week.",
  "details": [
   "Live plant, delivered 1-2 days before the function",
   "Care card included"
  ],
  "variants": null,
  "stock": {
   "ONE": 500
  },
  "soldOut": false,
  "custom": false,
  "customLabel": "",
  "customMax": 40,
  "customMoq": 0,
  "customExtra": 0,
  "makeDays": 0,
  "assorted": false,
  "festival": false,
  "weightG": 300,
  "img": "images/products/succulent-pot.jpg",
  "images": [
   "images/products/succulent-pot.jpg"
  ]
 },
 {
  "id": 15,
  "name": "Cotton Thank-You Tote Bag",
  "cat": "wedding",
  "tiers": [
   {
    "min": 1,
    "price": 85
   },
   {
    "min": 50,
    "price": 69
   },
   {
    "min": 100,
    "price": 62
   },
   {
    "min": 250,
    "price": 55
   }
  ],
  "price": 85,
  "bestPrice": 55,
  "mrp": null,
  "tag": "",
  "featured": false,
  "material": "Natural cotton canvas",
  "sizeInfo": "10 x 12 inches",
  "desc": "A natural cotton tote bag with a \"Thank You\" print. Reusable, so guests keep using it.",
  "details": [
   "Strong cotton handles",
   "Print in black or maroon"
  ],
  "variants": null,
  "stock": {
   "ONE": 500
  },
  "soldOut": false,
  "custom": true,
  "customLabel": "Names printed on the bag",
  "customMax": 40,
  "customMoq": 100,
  "customExtra": 4,
  "makeDays": 0,
  "assorted": false,
  "festival": false,
  "weightG": 80,
  "img": "images/products/cotton-tote-bag.jpg",
  "images": [
   "images/products/cotton-tote-bag.jpg"
  ]
 },
 {
  "id": 16,
  "name": "Handmade Natural Soap",
  "cat": "baby-shower",
  "tiers": [
   {
    "min": 1,
    "price": 55
   },
   {
    "min": 50,
    "price": 45
   },
   {
    "min": 100,
    "price": 40
   },
   {
    "min": 250,
    "price": 36
   }
  ],
  "price": 55,
  "bestPrice": 36,
  "mrp": null,
  "tag": "",
  "featured": false,
  "material": "Handmade soap, jute string",
  "sizeInfo": "100 g",
  "desc": "A handmade natural soap tied with jute string and a \"Thank You\" print. Gentle on skin.",
  "details": [
   "Lavender, sandal or rose",
   "Wrapped in paper"
  ],
  "variants": null,
  "stock": {
   "ONE": 500
  },
  "soldOut": false,
  "custom": false,
  "customLabel": "",
  "customMax": 40,
  "customMoq": 0,
  "customExtra": 0,
  "makeDays": 0,
  "assorted": false,
  "festival": false,
  "weightG": 100,
  "img": "images/products/handmade-soap.jpg",
  "images": [
   "images/products/handmade-soap.jpg"
  ]
 },
 {
  "id": 17,
  "name": "Smiley Plant Pot with Tag",
  "cat": "birthday",
  "tiers": [
   {
    "min": 1,
    "price": 165
   },
   {
    "min": 25,
    "price": 139
   },
   {
    "min": 50,
    "price": 129
   },
   {
    "min": 100,
    "price": 119
   }
  ],
  "price": 165,
  "bestPrice": 119,
  "mrp": null,
  "tag": "Kids' favourite",
  "featured": false,
  "material": "Live plant, ceramic pot",
  "sizeInfo": "3 inch pot",
  "desc": "A cute smiley-face pot with a live green plant and a thank-you tag. Kids love looking after it.",
  "details": [
   "Live plant, delivered 1-2 days before the party",
   "Name on the tag on request"
  ],
  "variants": null,
  "stock": {
   "ONE": 500
  },
  "soldOut": false,
  "custom": false,
  "customLabel": "",
  "customMax": 40,
  "customMoq": 0,
  "customExtra": 0,
  "makeDays": 0,
  "assorted": false,
  "festival": false,
  "weightG": 300,
  "img": "images/products/smiley-plant-pot.jpg",
  "images": [
   "images/products/smiley-plant-pot.jpg"
  ]
 },
 {
  "id": 18,
  "name": "Hand Towel with Thank-You Band",
  "cat": "pooja",
  "tiers": [
   {
    "min": 1,
    "price": 120
   },
   {
    "min": 25,
    "price": 99
   },
   {
    "min": 50,
    "price": 92
   },
   {
    "min": 100,
    "price": 85
   }
  ],
  "price": 120,
  "bestPrice": 85,
  "mrp": null,
  "tag": "",
  "featured": false,
  "material": "Cotton terry",
  "sizeInfo": "12 x 18 inches",
  "desc": "A soft cotton hand towel, rolled and wrapped with a \"Thank You\" paper band. Useful in every home.",
  "details": [
   "Soft and absorbent",
   "Mixed colours come in a random mix"
  ],
  "variants": [
   "Sage green",
   "Cream",
   "Mixed colours"
  ],
  "stock": {
   "Sage green": 500,
   "Cream": 500,
   "Mixed colours": 500
  },
  "soldOut": false,
  "custom": false,
  "customLabel": "",
  "customMax": 40,
  "customMoq": 0,
  "customExtra": 0,
  "makeDays": 0,
  "assorted": true,
  "festival": false,
  "weightG": 120,
  "img": "images/products/hand-towel.jpg",
  "images": [
   "images/products/hand-towel.jpg"
  ]
 },
 {
  "id": 19,
  "name": "Brass Tree of Life Bookmark",
  "cat": "festive",
  "tiers": [
   {
    "min": 1,
    "price": 95
   },
   {
    "min": 25,
    "price": 79
   },
   {
    "min": 50,
    "price": 72
   },
   {
    "min": 100,
    "price": 65
   }
  ],
  "price": 95,
  "bestPrice": 65,
  "mrp": null,
  "tag": "",
  "featured": false,
  "material": "Brass-finish metal, silk tassel",
  "sizeInfo": "5 inches",
  "desc": "A fine cut-work bookmark with a tree of life design and a gold silk tassel. Elegant for corporate and book lovers.",
  "details": [
   "Packed in a pouch"
  ],
  "variants": null,
  "stock": {
   "ONE": 500
  },
  "soldOut": false,
  "custom": false,
  "customLabel": "",
  "customMax": 40,
  "customMoq": 0,
  "customExtra": 0,
  "makeDays": 0,
  "assorted": false,
  "festival": false,
  "weightG": 20,
  "img": "images/products/brass-bookmark.jpg",
  "images": [
   "images/products/brass-bookmark.jpg"
  ]
 },
 {
  "id": 20,
  "name": "Cashew Jar with Thank-You Label",
  "cat": "festive",
  "tiers": [
   {
    "min": 1,
    "price": 205
   },
   {
    "min": 25,
    "price": 169
   },
   {
    "min": 50,
    "price": 159
   },
   {
    "min": 100,
    "price": 149
   }
  ],
  "price": 205,
  "bestPrice": 149,
  "mrp": null,
  "tag": "",
  "featured": false,
  "material": "Glass jar, gold lid",
  "sizeInfo": "100 g cashews",
  "desc": "Roasted cashews in a glass jar with a gold lid and a thank-you label.",
  "details": [
   "Packed fresh",
   "Label design sent on WhatsApp first"
  ],
  "variants": null,
  "stock": {
   "ONE": 500
  },
  "soldOut": false,
  "custom": true,
  "customLabel": "Name and date on the label",
  "customMax": 40,
  "customMoq": 0,
  "customExtra": 0,
  "makeDays": 2,
  "assorted": false,
  "festival": true,
  "weightG": 250,
  "img": "images/products/cashew-jar.jpg",
  "images": [
   "images/products/cashew-jar.jpg"
  ]
 }
];
