import {canPaint} from '../paint'
import * as T from 'three'
import type {Game,Order} from '../sim'
import {lineRequest} from '../sim/round'
import {amountDue} from '../sim/cupCheck'
import {box,canvasTex,dispose,group,mat,plane,shade} from './build'
import {carryOrder,type Parcel} from './carryOrder'
import {registerPosition} from './places'

const surface=registerPosition[1]
type Ticket={root:T.Group;item:Parcel;slot:number;chit:T.Group;due:number}

// Print the checkout price. A one-cup credit can change it after plating.
function slip(root:T.Group,order:Order,z:number){
  const paper=mat(0xfff4da,.85)
  const chit=group(root,0,0,z,order.takeaway?-.061:.044)
  box(chit,paper,0,.00056,0,.079,.001,.096)
  if(!canPaint())return chit
  const ink=mat(0xfff7e7,.86)
  ink.map=canvasTex(316,384,c=>{
    c.fillStyle='#fffcef'
    c.fillRect(0,0,316,384)
    c.fillStyle='#574c46'
    c.textAlign='center'
    c.font='600 23px "DM Sans Variable", sans-serif'
    c.fillText(order.takeaway?'TO GO':'DINE IN',158,45)
    c.fillRect(22,64,272,2)
    c.fillRect(22,173,272,2)
    c.save()
    c.rotate(-.04)
    c.fillStyle='#1e323d'
    c.font='bold 83px "Caveat Variable", cursive'
    c.fillText(order.customer,149,144,270)
    c.restore()
    c.textAlign='left'
    const step=Math.min(35,124/order.items.length)
    c.font=Math.min(23,Math.floor(step*.82))+'px monospace'
    for(const [i,row] of order.items.entries()){
      const modifier=lineRequest(order,i)
      const y=181+step*(i+.89)
      c.textAlign='left'
      c.fillText(row.qty+' '+row.name,22,y,modifier?163:272)
      if(modifier){
        c.textAlign='right'
        c.fillText(modifier,294,y,98)
      }
    }
    c.font='23px monospace'
    c.fillRect(22,315,272,2)
    c.textAlign='right'
    if(order.paid!==undefined){c.textAlign='left';c.fillText('PAID',22,352);c.textAlign='right'}
    c.fillText('$'+amountDue(order).toFixed(2),294,352)
  })
  plane(chit,ink,0,.0012,0,.079,.096,-Math.PI/2)
  return chit
}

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
