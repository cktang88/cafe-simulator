import {calledIn,shiftEnd,shiftStart} from './callOut'
import {onRota} from './week'
import {clamp} from './common'
import type {Game} from './types'

/** Times are in shop minutes. Work is an estimate of a solo-equivalent
 * workload. A crew member makes breaks and task rotation possible. */
export interface OwnerShift {from:number;until:number;solo:number;work:number}

export function ownerShift(g:Game,until=g.time):OwnerShift{
  const from=g.openHour*60
  const coverage:{at:number;change:number}[]=[]
  for(const p of g.staff){
    if(!onRota(g,p)&&!calledIn(g,p))continue
    const start=Math.max(from,shiftStart(g,p)),stop=Math.min(until,shiftEnd(g,p))
    if(start>=stop)continue
    coverage.push({at:start,change:1},{at:stop,change:-1})
  }
  let at=from,team=0,solo=0,work=0
  coverage.sort((a,b)=>a.at-b.at)
  coverage.push({at:until,change:0})
  for(const edge of coverage){
    const duration=edge.at-at
    if(!team)solo+=duration
    work+=duration/(1+team)
    team+=edge.change
    at=edge.at
  }
  return {from,until,solo:Math.round(solo),work:Math.round(work)}
}

// A late finish followed by an early start can bring fatigue forward.
// Take at most three hours into the next day. One rested night resets it.
export function carryHours(g:Game){
  const prior=g.history[g.day-2]?.ownerShift
  if(!prior)return 0
  const away=24+g.openHour-prior.until/60
  return Math.min(3,Math.max(0,10-away),Math.max(0,prior.work/60-8))
}

export function ownerLoad(g:Game,at=g.time){
  return ownerShift(g,at).work/60+carryHours(g)
}

// Forecast the point where the owner starts taking longer between cups.
// These are whole-hour shifts except for emergency coverage.
export function slowFrom(g:Game){
  let lo=g.openHour*60,hi=g.closeHour*60
  if(ownerLoad(g,hi)<=8)return
  while(hi-lo>1){
    const at=Math.ceil((hi+lo)/2)
    if(ownerLoad(g,at)>8)hi=at
    else lo=at
  }
  return lo
}

export function ownerPace(g:Game,at=g.time){
  const elapsed=(at-g.openHour*60)/60
  if(elapsed<=5)return 1
  // Longer measuring and finishing, with extraction and brewing durations
  // left alone. Paid tickets retain the time already quoted on the bar.
  return 1+clamp((ownerLoad(g,at)-8)*.06,0,.55)
}
