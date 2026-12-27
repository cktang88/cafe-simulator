import {forecastCopy} from './forecastCopy'
import {nextDay} from './game'
import {cents,margin,money} from './common'
import {onRota,weekdays} from './week'
import {shiftWage} from './payroll'
import {forecast} from './customers'
import {distribute} from './footfall'
import {oneHour} from './hourClock'
import {fixedCosts} from './business'
import {openingHelp} from './recovery'
import {BATCH_SIZE} from './catalog'
import {inbound} from './deliveries'
import {extraPack} from './extraPack'
import {buyStock,restockQuote} from './inventory'
import {equipmentCatalog} from './equipment'
import {neighborhoodOffer,preorderPlan} from './preorder'
import type {Game,Ledger,Result} from './types'

export type MorningLine={id:string;label:string;quantity:number;quote:number;cost:number;held:boolean;skipped:boolean;bake?:{pieces:number;readyAt?:number}}

// Team edits recur. Keep a second person on the shortened edge on
// every day this shift runs, even if tomorrow happens to be well staffed.
// Weigh the quieter edges first, then compare the actual payroll changes.
function shorterShift(shop:Game){
  const team=shop.staff.filter(e=>onRota(shop,e))
  if(team.length<2)return
  const rates=Array.from({length:shop.closeHour-shop.openHour},(_,i)=>forecast(shop,shop.openHour+i))
  if(oneHour(shop)){
    const {expected,scale}=distribute(rates)
    rates.forEach((v,i)=>rates[i]=i?v*scale:expected)
  }
  const options=team.flatMap(e=>{
    const hours=e.endHour-e.startHour
    if(hours<2)return []
    const savings=cents(shiftWage(shop,e)-shiftWage(shop,e,hours-1))
    return [e.startHour,e.endHour-1].flatMap(hour=>{
      const peers=shop.staff.filter(p=>p!==e&&p.hired&&p.startHour<=hour&&p.endHour>hour)
      if(!weekdays.every(day=>e.daysOff?.includes(day)||peers.some(p=>!p.daysOff?.includes(day))))return []
      const pressure=rates[hour-shop.openHour]/peers.filter(p=>onRota(shop,p)).length
      const start=hour===e.startHour
      return [{id:e.id,name:e.name.split(' ')[0],start,hour:start?hour+1:hour,savings,pressure}]
    })
  })
  return options.sort((a,b)=>a.pressure-b.pressure||b.savings-a.savings)[0]
}

// Forecast by running the same transition on a private copy. Supply lots,
// cash, capacity, the PRNG and standing refills in the real game stay intact.
export function openingPlan(g:Game,holds:ReadonlySet<string>=new Set(),repeats?:ReadonlySet<string>,pickup?:boolean,extra=false){
  if(g.phase!=='report')throw Error('Close out the previous shift before planning the next one.')
  const copy:Game=forecastCopy(g,'morning')
  nextDay(copy,holds,repeats,pickup)
  const lines:MorningLine[]=[]
  const add=(id:string,label:string,quantity:number,quote:number,cost:number,fulfilled:boolean,bake?:MorningLine['bake'])=>{
    const held=holds.has(id)
    lines.push({id,label,quantity,quote:cents(quote),cost:cents(cost),held,skipped:!held&&!fulfilled,...(bake?{bake}:{})})
  }
  const restock=g.autoRestock?restockQuote(g):0
  const due=g.autoService?equipmentCatalog.filter(eq=>g.equipment[eq.id].condition<=35):[]
  let wholesale=0
  for(const [i,p] of g.products.entries()){
    const refill=copy.products[i].refill
    if(!p.enabled||!refill||p.temp)continue
    const baked=p.category==='bakery'
    const paid=p.stock+inbound(g,p.id,'merch')
    const quantity=baked?refill*BATCH_SIZE:Math.max(0,refill-paid)
    if(!quantity)continue
    const batch=baked?copy.batches.find(b=>b.productId===p.id):undefined
    const done=copy.products[i].stock-paid+(batch?.qty??0)
    const cost=baked?0:done*p.cost
    wholesale+=cents(cost)
    add(p.id,p.name,quantity,baked?0:p.cost*quantity,cost,done===quantity,
      baked?{pieces:done,readyAt:batch?.readyAt}:undefined)
  }
  if(due.length){
    const quote=due.reduce((total,e)=>total+e.serviceCost,0)
    add('service','Equipment service',0,quote,copy.today.other,copy.today.other===quote)
  }
  if(restock){
    const cost=cents(copy.today.supplies-wholesale)
    add('pantry','Ingredient delivery',0,restock,cost,cost===restock)
  }
  const issues=copy.log.filter(item=>item.kind==='loss').map(item=>item.text)
  const offer=issues.length?undefined:extraPack(g,copy,holds)
  const accepted=extra&&offer&&!offer.cashGap&&!buyStock(copy,offer.item.id,1)?offer.confirmation:undefined
  const total=cents(g.money-copy.money)
  const fixed=fixedCosts(copy)
  const committed=cents(total+fixed.total)
  const overBudget=copy.budget ? Math.max(0,cents(committed-copy.budget)) : 0
  // The request stays visible while the box is unchecked. Price prep
  // against tomorrow's equipment, stock and speed, even before booking.
  const invitation=preorderPlan(copy,copy.preorder??g.preorder??neighborhoodOffer(g))
  const shorter=margin(g.today)<0?shorterShift(copy):undefined
  return {lines,shorter,bench:copy.dawnBake?.bench,issues,total,balance:copy.money,fixed,committed,overBudget,help:openingHelp(copy),invitation,offer,accepted}
}

// Recheck the whole opening before charging for a one-time extra. Keep
// existing receipts intact and make the preview and final state identical.
export function advanceMorning(g:Game,holds:ReadonlySet<string>,repeats:ReadonlySet<string>,pickup:boolean,confirmation?:string):Result{
  if(!confirmation||g.phase!=='report')return nextDay(g,holds,repeats,pickup)
  const plan=openingPlan(g,holds,repeats,pickup,true)
  if(!plan.offer||confirmation!==plan.accepted)return 'The delivery changed. Review the extra pack again.'
  return nextDay(g,holds,repeats,pickup)||buyStock(g,plan.offer.item.id,1)
}

// A canceled ticket or a spoiled carton during service also counts as
// waste. Never infer its source from a rounded total or the truncated log.
export function wasteNote(ledger:Ledger):string {
  const {waste,wasteAtClose}=ledger
  if(!waste)return ''
  if(!wasteAtClose)return `Waste at cost · ${money(waste)}`
  const {bakery,pantry}=wasteAtClose
  const samples=ledger.tasting?.cost??0
  const service=cents(waste-bakery-pantry-samples)
  const lines=[]
  if(pantry)lines.push(`Expired ingredients ${money(pantry)}`)
  if(bakery)lines.push(`Unsold pastries ${money(bakery)}`)
  if(samples)lines.push(`Test pours ${money(samples)}`)
  if(service)lines.push(`Service waste ${money(service)}`)
  const hint=pantry&&pantry>=bakery?' Review stock targets.':bakery?' Try a smaller bake.':''
  return lines.join(' · ')+'.'+hint
}
