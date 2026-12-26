import { ingredients, initialPacks } from './catalog'
import { canSpend, cents, log, money, spend } from './common'
import type { Game, Ingredient, Result, Stock } from './types'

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

// Tickets reserve ingredients without decrementing the actual bin until work
// starts. Baking, order substitution, and new tickets all see only the remainder.
export function freeQty(g: Game, id: string): number {
  return roundQty(g.orders.reduce((available, o) => o.status === 'waiting'
    ? available - (o.ingredients[id] ?? 0) : available, g.inventory[id].qty))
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
  }
}

function addPacks(g: Game, item: Ingredient, packs: number): void {
  const stock = g.inventory[item.id]
  const qty = packs * item.pack
  const expires = item.shelfLife ? g.day + item.shelfLife : 0
  const last = stock.lots.at(-1)
  if (last && last.expires === expires) last.qty += qty
  else stock.lots.push({qty, expires})
  stock.qty = roundQty(stock.qty + qty)
  spend(g, 'supplies', item.cost * packs)
}

export function buyStock(g: Game, ingredientId: string, packs: number): Result {
  const item = sku.get(ingredientId)
  if (!item) return 'Choose an ingredient.'
  if (!Number.isInteger(packs) || packs < 1 || packs > 100) return 'Choose 1 to 100 packs.'
  const error = canSpend(g, item.cost * packs)
  if (error) return error
  addPacks(g, item, packs)
  return null
}

export function setPar(g: Game, ingredientId: string, qty: number): Result {
  const item = sku.get(ingredientId)
  if (!item) return 'Choose an ingredient.'
  if (!Number.isInteger(qty) || qty < 0 || qty > item.pack * 10)
    return `Choose a target from 0 to ${item.pack * 10} ${item.unit}.`
  const phaseError = canSpend(g)
  if (phaseError) return phaseError
  g.inventory[ingredientId].par = qty
  return null
}

export function setAutoRestock(g: Game, enabled: boolean): Result {
  const phaseError = canSpend(g)
  if (phaseError) return phaseError
  g.autoRestock = enabled
  return null
}

const shortfall = (s: Stock, item: Ingredient) => Math.max(0, Math.ceil((s.par - s.qty) / item.pack))

export function restockQuote(g: Game): number {
  return cents(ingredients.reduce((cost, i) => cost + shortfall(g.inventory[i.id], i)*i.cost, 0))
}
export function restock(g: Game): Result {
  const cost = restockQuote(g)
  const error = canSpend(g, cost)
  if (error) return error
  for (const i of ingredients) {
    const packs = shortfall(g.inventory[i.id], i)
    if (packs) addPacks(g, i, packs)
  }
  if (cost) log(g, `Restocked to par for ${money(cost)}.`)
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
  const cost = ingredientCost(wasted)
  if (cost) log(g, `Discarded ${money(cost)} of expired stock.`, 'loss')
  g.today.waste = cents(g.today.waste + cost)
}
