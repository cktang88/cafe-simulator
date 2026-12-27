import {calledIn,shiftEnd,shiftStart} from './callOut'
import {cents,spend} from './common'
import {onRota} from './week'
import type {Employee,Game} from './types'

// The shop uses the Monday–Sunday timesheet. The first 40 hours pay
// straight time, then each additional hour earns another half rate.
// A paid sick day or early closure never pads the hours actually worked.
const regular=40
export function hoursSoFar(g:Game,id:string){
  const monday=g.day-(g.day-1)%7
  let hours=0
  for(let i=g.history.length-1;i>=0;i--){
    const l=g.history[i]
    if(l.day<monday)break
    if(l.day<g.day)hours+=(l.hours?.[id]??0)+(l.lateMinutes?.[id]??0)/60
  }
  return hours
}
function extra(wage:number,hours:number,prior=0){
  const left=Math.max(0,regular-prior)
  return cents(wage*.5*Math.max(0,hours-left))
}

export function weeklyWage(wage:number,hours:number){
  return cents(wage*hours+extra(wage,hours))
}

// Used before assigning or changing a shift, including returning hires.
export function shiftWage(g:Game,e:Employee,hours=e.endHour-e.startHour){
  return cents(e.wage*hours+extra(e.wage,hours,hoursSoFar(g,e.id)))
}

// Use the existing quarter hour attendance records. Paid extensions
// extend the shift. Minutes finishing a ticket are recorded separately.
export function workedHours(g:Game,e:Employee,until:number){
  return Math.max(0,Math.floor((Math.min(until,shiftEnd(g,e))-shiftStart(g,e))/15)/4)
}

export function payroll(g:Game,until=g.phase==='closing'?g.time:g.closeHour*60){
  let base=0,premium=0
  for(const e of g.staff){
    if(onRota(g,e))base+=e.wage*(e.endHour-e.startHour)
    else if(!calledIn(g,e))continue
    // Relief at short notice has already been paid their base wage.
    const hours=workedHours(g,e,until)+(g.today.lateMinutes?.[e.id]??0)/60
    const amount=extra(e.wage,hours,hoursSoFar(g,e.id))
    premium+=amount
  }
  return {wages:cents(base+premium),premium:cents(premium)}
}

// A teammate could have several tickets on the pass. Pay through the
// last call once, even when those drinks are collected in reverse order.
// Settlement collects any weekly premium in the same line as regular pay.
export function payLate(g:Game,e:Employee,finish:number){
  const minutes=finish-shiftEnd(g,e)
  if(minutes<=0)return
  const late=g.today.lateMinutes??={}
  const previous=late[e.id]??0
  if(minutes<=previous)return
  const pay=(n:number)=>cents(n/60*e.wage)
  spend(g,'wages',pay(minutes)-pay(previous))
  late[e.id]=minutes
}
