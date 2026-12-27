import type {Game,Order,Product} from '../sim'
import type {CrewJob} from './crew'
import type {Lens} from './lens'
import {activeCup,cupRecipe} from './activeCup'
import {barX,teaX,teaZ,bakeSlot,assembleAtBar,needsWand,usesBlender} from './servicePoints'

type Point=[number,number,number]
type Angle={eye:Point;target:Point;fov:number}

// Move the operator behind the active display tray. The two rows share
// a camera so the entire transfer from a top shelf to a carton stays in view.
const display=(x:number):Angle=>({eye:[x-.056,1.624,1.268],target:[x,1.349,.346],fov:56})
export const atCase=(station:ServiceView|'')=>station==='case'||station==='middle'||station==='far'

// Keep the same lens for dose, extraction and milk. A fixed angle also
// lets the renderer reuse the depth of the stationary counter and glass.
const angles={
  espresso:{eye:[barX-1.263,1.85,1.445],target:[barX,1.296,.408],fov:48},
  groups:{eye:[barX-.208,1.608,1.313],target:[barX-.028,1.164,.177],fov:49},
  bench:{eye:[teaX+.081,1.581,teaZ-.962],target:[teaX+.052,1.174,teaZ-.142],fov:54},
  motor:{eye:[teaX-.672,1.72,teaZ-1.12],target:[teaX-.708,1.164,teaZ-.178],fov:52},
  case:display(1.448),middle:display(1.798),far:display(1.953),
  tea:{eye:[teaX-1.222,1.784,teaZ-1.18],target:[teaX+.036,1.203,teaZ-.273],fov:47},
  blender:{eye:[teaX+.33,1.84,teaZ-1.315],target:[teaX-.903,1.242,teaZ-.312],fov:47},
  payment:{eye:[.625,1.576,1.012],target:[.929,1.254,.108],fov:46},
  till:{eye:[1.903,1.762,1.799],target:[.803,1.302,.332],fov:48},
  pastry:{eye:[2.868,1.735,1.565],target:[1.679,1.319,.54],fov:47},
} satisfies Record<string,Angle>
export type ServiceView=keyof typeof angles
type Duty=(o:Order)=>CrewJob|undefined

// A cluster of arrivals can reserve the register until the next tap.
// The order on the terminal may differ from the pinned receipt.
export function ownerCheckout(g:Game){
  let first
  for(const o of g.orders){
    if(o.checkoutAt===undefined||o.till||g.time>=o.checkoutAt)continue
    if(!first||o.checkoutAt<first.checkoutAt!)first=o
  }
  return first
}

// The selected ticket takes priority. A customer who has not yet paid
// shouldn't pull the camera away from another cup already in production.
export function watchTicket(g:Game,selected?:Order){
  const making=(o:Order)=>o.status==='making'
  const ringing=(o:Order)=>!!o.till&&o.checkoutAt!==undefined
  const order=selected&&(making(selected)||ringing(selected))?selected:
    g.orders.find(making)??g.orders.find(ringing)??selected
  // A ticket can wait for the owner's hands while they work on the
  // previous cup. Follow the active equipment until this one starts.
  if(order?.assigned==='player'&&order.bar&&!activeCup(order,g.time)&&order.bar.some(j=>j.from>g.time)){
    return g.orders.find(o=>o.assigned==='player'&&activeCup(o,g.time))??ownerCheckout(g)??order
  }
  if(!order||order.status==='waiting'&&!ringing(order))return ownerCheckout(g)??order
  return order
}

export function watchedStep(o:Order,time:number){
  const active=activeCup(o,time)
  if(active||!o.bar||o.status!=='making')return active
  // Stay on the actual last cup through callout. Mixed rounds can be
  // scheduled in a different order from the guest's printed ticket.
  let last
  for(const j of o.bar){
    if(j.from>time)return
    if(!last||j.to>last.to)last=j
  }
  return last
}

export function ownerBench(order:Order,cup:number,p:Product){
  if(usesBlender(p))return 'motor'
  if(needsWand(p)||assembleAtBar(order,cup,p))return 'groups'
  return p.base==='filter'||!p.ingredients.beans&&!p.ingredients.decaf?'bench':'groups'
}

