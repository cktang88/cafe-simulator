import {previousPrint} from '../sim/merchPrint'
import type {Game} from '../sim'
import {displayGoods,stocked,type Facing,type Rack,type RackStyle} from '../sim/merchandising'
export type {Facing,RackStyle} from '../sim/merchandising'

export interface DisplayPlan extends Rack {
  shop:Game['brand']
  trays:(Facing|null)[]
}

// Stock the eye-level shelf first, starting at the till.
export const trayOrder=[3,4,5,0,1,2] as const

export function planDisplay(g:Game,style:RackStyle):DisplayPlan {
  const pastries=stocked(g,'bakery').slice(0,6)
  const trays: DisplayPlan['trays'] = Array(6).fill(null)
  // Give each design a tray, then divide busy lines over adjacent trays.
  // Do not scatter a single remaining pastry over multiple displays.
  const allocation = pastries.map(()=>1)
  for(let spare=6-pastries.length;spare>0;spare--){
    let best=-1, density=1
    for(let i=0;i<pastries.length;i++){
      const pieces=pastries[i].count/allocation[i]
      if(pieces>density){best=i;density=pieces}
    }
    if(best===-1)break
    allocation[best]++
  }
  let cursor=0
  for(let i=0;i<pastries.length;i++){
    const {product,count}=pastries[i]
    const n=allocation[i]
    for(let j=0;j<n;j++){
      trays[trayOrder[cursor++]]={product,count:Math.min(4, Math.ceil((count-j)/n))}
    }
  }

  return {shop:g.brand,trays,...displayGoods(g,style)}
}

// Only identify changes which require rendering the static scene again.
// Stock held under the counter is invisible until a shelf starts to empty.
export function visibleStock(plan:DisplayPlan) {
  return JSON.stringify([...plan.trays,...plan.shelves,plan.shirt,plan.tote].map(line=>{
    if(!line)return null
    const {product:p,count}=line
    return [p.id,p.base,p.color,p.name,p.price,p.special,p.spotlight,p.flavor,p.topping,p.edition,previousPrint(p,plan.shop)?p.printed:null,count]
  }))
}
