import {MINUTES_PER_SECOND} from './catalog'
import {preferenceRoll} from './common'
import type {Game} from './types'

// Old saved shifts predate the hour option. Let them finish uninterrupted.
export function oneHour(g:Game){
  if(g.phase==='planning')return g.pace!=='day'||g.closeHour===g.openHour+1
  const h=g.today.featured
  return !!h&&!h.extended&&!h.simulated
}
export function minutesPerSecond(g:Game){return oneHour(g)?.5:MINUTES_PER_SECOND}

export function atBreak(g:Game){
  return g.phase==='open'&&!g.event&&oneHour(g)&&g.time>=g.today.featured!.end
}

export function rememberHour(g:Game){
  const h=g.today.featured
  if(h&&!h.extended&&!h.simulated){
    h.served=g.today.served
    h.sales=g.today.sales
    h.lost=g.today.lost
  }
}

export function hourCount(g:Game,extra=0){
  const h=g.today.featured!
  return Math.max(1,Math.floor(h.expected+(h.boost??0)+extra+preferenceRoll(g.brand.name,47419*g.day+1)))
}

// Distribute the day's average hour over one visit to the counter. Stratify
// the walk-ins with some bunching and lulls, including a short second wave.
// The first guest (or promised pickup) is already there when the door opens.
export function hourArrival(g:Game,offset=0){
  if(g.phase!=='open'||!oneHour(g))return
  const h=g.today.featured!
  const salt=47419*g.day
  const count=hourCount(g)
  const i=(h.slot??1)+offset
  if(i>=count)return h.end
  const jitter=preferenceRoll(g.brand.name,salt+132*i)-.5
  if(h.wave&&i>=h.wave.slot){
    const {from,slot}=h.wave
    const space=(h.end-from)/(count-slot+1)
    return from+space*(i-slot+1+.6*jitter)
  }
  const spacing=60/count
  // Commuters can walk in from the same bus. Keep one pair close
  // together, or two pairs in a busy shift, without inventing extra sales.
  if(count>=4){
    const first=1+Math.floor(preferenceRoll(g.brand.name,salt+72)*Math.max(1,Math.floor(count/2)-1))
    const second=count>=9?Math.ceil(count*.7):0
    for(const pair of [first,second]){
      if(!pair||i<pair||i>pair+1)continue
      const center=spacing*(pair+.25+.5*preferenceRoll(g.brand.name,salt+pair+313))
      const offset=Math.min(spacing*.29,.36+.31*preferenceRoll(g.brand.name,salt+pair+176))
      return h.start+center+(i===pair?-offset:offset)
    }
  }
  return h.start+spacing*(i+.64*jitter)
}
