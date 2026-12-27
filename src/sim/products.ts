import { dawnWindow, restMinutes } from './dawnBake'
import { inbound, printGoods, printLocked } from './deliveries'
import { previousPrint, sameBlank, validEdition } from './merchPrint'
import { validPour } from './pours'
import { bakeryToppings, bases, BATCH_SIZE, DAWN_MINUTES, flavors, MAX_PRODUCTS, MAX_SPECIALS, toppings } from './catalog'
import { canSpend, cents, formatTime, log, money } from './common'
import { ovenCapacity, timeFactor, useEquipment } from './equipment'
import { consume, freeQty, ingredientCost, merge, shortage, startDelayedBakes } from './inventory'
import { withinReach } from './market'
import type { Batch, Game, Product, ProductDesign, Result } from './types'

export function designProduct(design: ProductDesign): Product {
  const base = bases.find(b => b.id === design.base)!
  const flavor = flavors.find(f => f.id === design.flavor)!
  const topping = (base.category === 'bakery' ? bakeryToppings : toppings).find(t => t.id === design.topping)!
  const ingredients = {...base.ingredients}
  const iced = design.temp === 'iced' && base.temps.length > 1
  if (iced && ingredients.milk) ingredients.milk = Math.round(ingredients.milk * .8)
  const oat = !!(design.temp && ingredients.milk && design.milk === 'oat')
  const decaf = !!(design.temp && ingredients.beans && design.decaf)
  if (oat) {
    ingredients.oat = ingredients.milk
    delete ingredients.milk
  }
  if (decaf) {
    ingredients.decaf = ingredients.beans
    delete ingredients.beans
  }
  merge(ingredients, flavor.ingredients)
  merge(ingredients, topping.ingredients)
  const suggested = cents(base.price + flavor.price + topping.price + (iced ? .25 : 0) + (oat ? .75 : 0) + (decaf ? .25 : 0))
  // Explicitly select recipe fields: creating a variation must not copy stock or sales.
  return {
    name:design.name, price:cents(design.price), base:base.id, flavor:flavor.id, topping:topping.id,
    ...(design.edition && validEdition(base.category,design.edition) ? {edition:{...design.edition}} : {}),
    ...(design.pour && validPour(design) ? {pour:design.pour} : {}),
    milk:oat ? 'oat' : 'whole', decaf, temp:design.temp, color:design.color, id:'', category:base.category, enabled:true, special:false,
    ingredients, cost:base.cost || ingredientCost(ingredients), suggested, stock:0, bakedDay:0, sold:0, refill:0,
  }
}

export function makeProducts(): Product[] {
  const listed = ['espresso-hot','americano-hot','latte-hot','latte-iced','cappuccino-hot',
    'cold-brew-iced','matcha-hot','matcha-iced','chai-hot','lemonade-iced','croissant','cookie','mug']
  return bases.flatMap(base => base.temps.map(temp => {
    const id = base.id + (temp ? '-' + temp : '')
    const iced = temp === 'iced' && base.temps.length > 1
    const cookie = id === 'cookie', bagel = id === 'bagel'
    const product = designProduct({
      name:cookie ? 'Chocolate chip cookie' : bagel ? 'Sesame bagel' : (iced ? 'Iced ' + base.name.toLowerCase() : base.name),
      price:base.price, base:base.id, temp, color:'#efe4ce', flavor:'', topping:cookie ? 'chips' : bagel ? 'sesame' : '',
    })
    product.id = id
    product.enabled = listed.includes(id)
    product.special = id === 'matcha-iced'
    product.price = product.suggested
    if (product.enabled && base.category === 'bakery') {
      product.stock = BATCH_SIZE
      product.bakedDay = 1
    }
    if (id === 'mug') product.stock = 4
    return product
  }))
}