export function serviceView(g:Game,selected:Order|undefined,duty:Duty):ServiceView{
  const order=watchTicket(g,selected)
  if(order&&!order.till&&order.checkoutAt!==undefined)return 'payment'
  const counter=order&&duty(order)
  if(counter){
    const {x,z}=counter.at
    if(z>2)return x<-.4?'blender':'tea'
    if(x>1.2)return 'pastry'
    if(x>0)return 'till'
    return 'espresso'
  }
  // Operator views show the owner's hands. Keep the same lens on
  // a drink unless the recipe moves to a different bench.
  if(order){
    const owner=order.assigned==='player'
    const step=watchedStep(order,g.time)
    // Bookings on a mixed round retain the receipt's line order.
    // In a gap, face the first step to start, even on another line.
    let next
    if(!step&&order.bar)for(const j of order.bar){
      if(j.from>g.time&&(!next||j.from<next.from))next=j
    }
    const cup=step?.cup??next?.cup??0
    const p=cupRecipe(g,order,cup)
    if(step?.tool==='pack'||p&&!p.temp){
      if(!owner)return 'pastry'
      const column=p?.category==='bakery'?bakeSlot(g,p)%3:0
      return column===1?'middle':column===2?'far':'case'
    }
    if(step&&(step.tool==='grind'||step.tool==='group'||step.tool==='steam'))return 'groups'
    if(owner&&p){
      if(step?.tool==='whisk'&&step.lane)return 'bench'
      return ownerBench(order,cup,p)
    }
    if(p&&usesBlender(p))return 'blender'
    if(step?.tool==='filter'||step?.tool==='tea'||step?.tool==='whisk'||step?.tool==='assemble')return 'tea'
    if(p?.temp&&!p.ingredients.beans&&!p.ingredients.decaf)return 'tea'
    if(order.assigned==='player')return 'groups'
  }
  return 'espresso'
}

type CameraRig=Pick<Lens,'camera'|'config'>
export function watchService(l:CameraRig,station:ServiceView,w:number,h:number,level=0){
  const c=l.camera
  const {eye,target,fov}:Angle=angles[station]
  const slipBelow=w<=760&&(h>560||w<h)
  // On phones both the caption and the ticket sit below the work.
  // Widen vertically to preserve both hands in the narrower crop.
  let x=slipBelow?-.024:w<=760?.188:w<=920?.126:.058
  let y=slipBelow?Math.min(.192,Math.max(atCase(station)?.15:.118,.386-154/h)):0
  let zoom=1
  if(station==='groups'||station==='motor'){
    // Fit the span from the grinder fork to the steam jug, or the
    // staggered smoothie glasses to the motor. Leave the receipt
    // and the guest portraits outside that span.
    const rail=slipBelow?0:w<761?262:w<=920?290:w<=1070?321:Math.min(442,Math.max(355,w*.3))
    const guests=w<=920||h<=560?63:203+.0345*w
    const motor=station==='motor'
    // On a two- or one-group machine the leftmost measured pitcher
    // sits further out than the grinder handle.
    const span=motor?.965:Math.max(.819,.623+.168*level)
    zoom=Math.max(motor&&h<=560?1.332:1,span*h/Math.max(w-rail-guests-32,(motor?.374:.41)*w))
    x=(rail-guests)/(2*w)+(motor?-.032:level===2?.02:-.006)
    y=motor?(slipBelow?Math.max(.158,y):h<=560?-.022:.029):
      slipBelow?Math.max(.153,y-.022):h<=560?.047:.055
  }else if(station==='payment'){
    zoom=1.07
    y=slipBelow?Math.max(.152,y):h>560?.043:0
  }else if(atCase(station)&&!slipBelow){
    zoom=1.134
    y=h>560?.069:.047
  }else if(station==='bench'){
    if(slipBelow)y=Math.max(.154,y)
    else{
      zoom=h>560?1.132:1.31
      y=h>560?.047:0
    }
  }
  c.position.set(...eye)
  c.lookAt(...target)
  const expanded=(scale:number)=>2*Math.atan(Math.tan(fov*Math.PI/360)*scale)*180/Math.PI
  c.fov=slipBelow?Math.max(expanded(zoom),Math.min(90,Math.max(66,51/c.aspect))):
    expanded(Math.max(zoom,1.22/c.aspect))
  c.setViewOffset(w,h,w*x,h*y,w,h)
  c.updateProjectionMatrix()
  l.config.focus.value=Math.hypot(eye[0]-target[0],eye[1]-target[1],eye[2]-target[2])
  l.config.aperture.value=1.28
}
