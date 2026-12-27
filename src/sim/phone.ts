import {oneHour} from './hourClock'
import type {Game,Order} from './types'

// These are agreements accepted through the phone. The next morning's
// standing reservations and ordinary takeaway orders work independently.
export const phoneOffers=['pastry-box','tea-run','gift-box'] as const
export function pickupTime(g:Game){
  if(!phoneOffers.some(id=>g.event?.id===id))return
  const when=Math.ceil((g.time+(oneHour(g)?8:14))/5)*5
  return Math.min(g.closeHour*60,when)
}

export function onTheWay(g:Game,o:Order){
  return o.pickupAt!==undefined&&g.time<o.pickupAt
}

// Leave time to grind, measure and package a fresh order. Shelf goods
// can be packed early. Hot and iced drinks are started closer to pickup.
export function prepAt(o:Order){
  if(o.pickupAt===undefined||!Object.keys(o.ingredients).length)return o.arrivedAt
  return Math.max(o.arrivedAt,o.pickupAt-o.duration-1.25)
}

export function callTime(o:Order){
  return Math.max(o.readyAt,o.pickupAt??0)
}

export function phoneStatus(g:Game,o:Order){
  if(o.pickupAt===undefined)return
  if(o.status==='packed')return 'Packed'
  if(o.status==='waiting')return g.time<prepAt(o)?'Scheduled':'In prep line'
}
