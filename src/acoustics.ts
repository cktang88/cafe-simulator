import {activityNow, atmosphere} from './sim/house'
import {floorNotes} from './sim/tables'
import {clamp} from './sim/common'
import type {Game} from './sim/types'
import {seating, type Point} from './world/seating'

export const layers=['closed','room','conversation','typing','call','shower'] as const
export type Layer=typeof layers[number]
export type Levels=Record<Layer,number>
export type Focus='floor'|'paused'|'office'|'talk'|'prep'
export type Listener={place:string;eye:Point;front:Point}
type Source=Point & {weight:number;customer:string}
type Sources=Record<'conversation'|'typing'|'call',Source[]>
export type RoomMix={place:string;levels:Levels;sources:Sources}
export type Field={gain:number;pan:number;cutoff:number}

export function quietRoom():RoomMix{
  return {place:'floor',levels:{closed:.77,room:0,conversation:0,typing:0,call:0,shower:0},
    sources:{conversation:[],typing:[],call:[]}}
}

// Keep a party at the midpoint of their chairs, including rotated furniture.
// A customer who reserved a chair but is still at the till isn't typing yet.
export function roomMix(g:Game,place:string,focus:Focus='floor'):RoomMix{
  const {levels,sources}=quietRoom()
  const back=place==='kitchen'||place==='stock'
  const live=g.phase==='open'||g.phase==='closing'
  const focusGain={floor:1,paused:.33,office:.42,talk:.46,prep:.51}[focus]
  // The windows face the street and the corner of the block.
  if(g.weather==='Rain')levels.shower=back?.44:.78
  if(live){
    const {seated,queue,conversations,calls,laptops,prep,noise}=atmosphere(g)
    const people=seated+queue
    const reflect=floorNotes(g.decor).reflect
    const quiet=g.house?.sound==='quiet'?.51:1
    const voices=conversations*quiet*reflect
    const distance=back?.17:place==='floor'?1:.76
    // A single person coming in for takeout should not sound like a crowd.
    // The diffuse bed also contains dishes and a distant espresso machine.
    const bustle=voices+calls*.48+queue*.28
    levels.closed=people?.54:.77
    if(people>1&&bustle)levels.room=distance*Math.min(.89,(.09+.074*people+.12*prep+.28*noise)*Math.min(1,bustle))
    if(voices)levels.conversation=distance*Math.min(.94,.48*voices+.08*Math.min(1,voices))
    if(calls)levels.call=distance*Math.min(.88,.67+.12*(calls-1))*reflect
    if(laptops)levels.typing=distance*Math.min(.95,.51+laptops*.21)

    if(conversations||calls||laptops){
      const seats=seating(g.decor.layout,g.decor.pieces).flatMap(f=>f.seats)
      for(const guest of g.guests){
        const what=activityNow(g,guest)
        if(what!=='chat'&&what!=='call'&&what!=='laptop')continue
        const layer=what==='chat'?'conversation':what==='call'?'call':'typing'
        const positions=seats.filter(s=>guest.chairs?.includes(s.id))
        let x=0,z=0
        for(const seat of positions){x+=seat.x;z+=seat.z}
        if(positions.length){x/=positions.length;z/=positions.length}
        else z=-4 // legacy saves with capacity reservations but no individual chairs
        const weight=what==='chat'?Math.max(1,guest.party-1)*(guest.lowVoices?.27:1):1
        sources[layer].push({x,z,weight,customer:guest.customer})
      }
    }
  }
  for(const key of layers)levels[key]=clamp(levels[key]*focusGain,0,1)
  return {place,levels,sources}
}

export function defaultListener(place:string):Listener{
  const eye=place==='bar'?{x:-1.57,z:1.03}:place==='tea'?{x:.14,z:2.864}:{x:0,z:1.38}
  return {place,eye,front:{x:0,z:place==='tea'?1:-1}}
}

export function listenFrom(place:string,eye:Point,front:Point):Listener{
  const n=Math.hypot(front.x,front.z)
  return {place,eye:{x:eye.x,z:eye.z},front:n>.001?{x:front.x/n,z:front.z/n}:{x:0,z:-1}}
}

// A compact equal-power stereo field. Nearby sources have more presence.
// Looking away reduces the high end, while a wall cuts it more steeply.
export function direction({eye,front}:Listener,point:Point):Field{
  const x=point.x-eye.x,z=point.z-eye.z
  const distance=Math.hypot(x,z)
  const near=Math.max(.82,distance)
  const side=(z*front.x-x*front.z)/near
  const behind=Math.max(0,-(x*front.x+z*front.z)/near)
  return {
    pan:side*.84/(1+.039*distance),
    gain:(.27+1.33/(1+.17*distance+.013*distance*distance))*(1-.13*behind),
    cutoff:clamp(18300/(1+.148*distance+1.56*behind),2000,17400),
  }
}

const clear:Field={pan:0,gain:1,cutoff:19500}
const partition:Field={pan:0,gain:1,cutoff:1380}
type Actor={visible:boolean;userData:{
  customer?:string;activity?:string;pastime?:string;checking?:boolean;interrupted?:boolean;tableVoice?:number;drinking?:number;typing?:number
}}
// Only retain numbers, never a reference to a Three.js actor or a scene.
// Guests beyond the cast budget keep the simulation's ordinary sound.
// Sampling a held pose could pin a caller in the middle of a long pause.
export function tableGains(actors:readonly Actor[],moving:boolean){
  const gains=new Map<string,number>()
  for(const {visible,userData:d} of actors){
    const name=d.customer
    if(!name)continue
    let level=0
    if(d.activity==='seated'&&d.pastime&&!d.checking&&!d.interrupted){
      level=1
      if(moving&&visible&&d.tableVoice!==undefined){
        const voice=Math.min(1,1.4*d.tableVoice)
        if(d.pastime==='laptop')level*=(1-.94*(d.drinking??0))*(d.typing??1)
        if(d.pastime==='call')level=.065+.935*voice
        if(d.pastime==='chat')level=.36+.64*voice
      }
    }
    gains.set(name,Math.max(level,gains.get(name)??0))
  }
  return gains
}

export function fieldFor(mix:RoomMix,layer:Layer,listener?:Listener,gains?:ReadonlyMap<string,number>):Field{
  if(layer==='closed')return clear
  const back=mix.place==='kitchen'||mix.place==='stock'
  if(back)return layer==='shower'?{pan:.26,gain:1,cutoff:3900}:partition
  const head=listener?.place===mix.place?listener:defaultListener(mix.place)
  if(layer==='room')return clear
  if(layer==='shower'){
    const front=direction(head,{x:head.eye.x,z:-8})
    const side=direction(head,{x:5,z:head.eye.z})
    const total=front.gain+side.gain
    return {pan:.65*(front.pan*front.gain+side.pan*side.gain)/total,gain:.8*Math.max(front.gain,side.gain),cutoff:7600}
  }
  const sources=mix.sources[layer]
  if(!sources.length)return clear
  // Use the energy-weighted apparent direction of each ensemble. This
  // bounds audio cost, even with all twelve furniture bays fully occupied.
  let power=0,weight=0,pan=0,cutoff=0
  for(const p of sources){
    const field=direction(head,p)
    const presence=gains?.get(p.customer)??1
    const energy=p.weight*field.gain*field.gain*presence*presence
    power+=energy
    pan+=energy*field.pan
    cutoff+=energy*field.cutoff
    weight+=p.weight
  }
  return power?{pan:pan/power,gain:Math.sqrt(power/weight),cutoff:cutoff/power}:{...clear,gain:0}
}
