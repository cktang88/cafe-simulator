import {MINUTES_PER_SECOND} from './catalog'
import {preferenceRoll} from './common'
import type {Game} from './types'

// Old saved shifts predate the hour option. Let them finish uninterrupted.
export function oneHour(g:Game){
  if(g.phase==='planning')return g.pace!=='day'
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

// Distribute the day's average hour over one visit to the counter. Stratify
// the walk-ins with some bunching and lulls, including a short second wave.
// The first guest (or promised pickup) is already there when the door opens.
export function hourArrival(g:Game){
  if(g.phase!=='open'||!oneHour(g))return
  const h=g.today.featured!
  const salt=47419*g.day
  const count=Math.max(1,Math.floor(h.expected+preferenceRoll(g.brand.name,salt+1)))
  for(let i=1;i<count;i++){
    const offset=preferenceRoll(g.brand.name,salt+132*i)-.5
    const at=h.start+60*(i+.82*offset)/count
    if(at>g.time+.001)return at
  }
  return h.end
}
