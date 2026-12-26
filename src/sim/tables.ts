import {validClearing} from './clearing'
import {LAYOUT_COLUMNS} from './catalog'
import {seating,type Seat} from '../world/seating'
import {clamp,preferenceRoll} from './common'
import {resolveDesign} from './design'
import type {Activity,Decor,Game,Guest,Order} from './types'

export const slotLabel = (slot: number) => String.fromCharCode(65 + Math.floor(slot / LAYOUT_COLUMNS)) + (slot % LAYOUT_COLUMNS + 1)

// Power is on the two side walls. A cord to one of the middle tables
// would cross an aisle. Use the same ports in the 3D room and editor.
export const outlets=[
  {slot:0,x:-4.88,z:-6.731},{slot:4,x:-4.88,z:-4.48},{slot:8,x:-4.88,z:-2.30},
  {slot:3,x:4.919,z:-6.49},{slot:7,x:4.919,z:-4.142},{slot:11,x:4.919,z:-2.678},
]
const wired=new Set(outlets.map(o=>o.slot))
export function placeFeatures(d:Decor,i:number){
  const item=d.layout[i],wall=wired.has(i)
  const desk=item==='stool'||item==='bistro'||item==='communal'
  return {desk,power:desk&&wall,atWindow:i<4||i%4===3,nearBar:i>=8}
}

export function floorNotes(d:Decor){
  const design=resolveDesign(d.theme,d.design)
  let powered=0,workspaces=0,furnishings=0
  for(let i=0;i<d.layout.length;i++){
    const id=d.layout[i]
    if(!id)continue
    const {desk,power}=placeFeatures(d,i)
    if(desk)workspaces+=id==='communal'?4:id==='bistro'?2:1
    if(power)powered+=id==='stool'?1:2
    if(id==='shelf'||id==='plant')furnishings+=.009
    if(!desk&&id!=='bench'&&id!=='sofa')continue
    const textile=d.pieces?.[i]?.textile??design.textile
    const soft={linen:.026,velvet:.033,leather:.016,timber:0}[textile]
    furnishings+=soft*(desk?1:1.45)
  }
  // A heavy woven rug adds a little absorption across the queue.
  if(design.aisle==='flatweave')furnishings+=.022*design.aisleWidth/1200
  // A relative response, not a prediction of sound pressure in dB.
  const hardFloor=!['planks','parquet'].includes(design.floor)
  const walls={subway:.073,brick:.032,fluted:-.023,plaster:.02,board:.015}[design.walls]
  const lining=d.theme==='fern'||d.theme==='walnut'?.81:1
  const reflect=lining*clamp(1.122+walls+(hardFloor?.053:0)-(design.rug==='none'?0:.016)-furnishings,.76,1.23)
  return {reflect,powered,workspaces}
}

// A duplex socket serves the nearest two chairs. This also follows a table
// rotated in the design studio, without changing an existing guest's choice.
function poweredChairs(d:Decor,all:Seat[]){
  const ids=new Set<string>()
  for(const {slot,x,z} of outlets){
    if(!placeFeatures(d,slot).power)continue
    const cord=(s:Seat)=>Math.hypot(s.x-x,s.z-z)
    for(const chair of all.filter(s=>s.slot===slot).sort((a,b)=>cord(a)-cord(b)).slice(0,2))ids.add(chair.id)
  }
  return ids
}
export function hasOutlet(d:Decor,o:Order|Guest,member=0){
  const chair=o.chairs?.[member]
  return !!chair&&poweredChairs(d,inventory(d)).has(chair)
}

export function sharesSmallTable(name:string,activity?:Activity){
  const working=activity==='read'||activity==='laptop'
  return preferenceRoll(name,259)<(working?.35:.69)
}

type Reservation=Pick<Guest,'chairs'|'party'|'customer'|'activity'>
function reservations(g:Game):Reservation[]{
  return [...g.guests,...g.orders.filter(o=>!o.takeaway)]
}
function inventory(d:Decor){
  return seating(d.layout,d.pieces).flatMap(f=>f.seats)
}
export function validReservations(g:Game){
  if(g.orders.some(o=>o.takeaway&&o.chairs!==undefined))return false
  const all=reservations(g)
  if(g.clearing===undefined&&!all.some(s=>s.chairs!==undefined))return true
  const seats=new Set(inventory(g.decor).map(q=>q.id))
  if(!validClearing(g,seats))return false
  let legacy=0
  for(const {party,chairs} of all){
    if(chairs===undefined){legacy+=party;continue}
    if(!Array.isArray(chairs)||chairs.length!==party||!chairs.every(id=>seats.delete(id)))return false
  }
  return legacy<=seats.size
}

