import {ingredients} from './catalog'
import {canSpend,cents} from './common'
import {buyStock,eta,packSpace,stockQuote} from './deliveries'
import {atBreak,projection} from './featured'
import type {Game,Ingredient,Result} from './types'

type Estimate=ReturnType<typeof projection>
type Cart=Record<string,number>

export function atRisk(estimate:Estimate){
  return estimate.stock.map(name=>ingredients.find(i=>i.name===name)!)
}

// A missed sale records the limiting ingredient. Estimate how many
// cartons that many typical drinks need. Leave small risks at one pack.
// This is an editable suggestion, never a change to standing par.
function suggested(g:Game,item:Ingredient,missed:number){
  const amounts=g.products.filter(p=>p.enabled&&p.temp).map(p=>p.ingredients[item.id]).filter(n=>n>0)
  const average=amounts.length?amounts.reduce((a,b)=>a+b,0)/amounts.length:1
  return Math.min(packSpace(g,item),Math.max(1,Math.ceil(missed*average/item.pack)))
}
export function supplyList(g:Game,estimate:Estimate):Cart{
  return Object.fromEntries(atRisk(estimate).map(i=>[i.id,suggested(g,i,estimate.short[i.id]??0)]))
}

// One regular truck can bring several items. Check every shelf and the
// total cash up front so a rejected basket never becomes a partial order.
export function supplyQuote(g:Game,cart:Cart){
  const due=eta(g)
  let packs=0,cost=0
  let blocked:Result=!atBreak(g)?'Return to the hour break to review stock.':
    due===null?'The regular truck arrives after closing.':null
  for(const [id,count] of Object.entries(cart)){
    const item=ingredients.find(i=>i.id===id)
    if(!item){blocked='Choose an ingredient.';break}
    if(count===0)continue
    const quote=stockQuote(g,item,count)
    if(quote.blocked&&!blocked)blocked=quote.blocked
    if(Number.isInteger(count)&&count>0){
      cost=cents(cost+quote.cost)
      packs+=count
    }
  }
  if(!blocked)blocked=!packs?'Add a pack to the order.':canSpend(g,cost)
  return {cost,packs,due,blocked,key:JSON.stringify([cart,cost,due])}
}

export function orderSupplies(g:Game,cart:Cart,key:string):Result{
  const quote=supplyQuote(g,cart)
  if(quote.blocked)return quote.blocked
  if(key!==quote.key)return 'The delivery changed. Review the order.'
  for(const [id,count] of Object.entries(cart))if(count)buyStock(g,id,count)
  return null
}

export function withSupplies(g:Game,cart:Cart,key:string){
  const copy=structuredClone({...g,history:[] as Game['history']})
  copy.history=g.history.slice()
  if(orderSupplies(copy,cart,key))return
  return projection(copy)
}
