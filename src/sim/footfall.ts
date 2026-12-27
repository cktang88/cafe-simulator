import {campaigns} from './catalog'
import {cents} from './common'
import {hourCount,oneHour} from './hourClock'
import type {Campaign,Game} from './types'

// Weekdays concentrate a similar day's trade around commuting and lunch.
// Weekend visitors arrive later and linger through the afternoon.
const weekdayTraffic = [2.2, 4, 7, 11.8, 8.6, 3.7, 3.5, 6.7, 5.1, 3.9, 5.2, 4.7, 3.8, 3.4, 3, 2.7, 2, 1.4]
const weekendTraffic = [1.5, 2.6, 4.2, 5.7, 9.2, 6.3, 5.9, 9, 8.1, 5.3, 5.7, 5.2, 4.2, 3.7, 3.3, 3, 2.2, 1.5]
export const businessDay=(g:Game)=>(g.day-1)%7<5
export function officeHour(hour:number){
  return hour>=7&&hour<10||hour>=12&&hour<13
}

export function streetRate(g:Game,hour:number){
  const hourlyTraffic = businessDay(g) ? weekdayTraffic : weekendTraffic
  const reach = g.campaigns.reduce((boost,p) => {
    const office = p.id==='office' && businessDay(g)
    const timing = office ? (officeHour(hour) ? 1.43 : .49) : 1
    return boost + campaigns.find(c => c.id === p.id)!.reach * timing
  }, 1)
  return (hourlyTraffic[Math.floor(hour)-5]??0)*reach
}

// The same daily footfall is redistributed across the playable sample
// and the rest of the service. Only the opening hour is replaced.
// Keep the remaining peaks and lulls proportional to the actual street.
export function distribute(rates:number[]){
  const total=rates.reduce((sum,r)=>sum+r,0)
  const expected=cents(Math.max(1,total/rates.length))
  const rest=total-rates[0]
  return {expected,scale:rest>0?(total-expected)/rest:1}
}

export function committedThrough(g:Game){
  return g.nextArrival+(g.walkIns??[]).reduce((sum,q)=>sum+q.after,0)
}

// Posters can only reach people who haven't already left for the café.
// Keep the next arrival and everyone on the walkway. Redistribute only
// the remaining part of the sample, even if several ads launch together.
export function openingLift(g:Game,offer:Campaign){
  const h=g.today.featured
  if(g.phase!=='open'||!h||!oneHour(g)||g.nextArrival>=h.end)return
  const from=Math.max(committedThrough(g),g.time)
  if(from>=h.end-1)return
  const advertised={...g,campaigns:[...g.campaigns,{id:offer.id,untilDay:g.day+offer.days-1}]}
  let before=0,after=0
  for(let hour=g.openHour;hour<g.closeHour;hour++){
    before+=streetRate(g,hour)
    after+=streetRate(advertised,hour)
  }
  const rate=h.wave?.rate??h.expected
  const gain=rate*(after/before-1)
  const boost=gain*(h.end-from)/60
  const slot=(h.slot??1)+(g.walkIns?.length??0)
  return {boost,extra:hourCount(g,boost)-hourCount(g),wave:{from,slot,rate:rate+gain}}
}

export function postAds(g:Game,offer:Campaign){
  const lift=openingLift(g,offer)
  if(!lift)return
  const h=g.today.featured!
  h.boost=(h.boost??0)+lift.boost
  h.wave=lift.wave
}
