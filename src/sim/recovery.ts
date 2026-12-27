import { bases, BATCH_SIZE, ingredients, INTEREST, MAX_LOAN, MAX_PRODUCTS, RENT } from './catalog'
import { borrow, seats } from './business'
import { cents, log, money, planningOnly, spend } from './common'
import { buyStock, ingredientCost } from './inventory'
import { withinReach } from './market'
import { addProduct, available, bake, bakingWindow, designProduct, editProduct, orderMerch } from './products'
import type { PackLine } from './production'
import { preorderPlan } from './preorder'
import type { Game, Product, Result } from './types'

export const supplierTerms = {fee:.03, reserve:100, share:.25} as const

// Unlisted recipes, milk choices, decaf and a first tray of plain pastries can
// all reopen a depleted shop. Extras never reduce the supplies required.
const basics:Product[] = []
for (const base of bases) for (const temp of base.temps) {
  const milkOptions = temp && base.ingredients.milk ? ['whole','oat'] as const : ['whole'] as const
  for (const milk of milkOptions) for (const decaf of base.ingredients.beans ? [false,true] : [false]) {
    const tag = [temp==='iced'?'Iced':'',decaf?'decaf':'',milk==='oat'?'oat':''].filter(Boolean).join(' ')
    const name = tag ? tag[0].toUpperCase()+tag.slice(1)+' '+base.name.toLowerCase() : base.name
    basics.push(designProduct({
      base:base.id, name, temp, decaf, milk, color:'#efe4ce', price:base.price, flavor:'', topping:'',
    }))
  }
}

const stock = new Map(ingredients.map(i=>[i.id,i]))
function firstSale(g:Game, p:Product, needsCup:boolean) {
  const order:PackLine[]=[]
  if (p.stock) return {order, cost:0}
  if (p.category === 'merch') return {order, cost:p.cost}
  const ingredients = p.temp && needsCup ? {...p.ingredients,cups:1} : p.ingredients
  for (const [id,amount] of Object.entries(ingredients)) {
    const required = amount * (p.temp ? 1 : BATCH_SIZE)
    const missing = required - g.inventory[id].qty
    const item = stock.get(id)!
    if (missing > 1e-7) {
      const packs=Math.ceil(missing/item.pack)
      order.push({id,name:item.name,packs,cost:cents(item.cost*packs)})
    }
  }
  return {order, cost:cents(order.reduce((sum,line)=>sum+line.cost,0))}
}

function cheapestOpening(g:Game, needsCup:boolean, foodAndDrinkOnly=false) {
  let item:Product = basics[0], cost = Infinity, order:PackLine[]=[]
  for (const p of [...g.products,...basics]) {
    if(foodAndDrinkOnly&&p.category==='merch')continue
    // The opening fix must leave something available for the first guest.
    if (p.category==='bakery' && !p.stock) {
      const timing=bakingWindow(g,p,1)
      if (timing.error || timing.readyAt>g.time) continue
    }
    const quote = firstSale(g,p,needsCup)
    if (quote.cost < cost) {
      cost=quote.cost
      order=quote.order
      item=p
      if (!cost) break
    }
  }
  // New plain recipes may share a name with a drink the owner has renamed.
  if (!item.id) {
    let name=item.name
    for (let n=2;g.products.some(p=>p.name.toLowerCase()===name.toLowerCase());n++){
      const suffix=' '+n
      name=item.name.slice(0,32-suffix.length)+suffix
    }
    item={...item,name,price:item.suggested}
  }
  return {item,cost,order}
}

function coffeePacks(g:Game,takeaway:boolean) {
  const ids=takeaway?['beans','cups']:['beans']
  return ids.map(id=>stock.get(id)!).filter(item=>g.inventory[item.id].qty<item.pack)
}

