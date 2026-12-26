import type {Activity,Reply} from '../sim/types'
import {MathUtils,type Group} from 'three'
import type {Seat} from './seating'

export type TableMoment={
  drink?:Group
  snack?:import('./snack').Snack
  checking?:boolean
  visitProgress?:number
  visitRate?:number
  drinking?:number
  carry?:import('./carryOrder').Parcel
  pastime?:Activity
  tableTime?:number
  company?:boolean
  tableVoice?:number
  partySize?:number
  member?:number
  partner?:number
  main?:boolean
  reply?:Reply
  replyAge?:number
  replyStrength?:number
  engaged?:boolean
  quiet?:boolean
  furniture?:string
  seatHeight?:number
}

// One clock per table, independent of when each person reached their chair.
// Leave pauses at the ends of phrases. Two guests never share a speaking turn.
export function speaker(time:number,size:number){
  const beat=time*.346+.134*Math.sin(time*.51)
  const turn=Math.floor(beat)
  const t=beat-turn
  const voice=MathUtils.smoothstep(t,.035,.144)*(1-MathUtils.smoothstep(t,.779,.97))
  return {member:turn%size,voice}
}

export function speechAt(m:TableMoment,elapsed:number,seed:number){
  if(m.pastime==='call'){
    const {member,voice}=speaker(elapsed+seed*8,2)
    return member?0:.78*voice
  }
  if(!m.company || (m.pastime && m.pastime!=='chat'))return 0
  const {member,voice}=speaker(m.tableTime??elapsed,m.partySize??2)
  return member===(m.member??0)?voice*(m.quiet?.44:.77):0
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
