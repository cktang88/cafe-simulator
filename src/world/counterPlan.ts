import {trayOrder,type DisplayPlan,type Facing} from './retailPlan'

// The domes and the case share the same batch. Pull extras only when a
// matching piece stays in the case, then consolidate the remaining trays.
// Keep one ticket for a product whether it occupies one or several trays.
export function counterPlan(plan:DisplayPlan){
  const offers=new Map<Facing['product'],number>()
  for(const i of trayOrder){
    const line=plan.trays[i]
    if(!line)continue
    const {product,count}=line
    offers.set(product,(offers.get(product)??0)+count)
  }

  const trays:DisplayPlan['trays']=Array(6).fill(null)
  const tickets:DisplayPlan['trays']=Array(6).fill(null)
  const stands:(Facing|null)[]=[null,null]
  let next=0,cursor=0
  for(const [product,stock] of offers){
    let left=stock
    if(next<stands.length&&stock>1){
      // The long edges of two crescents nest inside the dome. Leave
      // a little more room around taller bakes for glaze and toppings.
      const capacity=['croissant','cookie','brownie'].includes(product.base)?2:1
      const count=Math.min(stock-1,capacity)
      stands[next++]={product,count}
      left-=count
    }
    tickets[trayOrder[cursor]]={product,count:left}
    do{
      trays[trayOrder[cursor++]]={product,count:Math.min(4,left)}
      left-=4
    }while(left>0)
  }
  return {trays,stands,tickets,used:cursor}
}
