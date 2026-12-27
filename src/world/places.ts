import {resetSlot} from '../sim/clearing'
import {resolveDesign} from '../sim/design'
import type {Game} from '../sim/types'
import type {BackBay} from './backView'
import {seating} from './seating'
import type {View} from './room'

export type Spot = 'espresso'|'tea'|'staff'|'bakery'|'menu'|'merch'|'register'|'stock'|'studio'|
  'hours'|'water'|'passage'|'floor'|'decor'|BackBay|`clear:${number}`|`guest:${string}`|`ticket:${string}`
type Box=[name:Spot,x:number,y:number,z:number,w:number,h:number,d:number]
type Point={x:number,y:number,z:number}
type Actor={visible:boolean,position:Point,userData:{
  customer?:string,member?:number,activity?:string,work?:string,ticket?:string,
  pickup?:{width:number;height:number;depth:number}
}}
export const waterPoint=[2.943,.92,.005] as const
export const registerPosition=[.98,1.036,.025] as const
// x, plate height above the worktop, z. Keep all three handoff spots clear.
export const pastryStands=[[-.67,.171,-.329],[.844,.146,-.308]] as const
export const specialBoard=[-.372,.27,-.345] as const
export const serviceDoorPosition=[-4.814,1.35,2.661] as const
const shop:Box[]=[
  ['passage',...serviceDoorPosition,.21,2.17,1.21],
  ['hours',0,1.42,-7.97,2,2.85,.19],
  ['water',...waterPoint,.956,.991,.684],
  ['bakery',1.755,1.29,-.022,1.15,1.07,.65],
  ['register',registerPosition[0],registerPosition[1]+.16,registerPosition[2],.318,.32,.221],
  ['espresso',-1.607,1.258,0,2.17,.951,.864],
  ['tea',.149,1.202,3.834,1.705,.783,.858],
  ['menu',.09,2.237,4.111,3.278,1.237,.348],
  ['stock',2.954,1.654,3.985,2.51,2.04,.628],
  ['stock',-3.108,1.654,3.985,2.496,2.04,.628],
  ['stock',-4.695,1.643,.203,.579,2.111,3.143],
]
const counter:Box=['register',.22,1.242,-.006,1.376,.696,.783]
const displays:Box[]=[
  ['menu',specialBoard[0],registerPosition[1]+specialBoard[1],specialBoard[2],.258,.232,.045],
  ...pastryStands.map(([x,y,z]):Box=>['bakery',x,registerPosition[1]+y+.041,z,.244,.217,.244]),
]
const back:Box=['floor',0,1.25,2.408,1.18,2.198,.177]
const stock:Box[]=[
  back,['desk',.25,1.106,-2.138,2.179,1.37,.691],
  ['baking',-1.938,.849,.02,.665,.635,2.16],
  ['roastery',-1.964,1.579,-1.442,.657,1.298,1.015],
  ['supplies',-1.94,1.402,.104,.741,.411,2.113],
  ['roastery',-1.94,1.852,.098,.741,.473,2.11],
  ['dairy',2.022,1.877,-.174,.557,.537,1.85],
  ['produce',2.022,1.115,-.174,.557,.996,1.85],
]
const kitchen:Box[]=[
  back,['oven',2.053,1.372,-.099,.71,1.598,1.435],
  ['bench',0,1.05,.672,2.621,.232,.641],
  ['rack',-1.957,1.322,-1.066,.793,1.926,1.54],
  ['bakery',.1,1.162,-2.063,2.582,1.179,.848],
]

// Nearest intersection of the centre ray with a small number of useful
// surfaces. Keep interaction independent of how the renderer batches meshes.
// No raycasts through hundreds of thousands of individual pastry triangles.
function hit(o:Point,d:Point,[,x,y,z,w,h,l]:Box,max:number){
  let near=0,far=max
  const slab=(p:number,v:number,half:number)=>{
    if(Math.abs(v)<1e-7)return Math.abs(p)<=half
    const a=(-half-p)/v,b=(half-p)/v
    near=Math.max(near,Math.min(a,b))
    far=Math.min(far,Math.max(a,b))
    return far>=near
  }
  return slab(o.x-x,d.x,w*.5)&&slab(o.z-z,d.z,l*.5)&&slab(o.y-y,d.y,h*.5)?near:Infinity
}

export function makePicker(view:View,g:Game){
  const dining=view!=='stock'&&view!=='kitchen'
  const zones=view==='stock'?stock:view==='kitchen'?kitchen:[...shop]
  const tables=new Map<Box,number>()
  if(dining){
    if(resolveDesign(g.decor.theme,g.decor.design).retail!=='none')zones.push(['merch',-4.715,1.553,-3.215,.536,2.106,2.92])
    for(const {slot,x,z,seats,item} of seating(g.decor.layout,g.decor.pieces)){
      const decor=!seats.length
      const size=item==='communal'||item==='sofa'?1.584:decor?.782:1.199
      const zone:Box=[decor?'studio':'decor',x,decor?1.006:.593,z,size,decor?1.913:1.139,size]
      zones.push(zone)
      if(!decor)tables.set(zone,slot)
    }
  }
  return (origin:Point,dir:Point,actors:Actor[]=[])=>{
    let spot:Spot|null=null,range=3.18
    const consider=(box:Box)=>{
      const t=hit(origin,dir,box,range)
      if(t<range){
        const slot=tables.get(box)
        spot=slot!==undefined&&g.clearing?.some(p=>resetSlot(p)===slot)?`clear:${slot}`:box[0]
        range=t
      }
    }
    if(dining)for(const display of displays)consider(display)
    const targetingDisplay=!!spot
    for(const box of zones){
      // The rinser end of the espresso zone is an oversized convenience
      // target. Its air space would otherwise mask the left-hand dome.
      if(targetingDisplay&&box[0]==='espresso')continue
      consider(box)
    }
    if(dining)for(const actor of actors){
      if(!actor.visible)continue
      const {customer,activity,ticket,pickup}=actor.userData
      const {x,y,z}=actor.position
      if(pickup&&ticket&&g.orders.some(o=>o.id===ticket&&o.status==='ready')){
        const {width,height,depth}=pickup
        consider(['ticket:'+ticket as Spot,x,y+height*.5,z+.058,width,height,depth])
      }
      if(!customer)continue
      if(actor.userData.work){
        consider(['staff',x,1.34,z,.518,1.028,.484])
      }else if(activity==='seated'&&g.guests.some(q=>q.customer===customer)){
        consider(['guest:'+customer as Spot,x,1.045,z,.545,.805,.55])
      }else if(activity==='waiting'){
        const ticket=g.orders.find(o=>o.customer===customer)
        if(ticket)consider(['ticket:'+ticket.id as Spot,x,1.287,z,.633,1.115,.572])
      }
    }
    // The broad register target is a convenience for an empty worktop.
    // Allow a more specific cup or name slip to be selected through it.
    if(dining&&!targetingDisplay&&!(spot as Spot|null)?.startsWith('ticket:'))consider(counter)
    return spot as Spot|null
  }
}
