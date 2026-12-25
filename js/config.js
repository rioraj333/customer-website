// SHOP DETAILS. Everything the shop owner may want to change is in this file and in products.js.
// Change a value, save, upload the file, and refresh the page.
const SHOP = {
  name: 'Butterbell Bakery',
  // WhatsApp number that gets the orders: country code first, digits only, e.g. '919876543210'.
  // While it is empty the website is a demo: it shows the message instead of opening WhatsApp.
  whatsapp: '',
  phone: '044 5555 0142',
  address: '12 Lake View Road, Anna Nagar, Chennai',
  hours: 'Every day, 9 am to 9 pm',

  // Delivery areas and the charge for each, in rupees
  areas: [
    {name: 'Anna Nagar', fee: 30},
    {name: 'Kilpauk', fee: 50},
    {name: 'Mogappair', fee: 50},
    {name: 'Nungambakkam', fee: 70},
    {name: 'T. Nagar', fee: 80}
  ],
  freeAbove: 1500,        // delivery is free from this order value (0 = never free)

  // Delivery and pickup times. from and to are hours on a 24-hour clock.
  slots: [
    {from: 10, to: 12}, {from: 12, to: 15}, {from: 15, to: 18}, {from: 18, to: 21}
  ],
  hoursNotice: 2,         // same-day orders need this many hours before the time starts
  daysAhead: 30,          // how far ahead people can order
  egglessPerKg: 60        // extra for an eggless cake, per kg
};
