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
  const slot=(h.slot??1)+offset
  // An ad can change the rest of the hour. Treat the last guest already
  // walking in as the start of that stretch, keeping the sidewalk intact.
  const wave=h.wave&&slot>=h.wave.slot?h.wave:undefined
  const from=wave?.from??h.start
  const committed=(wave?.slot??1)-1
  const count=hourCount(g)-committed
  const i=slot-committed
  if(i>=count)return h.end
  const spacing=(h.end-from)/count
  const salt=47419*g.day
  // Give two parties arriving together a chance to order on the same
  // round. Busy mornings sometimes bring a third, then a looser pair
  // who can reach the till while the previous drink is already in prep.
  if(count>=4){
    const first=1+Math.floor(preferenceRoll(g.brand.name,salt+72)*Math.max(1,Math.floor(count/2)-1))
    const second=count>=9?Math.ceil(count*.7):0
    const trio=second>0&&preferenceRoll(g.brand.name,salt+937)<.72
    for(const start of [first,second]){
      const last=start+(start===first&&trio?2:1)
      if(!start||i<start||i>last)continue
      const middle=(start+last)/2
      const center=spacing*(middle-.25+.5*preferenceRoll(g.brand.name,salt+start+313))
      const roll=preferenceRoll(g.brand.name,salt+start+176)
      const gap=start===second?.72+.62*roll:trio?.25+.04*roll:.31+.12*roll
      return from+center+(i-middle)*Math.min(spacing*.58,gap)
    }
  }
  const jitter=preferenceRoll(g.brand.name,salt+132*slot)-.5
  return from+spacing*(i+(wave?.6:.64)*jitter)
}
