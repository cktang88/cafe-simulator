import type { Base, Campaign, Category, Extra, Furniture, Ingredient, Temp, Theme } from './types'

export const MAX_PRODUCTS = 72
export const MAX_SPECIALS = 3
export const MAX_STAFF = 3
export const BATCH_SIZE = 6
export const DAWN_MINUTES = 120
export const TRAIN_COST = 95
export const RENT = 52
export const MIN_HOUR = 5
export const MAX_HOUR = 23
export const MAX_LOAN = 2000
export const INTEREST = 0.0015 // daily
export const MINUTES_PER_SECOND = 1.5
export const LAYOUT_COLUMNS = 4
export const LAYOUT_ROWS = 3

// Perishable lots are used in expiry order. We model a small neighborhood
// supplier with loose case packs, so a solo operator needn't buy a pallet.
function ingredient(id: string, name: string, unit: string, pack: number, cost: number, shelfLife = 0): Ingredient {
  return {id, name, unit, pack, cost, shelfLife}
}
export const ingredients: Ingredient[] = [
  ingredient('beans', 'Espresso beans', 'g', 1000, 22, 21),
  ingredient('decaf', 'Decaf beans', 'g', 250, 6.75, 21),
  ingredient('milk', 'Whole milk', 'ml', 2000, 3.8, 5),
  ingredient('oat', 'Oat milk', 'ml', 1000, 3.4, 7),
  ingredient('cold', 'Cold brew concentrate', 'ml', 1000, 8.4, 5),
  ingredient('matcha', 'Matcha powder', 'g', 100, 24, 30),
  ingredient('tea', 'Loose-leaf tea', 'g', 150, 8.7, 90),
  ingredient('chai', 'Masala chai concentrate', 'ml', 1000, 7.2, 7),
  ingredient('tonic', 'Tonic water', 'ml', 1000, 3.2, 7),
  ingredient('cocoa', 'Cocoa', 'g', 300, 6),
  ingredient('syrup', 'House syrups', 'ml', 750, 9.75),
  ingredient('berries', 'Berries', 'g', 500, 4.5, 4),
  ingredient('lemon', 'Citrus juice', 'ml', 500, 3.5, 5),
  ingredient('cream', 'Heavy cream', 'ml', 500, 3.75, 5),
  ingredient('flour', 'Pastry flour', 'g', 1000, 1.8),
  ingredient('butter', 'Butter', 'g', 500, 5.5, 21),
  ingredient('sugar', 'Cane sugar', 'g', 1000, 1.65),
  ingredient('egg', 'Eggs', 'pc', 12, 3.85, 21),
  ingredient('chips', 'Chocolate chips', 'g', 500, 6.75),
  ingredient('nuts', 'Roasted nuts', 'g', 300, 5.4),
  ingredient('cups', 'Cups & lids', 'pc', 50, 8.5),
  // A dry high-protein wheat blend includes starter and salt. Water is
  // supplied by the shop, as it is for the coffee and tea recipes.
  ingredient('breadMix', 'Bread flour & starter', 'g', 2000, 6.4),
  ingredient('sesame', 'Sesame blend', 'g', 250, 3.5),
]
export const initialPacks: Record<string, number> = {
  beans: 1, decaf: 1, milk: 3, oat: 2, cold: 1, matcha: 1, tea: 1, chai: 1, tonic: 1,
  cocoa: 1, syrup: 1, berries: 1, lemon: 1, cream: 1, flour: 2, butter: 2,
  sugar: 1, egg: 1, chips: 1, nuts: 1, cups: 2, breadMix: 1, sesame: 1,
}

