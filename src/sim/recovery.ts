import { bases, BATCH_SIZE, ingredients, MAX_LOAN, MAX_PRODUCTS } from './catalog'
import { borrow, seats } from './business'
import { cents, log, money, planningOnly, spend } from './common'
import { buyStock } from './inventory'
import { addProduct, available, designProduct, editProduct } from './products'
import type { Game, Product, Result } from './types'

export const supplierTerms = {fee:.03, reserve:100, share:.25} as const

// Unlisted recipes, milk choices, decaf and a first tray of plain pastries can
// all reopen a depleted shop. Extras never reduce the supplies required.
const basics:Product[] = []
for (const base of bases) for (const temp of base.temps) {
  const milkOptions = temp && base.ingredients.milk ? ['whole','oat'] as const : ['whole'] as const
  for (const milk of milkOptions) for (const decaf of base.ingredients.beans ? [false,true] : [false]) {
    const name = [temp==='iced'?'Iced':'',decaf?'decaf':'',milk==='oat'?'oat':'',base.name].filter(Boolean).join(' ')
    basics.push(designProduct({
      base:base.id, name, temp, decaf, milk, color:'#efe4ce', price:base.price, flavor:'', topping:'',
    }))
  }
}

const stock = new Map(ingredients.map(i=>[i.id,i]))
function firstSaleCost(g:Game, p:Product, needsCup:boolean):number {
  if (p.stock) return 0
  if (p.category === 'merch') return p.cost
  let total = p.temp && needsCup ? stock.get('cups')!.cost : 0
  for (const [id,amount] of Object.entries(p.ingredients)) {
    const required = amount * (p.temp ? 1 : BATCH_SIZE)
    const missing = required - g.inventory[id].qty
    const item = stock.get(id)!
    if (missing > 1e-7) total += Math.ceil(missing / item.pack) * item.cost
  }
  return cents(total)
}

function cheapestOpening(g:Game, needsCup:boolean) {
  let item:Product = basics[0], cost = Infinity
  for (const p of [...g.products,...basics]) {
    const quote = firstSaleCost(g,p,needsCup)
    if (quote < cost) {
      cost=quote
      item=p
      if (!cost) break
    }
  }
  return {item,cost}
}

function houseCoffee(g:Game):Product {
  // Preserve a player's name and sales history where a plain coffee exists.
  for (const base of ['americano','filter','espresso']) {
    const p = g.products.find(p=>p.base===base && !p.decaf && !p.topping && !p.flavor)
    if (p) return p
  }
  const coffee = basics.find(p=>p.base==='americano' && p.temp==='hot' && !p.decaf)!
  let name = 'House americano'
  for (let i=2; g.products.some(p=>p.name.toLowerCase()===name.toLowerCase()); i++) name = 'House americano '+i
  return {...coffee,name}
}

function quote(g:Game, coffee:Product) {
  const order = ['beans','cups'].map(id=>stock.get(id)!)
    .filter(i=>g.inventory[i.id].qty < i.pack)
    .map(i=>({id:i.id,label:`${i.pack}${i.unit==='pc'?'':' '+i.unit} ${i.name.toLowerCase()}`,cost:i.cost}))
  const supplies = cents(order.reduce((total,i)=>total+i.cost,0))
  // Exhaust the bank line first. The balance covers only the shortfall and
  // this delivery. Nothing can be withdrawn for upgrades or other spending.
  const bank = cents(MAX_LOAN - g.loan)
  const principal = cents(supplies - g.money - bank)
  const fee = cents(principal * supplierTerms.fee)
  const advance = cents(principal + fee)
  const balance = cents((g.supplierDebt ?? 0) + advance)
  const terms = {day:g.day, cash:g.money, order, supplies, bank, fee, advance, balance,
    id:coffee.id, name:coffee.name, price:coffee.suggested}
  return {...terms, confirmation:JSON.stringify(terms)}
}

export type SupplierQuote = ReturnType<typeof quote>
export interface OpeningHelp {
  message:string
  tab:'policies'|'menu'|'bakery'|'merch'|'stock'|'finance'
  offer?:SupplierQuote
}

/** Called before opening and on tomorrow's private preview. No changes to the
 * player's stock, menu, credit or random sequence while looking for a way out. */
