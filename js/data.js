// =====================================================================
//  SHOP DETAILS AND PRODUCTS (built-in copy, SAMPLE DATA)
//  Made by server/make_data_js.py from server/seed.json. Don't edit by hand.
//  With the shop server running, the website uses the live data from the admin panel instead.
// =====================================================================

const SETTINGS = {
 "shopName": "Return Gift Studio",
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
 "shippingFee": 150,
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
  "note": "Thamboolam bags, potlis, brass",
  "img": "images/products/thamboolam-bag.svg"
 },
 {
  "slug": "pooja",
  "name": "Pooja & Housewarming",
  "note": "Diyas, kumkum boxes, plates",
  "img": "images/products/brass-diya.svg"
 },
 {
  "slug": "baby-shower",
  "name": "Baby Shower & Naming",
  "note": "Sweet boxes, frames",
  "img": "images/products/baby-frame.svg"
 },
 {
  "slug": "birthday",
  "name": "Kids' Birthday",
  "note": "Stationery, bottles, fun gifts",
  "img": "images/products/stationery-kit.svg"
 },
 {
  "slug": "festive",
  "name": "Festive & Corporate",
  "note": "Diwali boxes, eco gifts",
  "img": "images/products/festive-box.svg"
 },
 {
  "slug": "combos",
  "name": "Combos & Hampers",
  "note": "Ready gift sets",
  "img": "images/products/pooja-combo.svg"
 }
];