const both: Temp[] = ['hot', 'iced']
const hot: Temp[] = ['hot']
const iced: Temp[] = ['iced']
function drink(id: string, name: string, category: Category, price: number, minutes: number,
    ingredients: Base['ingredients'], temps = both): Base {
  return {id, name, category, price, minutes, ingredients, temps, cost: 0}
}
function pastry(id: string, name: string, price: number, minutes: number, ingredients: Base['ingredients']): Base {
  return {id, name, category: 'bakery', price, minutes, ingredients, temps: [null], cost: 0}
}
function goods(id: string, name: string, price: number, cost: number): Base {
  return {id, name, category: 'merch', price, cost, minutes: 1, ingredients: {}, temps: [null]}
}
export const bases: Base[] = [
  drink('espresso', 'Espresso', 'coffee', 3, 1.05, {beans:18}, hot),
  drink('americano', 'Americano', 'coffee', 3.75, 1.35, {beans:18}),
  drink('latte', 'Latte', 'coffee', 4.75, 2, {beans:18, milk:210}),
  drink('cappuccino', 'Cappuccino', 'coffee', 4.5, 2, {beans:18, milk:125}, hot),
  drink('flat-white', 'Flat white', 'coffee', 4.5, 1.9, {beans:18, milk:140}),
  drink('mocha', 'Mocha', 'coffee', 5.25, 2.35, {beans:18, milk:180, cocoa:12, sugar:8}),
  drink('cortado', 'Cortado', 'coffee', 4, 1.8, {beans:18, milk:55}, hot),
  drink('filter', 'Filter coffee', 'coffee', 3.25, 2.8, {beans:16}),
  drink('cold-brew', 'Cold brew', 'coffee', 4.75, 1.2, {cold:120}, iced),
  drink('frappe', 'Frappé', 'coffee', 5.75, 2.3, {beans:18, milk:140, syrup:18}, iced),
  drink('matcha', 'Matcha latte', 'matcha', 5.5, 2.2, {matcha:3, milk:190}),
  drink('matcha-tonic', 'Matcha tonic', 'matcha', 5.75, 1.8, {matcha:3, tonic:155, lemon:10}, iced),
  drink('chai', 'Chai latte', 'tea', 4.75, 1.8, {chai:85, milk:155}),
  drink('black-tea', 'Breakfast tea', 'tea', 3.5, 3.4, {tea:4}),
  drink('green-tea', 'Green tea', 'tea', 3.5, 2.6, {tea:4}),
  drink('herbal-tea', 'Herbal infusion', 'tea', 3.75, 3.6, {tea:5}),
  drink('cocoa', 'Drinking chocolate', 'other', 4.5, 2.1, {cocoa:18, milk:215, sugar:10}),
  drink('lemonade', 'Lemonade', 'other', 4, 1.25, {lemon:45, sugar:18}, iced),
  drink('smoothie', 'Berry smoothie', 'other', 6.5, 1.8, {berries:95, milk:120, lemon:10}, iced),
  pastry('croissant', 'Croissant', 4.25, 24, {flour:45, butter:25, sugar:6, milk:14, egg:1/6}),
  pastry('cookie', 'Cookie', 3.25, 14, {flour:35, butter:22, sugar:22, egg:1/6}),
  pastry('muffin', 'Muffin', 4, 22, {flour:42, butter:16, sugar:21, milk:24, egg:1/3}),
  pastry('cake', 'Cake slice', 5.75, 38, {flour:50, butter:26, sugar:34, egg:1/2, milk:20}),
  pastry('bun', 'Morning bun', 4.5, 26, {flour:55, butter:25, sugar:18, egg:1/6, milk:18}),
  pastry('scone', 'Scone', 3.75, 21, {flour:54, butter:16, sugar:11, cream:22}),
  pastry('brownie', 'Brownie', 3.75, 30, {flour:25, butter:22, sugar:29, egg:1/3, cocoa:10}),
  pastry('tart', 'Custard tart', 5.25, 32, {flour:28, butter:16, sugar:15, egg:1/2, cream:28}),
  // Six kettle-boiled rings or six individual country loaves per sheet.
  pastry('bagel', 'Bagel', 3.25, 22, {breadMix:78, sugar:4}),
  pastry('bread', 'Country loaf', 5, 34, {breadMix:132}),
  goods('cup', 'Travel cup', 16, 6.5),
  goods('mug', 'Ceramic mug', 18, 7),
  goods('bottle', 'Water bottle', 24, 10),
  goods('shirt', 'T-shirt', 26, 11.5),
  goods('hat', 'Cap', 20, 8),
  goods('tote', 'Canvas tote', 16, 6),
]

