import {character,hurry} from '../sim/dialogue'
import type {Order} from '../sim/types'

// Read the service result once at collection. A future comment at the
// table, a different day's order and the eventual tip can't change it.
export function parting(order:Order,rating:number){
  const impatient=hurry(order)&&rating<=3
  const relieved=order.remedy==='remake'&&rating>=4
  const disappointed=order.remedy==='credit'?.27:order.concern&&!order.remedy?.79:
    rating<=2?.65:rating===3?.23:0
  const quiet=character(order)==='reserved'||order.activity==='call'
  const warm=rating>=4&&disappointed===0
  return {
    disappointed,
    impatient,
    smile:!warm?0:quiet?.43:relieved||order.engaged||order.regular?1:rating===5?.91:.68,
    nod:relieved?.185:warm?quiet?.079:.137:impatient?.022:.063,
    words:impatient?.39:quiet?.46:relieved?.73:.62,
  }
}