const PRODUCTS = [
 {
  "id": 1,
  "name": "Jute Thamboolam Bag with Name Print",
  "cat": "wedding",
  "tiers": [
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
  "moq": 50,
  "price": 45,
  "bestPrice": 36,
  "mrp": null,
  "tag": "Bestseller",
  "featured": true,
  "material": "Jute with cotton handles",
  "sizeInfo": "8 x 10 inches",
  "desc": "A sturdy jute bag for thamboolam, with a zari border. We print the couple's names or a short thank-you message on the front.",
  "details": [
   "Holds coconut, fruits and sweets",
   "Print in gold or maroon",
   "Sample photo of the print sent on WhatsApp before printing"
  ],
  "variants": [
   "Red",
   "Green",
   "Mixed colours"
  ],
  "stock": {
   "Red": 500,
   "Green": 500,
   "Mixed colours": 500
  },
  "soldOut": false,
  "custom": true,
  "customLabel": "Names or message printed on the bag",
  "customMax": 40,
  "customMoq": 100,
  "customExtra": 3,
  "makeDays": 2,
  "assorted": false,
  "festival": false,
  "img": "images/products/thamboolam-bag.svg",
  "images": [
   "images/products/thamboolam-bag.svg"
  ]
 },
 {
  "id": 2,
  "name": "Silk Potli Bag",
  "cat": "wedding",
  "tiers": [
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
  "moq": 25,
  "price": 38,
  "bestPrice": 30,
  "mrp": null,
  "tag": "",
  "featured": true,
  "material": "Art silk with drawstring",
  "sizeInfo": "6 x 8 inches",
  "desc": "A small silk potli with a drawstring and bead tassels. Good for sweets, dry fruits or a small gift.",
  "details": [
   "Drawstring closing",
   "Bead tassels",
   "Mixed colours come in a random mix"
  ],
  "variants": [
   "Pink",
   "Gold",
   "Mixed colours"
  ],
  "stock": {
   "Pink": 500,
   "Gold": 500,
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
  "img": "images/products/potli-bag.svg",
  "images": [
   "images/products/potli-bag.svg"
  ]
 },
 {
  "id": 3,
  "name": "Brass Kumkum Box",
  "cat": "pooja",
  "tiers": [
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
  "moq": 25,
  "price": 85,
  "bestPrice": 70,
  "mrp": null,
  "tag": "Traditional",
  "featured": true,
  "material": "Brass",
  "sizeInfo": "2.5 inches wide",
  "desc": "A small brass kumkum box with two sections for kumkum and turmeric. A classic return gift for poojas and housewarmings.",
  "details": [
   "Two sections with lid",
   "Polished finish",
   "Packed in a small pouch"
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
  "img": "images/products/kumkum-box.svg",
  "images": [
   "images/products/kumkum-box.svg"
  ]
 },
 {
  "id": 4,
  "name": "Mini Brass Diya (set of 2)",
  "cat": "pooja",
  "tiers": [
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
  "moq": 25,
  "price": 65,
  "bestPrice": 55,
  "mrp": null,
  "tag": "",
  "featured": true,
  "material": "Brass",
  "sizeInfo": "2 inches each",
  "desc": "A pair of small brass diyas, ready for pooja. Comes in a simple gift box.",
  "details": [
   "2 diyas per set",
   "Gift box included"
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
  "img": "images/products/brass-diya.svg",
  "images": [
   "images/products/brass-diya.svg"
  ]
 },
 {
  "id": 5,
  "name": "German Silver Kumkum Plate",
  "cat": "pooja",
  "tiers": [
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
  "moq": 25,
  "price": 149,
  "bestPrice": 129,
  "mrp": 175,
  "tag": "",
  "featured": false,
  "material": "German silver",
  "sizeInfo": "5 inches round",
  "desc": "A small German silver plate with a carved border. Guests can use it for pooja or as a decor piece.",
  "details": [
   "Does not need polishing often",
   "Packed in a velvet pouch"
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
  "img": "images/products/silver-plate.svg",
  "images": [
   "images/products/silver-plate.svg"
  ]
 },
 {
  "id": 6,
  "name": "Personalised Thank-You Sweet Box",
  "cat": "baby-shower",
  "tiers": [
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
  "moq": 25,
  "price": 55,
  "bestPrice": 45,
  "mrp": null,
  "tag": "Personalised",
  "featured": true,
  "material": "Card box with 4 sweets",
  "sizeInfo": "4 x 4 inches",
  "desc": "A pretty box with four sweets and a printed label with your message, like \"Thank you for blessing baby Anya, 12 Jan\".",
  "details": [
   "Sweets packed fresh 1–2 days before the function",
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
  "img": "images/products/sweet-box.svg",
  "images": [
   "images/products/sweet-box.svg"
  ]
 },
 {
  "id": 7,
  "name": "Baby Footprint Photo Frame",
  "cat": "baby-shower",
  "tiers": [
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
  "moq": 20,
  "price": 120,
  "bestPrice": 99,
  "mrp": null,
  "tag": "",
  "featured": false,
  "material": "MDF with glass front",
  "sizeInfo": "6 x 8 inches",
  "desc": "A small table photo frame with cute footprints around it. We can print the baby's name at the bottom.",
  "details": [
   "Stand at the back",
   "Gift wrapped"
  ],
  "variants": null,
  "stock": {
   "ONE": 500
  },
  "soldOut": false,
  "custom": true,
  "customLabel": "Baby's name on the frame",
  "customMax": 25,
  "customMoq": 0,
  "customExtra": 10,
  "makeDays": 5,
  "assorted": false,
  "festival": false,
  "img": "images/products/baby-frame.svg",
  "images": [
   "images/products/baby-frame.svg"
  ]
 },
 {
  "id": 8,
  "name": "Kids' Stationery Kit",
  "cat": "birthday",
  "tiers": [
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
  "moq": 20,
  "price": 75,
  "bestPrice": 62,
  "mrp": null,
  "tag": "Kids' favourite",
  "featured": true,
  "material": "Zip pouch with stationery",
  "sizeInfo": "8 x 4 inches",
  "desc": "A zip pouch with pencils, an eraser, a sharpener, a scale and crayons. Kids love it.",
  "details": [
   "Pouch, 2 pencils, eraser, sharpener, scale, 6 crayons",
   "Name sticker on the pouch"
  ],
  "variants": null,
  "stock": {
   "ONE": 500
  },
  "soldOut": false,
  "custom": true,
  "customLabel": "Birthday child's name on the pouch",
  "customMax": 25,
  "customMoq": 0,
  "customExtra": 0,
  "makeDays": 0,
  "assorted": false,
  "festival": false,
  "img": "images/products/stationery-kit.svg",
  "images": [
   "images/products/stationery-kit.svg"
  ]
 },
 {
  "id": 9,
  "name": "Cartoon Water Bottle",
  "cat": "birthday",
  "tiers": [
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
  "moq": 25,
  "price": 95,
  "bestPrice": 80,
  "mrp": null,
  "tag": "",
  "featured": false,
  "material": "BPA-free plastic",
  "sizeInfo": "500 ml",
  "desc": "A light 500 ml bottle with a flip lid and a fun print. Safe for children.",
  "details": [
   "Flip lid with strap",
   "BPA-free"
  ],
  "variants": [
   "Blue",
   "Pink"
  ],
  "stock": {
   "Blue": 500,
   "Pink": 500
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
  "img": "images/products/water-bottle.svg",
  "images": [
   "images/products/water-bottle.svg"
  ]
 },
 {
  "id": 10,
  "name": "Diwali Sweet & Seed Paper Box",
  "cat": "festive",
  "tiers": [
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
  "moq": 50,
  "price": 60,
  "bestPrice": 49,
  "mrp": null,
  "tag": "Eco friendly",
  "featured": false,
  "material": "Card box, seed paper card",
  "sizeInfo": "5 x 5 inches",
  "desc": "A festive box with sweets and a seed paper greeting card that guests can plant. Good for Diwali and office gifting.",
  "details": [
   "Seed paper grows into tulsi",
   "Your name printed on the box"
  ],
  "variants": null,
  "stock": {
   "ONE": 500
  },
  "soldOut": false,
  "custom": true,
  "customLabel": "Company or family name on the box",
  "customMax": 40,
  "customMoq": 100,
  "customExtra": 4,
  "makeDays": 4,
  "assorted": false,
  "festival": false,
  "img": "images/products/festive-box.svg",
  "images": [
   "images/products/festive-box.svg"
  ]
 },
 {
  "id": 11,
  "name": "Pooja Combo: Kumkum Box, Diya & Potli",
  "cat": "combos",
  "tiers": [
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
  "moq": 25,
  "price": 149,
  "bestPrice": 129,
  "mrp": 170,
  "tag": "Combo",
  "featured": true,
  "material": "Brass, silk",
  "sizeInfo": "Potli 6 x 8 inches",
  "desc": "A ready pooja set: a brass kumkum box and a brass diya packed together in a silk potli. One gift, no extra packing work for you.",
  "details": [
   "Kumkum box + 1 diya + silk potli",
   "Potli colours come assorted",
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
  "img": "images/products/pooja-combo.svg",
  "images": [
   "images/products/pooja-combo.svg"
  ]
 }
];