function validate(g: Game, name: string, price: number, color: string, exceptId?: string): Result {
  if (!name || name.length > 32) return 'Use a name with 1 to 32 characters.'
  if (g.products.some(p => p.id !== exceptId && p.name.toLowerCase() === name.toLowerCase()))
    return 'That name is already in use.'
  if (!Number.isFinite(price) || price < .5 || price > 99.99) return 'Choose a price from $0.50 to $99.99.'
  if (!/^#[0-9a-f]{6}$/i.test(color)) return 'Choose a valid color.'
  return canSpend(g)
}

export function addProduct(g: Game, design: ProductDesign): Result {
  if (g.products.length >= MAX_PRODUCTS) return `Your recipe book holds ${MAX_PRODUCTS} items.`
  const name = design.name.trim()
  const error = validate(g, name, design.price, design.color)
  if (error) return error
  const base = bases.find(b => b.id === design.base)
  if (!base || !base.temps.includes(design.temp)) return 'Choose a valid base and temperature.'
  if (!flavors.some(f => f.id === design.flavor) || !(base.category === 'bakery' ? bakeryToppings : toppings).some(t => t.id === design.topping)
    || (base.category === 'merch' && (design.flavor || design.topping))) return 'Choose valid extras.'
  if (!validEdition(base.category,design.edition)) return 'Choose a print for a merchandise item.'
  if (!validPour(design)) return 'Choose a milk pattern for a hot milk drink.'
  const product = designProduct({...design, name})
  product.id = 'custom-' + ++g.sequence
  g.products.push(product)
  return null
}

type Patch = Partial<Pick<Product,'name'|'price'|'enabled'|'special'|'color'|'pour'|'edition'>>
export function editProduct(g: Game, id: string, patch: Patch): Result {
  const product = g.products.find(p => p.id === id)
  if (!product) return 'Choose an item.'
  const name = (patch.name ?? product.name).trim()
  const price = patch.price ?? product.price
  const color = patch.color ?? product.color
  const error = validate(g, name, price, color, id)
  if (error) return error
  const enabled = patch.enabled ?? (patch.special || product.enabled)
  const special = enabled && (patch.special ?? product.special)
  if (special && !product.special && g.products.filter(p => p.special).length >= MAX_SPECIALS)
    return `You can feature up to ${MAX_SPECIALS} specials.`
  if (!validEdition(product.category,patch.edition)) return 'Choose a print for a merchandise item.'
  if (printLocked(g,product)) {
    const print = Object.hasOwn(patch,'edition') ? patch.edition : product.edition
    const changed = (['style','ink','size','lettering','motif'] as const)
      .some(key => print?.[key] !== product.edition?.[key])
    if (changed || color.toLowerCase() !== product.color.toLowerCase())
      return 'This run is already printed. Make a variation for new colors or artwork.'
  }
  if (patch.pour !== undefined) {
    if (!validPour({...product, pour:patch.pour})) return 'Choose a milk pattern for a hot milk drink.'
    product.pour = patch.pour
  }
  if (Object.hasOwn(patch,'edition')) {
    if(patch.edition)product.edition={...patch.edition}
    else delete product.edition
  }
  Object.assign(product, {name, price:cents(price), color, enabled, special})
  if (!enabled) delete product.spotlight
  // Manually taking the item off the menu or removing its star supersedes
  // any pending restoration. A rename or price correction does not.
  if (!special) {
    delete product.daySpecial
    delete product.rotation
  }
  return null
}

export function restoreSpecial(product: Product, closedDay?:number) {
  if(product.rotation){
    if(closedDay!==undefined&&product.rotation.through>closedDay)return
    product.enabled=product.rotation.listed
    delete product.rotation
  }else if(product.daySpecial){
    product.enabled=product.daySpecial==='listed'
    delete product.daySpecial
  }else return
  product.special=false
}

export function removeProduct(g: Game, id: string): Result {
  if(g.preorder?.productId===id)return 'Cancel the team pickup before removing its recipe.'
  const product = g.products.find(p => p.id === id)
  if (!product) return 'Choose an item.'
  const phaseError = canSpend(g)
  if (phaseError) return phaseError
  if (product.stock || inbound(g,id,'merch') || g.batches.some(b => b.productId === id))
    return 'Sell remaining stock before removing this design.'
  if (g.orders.some(o => o.items.some(i => i.productId === id))) return 'Finish existing orders first.'
  g.products = g.products.filter(p => p.id !== id)
  if(product.category==='merch'){
    for(const p of g.products){
      if(p.printed&&sameBlank(product,p)&&!printLocked(g,p))delete p.printed
    }
  }
  return null
}

export function portions(g: Game, product: Product): number {
  if (product.category === 'merch') return available(g, product)
  return Math.max(0, Math.floor(Math.min(...Object.entries(product.ingredients)
    .map(([id, qty]) => freeQty(g,id) / qty + 1e-7))))
}

export function available(g: Game, product: Product): number {
  if (product.temp) return portions(g, product)
  return g.orders.reduce((qty, o) => o.status === 'waiting'
    ? qty - (o.items.find(i => i.productId === product.id)?.qty ?? 0) : qty, product.stock)
}

// A shared schedule check keeps tray availability and the quoted completion
// time identical between the order sheet and the oven itself.
export function bakingWindow(g: Game, product: Product, batches: number) {
  const capacity = ovenCapacity(g)
  const used = g.batches.reduce((total,b) => total + b.qty / BATCH_SIZE, 0)
  const minutes = cents(bases.find(b => b.id === product.base)!.minutes * timeFactor(g,'oven'))
  const morning = g.phase === 'planning' ? dawnWindow(g,product,batches,minutes) : undefined
  const limit = morning?.limit ?? Math.max(0, Math.min(4, capacity - used))
  const dawn = morning?.slot
  const readyAt = dawn ? cents(g.time - DAWN_MINUTES + dawn.load.until) : g.time + minutes
  let error: Result = null
  if (!Number.isInteger(batches) || batches < 1 || batches > 4) error = 'Bake 1 to 4 batches at a time.'
  else if (g.phase !== 'planning' && g.phase !== 'open') error = 'Wait until tomorrow to bake.'
  else if (!g.equipment.oven.condition) error = 'Service the oven before baking again.'
  else if (morning?.error) error = morning.error
  else if (batches > limit) error = `The oven holds ${capacity} batches. Wait for a tray to finish.`
  else if (g.phase === 'open' && readyAt >= g.closeHour*60) error = 'The oven would finish after closing.'
  return {limit, readyAt, dawn, error}
}

export function bake(g: Game, productId: string, batches = 1): Result {
  const product = g.products.find(p => p.id === productId && p.category === 'bakery')
  if (!product) return 'Choose a pastry.'
  const {readyAt, dawn, error: timing} = bakingWindow(g, product, batches)
  if (timing) return timing
  const qty = batches * BATCH_SIZE
  const ingredients = merge({}, product.ingredients, qty)
  const error = shortage(g, ingredients)
  if (error) return error
  consume(g, ingredients)
  useEquipment(g,'oven',batches)
  if (dawn) g.dawnBake = {bench:dawn.bench,loads:[...g.dawnBake?.loads??[],dawn.load]}
  if (dawn && readyAt <= g.time) {
    product.stock += qty
    product.bakedDay = g.day
    log(g, `Baked ${qty} × ${product.name} before opening.`)
  } else {
    const startedAt = dawn ? cents(g.time - DAWN_MINUTES + dawn.load.from) : g.time
    g.batches.push({productId, qty, startedAt, readyAt})
    if (dawn) log(g, `${qty} × ${product.name} baking until ${formatTime(readyAt)}.`)
  }
  return null
}

/** A hand-loaded oven shuts off at the bell. Give the player ten real
 * seconds at normal speed to pull the tray before it moves to the rack. */
export function unloadAt(g: Game, batch: Batch): number {
  return batch.loadedAt === undefined ? batch.readyAt : Math.min(batch.readyAt + 15, g.closeHour * 60)
}

export function finishBatches(g: Game, pulled?: Batch): void {
  startDelayedBakes(g)
  g.batches = g.batches.filter(batch => {
    if (batch.readyAt > g.time || (batch !== pulled && unloadAt(g,batch) > g.time)) return true
    const product = g.products.find(p => p.id === batch.productId)!
    product.stock += batch.qty
    product.bakedDay = g.day
    log(g, `${batch.qty} × ${product.name} fresh from the oven.`)
    return false
  })
}

export function expireBakery(g: Game): void {
  let pieces = 0, waste = 0
  for (const product of g.products) {
    if (product.category !== 'bakery') continue
    const count = product.stock + g.batches.filter(b => b.productId === product.id && b.supplierAt === undefined).reduce((sum,b) => sum + b.qty, 0)
    pieces += count
    waste += count * product.cost
    product.stock = 0
  }
  g.batches = []
  if (pieces) {
    log(g, `${pieces} unsold pastries removed at close (${money(waste)} at cost).`, 'loss')
    g.today.waste = cents(g.today.waste + waste)
  }
}

export function orderMerch(g: Game, productId: string, qty: number): Result {
  const product = g.products.find(p => p.id === productId && p.category === 'merch')
  if (!product) return 'Choose a merchandise design.'
  return printGoods(g,product,qty)
}

export function setRefill(g: Game, productId: string, qty: number): Result {
  const product = g.products.find(p => p.id === productId && !p.temp)
  if (!product) return 'Choose a baked good or merchandise item.'
  const phaseError = canSpend(g)
  if (phaseError) return phaseError
  const max = product.category === 'merch' ? 100 : 4
  if (!Number.isInteger(qty) || qty < 0 || qty > max) return `Choose a refill amount from 0 to ${max}.`
  product.refill = qty
  if(!qty&&product.printed&&!printLocked(g,product))delete product.printed
  return null
}

// Closing suggestions are opt-in. Repeat mostly full trays, and replenish
// only small runs of merchandise that actually sold out. Leave existing
// standing targets (including off-menu ones) alone.
export function repeatCandidates(g: Game) {
  if (g.phase !== 'report') return []
  return g.products.flatMap(p => {
    const sold = g.today.byProduct[p.id] ?? 0
    if (!sold || p.temp || p.refill || !p.enabled || p.stock || inbound(g,p.id,'merch') || p.price <= p.cost || !withinReach(p)) return []
    const baked = p.category === 'bakery'
    // A standing refill moved to the current edition already covers
    // this line. Don't offer to reopen the earlier run at closing.
    if (!baked && previousPrint(p,g.brand) && g.products.some(q=>
      q!==p && q.enabled && q.refill && sameBlank(q,p) && !previousPrint(q,g.brand))) return []
    if (baked && sold < BATCH_SIZE * 2/3) return []
    const target = baked ? Math.max(1, Math.min(4, Math.floor(sold/BATCH_SIZE))) : Math.min(4, sold)
    const quantity = baked ? target * BATCH_SIZE : target
    if (quantity * p.cost >= sold * p.price) return []
    return [{id:p.id, label:p.name, target, quantity, sold, quote:baked ? 0 : cents(quantity*p.cost)}]
  }).sort((a,b)=>b.sold-a.sold).slice(0,3)
}

export function prepareMorning(g: Game, holds?: ReadonlySet<string>): void {
  // Shape slow dough first. Cakes and cookies can use the bench and the
  // oven while those trays rise. Keep equal-priority jobs in menu order.
  const tasks = g.products.filter(p=>p.enabled && p.refill && !holds?.has(p.id))
  const bakes = tasks.filter(p=>p.category==='bakery').sort((a,b)=>restMinutes(b)-restMinutes(a))
  for (const p of bakes) {
    const {limit} = bakingWindow(g,p,p.refill)
    const count = Math.min(p.refill,limit) || p.refill
    const error = bake(g,p.id,count)
    if (error) log(g, `Refill skipped for ${p.name}. ${error}`, 'loss')
    else if (count < p.refill) {
      log(g, `${p.name} · Only ${count} of ${p.refill} trays fit before opening.`, 'loss')
    }
  }
  for (const p of tasks) {
    if (p.category !== 'merch') continue
    const order = p.refill - p.stock
    if (order <= 0) continue
    const error = orderMerch(g,p.id,order)
    if (error) log(g, `Refill skipped for ${p.name}. ${error}`, 'loss')
    else log(g, `Refilled ${order} × ${p.name} for ${money(order * p.cost)}.`)
  }
}
