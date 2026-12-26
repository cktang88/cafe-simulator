import {ingredients} from './catalog'
import {cents,margin,money,weekday} from './common'
import type {Game, Ledger} from './types'

function total(days:Ledger[]){
  return cents(days.reduce((sum,l)=>sum+margin(l),0))
}

// One recurring cause is more useful than a complete week of itemized
// exceptions. Prefer a specific actionable stock shortage over "Sold out".
function note(days:Ledger[],profit:number){
  const counts=new Map<string,{total:number;shifts:number}>()
  const add=(id:string,n:number)=>{
    if(!n)return
    const before=counts.get(id)??{total:0,shifts:0}
    counts.set(id,{total:before.total+n,shifts:before.shifts+1})
  }
  for(const l of days){
    const lost=l.lostByReason
    add('queue',(lost['Timed out']??0)+(lost['Long line']??0))
    add('seats',lost['No seating'])
    add('price',lost['High prices'])
    add('laptops',lost['Laptop policy'])
    add('service',(lost['To go only']??0)+(lost['Dine-in only']??0))
    add('cups',lost['No cups'])
    let stock=lost['Sold out']??0
    for(const [id,n] of Object.entries(l.stockMisses??{})){
      if(id==='cups')continue
      stock-=n
      add(id,n)
    }
    add('stock',stock)
  }
  const issue=[...counts].filter(([,row])=>row.shifts>1&&row.total>=4)
    .sort((a,b)=>b[1].total-a[1].total||b[1].shifts-a[1].shifts)[0]
  if(issue){
    const [id,{total,shifts}]=issue
    const lines:Record<string,string>={
      queue:'left the queue. Try extra cover at rush hour.',
      seats:'needed seats. Check group tables and sharing in House rules.',
      price:'found prices too high. Keep a lower-priced drink on the board.',
      laptops:'needed a laptop table. Consider allowing laptops off peak.',
      service:'wanted another way to order. Try both dine-in and takeaway.',
      stock:'found a sold-out menu. Check refill targets in Stock.',
    }
    const item=ingredients.find(i=>i.id===id)
    if(item)return item.name+' ran short on '+shifts+' days. Review the refill target in Stock.'
    return total+' parties '+lines[id]
  }
  const waste=cents(days.reduce((sum,l)=>sum+(l.wasteAtClose?.bakery??0),0))
  if(waste>=15)return 'Unsold bakes cost '+money(waste)+'. Review daily trays in Bakery.'
  if(profit<0&&days.some(l=>l.wages))return 'Check shift coverage against hourly demand in Hours.'
  const sold=new Map<string,{name:string;qty:number}>()
  for(const l of days)for(const [id,n] of Object.entries(l.byProduct))
    sold.set(id,{name:l.productNames[id],qty:(sold.get(id)?.qty??0)+n})
  const top=[...sold.values()].sort((a,b)=>b.qty-a.qty)[0]
  return top?'Most ordered · '+top.name+' × '+top.qty:undefined
}

// The receipt already includes today's ledger in the history. Compare only
// complete Monday–Sunday weeks. Financing and stock deliveries affect cash,
// while bar supplies consumed or wasted are counted in trading profit.
export function weekly(g:Game){
  if(g.phase!=='report'||g.day%7||g.history.length!==g.day)return
  const days=g.history.slice(-7)
  const profit=total(days)
  const previous=g.day>7?total(g.history.slice(-14,-7)):undefined
  const delta=previous===undefined?undefined:cents(profit-previous)
  const shifts=days.map(l=>({name:weekday(l.day),day:l.day,profit:margin(l),served:l.served}))
  const weakest=shifts.reduce((a,b)=>a.profit<=b.profit?a:b)
  const high=Math.max(0,...shifts.map(day=>day.profit))
  const low=Math.min(0,...shifts.map(day=>day.profit))
  const range=high-low||1
  return {week:g.day/7,profit,delta,note:note(days,profit),weakest,shifts,zero:high/range,range}
}
