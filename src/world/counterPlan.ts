import type {DisplayPlan,Facing} from './retailPlan'

// A cloche and the main case share the same batch. Only move extras once
// there is a matching piece in the case. Keep the price ticket of a
// cleared tray off the glass, and leave sold-out tickets in their slots.
export function counterPlan(plan:DisplayPlan){
  const trays=plan.trays.map(line=>line&&{...line})
  const offers=new Map<Facing['product'],number[]>()
  for(const i of [3,4,5,0,1,2]){
    const line=trays[i]
    if(!line?.count)continue
    const slots=offers.get(line.product)??[]
    slots.push(i)
    offers.set(line.product,slots)
  }
  const stands:(Facing|null)[]=[null,null]
  let next=0
  for(const [product,slots] of offers){
    const stock=slots.reduce((sum,i)=>sum+trays[i]!.count,0)
    if(stock<2)continue
    // Two crescents lie parallel to one another. Round flat pastries can
    // sit side by side. Leave larger bakes room for toppings and icing.
    const capacity=['croissant','cookie','brownie'].includes(product.base)?2:1
    const count=Math.min(stock-1,capacity)
    stands[next++]={product,count}
    for(let j=0;j<count;j++){
      const slot=slots.reduce((a,b)=>(trays[a]?.count??0)>(trays[b]?.count??0)?a:b)
      if(--trays[slot]!.count===0)trays[slot]=null
    }
    if(next===stands.length)break
  }
  return {trays,stands}
}
