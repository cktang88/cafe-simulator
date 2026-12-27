import type {CompanionCup,Order,Visit} from './types'

// One actual prior order, never a recursive copy of the visitor's history.
// A new present-day receipt stays visible in the guest book even when a
// pastry, a friend or a temporary shortage changed the order this time.
export interface Habit extends CompanionCup {
  day:number
  persona:string
  party:number
  takeaway:boolean
  wantsSeat?:boolean
  round?:CompanionCup[]
  oat:boolean
  decaf:boolean
}

function snapshot(v:Visit):Habit|undefined {
  const {day,favorite,itemName,base,temp,modifier,persona,party,takeaway,wantsSeat,round,oat,decaf}=v
  if(!temp||!base||!itemName||!persona||!party||modifier===undefined||
      takeaway===undefined||oat===undefined||decaf===undefined)return
  return {day,favorite,itemName,base,temp,modifier,persona,party,takeaway,wantsSeat,oat,decaf,...(round?{round}:{})}
}

export function sameRound(a:Visit|Habit,b:Visit|Habit){
  return a.party===b.party&&a.round?.length===b.round?.length&&
    (!a.round||a.round.every((c,i)=>c.favorite===b.round![i].favorite&&c.modifier===b.round![i].modifier))
}

export function recall(last:Visit):Visit {
  const h=last.habit
  return h?{...last,...h,round:h.round,day:last.day,oat:last.oat||h.oat,decaf:last.decaf||h.decaf}:last
}

// Only paid visits reach this point. One change keeps the prior usual.
// A consistently well-liked new order can displace it, but a temporary
// shortage or an office pickup cannot silently retrain the guest.
export function rememberUsual(o:Order,prior:Visit|undefined,current:Visit){
  if(!prior||o.patience===48)return
  if(o.preorder){
    if(prior.habit)current.habit=prior.habit
    return
  }
  const h=prior.habit??snapshot(prior)
  if(!h||current.day-h.day>28)return
  if(h.favorite===current.favorite&&h.modifier===current.modifier&&h.persona===current.persona&&
     h.takeaway===current.takeaway&&sameRound(h,current))return
  const repeated=prior.habit&&current.temp&&prior.favorite===current.favorite&&prior.modifier===current.modifier&&
    prior.persona===current.persona&&prior.takeaway===current.takeaway&&sameRound(prior,current)
  if(repeated&&!o.substitute&&prior.rating>=4&&current.rating>=4)return
  current.habit=h
}
