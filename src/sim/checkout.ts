import {ownerPayment} from './barFlow'
import {callTime} from './phone'
import {cents,preferenceRoll} from './common'
import {amountDue} from './cupCheck'
import type {Game,Order} from './types'

export const inLine=(o:Order)=>o.status==='waiting'&&o.paid===undefined&&o.pickupAt===undefined
export const atRegister=(o:Order)=>inLine(o)&&o.checkoutAt===undefined

// Selecting a later ticket is for inspection. The person stepping up
// to pay keeps their place even when the owner looks down the line.
export function registerLine(g:Game){
  return g.orders.filter(inLine).sort((a,b)=>(a.checkoutAt??Infinity)-(b.checkoutAt??Infinity))
}
export function queueLabel(position:number){
  return position===0?'At the till':(position+1)+(['st','nd','rd'][position]??'th')+' in line'
}

// One click can handle the whole line. Only one payment can be in the
// terminal at a time. The next party needs room to step up, read back
// substitutions and tap a card. Longer rounds take a little longer.
export function tillStep(o:Order){
  return .47+.1*(o.items.length-1)+.08*(o.party-1)+(o.modifier?.09:0)
}
export function terminalAt(g:Game){
  let next=Math.max(g.time,g.tillFreeAt??0)
  for(const o of g.orders){
    // A scheduled payment owns the terminal. The paid receipt fallback
    // also covers saves made before the register kept its own clock.
    const since=o.checkoutAt??(g.tillFreeAt===undefined?o.paidAt:undefined)
    if(since!==undefined)next=Math.max(next,since+tillStep(o))
  }
  return next
}
export function checkOut(g:Game,orders:Order[],batch=false){
  let next=terminalAt(g),last=next
  for(const o of orders){
    delete o.passed
    next=ownerPayment(g,o,next)
    last=next
    if(next<=g.time)charge(g,o,true)
    else {
      o.checkoutAt=next
      acknowledged(g,o,true)
    }
    next+=tillStep(o)
  }
  if(batch&&last>g.time)for(const o of orders)o.batchAt=last
}

// Cash committed to open orders isn't available for purchases. On handoff
// the sale moves into the till exactly once, after any service credit.
export function heldPayments(g:Game){
  return cents(g.orders.reduce((sum,o)=>sum+(o.paid===undefined?0:amountDue(o)),0))
}

export function charge(g:Game,o:Order,owner:boolean){
  if(o.paid!==undefined)return
  if(o.checkoutAt===undefined)acknowledged(g,o,owner)
  delete o.checkoutAt
  o.paid=o.total
  o.paidAt=g.time
  g.tillFreeAt=g.time+tillStep(o)
}

export function matchesOwner(g:Game,o:Order){
  if(g.ownerFocus==='requests')return !!o.modifier||o.items.some(item=>!!item.modifier)
  return g.ownerFocus==='specials'&&o.items.some(line=>g.products.some(p=>p.id===line.productId&&p.special))
}

// Only measure actions while a particular role is selected. A pass
// happens before the cashier can accept that ticket, possibly minutes later.
export function focusSample(g:Game){
  const h=g.today.featured,role=g.ownerFocus
  if(!h||h.extended||h.simulated||!role||role==='shared')return
  if(h.focus?.role!==role)h.focus={role,taken:0,owner:0,passed:0,passWait:0}
  return h.focus
}

export function acknowledged(g:Game,o:Order,owner:boolean){
  const h=g.today.featured
  if(!h||h.extended||h.simulated)return
  h.taken++
  if(matchesOwner(g,o)){
    const focus=focusSample(g)!
    focus.taken++
    if(owner)focus.owner++
  }
  if(owner){
    h.owner++
    if(o.ownerPrep)h.personal=(h.personal??0)+1
    h.wait+=g.time-o.arrivedAt
  }
}

export function handedOff(g:Game,o:Order){
  const h=g.today.featured
  if(!h||h.extended||h.simulated||o.pickupAt!==undefined||o.till||o.assigned!=='player')return
  h.handoffs++
  h.hold+=Math.max(0,g.time-o.readyAt)
  if(o.precision!==null){
    h.handmade++
    h.skill+=o.precision
  }
}

// The guest hears a name over the actual room. Persist the result at
// completion so a later change in the music or another order can't
// retroactively change it. No penalty for a device's mute setting.
export function missesCall(g:Game,o:Order,noise:number){
  if(o.remedy||o.concern||o.preorder||o.pickupAt!==undefined||o.patience===60||!Object.keys(o.ingredients).length)return false
  const attention=o.activity==='call'?.128:o.activity==='phone'?.048:o.activity==='laptop'?.028:
    o.party>1?.029:o.activity==='read'?.022:.006
  const chance=(attention+Math.max(0,noise-.3)*.042)*(o.engaged?.55:1)
  return preferenceRoll(o.customer+' '+o.id,3442+g.day)<chance
}

// A second call brings a distracted guest back to the bar. The drink
// stays on the pass until they get there, even if the owner presses Enter.
export function awaitingPickup(g:Game,o:Order){
  return o.status==='ready'&&!!o.missedCall&&!o.remedy&&g.time<collectAt(o)
}

export function missed(g:Game,o:Order){
  return !!o.missedCall&&o.calledBackAt===undefined&&g.time>=o.readyAt+3
}

export function callAgain(g:Game,o:Order){
  if(!o.missedCall||o.calledBackAt!==undefined||o.status!=='ready'||!g.orders.includes(o))return
  o.calledBackAt=g.time
}

// A teammate steps back to the bar after they set the cup down. An
// unheard order gets a second call from the team without stopping prep.
export function repeatAt(o:Order){
  return o.assigned!=='player'&&o.missedCall&&o.calledBackAt===undefined?o.readyAt+3.1:Infinity
}

// Once their name has been called guests come over on their own. Parties
// take a little longer. Give a guest with a complaint time to be heard.
export function collectAt(o:Order){
  if(o.missedCall&&!o.remedy){
    const back=o.readyAt+8.5+6.5*preferenceRoll(o.customer+' '+o.id,625)
    return Math.min(back,(o.calledBackAt??Infinity)+1.35)
  }
  if(o.assigned!=='player')return callTime(o)+1.05+.21*(o.party-1)+.66*preferenceRoll(o.customer,626)
  const concern=o.concern&&!o.remedy
  return callTime(o)+(concern?12:2.5+(o.party-1)*.4+1.65*preferenceRoll(o.customer,626))
}

// Waiting for acknowledgement feels longer than watching the barista work.
// Slow service can influence a review, never cancel an accepted order.
export function waitPressure(g:Game,o:Order){
  if(o.pickupAt!==undefined)return Math.max(0,g.time-o.pickupAt-2)/20
  if(inLine(o))return (g.time-o.arrivedAt)/o.patience
  const paid=o.paidAt??o.startedAt
  const line=(paid-o.arrivedAt)/o.patience
  const expected=3+1.25*(o.party-1)+(o.remedy==='remake'?3:0)
  const wait=o.missedCall?Math.min(o.readyAt,g.time):g.time
  return .77*line+Math.max(0,wait-paid-expected)/Math.max(15,o.patience)
}
