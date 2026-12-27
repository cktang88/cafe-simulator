import {minutesPerSecond} from '../sim/hourClock'
import {forecastCopy} from '../sim/forecastCopy'
import {MINUTES_PER_SECOND} from '../sim/catalog'
import {customerPortrait} from '../sim/customers'
import {tick} from '../sim/game'
import {serveOrder} from '../sim/service'
import type {Game,Order} from '../sim/types'

// An order starts when the guest reaches the register. Wind the *visual*
// approach back roughly ten metres to the pavement. A rush can put several
// visitors in the aisle before the first of them has placed an order.
export const walkSeconds=8.8
export const walkIn=walkSeconds*MINUTES_PER_SECOND
export const approachingPickup=(g:Game,o:Order)=>o.pickupAt===undefined||o.pickupAt-g.time<=walkSeconds*minutesPerSecond(g)
export type Prospect=Pick<Order,'customer'|'portrait'|'arrivedAt'>
const nobody:Prospect[]=[]

function predict(g:Game){
  const due=g.time+walkIn
  const upcoming:Prospect[]=[]
  // Tick a detached, short-lived copy only to each possible arrival. Past
  // ledger pages and the running journal play no part in who walks in.
  const scene=forecastCopy(g,'service')
  while(scene.nextArrival<=due&&scene.nextArrival<scene.closeHour*60&&upcoming.length<5){
    const at=scene.nextArrival
    const name=scene.approaching
    const portrait=name&&customerPortrait(name)
    // Also stage guests who check the menu or wait and walk away. The
    // scheduled visitor keeps their place even during a decision prompt.
    if(name&&typeof portrait==='number')upcoming.push({customer:name,portrait,arrivedAt:at})
    if(scene.event||at>=scene.nextIncident)break
    // An owner tendering a drink also changes which guest comes next.
    // Allow for the expected handoff while prep is in progress. If the
    // owner holds the drink, recast from the real queue after a short wait.
    for(const order of [...scene.orders]){
      if(order.assigned!=='player'||order.readyAt>=at||order.readyAt+2<scene.time)continue
      if(order.status==='making')tick(scene,(order.readyAt-scene.time)/MINUTES_PER_SECOND)
      if(order.status==='ready')serveOrder(scene,order.id)
    }
    tick(scene,(at-scene.time+.0001)/MINUTES_PER_SECOND)
    if(!name){
      // Older saves have no reservation until the next arrival.
      const order=scene.orders.find(o=>o.arrivedAt===at)
      if(order)upcoming.push({customer:order.customer,portrait:order.portrait,arrivedAt:at})
    }
    if(scene.nextArrival<=at||scene.event)break
  }
  const refresh=scene.nextArrival-walkIn
  return {upcoming,expires:refresh>g.time?refresh:scene.nextArrival}
}

export function approaches(){
  let stamp='',expires=0,queued=nobody
  return (g:Game)=>{
    const next=g.nextArrival
    const lead=walkSeconds*minutesPerSecond(g)
    if(g.phase!=='open'||next>=g.closeHour*60||
      next<g.time||next>g.time+lead)return nobody
    if(g.walkIns&&g.approaching){
      const key=[g.day,next,g.approaching,lead,...g.walkIns.map(q=>q.customer+q.after)].join('|')
      if(stamp===key&&g.time<expires)return queued
      stamp=key
      queued=[{customer:g.approaching,portrait:customerPortrait(g.approaching)!,arrivedAt:next}]
      expires=Infinity
      let at=next
      for(const {customer,portrait,after} of g.walkIns){
        at+=after
        if(at>=g.closeHour*60)break
        if(at>g.time+lead){expires=at-lead;break}
        queued.push({customer,portrait,arrivedAt:at})
      }
      return queued
    }
    const key=[g.day,g.seed,g.approaching,next,g.nextIncident,...Object.values(g.house??{}),g.today.served,g.today.lost,
      ...g.orders.map(o=>o.id+o.status+o.assigned+(o.reply??'')+
        (o.status==='ready'&&o.readyAt+2<g.time?'held':''))].join('|')
    if(key!==stamp||g.time>=expires){
      const forecast=predict(g)
      stamp=key
      expires=forecast.expires
      queued=forecast.upcoming
    }
    return queued
  }
}
