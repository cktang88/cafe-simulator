import {ingredients} from './catalog'
import {previousPrint,printProof,sameBlank} from './merchPrint'
import {canSpend,cents,formatTime,log,money,spend} from './common'
import type {Game,Ingredient,Order,Product,Result} from './types'

/** Orders are paid when placed. Unopened cartons that miss closing go on
 * the first truck tomorrow, ahead of standing refills. Printed goods are
 * a separate overnight run and never share a food courier. */
export type Dispatch='route'|'courier'
export type Delivery={
  id:string
  kind:Dispatch|'print'
  count:number
  placed:number
  due:number|null // null means next opening
}
const goods=new Map(ingredients.map(i=>[i.id,i]))
// Shelves fit a ten-pack par, a partial carton and one extra emergency
// pack. The retail reserve fits ten cartons shared by all printed designs.
export const shelfPacks=12,retailSpace=120,courierMax=3,courierFee=4.6

export function inbound(g:Game,id:string,kind:'stock'|'merch'='stock'){
  return g.deliveries?.reduce((n,d)=>d.id===id&&(d.kind==='print')===(kind==='merch')?n+d.count:n,0)??0
}

/** One line per item and arrival window, whether a single case was
 * ordered or several customers used the same reserve. */
export function manifest(g:Game,id?:string){
  const rows:{id:string;due:number|null;count:number}[]=[]
  for(const d of g.deliveries??[]){
    if(d.kind==='print'||id&&d.id!==id)continue
    const prior=rows.find(r=>r.due===d.due&&r.id===d.id)
    if(prior)prior.count+=d.count
    else rows.push({id:d.id,due:d.due,count:d.count})
  }
  return rows.sort((a,b)=>(a.due??Infinity)-(b.due??Infinity))
}

export function packSpace(g:Game,i:Ingredient){
  const used=Math.ceil(g.inventory[i.id].qty/i.pack)+inbound(g,i.id)
  return Math.max(0,shelfPacks-used)
}

export function packsShort(g:Game,i:Ingredient){
  const s=g.inventory[i.id]
  return Math.max(0,Math.ceil((s.par-s.qty)/i.pack)-inbound(g,i.id))
}

export function printCommitted(g:Game,p:Product){
  return p.category==='merch'&&!!(p.stock||inbound(g,p.id,'merch')||
    g.orders.some(o=>o.items.some(line=>line.productId===p.id)))
}

export function printLocked(g:Game,p:Product){
  if(printCommitted(g,p))return true
  if(p.category!=='merch'||!p.printed)return false
  // A standing order keeps its own ink after the final piece sells.
  // When two editions coexist, keep both plates distinct even once one
  // sells out. Either empty design can still be retired in the editor.
  return !!p.refill||previousPrint(p,g.brand)&&g.products.some(q=>q!==p&&sameBlank(p,q))
}

// Packing removes pieces from the sales floor. Keep their storage
// space until handoff so a refunded, unopened gift always fits back.
function held(g:Game,item:Product,returning?:Order){
  return item.stock+inbound(g,item.id,'merch')+onTickets(g,item,true,returning)
}
export function onTickets(g:Game,item:Product,packedOnly=false,returning?:Order){
  if(item.category!=='merch')return 0
  let quantity=0
  for(const o of g.orders){
    if(o===returning||packedOnly&&o.status==='waiting')continue
    for(const line of o.items)if(line.productId===item.id)quantity+=line.qty
  }
  return quantity
}
export function retailRoom(g:Game,returning?:Order){
  let left=retailSpace
  for(const item of g.products)if(item.category==='merch')left-=held(g,item,returning)
  return Math.max(0,left)
}

export function merchSpace(g:Game,p:Product,returning?:Order){
  return Math.max(0,Math.min(retailRoom(g,returning),100-held(g,p,returning)))
}

// The route takes orders until 10 minutes before each half-hour stop.
// A dedicated courier leaves now with a single small bag.
function arrival(placed:number,kind:Dispatch){
  return kind==='courier'?Math.ceil(placed)+8:Math.ceil((placed+10)/30)*30
}
export function eta(g:Game,kind:Dispatch='route'){
  if(g.phase==='planning')return g.openHour*60
  const due=arrival(g.time,kind)
  return g.phase==='open'&&due<g.closeHour*60?due:null
}
export const deliveryTime=(due:number|null)=>due===null?'next opening':formatTime(due)
export function stockQuote(g:Game,item:Ingredient,packs:number,kind:Dispatch='route'){
  const space=packSpace(g,item)
  const limit=kind==='courier'?Math.min(space,courierMax):space
  const fee=kind==='courier'?courierFee:0
  const cost=cents(item.cost*packs+fee)
  const due=eta(g,kind)
  const blocked:Result=
    g.event?'Resolve the current event first.':
    kind!=='route'&&kind!=='courier'?'Choose a delivery method.':
    !space?'This shelf is full, including incoming packs.':
    !Number.isInteger(packs)||packs<1||packs>limit?'Choose 1 to '+limit+' packs.':
    kind==='courier'&&(g.phase!=='open'||due===null)?'The courier cannot arrive before close.':
    canSpend(g,cost)
  return {limit,fee,cost,due,blocked}
}

export function merchQuote(g:Game,item:Product,qty:number){
  const limit=merchSpace(g,item)
  const cost=cents(item.cost*qty)
  const blocked:Result=g.event?'Resolve the current event first.':!limit?'No room for another print run. Sell some stock first.':
    !Number.isInteger(qty)||qty<1||qty>limit?'Order up to '+limit+' pieces.':canSpend(g,cost)
  return {limit,cost,blocked}
}