// Once the till can fund coffee, give the owner a full run of servings
// instead of a single retail unit or a handful of lemonades. Never replace a
// free option, increase borrowing or omit cups for a takeaway-capable café.
function openingStock(g:Game, needsCup:boolean){
  const cheapest=cheapestOpening(g,needsCup)
  if(!cheapest.cost||g.money<=cheapest.cost)return cheapest
  const item=houseCoffee(g)
  if(!item.id&&g.products.length>=MAX_PRODUCTS)return cheapest
  const order=coffeePacks(g,g.house?.service!=='here').map(({id,name,cost})=>({id,name,cost,packs:1}))
  const cost=cents(order.reduce((sum,row)=>sum+row.cost,0))
  return cost<=g.money?{item,order,cost}:cheapest
}

function starterQuote(g:Game,item:Product,cost:number,order:PackLine[]) {
  const cup=item.temp&&g.house?.service!=='here'?ingredientCost({cups:1}):0
  const price=withinReach(item)&&item.price>cents(item.cost+cup)?item.price:item.suggested
  const bank=cost>0?Math.max(0,cents(cost-g.money)):0
  const balance=cents(g.loan+bank)
  const terms={day:g.day,cash:g.money,item,price,cost,order,bank,balance,interest:cents(balance*INTEREST)}
  return {...terms,confirmation:JSON.stringify(terms)}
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

function quote(g:Game, coffee:Product, retailOnly=false) {
  const order = coffeePacks(g,true)
    .map(i=>({id:i.id,label:`${i.pack}${i.unit==='pc'?'':' '+i.unit} ${i.name.toLowerCase()}`,cost:i.cost}))
  const supplies = cents(order.reduce((total,i)=>total+i.cost,0))
  // Exhaust the bank line first. The balance covers only the shortfall and
  // this delivery. Nothing can be withdrawn for upgrades or other spending.
  const bank = cents(MAX_LOAN - g.loan)
  const principal = cents(supplies - g.money - bank)
  const fee = cents(principal * supplierTerms.fee)
  const advance = cents(principal + fee)
  const balance = cents((g.supplierDebt ?? 0) + advance)
  const terms = {day:g.day, cash:g.money, order, supplies, bank, fee, advance, balance, retailOnly,
    id:coffee.id, name:coffee.name, price:coffee.suggested}
  return {...terms, confirmation:JSON.stringify(terms)}
}

export type SupplierQuote = ReturnType<typeof quote>
export type StarterQuote = ReturnType<typeof starterQuote>
export interface OpeningHelp {
  message:string
  tab:'policies'|'menu'|'bakery'|'merch'|'stock'|'finance'
  offer?:SupplierQuote
  starter?:StarterQuote
  pickup?:true
}

/** Called before opening and on tomorrow's private preview. No changes to the
 * player's stock, menu, credit or random sequence while looking for a way out. */
export function openingHelp(g:Game):OpeningHelp | null {
  if (g.phase!=='planning') return null
  const pickup=preorderPlan(g)
  if(pickup)return pickup.issue?{tab:'menu',message:pickup.issue,pickup:true}:null
  if (g.house?.service==='here'&&!seats(g)&&g.products.some(p=>p.enabled&&p.category!=='merch'))
    return {tab:'policies',message:'Switch on takeaway or add seating before offering table service.'}
  const needsCup = (!seats(g)||g.house?.service==='takeaway') && !g.inventory.cups.qty
  if (g.products.some(p=>p.enabled && !(p.temp && needsCup) && available(g,p)>0)) return null
  if (needsCup && seats(g) && g.products.some(p=>p.enabled&&p.temp&&available(g,p)>0))
    return {tab:'policies',message:'Allow dine-in service or restock takeaway cups in Stock.'}
  const {item,cost,order} = openingStock(g,needsCup)
  if (g.house?.service==='here'&&!seats(g)&&item.category!=='merch')
    return {tab:'policies',message:'Switch on takeaway or add seating before offering table service.'}
  const liquidity = cents(g.money+MAX_LOAN-g.loan)
  if (!cost || cost<=liquidity) {
    const full = !item.id && g.products.length>=MAX_PRODUCTS
    const tab = item.stock ? 'menu' : item.temp ? cost ? 'stock' : 'menu' : item.category==='bakery'?'bakery':'merch'
    const task = item.stock ? 'List' : item.category==='bakery' ? 'Bake and list' :
      item.category==='merch' ? 'Order and list' : cost ? 'Restock and list' : 'List'
    let message = `${task} ${item.name}${cost?' for '+money(cost):' with stock on hand'}.`
    if (item.temp && cost) {
      const list = order.map(line=>line.name.toLowerCase()).join(' and ')
      message = `Buy ${list} (${money(cost)}) and list ${item.name}.`
    }
    if (full) return {tab:'menu',message:`Free a recipe slot first. ${message}`}
    const starter=starterQuote(g,item,cost,order)
    if (starter.bank) return {tab:'finance',message:`Borrow ${money(starter.bank)}. ${message}`,starter}
    return {tab,message,starter}
  }
  const coffee = houseCoffee(g)
  if (!coffee.id && g.products.length>=MAX_PRODUCTS)
    return {tab:'menu',message:'Free a recipe slot in Menu for the roaster’s recovery offer.'}
  return {tab:'finance',message:'Review supplier credit in Finance to reopen.',offer:quote(g,coffee)}
}

// A last souvenir can keep the door open for days without a sale. Let
// a café review the roaster's terms while retaining the choice to open
// with retail alone. Existing stock or an affordable recipe takes priority.
export function supplierOffer(g:Game,help=openingHelp(g)):SupplierQuote|undefined {
  if(help)return help.offer
  if(g.phase!=='planning'||g.preorder||!g.products.some(p=>p.enabled&&p.temp))return
  const display=g.products.filter(p=>p.enabled&&p.category==='merch'&&p.stock)
  if(!display.length||display.reduce((total,p)=>total+p.stock*p.suggested,0)>=RENT)return
  const needsCup=(!seats(g)||g.house?.service==='takeaway')&&!g.inventory.cups.qty
  const {cost}=cheapestOpening(g,needsCup,true)
  if(!cost||cost<=cents(g.money+MAX_LOAN-g.loan))return
  const coffee=houseCoffee(g)
  if(!coffee.id&&g.products.length>=MAX_PRODUCTS)return
  return quote(g,coffee,true)
}

/** One atomic purchase. Recheck the price, recipe, packs and any credit
 * before applying the same actions the individual book pages use. */
export function prepareToOpen(g:Game,confirmation:string):Result {
  const plan=openingHelp(g)?.starter
  if (!plan||plan.confirmation!==confirmation) return 'The opening plan changed. Check the quote again.'
  const next={...g,...structuredClone({
    products:g.products,inventory:g.inventory,equipment:g.equipment,today:g.today,log:g.log,
  })}
  const {item,price,bank,order,cost}=plan
  const listing=item.id?editProduct(next,item.id,{enabled:true,price}):addProduct(next,{...item,price})
  if (listing) return listing
  const id=item.id||next.products.at(-1)!.id
  if (bank) {
    const error=borrow(next,bank)
    if (error) return error
  }
  for (const line of order) {
    const error=buyStock(next,line.id,line.packs)
    if (error) return error
  }
  if (!item.stock&&!item.temp) {
    const error=item.category==='merch'?orderMerch(next,id,1):bake(next,id,1)
    if (error) return error
  }
  if (next.money!==cents(g.money+bank-cost)||openingHelp(next))return 'Check the opening plan again.'
  log(next,`Listed ${item.name} at ${money(price)}.${cost?' Spent '+money(cost)+' on stock.':''}`)
  Object.assign(g,next)
  return null
}

export function acceptSupplierCredit(g:Game, confirmation:string):Result {
  const wrongTime = planningOnly(g)
  if (wrongTime) return wrongTime
  const offer = supplierOffer(g)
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
