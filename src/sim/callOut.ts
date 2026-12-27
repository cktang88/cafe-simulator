import {onRota} from './week'
import {cents,formatTime,preferenceRoll} from './common'
import type {Employee,Game,Incident} from './types'

export interface SickLeave {
  id:string
  at:number
  until:number
  relief?:{id:string;start:number;paid:number}
}

const first=(e:Employee)=>e.name.split(' ')[0]
export const travel=(at:number)=>Math.ceil(at/5)*5+15
// Guarantee a quarter hour for every started quarter plus a short-notice
// half hour. Paid at booking even if the owner closes a few minutes later.
export const reliefPay=(wage:number,start:number,until:number)=>
  cents(wage*(.5+Math.ceil((until-start)/15)/4))

// The applicant remains in the hiring book. Their usual availability is
// untouched, including any previously saved shift on a former employee.
export function calledIn(g:Game,e:Employee){
  const sub=g.today.sick?.relief
  return sub?.id===e.id?sub:undefined
}
export function shiftStart(g:Game,e:Employee){
  return calledIn(g,e)?.start??e.startHour*60
}
export function shiftEnd(g:Game,e:Employee){
  const sick=g.today.sick
  return sick?.id===e.id?sick.at:sick?.relief?.id===e.id?sick.until:e.endHour*60
}
export function scheduled(g:Game,e:Employee,at=g.time){
  return (onRota(g,e)||!!calledIn(g,e))&&shiftStart(g,e)<=at&&shiftEnd(g,e)>at
}

// Offer only at a handoff, with time for help to arrive. Never interrupt
// food prep or displace a teammate already taking a one-day assignment.
export function sickCall(g:Game){
  if(g.phase!=='open'||g.day<4||g.today.sick||g.today.relief||
    g.history.slice(-27).some(l=>l.sick))return
  const availability=(e:Employee)=>preferenceRoll(e.id,781+g.day)
  const person=g.staff.filter(e=>scheduled(g,e)&&e.endHour*60-g.time>=90&&
    !g.orders.some(o=>o.assigned===e.id&&o.status==='making'||o.till?.id===e.id&&o.checkoutAt!==undefined)).sort((a,b)=>availability(a)-availability(b))[0]
  if(!person)return
  const at=g.time,until=person.endHour*60
  const start=travel(at)
  const fromPool=g.staff.filter(e=>!e.hired)
  const fit=(e:Employee)=>availability(e)+(e.role===person.role?.4:0)
  fromPool.sort((a,b)=>fit(b)-fit(a))
  const sub=fromPool[0]
  if(!sub)return
  const paid=reliefPay(sub.wage,start,until)
  const free: SickLeave={id:person.id,at,until}
  const cover: SickLeave={...free,relief:{id:sub.id,start,paid}}
  const other=g.staff.some(e=>e!==person&&scheduled(g,e))
  const incident:Incident={
    id:'sick',title:first(person)+' needs to go home',
    description:'“I’m feeling sick. Can you take over?” '+first(person)+' keeps the shift’s pay. '+
      'The station needs cover until '+formatTime(until)+'.',
    options:[
      {label:'Call '+sub.name,detail:'Arrives at '+formatTime(start)+'. Includes a half hour of call-out pay.',cost:paid},
      {label:other?'Cover as a team':'I’ll take over',detail:other?'Share the line with the remaining crew.':'Take the next tickets yourself. No extra pay due.',cost:0},
    ],
  }
  return {incident,cover,free}
}
