import {nextDay} from './game'
import {cents} from './common'
import {BATCH_SIZE} from './catalog'
import {restockQuote} from './inventory'
import {equipmentCatalog} from './equipment'
import type {Game} from './types'

export type MorningLine={id:string;label:string;quantity:number;quote:number;cost:number;held:boolean;skipped:boolean}

// Forecast by running the same transition on a private copy. Supply lots,
// cash, capacity, the PRNG and standing refills in the real game stay intact.
export function openingPlan(g:Game,holds:ReadonlySet<string>=new Set()){
  if(g.phase!=='report')throw Error('Close out the previous shift before planning the next one.')
  const copy:Game=structuredClone({...g,history:[],log:[]})
  nextDay(copy,holds)
  const lines:MorningLine[]=[]
  const add=(id:string,label:string,quantity:number,quote:number,cost:number,fulfilled:boolean)=>{
    const held=holds.has(id)
    lines.push({id,label,quantity,quote:cents(quote),cost:cents(cost),held,skipped:!held&&!fulfilled})
  }
  const restock=g.autoRestock?restockQuote(g):0
  const due=g.autoService?equipmentCatalog.filter(eq=>g.equipment[eq.id].condition<=35):[]
  let wholesale=0
  for(const [i,p] of g.products.entries()){
    if(!p.enabled||!p.refill||p.temp)continue
    const baked=p.category==='bakery'
    const quantity=baked?p.refill*BATCH_SIZE:Math.max(0,p.refill-p.stock)
    if(!quantity)continue
    const done=copy.products[i].stock-p.stock
    const cost=baked?0:done*p.cost
    wholesale+=cents(cost)
    add(p.id,p.name,quantity,baked?0:p.cost*quantity,cost,done===quantity)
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
  return {lines,issues,total:cents(g.money-copy.money),balance:copy.money}
}
