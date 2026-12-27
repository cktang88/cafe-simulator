import {cents,preferenceRoll} from './common'
import {amountDue} from './cupCheck'
import type {Game,Order} from './types'

export const atRegister=(o:Order)=>o.status==='waiting'&&o.paid===undefined

// Cash committed to open orders isn't available for purchases. On handoff
// the sale moves into the till exactly once, after any service credit.
export function heldPayments(g:Game){
  return cents(g.orders.reduce((sum,o)=>sum+(o.paid===undefined?0:amountDue(o)),0))
}

export function charge(g:Game,o:Order,owner:boolean){
  if(o.paid!==undefined)return
  o.paid=o.total
  o.paidAt=g.time
  const h=g.today.featured
  if(!h||h.extended||h.simulated)return
  h.taken++
  if(owner){
    h.owner++
    h.wait+=g.time-o.arrivedAt
  }
}

export function handedOff(g:Game,o:Order){
  const h=g.today.featured
  if(!h||h.extended||h.simulated||o.assigned!=='player')return
  h.handoffs++
  h.hold+=Math.max(0,g.time-o.readyAt)
  if(o.precision!==null){
    h.handmade++
    h.skill+=o.precision
  }
}

// Once their name has been called guests come over on their own. Parties
// take a little longer. Give a guest with a complaint time to be heard.
export function collectAt(o:Order){
  const concern=o.concern&&!o.remedy
  return o.readyAt+(concern?12:2.5+(o.party-1)*.4+1.65*preferenceRoll(o.customer,626))
}

// Waiting for acknowledgement feels longer than watching the barista work.
// Slow service can influence a review, never cancel an accepted order.
export function waitPressure(g:Game,o:Order){
  if(atRegister(o))return (g.time-o.arrivedAt)/o.patience
  const paid=o.paidAt??o.startedAt
  const line=(paid-o.arrivedAt)/o.patience
  const expected=3+1.25*(o.party-1)+(o.remedy==='remake'?3:0)
  return .77*line+Math.max(0,g.time-paid-expected)/Math.max(15,o.patience)
}