export function openingHelp(g:Game):OpeningHelp | null {
  if (g.phase!=='planning') return null
  if (g.house?.service==='here'&&!seats(g)&&g.products.some(p=>p.enabled&&p.category!=='merch'))
    return {tab:'policies',message:'Switch on takeaway or add seating before offering table service.'}
  const needsCup = (!seats(g)||g.house?.service==='takeaway') && !g.inventory.cups.qty
  if (g.products.some(p=>p.enabled && !(p.temp && needsCup) && available(g,p)>0)) return null
  if (needsCup && seats(g) && g.products.some(p=>p.enabled&&p.temp&&available(g,p)>0))
    return {tab:'policies',message:'Allow dine-in service or restock takeaway cups in Stock.'}
  const {item,cost} = cheapestOpening(g,needsCup)
  const liquidity = cents(g.money+MAX_LOAN-g.loan)
  if (!cost || cost<=liquidity) {
    const full = !item.id && g.products.length>=MAX_PRODUCTS
    const tab = item.stock ? 'menu' : item.temp ? cost ? 'stock' : 'menu' : item.category==='bakery'?'bakery':'merch'
    const task = item.stock ? 'List' : item.category==='bakery' ? 'Bake and list' :
      item.category==='merch' ? 'Order and list' : cost ? 'Restock and list' : 'List'
    let message = `${task} ${item.name}${cost?' for '+money(cost):' with stock on hand'}.`
    if (item.temp && cost) {
      const missing = Object.keys(item.ingredients).filter(id=>g.inventory[id].qty<item.ingredients[id])
      if (needsCup) missing.push('cups')
      const list = missing.map(id=>stock.get(id)!.name.toLowerCase()).join(' and ')
      message = `Buy ${list} (${money(cost)}) and list ${item.name}.`
    }
    if (full) return {tab:'menu',message:`Free a recipe slot first. ${message}`}
    if (cost>0 && cost>g.money) return {tab:'finance',message:`Borrow ${money(cost-g.money)}. ${message}`}
    return {tab,message}
  }
  const coffee = houseCoffee(g)
  if (!coffee.id && g.products.length>=MAX_PRODUCTS)
    return {tab:'menu',message:'Free a recipe slot in Menu for the roaster’s recovery offer.'}
  return {tab:'finance',message:'Review supplier credit in Finance to reopen.',offer:quote(g,coffee)}
}

export function acceptSupplierCredit(g:Game, confirmation:string):Result {
  const wrongTime = planningOnly(g)
  if (wrongTime) return wrongTime
  const offer = openingHelp(g)?.offer
  if (!offer || offer.confirmation!==confirmation) return 'The offer changed. Review the terms again.'
  // Stage the entire agreement together. Nothing is posted if the listing
  // or a purchase fails, and no intermediate credit is exposed to the UI.
  const pending = structuredClone({
    products:g.products, inventory:g.inventory, today:g.today, log:g.log,
  })
  const next = {...g,...pending}
  const coffee = houseCoffee(next)
  const listing = coffee.id ? editProduct(next,coffee.id,{enabled:true,price:offer.price})
    : addProduct(next,{...coffee,price:offer.price})
  if (listing) return listing
  if (offer.bank) {
    const error = borrow(next,offer.bank)
    if (error) return error
  }
  next.money = cents(next.money + offer.advance)
  next.supplierDebt = offer.balance
  next.today.supplierDrawn = cents((next.today.supplierDrawn ?? 0) + offer.advance)
  spend(next,'other',offer.fee)
  for (const line of offer.order) {
    const error = buyStock(next,line.id,1)
    if (error) return error
  }
  log(next,`Signed for ${money(offer.advance)} of supplier credit, including a ${money(offer.fee)} fee. Listed ${offer.name} at ${money(offer.price)}.`)
  Object.assign(g,next)
  return null
}

export function supplierPayment(g:Game, cash:number):number {
  const spare = cents(cash - supplierTerms.reserve)
  if (spare<=0 || !g.supplierDebt) return 0
  return Math.min(g.supplierDebt, Math.max(.01,cents(spare * supplierTerms.share)))
}

export function settleSupplier(g:Game):void {
  const paid = supplierPayment(g,g.money)
  if (!paid) return
  g.money = cents(g.money-paid)
  g.supplierDebt = cents(g.supplierDebt!-paid)
  g.today.supplierPaid = paid
  log(g,`Paid ${money(paid)} to the supplier. ${money(g.supplierDebt)} outstanding.`)
}