// Prefer one table even when individually better chairs are free elsewhere.
// Friends face one another. Put solo guests at empty tables before pairing
// them with strangers, except at a communal table. Keep old saves playable
// by setting aside any seats reserved before individual chairs were tracked.
type Need='ordinary'|'groupTable'|'window'|'outlet'|'quiet'
export function assignSeats(g:Game,count:number,activity:Activity,need:Need='ordinary',shareSmall=true):string[]{
  if(count<1||!Number.isInteger(count))return []
  let legacy=0
  const taken=new Set<string>()
  // A reservation includes the guest still in the queue. Checking both
  // sides now avoids changing the table when the earlier drink is ready.
  const closed=new Set<number>()
  for(const r of g.clearing??[])for(const chair of r.chairs)taken.add(chair)
  for(const r of reservations(g)){
    if(!r.chairs){legacy+=r.party;continue}
    for(const id of r.chairs){
      taken.add(id)
      if(!sharesSmallTable(r.customer,r.activity))closed.add(Number(id.split('-')[0]))
    }
  }
  const all=inventory(g.decor)
  const wiredSeats=activity==='laptop'?poweredChairs(g.decor,all):null
  const unticketed=all.filter(s=>!taken.has(s.id))
  for(const s of unticketed.slice(0,legacy)){
    taken.add(s.id)
    closed.add(s.slot)
  }
  const free=unticketed.slice(legacy)
  if(free.length<count)return []
  const policy=g.house?.sharing??'shared'
  const busy=new Map<number,number>()
  for(const seat of all)if(taken.has(seat.id))busy.set(seat.slot,(busy.get(seat.slot)??0)+1)
  let best:Seat[]=[],bestScore=Infinity
  for(const lead of free){
    const id=g.decor.layout[lead.slot]
    const {desk,atWindow,nearBar}=placeFeatures(g.decor,lead.slot)
    const neighbours=busy.get(lead.slot)??0
    if(neighbours&&(policy==='private'||id!=='communal'&&(policy!=='open'||!shareSmall||closed.has(lead.slot))))continue
    if(need==='window'&&!atWindow||need==='groupTable'&&!desk||
      need==='outlet'&&!wiredSeats?.has(lead.id)||need==='quiet'&&nearBar)continue
    // Friends stay together. A couple of empty chairs across the room
    // cannot make up a table for a party of two.
    const together=free.filter(s=>s.slot===lead.slot)
    if(together.length<count)continue
    let score=neighbours?(id==='communal'?.7:4):0
    if(activity==='laptop')score+=(desk?0:8)+(wiredSeats?.has(lead.id)?0:2.1)+(nearBar?.8:0)-(id==='communal'?.25:0)
    if(activity==='read')score+=(atWindow?0:1.4)+(nearBar?1:0)+(id==='sofa'?-.44:0)
    if(activity==='call')score+=(atWindow?0:1.4)+neighbours*2.6
    if(activity==='chat')score+=id==='communal'&&count>2?-1:id==='bistro'&&count===2?-.45:0
    if(activity==='break'||activity==='phone')score+=id==='sofa'?-.25:id==='bench'?-.14:0
    const work=activity==='laptop'||activity==='read'
    score+=(work?.06:-.08)*lead.z+.03*Math.abs(lead.x)
    // Lower cost for chairs across the table. Assign the seats once upon
    // arrival, then keep them while brewing and after handing over the food.
    const cost=(s:Seat)=>s===lead?0:
      Math.hypot(s.x-lead.x,s.z-lead.z)+.42*(1+Math.cos(lead.yaw-s.yaw))
    const group=count===1?[lead]:[lead,...together.filter(s=>s!==lead)
      .sort((a,b)=>cost(a)-cost(b)).slice(0,count-1)]
    for(const s of group)score+=cost(s)
    if(score<bestScore){bestScore=score;best=group}
  }
  return best.map(s=>s.id)
}

export function wouldShare(g:Game,chairs:string[]){
  if(!chairs.length)return false
  const slot=chairs[0].split('-')[0]
  return reservations(g).some(q=>q.chairs?.some(id=>id.split('-')[0]===slot))
}

export function seatSlot(o:Order|Guest,member=0){
  const chair=o.chairs?.[member]
  return chair===undefined?-1:Number(chair.split('-')[0])
}
export function focusSpot(g:Game,o:Order|Guest,noise:number){
  const slot=seatSlot(o)
  if(slot<0)return {noise,stay:1}
  const {desk,nearBar}=placeFeatures(g.decor,slot)
  const hot=g.weather==='Heat'&&placeFeatures(g.decor,slot).atWindow&&g.decor.theme!=='walnut'
  const stay=(o.activity==='laptop'?hasOutlet(g.decor,o)?1.09:desk?.84:.62:1)*(hot?.83:1)
  const machine=nearBar&&g.orders.some(t=>t.status==='making'&&
    (t.ingredients.beans||t.ingredients.decaf||g.products.find(p=>p.id===t.items[0]?.productId)?.base==='smoothie'))
  const disturbance=nearBar&&machine?.149:slot<4?-.069:0
  return {noise:clamp(noise+disturbance,0,1),stay}
}
