import { buyStock, deliveryTime, eta, packsShort } from './deliveries'
import { useEquipment } from './equipment'
import { BATCH_SIZE, ingredients, initialPacks } from './catalog'
import { canSpend, cents, log, money } from './common'
import type { Game, Result } from './types'

export { buyStock }

export type Amounts = Record<string, number>
const sku = new Map(ingredients.map(i => [i.id, i]))
const roundQty = (value: number) => Math.round(value * 1e6) / 1e6

export function makeInventory(): Game['inventory'] {
  const inventory: Game['inventory'] = {}
  for (const item of ingredients) {
    const qty = item.pack * initialPacks[item.id]
    inventory[item.id] = {qty, lots:[{qty, expires:item.shelfLife ? 1+item.shelfLife : 0}], par:qty}
  }
  return inventory
}

export function merge(into: Amounts, ingredients: Amounts, count = 1): Amounts {
  for (const [id, qty] of Object.entries(ingredients)) {
    into[id] = (into[id] || 0) + qty * count
  }
  return into
}

export function ingredientCost(amounts: Amounts): number {
  let cost = 0
  for (const [id, qty] of Object.entries(amounts)) {
    const item = sku.get(id)!
    cost += qty / item.pack * item.cost
  }
  return cents(cost)
}

// A waiting guest has first claim on stock now. A reserved bake has
// first claim at its start time. The smallest projected balance after
// that point is safe to offer, even if two trays share one delivery.
export function freeQty(g: Game, id: string, at = g.time): number {
  const physical = g.orders.reduce((available, o) => o.status === 'waiting'
    ? available - (o.ingredients[id] ?? 0) : available, g.inventory[id].qty)
  if (!g.batches.some(b=>b.supplierAt!==undefined) && at === g.time) return roundQty(physical)
  const balance = (time:number) => {
    let n = physical
    for (const d of g.deliveries ?? []) {
      if (d.kind !== 'print' && d.id === id && d.due !== null && d.due <= time) n += d.count * sku.get(id)!.pack
    }
    for (const b of g.batches) {
      if (b.supplierAt === undefined || b.supplierAt > time) continue
      const p = g.products.find(p=>p.id===b.productId)!
      n -= (p.ingredients[id] ?? 0) * b.qty
    }
    return n
  }
  let free = balance(at)
  for (const b of g.batches) {
    if (b.supplierAt !== undefined && b.supplierAt > at) free = Math.min(free,balance(b.supplierAt))
  }
  return roundQty(free)
}

export function startDelayedBakes(g:Game) {
  for (const b of g.batches) {
    if (b.supplierAt === undefined || b.supplierAt > g.time) continue
    const p = g.products.find(p=>p.id===b.productId)!
    b.startedAt = b.supplierAt
    delete b.supplierAt
    consume(g,merge({},p.ingredients,b.qty))
    useEquipment(g,'oven',b.qty / BATCH_SIZE)
    log(g,p.name + ' went into the oven with the delivery.')
  }
}

export function shortage(g: Game, amounts: Amounts, reserved = true): Result {
  for (const [id, amount] of Object.entries(amounts)) {
    if ((reserved ? freeQty(g,id) : g.inventory[id].qty) < roundQty(amount)) {
      return `Restock ${sku.get(id)!.name.toLowerCase()} first.`
    }
  }
  return null
}

// Callers check all materials before deducting anything. New lots always have
// equal or later expiry because each ingredient has a fixed shelf life.
export function consume(g: Game, amounts: Amounts): void {
  for (const [id, amount] of Object.entries(amounts)) {
    const stock = g.inventory[id]
    let needed = roundQty(amount)
    while (needed > 0) {
      const first = stock.lots[0]
      const taken = Math.min(needed, first.qty)
      first.qty = roundQty(first.qty - taken)
      needed = roundQty(needed - taken)
      if (first.qty <= 0) stock.lots.shift()
    }
    stock.qty = roundQty(stock.qty - amount)
    const used=g.today.stockFlow?.used
    if(used&&amount>0)used[id]=roundQty((used[id]??0)+amount)
  }
}

export function setPar(g: Game, ingredientId: string, qty: number): Result {
  const item = sku.get(ingredientId)
  if (!item) return 'Choose an ingredient.'
  if (!Number.isInteger(qty) || qty < 0 || qty > item.pack * 10)
    return `Choose a target from 0 to ${item.pack * 10} ${item.unit}.`
  const phaseError = canSpend(g)
  if (phaseError) return phaseError
  const s=g.inventory[ingredientId]
  if(s.par!==qty){
    s.par=qty
    s.parDay=g.day
  }
  return null
}

export function setAutoRestock(g: Game, enabled: boolean): Result {
  const phaseError = canSpend(g)
  if (phaseError) return phaseError
  g.autoRestock = enabled
  return null
}

export function restockQuote(g: Game): number {
  return cents(ingredients.reduce((cost, i) => cost + packsShort(g,i)*i.cost, 0))
}
export function restock(g: Game): Result {
  const cost = restockQuote(g)
  const error = canSpend(g, cost)
  if (error) return error
  if (g.event) return 'Resolve the current event first.'
  // Every par fits a shelf. The entire basket is funded before dispatch.
  for (const i of ingredients) {
    const packs = packsShort(g,i)
    if (packs) buyStock(g, i.id, packs)
  }
  if (cost) log(g, g.phase === 'planning' ? `Restocked to par for ${money(cost)}.`
    : `Ordered to par · ${deliveryTime(eta(g))} · ${money(cost)}.`)
  return null
}

export function expireInventory(g: Game): void {
  // End-of-day disposal is charged to the day food was available to sell.
  const wasted: Amounts = {}
  for (const [id, s] of Object.entries(g.inventory)) {
    while (s.lots[0]?.expires && s.lots[0].expires <= g.day + 1) {
      const expired = s.lots.shift()!.qty
      s.qty = roundQty(s.qty - expired)
      wasted[id] = (wasted[id] || 0) + expired
    }
  }
  if(g.today.stockFlow&&Object.keys(wasted).length)g.today.stockFlow.expired=wasted
  const cost = ingredientCost(wasted)
  if (cost) log(g, `Discarded ${money(cost)} of expired stock.`, 'loss')
  g.today.waste = cents(g.today.waste + cost)
}
