import type {Game,Order} from '../sim'
import type {BarJob} from '../sim/barFlow'
import {lineRequest} from '../sim/round'

// A batch can contain an extra espresso, a second kind of drink and a
// pastry. The shot ledger counts individual servings in line-item order.
function cupIndex(o:Order,cup:number){
  for(let i=0;i<o.items.length;i++){
    if(cup<o.items[i].qty)return i
    cup-=o.items[i].qty
  }
  return -1
}
export function cupRecipe(g:Game,o:Order,cup:number){
  const line=o.items[cupIndex(o,cup)]
  if(line)return g.products.find(p=>p.id===line.productId)
}
export function cupRequest(o:Order,cup:number){
  const i=cupIndex(o,cup)
  return i<0?'':lineRequest(o,i)
}

// Prefer the thing occupying the worker's hands to a basket that is
// already drawing down by itself. Crossing a booking edge, even with no
// change of order status, must release the old prop and update the route.
export function activeCup(order:Order,time:number){
  if(!order.bar||order.status!=='making')return
  let drawing:BarJob|undefined
  for(const j of order.bar){
    if(j.from>time||time>=j.to)continue
    if(j.tool!=='group'&&j.tool!=='tea'&&j.tool!=='filter'&&j.tool!=='blend')return j
    drawing??=j
  }
  return drawing
}

export function staffStep(order:Order,time:number){
  if(order.assigned==='player'||!order.assigned)return ''
  const job=activeCup(order,time)
  // A cold brew or lemonade can move directly from measuring to
  // icing in the same lane. Distinguish even those adjacent bookings.
  return job?job.tool+job.cup+'-'+job.lane+'@'+job.from:''
}