function extra(id: string, name: string, price: number, ingredients: Extra['ingredients']): Extra {
  return {id, name, ingredients, price}
}
export const flavors: Extra[] = [
  extra('', 'Plain', 0, {}),
  extra('vanilla', 'Vanilla', .5, {syrup:15}),
  extra('caramel', 'Caramel', .5, {syrup:16}),
  extra('hazelnut', 'Hazelnut', .5, {syrup:15}),
  extra('rose', 'Rose', .5, {syrup:12}),
  extra('cinnamon', 'Cinnamon', .5, {syrup:10}),
  extra('chocolate', 'Chocolate', .5, {cocoa:8, sugar:5}),
  extra('berry', 'Berry', .75, {berries:28, sugar:4}),
  extra('matcha', 'Matcha', 1, {matcha:2}),
  extra('citrus', 'Citrus', .5, {lemon:20, sugar:6}),
]
export const toppings: Extra[] = [
  extra('', 'None', 0, {}),
  extra('cream', 'Whipped cream', .5, {cream:20}),
  extra('foam', 'Sweet foam', .75, {cream:25, syrup:6}),
  extra('chips', 'Choc chips', .5, {chips:15}),
  extra('drizzle', 'Caramel drizzle', .5, {syrup:12}),
  extra('nuts', 'Praline crunch', .75, {nuts:15, sugar:5}),
  extra('berries', 'Fresh berries', .75, {berries:20}),
  extra('glaze', 'Sugar glaze', .5, {sugar:17}),
]

export const bakeryToppings = [...toppings, extra('sesame', 'Sesame', .5, {sesame:5})]

export const themes: Theme[] = [
  {id:'oak', name:'Oak & linen', cost:0, installation:'Standard fit', comfort:0,
    description:'Open ventilation and the original walls. Included in the lease.'},
  {id:'fern', name:'Fern house', cost:320, installation:'Acoustic lining', comfort:6,
    description:'A concealed layer of felt absorbs the clatter of crockery and softens conversations.'},
  {id:'walnut', name:'Midnight walnut', cost:485, installation:'Lining & cooling', comfort:9,
    description:'The full acoustic lining plus a quiet heat pump for warm afternoons at the windows.'},
]
export const decorCatalog: Furniture[] = [
  {id:'bistro', name:'Bistro table', cost:90, seats:2, comfort:4},
  {id:'stool', name:'Counter stool', cost:48, seats:1, comfort:2},
  {id:'bench', name:'Window bench', cost:160, seats:3, comfort:5},
  {id:'communal', name:'Shared table', cost:225, seats:4, comfort:4},
  {id:'sofa', name:'Velvet sofa', cost:275, seats:2, comfort:9},
  {id:'plant', name:'Potted palm', cost:55, seats:0, comfort:7},
  {id:'lamp', name:'Floor lamp', cost:72, seats:0, comfort:7},
  {id:'shelf', name:'Bookcase', cost:135, seats:0, comfort:9},
]
export const campaigns: Campaign[] = [
  {id:'flyers', name:'Block flyers', cost:16, days:2, reach:.12,
    description:'A neighborhood print drop to bring in passersby.'},
  {id:'social', name:'Local social ads', cost:38, days:3, reach:.19,
    description:'Target nearby customers with the specials board.'},
  {id:'loyalty', name:'Loyalty cards', cost:65, days:5, reach:.1,
    description:'Invite past guests back. Frequent customers are more likely to visit.'},
  {id:'office', name:'Office tasting', cost:55, days:2, reach:.28,
    description:'Sample boxes for local teams. Larger group orders.'},
]
