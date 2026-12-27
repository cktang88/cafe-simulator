import {canPaint} from '../paint'
import * as T from 'three'
import type {Game,Order} from '../sim'
import {slip} from './orderSlip'
import {amountDue} from '../sim/cupCheck'
import {dispose,group,shade} from './build'
import {carryOrder,type Parcel} from './carryOrder'
import {registerPosition} from './places'

const surface=registerPosition[1]
type Ticket={root:T.Group;item:Parcel;slot:number;chit:T.Group;due:number}

function landing(item:Parcel,slot:number,target:T.Vector3){
  const kind=item.userData.kind
  // Leave the bullnose clear. A narrow cup sits closer to the guest than
  // the broad edge of a carrier or folded bag.
  const z=kind==='cup'?-.38:-.31
  const x=kind==='cup'?.13:kind==='bag'?.151:.014
  if(slot===2){target.set(.216,surface,.102);return}
  target.set(slot?Math.min(.572,x+.435):x,surface,z)
}

function measure(item:Parcel){
  const kind=item.userData.kind
  item.rotation.y=kind==='cup'?-.12:kind==='bag'?.158:0
  const bounds=new T.Box3().setFromObject(item,true)
  item.position.y=-bounds.min.y
  return bounds
}

function setOut(parent:T.Group,g:Game,order:Order,slot:number){
  const item=carryOrder(g,order)
  if(!item)return
  const root=group(parent)
  root.name='pickup-'+order.id
  root.userData.ticket=order.id
  landing(item,slot,root.position)
  const bounds=measure(item)
  const {x,y,z}=bounds.getSize(new T.Vector3())
  root.userData.pickup={width:Math.max(.156,x+.04),height:Math.max(.139,y+.019),depth:z+.169}
  root.add(item)
  if(canPaint())shade(root,0,0,0,x*1.31+.027,z*1.31+.027,.76,.68)
  const chit=slip(root,order,bounds.max.z+.07)
  root.traverse(o=>o.userData.noBake=true)
  return {root,item,slot,chit,due:amountDue(order)}
}

// Two places on the guest edge and one on the barista side. Selecting
// another name must never swap out a physical drink. A handoff keeps its
// shape, branded wrapper and drink layers. Remakes simply clear the spot.
export function pickupStand(parent:T.Group,g:Game){
  const placed=new Map<Order,Ticket>()
  function sync(_selected?:Order,aside?:Order,paid:Order[]=[]){
    const ready=g.orders.filter(o=>o.status==='ready'||o.status==='packed')
    // Once set down, hold the spot until pickup. Restoring the item
    // from the same order also preserves late price corrections.
    const show=[...placed.keys()].filter(o=>ready.includes(o)||paid.includes(o))
    for(const order of [...ready,...paid])if(show.length<3&&!show.includes(order))show.push(order)
    for(const [order,t] of placed){
      if(show.includes(order))continue
      dispose(t.root)
      placed.delete(order)
    }
    const side=aside&&show.includes(aside)?aside:show[1]??(paid.includes(show[0])?show[0]:undefined)
    const open=new Set([0,1,2])
    for(const t of placed.values())open.delete(t.slot)
    for(const order of show){
      const old=placed.get(order)
      if(old){
        if(old.due!==amountDue(order)){
          const z=old.chit.position.z
          dispose(old.chit)
          old.chit=slip(old.root,order,z)
          old.due=amountDue(order)
        }
      }else{
        const slot=order===side&&open.has(1)?1:open.values().next().value!
        open.delete(slot)
        const t=setOut(parent,g,order,slot)
        if(t)placed.set(order,t)
      }
    }
  }
  function take(order:Order,immediateSlot?:0|1){
    const t=placed.get(order)
    // Staff can finish and collect payment during a single simulation
    // tick. Place the order directly in the reach pose in that case.
    if(!t&&immediateSlot!==undefined&&![...placed.values()].some(old=>old.slot===immediateSlot)){
      const item=carryOrder(g,order)
      if(!item)return
      measure(item)
      const target=new T.Vector3()
      landing(item,immediateSlot,target)
      item.position.add(target)
      return item
    }
    if(!t)return
    placed.delete(order)
    const {item,root}=t
    item.position.add(root.position)
    item.removeFromParent()
    dispose(root)
    return item
  }
  return {sync,take,dispose:()=>{
    for(const t of placed.values())dispose(t.root)
    placed.clear()
  }}
}
