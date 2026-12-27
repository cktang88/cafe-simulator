import type {Activity,Reply} from '../sim/types'
import {MathUtils,type Group,type Vector3} from 'three'
import type {Seat} from './seating'

// A wrist needs time to accelerate when the guest changes their mind.
// Use the exact critically damped step so a sparse crowd update covers
// the same arc as foreground frames. A paused refocus snaps into place.
export function settle(rate:number){
  let speed=0
  return (value:number,target:number,dt:number)=>{
    if(!dt){speed=0;return target}
    if(value===0||value===1)speed=0
    const offset=value-target
    const drag=Math.exp(-rate*dt),change=(speed+rate*offset)*dt
    speed=(speed-rate*change)*drag
    return target+(offset+change)*drag
  }
}

export type TableMoment={
  drink?:Group
  snack?:import('./snack').Snack
  checking?:boolean
  atPass?:boolean
  visitProgress?:number
  visitRate?:number
  drinking?:number
  carry?:import('./carryOrder').Parcel
  parting?:ReturnType<typeof import('./goodbye').parting>
  pastime?:Activity
  packing?:{prop:'laptop'|'read',angle:number,immediate:boolean,routine?:boolean,collect?:number,leaving?:boolean}
  tableTime?:number
  turn?:ReturnType<typeof speaker>
  interrupted?:boolean
  attentionToOwner?:number
  company?:boolean
  tableVoice?:number
  typing?:number
  customer?:string
  partySize?:number
  member?:number
  partner?:number
  lookStep?:number
  eyeLine?:Vector3
  partnerEyes?:Vector3
  main?:boolean
  reply?:Reply
  replyAge?:number
  replyStrength?:number
  engaged?:boolean
  quiet?:boolean
  furniture?:string
  oval?:boolean
  seat?:string
  seatHeight?:number
}

// A fresh answer can be shorter than the story it follows. Vary each
// boundary independently, leaving enough space for a brief response.
// Indexing by time keeps the same speaker after a skip or a dropped frame.
function variation(index:number){
  let n=Math.imul(index+341,0x9e3779b9)
  n=Math.imul(n^(n>>>16),0x21f0aaad)
  return ((n^(n>>>15))>>>0)/4294967296
}

const phrase=2.48
const boundary=(n:number)=>phrase*n+1.58*(variation(n)-.5)
const exchanges=[[],[0],[0,1],[0,1,0,2,1,2],[0,1,0,2,3,2,1,3]]
function participant(turn:number,size:number){
  // In a group, the first person can respond to a friend before someone
  // else joins in. Rotate the roles so the same two don't always start.
  const sequence=exchanges[size]
  if(!sequence?.length)return 0
  const cycle=Math.floor(turn/sequence.length)
  const place=sequence[turn-cycle*sequence.length]
  const offset=size>2?cycle:0
  return ((place+offset)%size+size)%size
}

const smooth=MathUtils.smoothstep
function pulse(t:number,center:number,width:number){
  return 1-smooth(Math.abs(t-center),0,width)
}

// Each party shares a clock, independent of when anyone reached the chair.
export function speaker(time:number,size:number){
  let turn=Math.floor(time/phrase)
  if(time<boundary(turn))turn--
  else if(time>=boundary(turn+1))turn++
  const start=boundary(turn),end=boundary(turn+1)
  const beat=time-start
  const rest=variation(turn+53)
  const duration=(end-start)*(rest>.89 ? .65:.95-.068*rest)
  const pace=variation(turn+91)
  const voice=smooth(beat,.02,.16)*(1-smooth(beat,duration-.18,duration))
  const emphasis=duration*(.29+.37*pace)
  const gesture=voice*pulse(beat,emphasis,.48+.31*rest)
  // A listener may nod just after a point is made. Leave other phrases
  // unacknowledged and let the eyes lead the next speaker's first words.
  const nod=rest<.42?0:pulse(beat,Math.min(emphasis+.38,end-start-.25),.25)
  // During a longer answer the speaker can look away briefly to think.
  // On other turns the listener may follow an expressive hand downward.
  const attention=variation(turn+187)
  const recall=duration>1.52&&attention<.38?pulse(beat,.44,.396):0
  const follow=attention>.61&&rest<.87?pulse(beat,emphasis+.098,Math.min(.428,duration-emphasis-.099)):0
  return {member:participant(turn,size),next:participant(turn+1,size),
    voice,gesture,nod,recall,follow,anticipating:end-time<.19}
}

// Head and shoulder turns should take longer when the next speaker is
// across the room. Avoid wrapping through the back of a fixed chair.
export function turnToward(prior:number,goal:number,rate:number,limit:number,dt:number){
  if(!dt)return goal
  const angle=MathUtils.damp(prior,goal,rate,dt)
  return prior+MathUtils.clamp(angle-prior,-limit*dt,limit*dt)
}

export function speechAt(m:TableMoment,elapsed:number,seed:number){
  if(m.checking||m.interrupted)return 0
  if(m.pastime==='call'){
    const {member,voice}=speaker(elapsed+seed*8,2)
    return member?0:.78*voice
  }
  if(!m.company || (m.pastime && m.pastime!=='chat'))return 0
  const {member,voice}=m.turn??speaker(m.tableTime??elapsed,m.partySize??2)
  return member===(m.member??0)?voice*(m.quiet?.44:.77):0
}

// Typing comes in bursts. A person reading a message can hold their
// thumb still for longer than someone writing on a full keyboard.
export function inputBurst(seconds:number,texting:boolean){
  const span=texting?3.41:4.8
  const cycle=Math.floor(seconds/span)
  const at=seconds-cycle*span
  const length=span*((texting ? .18 : .47)+variation(cycle+319)*(texting ? .33 : .41))
  return smooth(at,0,.18)*(1-smooth(at,length-.22,length))
}

// Track a line of text and sweep back for the next one. A quick return
// still travels across the page, avoiding a frame where the head snaps.
export function readAcross(seconds:number){
  const progress=seconds*.48%1
  return .093*(1-2*(smooth(progress,0,.82)-smooth(progress,.82,1)))
}

export function partnerAngle(a:Seat,b:Seat){
  const angle=Math.atan2(b.x-a.x,b.z-a.z)-a.yaw
  return Math.atan2(Math.sin(angle),Math.cos(angle))
}

export function atTable(item?:string){
  return item!=='sofa'&&item!=='bench'
}

export function layoutHeight(item?:string){
  return item==='stool'?1:.753
}

// Relative to the seated guest's hip frame. On the sofa the coffee table
// may be a full arm's length away, so a reader supports the book on their lap.
export function deskHeight(item:string|undefined,rig:string,seatHeight=.48){
  if(!atTable(item))return rig==='m'?.666:.658
  return layoutHeight(item)-seatHeight+.48-(rig==='f'?.018:.007)
}
export function deskReach(item?:string){
  return !atTable(item)?.236:item==='stool'?.345:.369
}
