// THE MENU. One entry per item. Prices are in rupees and are samples.
// cat:     the first word of one of the lines in CATS
// img:     the picture's file name in the img folder, without .webp (square, about 640 x 640)
// sizes:   what the customer can choose, each with its price. The first one is shown on the menu.
//          Cakes also have kg, so the eggless charge can be worked out.
// days:    days needed to make it (0 = can be ordered for today)
// egg:     'choice' = with egg or eggless, 'none' = always eggless, 'yes' = contains egg
// message: true = the customer can add a name or wish on the cake
const CATS = [['cakes', 'Cakes'], ['small', 'Cupcakes and pastries'], ['bakes', 'Pies and cookies']];
const PRODUCTS = [
  {id: 'chocolate', cat: 'cakes', img: 'chocolate', name: 'Chocolate drip cake', text: 'Chocolate sponge, chocolate cream and dark chocolate pieces.', days: 1, egg: 'choice', message: true,
    sizes: [{name: 'Half kg', kg: .5, price: 550}, {name: '1 kg', kg: 1, price: 1000}, {name: '2 kg', kg: 2, price: 1900}]},
  {id: 'butterscotch', cat: 'cakes', img: 'butterscotch', name: 'Butterscotch crunch cake', text: 'Vanilla sponge, fresh cream and crunchy butterscotch.', days: 1, egg: 'choice', message: true,
    sizes: [{name: 'Half kg', kg: .5, price: 480}, {name: '1 kg', kg: 1, price: 880}, {name: '2 kg', kg: 2, price: 1700}]},
  {id: 'strawberry', cat: 'cakes', img: 'strawberry', name: 'Strawberry rose cake', text: 'Strawberry sponge and cream with white chocolate shards.', days: 1, egg: 'choice', message: true,
    sizes: [{name: 'Half kg', kg: .5, price: 580}, {name: '1 kg', kg: 1, price: 1080}, {name: '2 kg', kg: 2, price: 2050}]},
  {id: 'starry', cat: 'cakes', img: 'starry', name: 'Starry birthday cake', text: 'Vanilla cake in pink and blue cream, with gold stars.', days: 2, egg: 'choice', message: true,
    sizes: [{name: '1 kg', kg: 1, price: 1250}, {name: '2 kg', kg: 2, price: 2350}]},
  {id: 'macaroncake', cat: 'cakes', img: 'macaroncake', name: 'Lemon macaron cake', text: 'Lemon sponge, soft lemon cream and three macarons on top.', days: 2, egg: 'yes', message: true,
    sizes: [{name: '1 kg', kg: 1, price: 1350}, {name: '2 kg', kg: 2, price: 2500}]},
  {id: 'wedding', cat: 'cakes', img: 'wedding', name: 'Two-tier flower cake', text: 'White cream and sugar flowers, for weddings and receptions.', days: 5, egg: 'choice', message: false,
    sizes: [{name: '3 kg', kg: 3, price: 5400}, {name: '5 kg', kg: 5, price: 8500}]},
  {id: 'cupcakes', cat: 'small', img: 'cupcakes', name: 'Cupcake box', text: 'Vanilla cupcakes with swirls of pink and blue cream.', days: 1, egg: 'choice', message: false,
    sizes: [{name: 'Box of 6', kg: .4, price: 390}, {name: 'Box of 9', kg: .6, price: 560}]},
  {id: 'macarons', cat: 'small', img: 'macarons', name: 'Macarons', text: 'Rose, orange, blueberry and vanilla, in a mixed box.', days: 0, egg: 'yes', message: false,
    sizes: [{name: 'Box of 6', price: 420}, {name: 'Box of 12', price: 800}]},
  {id: 'eclair', cat: 'small', img: 'eclair', name: 'Strawberry eclairs', text: 'Choux pastry with whipped cream and fresh strawberry.', days: 0, egg: 'yes', message: false,
    sizes: [{name: '2 pieces', price: 220}, {name: '5 pieces', price: 520}]},
  {id: 'donut', cat: 'small', img: 'donut', name: 'Chocolate doughnut', text: 'Soft ring doughnut dipped in chocolate, with sprinkles.', days: 0, egg: 'none', message: false,
    sizes: [{name: '1 piece', price: 70}, {name: 'Box of 6', price: 390}]},
  {id: 'tart', cat: 'bakes', img: 'tart', name: 'Lemon meringue tart', text: 'Butter crust, sharp lemon filling and toasted meringue.', days: 1, egg: 'yes', message: false,
    sizes: [{name: '1 slice', price: 160}, {name: 'Whole, 8 slices', price: 1150}]},
  {id: 'pie', cat: 'bakes', img: 'pie', name: 'Lattice apple pie', text: 'Apple and cinnamon under a woven butter crust.', days: 1, egg: 'none', message: false,
    sizes: [{name: 'Whole, 8 slices', price: 950}]},
  {id: 'applecake', cat: 'bakes', img: 'applecake', name: 'Apple crumble slice', text: 'Stewed apple with a crisp crumble top.', days: 0, egg: 'none', message: false,
    sizes: [{name: '1 slice', price: 140}, {name: '4 slices', price: 520}]},
  {id: 'gingerbread', cat: 'bakes', img: 'gingerbread', name: 'Gingerbread cookies', text: 'Spiced ginger cookies with hand-piped icing.', days: 0, egg: 'yes', message: false,
    sizes: [{name: 'Box of 6', price: 240}, {name: 'Box of 12', price: 450}]}
];
// Where the sample pictures came from. Replace the pictures and this list with the bakery's own photos.
const CREDITS = [
  'Cakes, cupcake box and macarons: computer-generated sample pictures from the Cakely theme by Automattic, GPL v2 or later.',
  'Eclairs, doughnut, tart, pie, apple slice and gingerbread: Unsplash photos, from the Jetsnack sample app by Google.',
  'Bakery counter: public domain photo from rawpixel, in the Molten theme.'
];
