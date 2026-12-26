import {MINUTES_PER_SECOND} from '../sim/catalog'
import {tick} from '../sim/game'
import type {Game,Order} from '../sim/types'

// An order starts when the guest reaches the register. Wind the *visual*
// approach back roughly ten metres to the pavement. A rush can put several
// visitors in the aisle before the first of them has placed an order.
export const walkIn=7.35*MINUTES_PER_SECOND
export type Prospect=Pick<Order,'customer'|'portrait'|'arrivedAt'>
const nobody:Prospect[]=[]

function predict(g:Game){
  const due=g.time+walkIn
  const upcoming:Prospect[]=[]
  // Tick a detached, short-lived copy only to each possible arrival. Past
  // ledger pages and the running journal play no part in who walks in.
  const scene=structuredClone({...g,history:[],log:[]})
  for(let i=0;i<12&&scene.nextArrival<=due&&scene.nextArrival<scene.closeHour*60&&
      scene.nextArrival<scene.nextIncident&&upcoming.length<5;i++){
    const at=scene.nextArrival
    tick(scene,(at-scene.time+.0001)/MINUTES_PER_SECOND)
    const order=scene.orders.find(o=>o.arrivedAt===at)
    if(order)upcoming.push({customer:order.customer,portrait:order.portrait,arrivedAt:at})
    if(scene.nextArrival<=at||scene.event)break
  }
  const refresh=scene.nextArrival-walkIn
  return {upcoming,expires:refresh>g.time?refresh:scene.nextArrival}
}

export function approaches(){
  let stamp='',expires=0,queued=nobody
  return (g:Game)=>{
    const next=g.nextArrival
    if(g.phase!=='open'||g.event||next>=g.closeHour*60||next>=g.nextIncident||
      next<g.time||next>g.time+walkIn)return nobody
    const key=[g.day,g.seed,next,g.nextIncident,g.house?.service,g.today.served,g.today.lost,
      ...g.orders.map(o=>o.id+o.status+o.assigned+(o.reply??''))].join('|')
    if(key!==stamp||g.time>=expires){
      const forecast=predict(g)
      stamp=key
      expires=forecast.expires
      queued=forecast.upcoming
    }
    return queued
  }
}
