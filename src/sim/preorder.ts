import {settleReferral} from './referrals'
import { ingredients } from './catalog'
import { cents, log, money, planningOnly } from './common'
import { preorderTicket, returningChoice } from './customers'
import { respondToNoise } from './house'
import { buyStock, freeQty, ingredientCost } from './inventory'
import type { Game, Order, Preorder, Result } from './types'

const teams=['Office run','Commuter','Shift worker','Freelancer']

/** Once a week, a satisfied returning guest may ask for the usual for
 * three people at opening on Wednesday, Thursday and Friday. Looking at
 * the request never changes the guest, stock, ticket sequence or clock. */
export function neighborhoodOffer(g:Game):Preorder|undefined {
  if(g.preorder||g.phase!=='report'||g.day%7!==2||g.openHour>10||g.house?.service==='here')return
  let best:Preorder|undefined, score=0
  for(const [customer,v] of Object.entries(g.visits)){
    const visits=g.regulars[customer]
    if(v.day!==g.day||visits<2||v.rating<4||!v.temp||!v.persona||!teams.includes(v.persona))continue
    const p=g.products.find(p=>p.id===v.favorite)
    if(!p?.enabled||!p.temp||p.price>p.suggested*1.2)continue
    const modifier=returningChoice(p,v)
    if(modifier===null||modifier!==v.modifier)continue
    const plan={customer,productId:p.id,modifier,price:p.price,name:p.name,until:g.day+3}
    const ticket=preorderTicket(g,plan,p)
    if(!ticket||ticket.total<=ingredientCost(ticket.ingredients))continue
    const rank=Math.min(6,visits)+v.rating*2+(v.persona==='Office run'?2:0)
    if(rank>score){score=rank;best=plan}
  }
  return best
}

/** A reservation is a promise, not a purchase. The marked menu price
 * and guest's request are honored even if the public price changes. */
export function preorderPlan(g:Game,plan=g.preorder) {
  if(!plan)return
  const product=g.products.find(p=>p.id===plan.productId)
  if(!product?.temp)return
  const ticket=preorderTicket(g,plan,product)
  if(!ticket)return
  const packs=ingredients.flatMap(item=>{
    const missing=(ticket.ingredients[item.id]??0)-freeQty(g,item.id)
    if(missing<=0)return []
    const count=Math.ceil(missing/item.pack)
    return [{id:item.id,name:item.name,count,cost:cents(item.cost*count)}]
  })
  const charge=cents(packs.reduce((total,line)=>total+line.cost,0))
  const policy=g.house?.service==='here'?'Allow takeaway for this pickup.':
    g.openHour>10?'Open by 10 AM for this pickup.':''
  const issue=policy||(packs.length?'Restock '+packs.map(p=>p.name.toLowerCase()).join(' and ')+' for '+money(charge)+'.':'')
  const cost=ingredientCost(ticket.ingredients)
  return {plan,ticket,cost,packs,charge,issue,policy,confirmation:JSON.stringify({plan,day:g.day,packs})}
}

export function bookMorning(g:Game,accept:boolean|undefined) {
  if(accept===false)delete g.preorder
  else if(accept&&!g.preorder)g.preorder=neighborhoodOffer(g)
}

export function cancelPreorder(g:Game):Result {
  if(!g.preorder||g.phase!=='planning')return 'No upcoming pickup to cancel.'
  log(g,'Called '+g.preorder.customer+' before opening to cancel the team pickups.')
  delete g.preorder
  return null
}

export function supplyPreorder(g:Game,confirmation:string):Result {
  const plan=preorderPlan(g)
  if(planningOnly(g)||!plan||!plan.packs.length||plan.policy||plan.confirmation!==confirmation)
    return 'The pickup requirements changed. Check the quote again.'
  if(plan.charge>g.money)return 'Not enough cash for the whole order.'
  const copy={...g,...structuredClone({inventory:g.inventory,today:g.today})}
  for(const line of plan.packs){
    const problem=buyStock(copy,line.id,line.count)
    if(problem)return problem
  }
  Object.assign(g,copy)
  return null
}

export function queuePreorder(g:Game,ticket:Order){
  g.sequence++
  g.orders.push(ticket)
  respondToNoise(g)
  log(g,ticket.customer+' is here for the team pickup.')
}

export function settlePickup(g:Game,ticket:Order,rating=0) {
  if(!ticket.preorder||!g.preorder)return settleReferral(g,ticket,rating)
  const last=g.preorder.until===g.day
  if(!last&&rating>=3)return
  delete g.preorder
  log(g,last&&rating>=3?ticket.customer+' picked up all three rounds this week.':
    ticket.customer+' won’t be back for another team order this week.',rating>=3?'info':'loss')
}
