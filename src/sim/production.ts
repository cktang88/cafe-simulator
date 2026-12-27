import { BATCH_SIZE, ingredients } from './catalog'
import { canSpend, cents } from './common'
import { eta, merchQuote, stockQuote } from './deliveries'
import { buyStock, freeQty } from './inventory'
import { addProduct, bake, bakingWindow, editProduct, orderMerch } from './products'
import type { DawnSlot } from './dawnBake'
import type { Game, Product, ProductDesign, Result } from './types'

export type PackLine = { id:string; name:string; packs:number; cost:number }
export interface ProductionQuote {
  units:number
  limit:number
  readyAt:number | null
  dawn?:DawnSlot
  supplierAt?:number
  packs:PackLine[]
  charge:number
  blocked:Result
}

/** Cash is only due for missing supplier packs or wholesale merchandise.
 * A bakery quote leaves ingredients reserved by existing tickets untouched. */
export function productionQuote(g: Game, product: Product, quantity = 1): ProductionQuote {
  const quote:ProductionQuote = {units:quantity,limit:100,readyAt:null,packs:[],charge:0,blocked:null}
  if (product.category === 'merch') {
    const order = merchQuote(g,product,quantity)
    quote.limit = order.limit
    quote.blocked = order.blocked
    quote.charge = order.cost
  } else if (product.category === 'bakery') {
    const timing = bakingWindow(g,product,quantity)
    quote.units = BATCH_SIZE * quantity
    if (timing.dawn) quote.dawn = timing.dawn
    if (g.phase === 'open' || timing.dawn && timing.readyAt > g.time) quote.readyAt = timing.readyAt
    quote.limit = timing.limit
    quote.blocked = timing.error
    if (!quote.blocked) {
      let start = g.time
      const route = eta(g)
      for (const item of ingredients) {
        const {id,name,pack} = item
        const amount = product.ingredients[id]
        if (!amount) continue
        const need = amount * quote.units
        if (freeQty(g,id) >= need) continue
        // A courier or earlier route may cover this bake at no new cost.
        const booked = g.deliveries?.filter(d=>d.id===id && d.due!==null)
          .map(d=>d.due!).sort((a,b)=>a-b).find(time=>freeQty(g,id,time)>=need)
        if (booked !== undefined) {
          start = Math.max(start,booked)
          continue
        }
        if (route === null) {
          quote.blocked = 'The next delivery comes after closing.'
          break
        }
        start = Math.max(start,route)
        const missing = need - freeQty(g,id,route)
        const packs = Math.ceil((missing - 1e-7) / pack)
        const order = stockQuote(g,item,packs)
        quote.blocked ??= order.blocked
        quote.packs.push({id,name,packs,cost:order.cost})
      }
      if (start > g.time) {
        quote.supplierAt = start
        quote.readyAt = start + cents(timing.readyAt - g.time)
        if (quote.readyAt >= g.closeHour*60) quote.blocked = 'The bake would finish after closing.'
      }
      quote.charge = cents(quote.packs.reduce((sum,p) => sum+p.cost,0))
    }
  } else quote.blocked = 'Choose a baked good or merchandise item.'
  quote.blocked ??= g.event ? 'Resolve the current event first.' : canSpend(g,quote.charge)
  return quote
}

export function prepareStock(g: Game, productId: string, quantity: number, quotedCharge:number): Result {
  const product = g.products.find(p=>p.id===productId)
  if (!product) return 'Choose a product.'
  const quote = productionQuote(g,product,quantity)
  if (quote.blocked) return quote.blocked
  if (quote.charge !== quotedCharge) return 'The supply quote changed. Check the new total.'
  if (product.category === 'merch') return orderMerch(g,productId,quantity)
  // Check the entire purchase before the first lot is added. The catalog,
  // stock and oven are stable for the duration of this synchronous action.
  for (const line of quote.packs) {
    const error = buyStock(g,line.id,line.packs)
    if (error) return error
  }
  if (quote.supplierAt !== undefined) {
    g.batches.push({productId,qty:quote.units,supplierAt:quote.supplierAt,readyAt:quote.readyAt!})
    return null
  }
  return bake(g,productId,quantity)
}

/** Validate a new listing and its first order before committing its ID. */
export function addAndPrepare(g: Game, design:ProductDesign, special:boolean, quotedCharge:number): Result {
  const pending = {...g,products:g.products.slice()}
  const invalid = addProduct(pending,design)
  if (invalid) return invalid
  const id = pending.products.at(-1)!.id
  if (special) {
    const error = editProduct(pending,id,{special:true})
    if (error) return error
  }
  const error = prepareStock(pending,id,1,quotedCharge)
  if (error) return error
  Object.assign(g,pending)
  return null
}