// Only physical receipts change lots. A case waiting overnight is held
// by the supplier, so its shelf life begins when the delivery is made.
function receive(g:Game,item:Ingredient,packs:number){
  const stock=g.inventory[item.id]
  const qty=packs*item.pack
  const expires=item.shelfLife?g.day+item.shelfLife:0
  const last=stock.lots.at(-1)
  if(last&&last.expires===expires)last.qty+=qty
  else stock.lots.push({qty,expires})
  stock.qty+=qty
}

function dispatch(g:Game,id:string,kind:Delivery['kind'],count:number,due:number|null){
  const list=g.deliveries??=[]
  const prior=list.find(d=>d.kind===kind&&d.id===id&&d.due===due)
  if(prior&&kind!=='courier')prior.count+=count
  else list.push({id,kind,count,placed:g.time,due})
}

export function buyStock(g:Game,id:string,packs:number,kind:Dispatch='route'):Result{
  const item=goods.get(id)
  if(!item)return 'Choose an ingredient.'
  const quote=stockQuote(g,item,packs,kind)
  if(quote.blocked)return quote.blocked
  spend(g,'supplies',item.cost*packs)
  if(quote.fee)spend(g,'other',quote.fee)
  if(g.phase==='planning')receive(g,item,packs)
  else{
    dispatch(g,id,kind,packs,quote.due)
    log(g,packs+' × '+item.name+' ordered · '+deliveryTime(quote.due)+' · '+money(quote.cost)+'.')
  }
  return null
}

// The supplier in the last-carton incident is already next door. Its
// separate fee is part of the confirmed incident, not a second courier.
export function handDelivery(g:Game,id:string):Result{
  const item=goods.get(id)
  if(g.event?.id!=='oat-drop'||id!=='oat')return 'No supplier at the door.'
  if(!item||!packSpace(g,item))return 'No shelf space for this delivery.'
  const blocked=canSpend(g,item.cost)
  if(blocked)return blocked
  spend(g,'supplies',item.cost)
  receive(g,item,1)
  return null
}

export function printGoods(g:Game,p:Product,qty:number):Result{
  const {cost,blocked}=merchQuote(g,p,qty)
  if(blocked)return blocked
  spend(g,'supplies',cost)
  p.printed??=printProof(g.brand)
  if(g.phase==='planning')p.stock+=qty
  else{
    dispatch(g,p.id,'print',qty,null)
    log(g,qty+' × '+p.name+' in print · next opening · '+money(cost)+'.')
  }
  return null
}

export function receiveDue(g:Game){
  if(!g.deliveries)return
  const opening=g.phase==='planning'
  g.deliveries=g.deliveries.filter(d=>{
    if(!opening&&(d.due===null||d.due>g.time))return true
    const p=d.kind==='print'?g.products.find(p=>p.id===d.id):undefined
    const item=goods.get(d.id)
    if(p){
      p.printed??=printProof(g.brand)
      p.stock+=d.count
    }
    else receive(g,item!,d.count)
    log(g,'Received '+d.count+' × '+(p?.name??item!.name)+'.')
    return false
  })
  if(!g.deliveries.length)delete g.deliveries
}

export function nextDelivery(g:Game,through:number){
  if(g.deliveries)for(const d of g.deliveries)if(d.due!==null)through=Math.min(through,d.due)
  return through
}

export function carryDeliveries(g:Game){
  let count=0
  for(const d of g.deliveries??[])if(d.due!==null){
    count+=d.count
    d.due=null
  }
  if(count)log(g,'Doors closed early. The supplier is holding '+count+' packs for tomorrow.')
}

// Save data names a real item, paid for this shift, with an arrival
// compatible with the original booking and no duplicated storage space.
export function validDeliveries(g:Game){
  const list=g.deliveries
  if(list===undefined)return true
  if(g.phase==='planning'||!Array.isArray(list)||list.length<1||
      list.length>ingredients.length*shelfPacks+retailSpace)return false
  let supplies=0,fees=0
  const counts=new Map<string,number>()
  const prints=new Map<string,number>()
  for(const d of list){
    if(!d||Object.getPrototypeOf(d)!==Object.prototype||!Number.isInteger(d.count)||d.count<1||
      !Number.isFinite(d.placed)||d.placed<g.openHour*60||d.placed>g.time||
      !['print','route','courier'].includes(d.kind))return false
    if(d.kind==='print'){
      const p=g.products.find(p=>p.id===d.id&&p.category==='merch')
      if(!p||d.due!==null||prints.has(d.id)||d.count+p.stock>100)return false
      prints.set(d.id,d.count)
      supplies+=d.count*p.cost
    }else{
      const item=goods.get(d.id)
      if(!item)return false
      const ordered=(counts.get(d.id)??0)+d.count
      if(ordered+Math.ceil(g.inventory[d.id].qty/item.pack)>shelfPacks)return false
      counts.set(d.id,ordered)
      const due=arrival(d.placed,d.kind)
      if(d.due===null){
        if(d.kind==='courier'&&g.phase!=='report')return false
        if(g.phase==='open'&&due<g.closeHour*60)return false
      }else if(g.phase==='report'||d.due!==due||d.due<=g.time||d.due>=g.closeHour*60)return false
      if(d.kind==='courier'){
        if(d.count>courierMax)return false
        fees+=courierFee
      }
      supplies+=item.cost*d.count
    }
  }
  if(prints.size&&g.products.reduce((n,p)=>p.category==='merch'?n+p.stock+(prints.get(p.id)??0):n,0)>retailSpace)return false
  return cents(supplies)<=g.today.supplies&&cents(fees)<=g.today.other
}
