import {scheduled} from './callOut'
import {preferenceRoll} from './common'
import type {Game,Guest,Result,TableReset} from './types'

export function waitingSeats(g:Game){
  return g.clearing?.reduce((count,p)=>count+p.chairs.length,0)??0
}
export function resetSlot(p:TableReset){
  return Number(p.chairs[0].split('-')[0])
}

// A reset is scheduled once when a party rises. A rush takes attention
// away from the room. Staff between tickets, especially floor generalists,
// shorten the next round. No frame-rate-dependent rolls or extra work fees.
export function leaveDishes(g:Game,q:Guest){
  if(!q.chairs?.length)return
  const visit=g.visits[q.customer]
  const cups=visit?.temp??null
  const plates=visit?.temp===null?q.party:q.portions??0
  const water=q.attention?.kind==='water'
  if(!plates&&!cups&&!water)return
  const crew=g.staff.filter(e=>scheduled(g,e))
  const waiting=g.orders.filter(o=>o.status==='waiting').length
  const spare=crew.filter(e=>!g.orders.some(o=>o.assigned===e.id&&o.status==='making'||o.till?.id===e.id&&o.checkoutAt!==undefined))
  const generalist=spare.some(e=>e.role==='all-rounder')
  const returned=g.house?.clearing==='return'&&preferenceRoll(q.customer,891+g.day)<.87-(q.party-1)*.046
  const rush=Math.min(2.75,waiting*.51+Math.max(0,(g.clearing?.length??0)-spare.length)*.84)
  const hands=generalist?1.64:spare.length?2.15:crew.length?3.55:4.67
  const delay=returned?.66+.18*q.party:Math.min(10,hands+.34*q.party+.17*plates+rush+preferenceRoll(q.customer,483+g.day))
  const reset:TableReset={chairs:[...q.chairs],cups,plates,water,returned,from:g.time,due:g.time+delay}
  if(cups&&visit.round?.length===q.chairs.length-1&&visit.round.some(c=>c.temp!==cups)){
    reset.others=visit.round.map(c=>c.temp)
  }
  const queue=g.clearing??=[]
  queue.push(reset)
}

export function clearReady(g:Game){
  if(!g.clearing)return
  g.clearing=g.clearing.filter(r=>r.due>g.time)
  if(!g.clearing.length)delete g.clearing
}

// Clear only the vacated places. Another party may still be enjoying the
// shared table. Check the timestamp to ignore an old tap after a turnover.
export function clearTable(g:Game,slot:number,from:number):Result{
  if(g.event||!['open','closing'].includes(g.phase)||!g.clearing?.some(p=>resetSlot(p)===slot&&p.from===from))
    return 'This table is already being taken care of.'
  g.clearing=g.clearing.filter(r=>resetSlot(r)!==slot)
  if(!g.clearing.length)delete g.clearing
  return null
}

export function validClearing(g:Game,seats:Set<string>){
  const queue=g.clearing
  if(queue===undefined)return true
  return (g.phase==='open'||g.phase==='closing')&&Array.isArray(queue)&&queue.length<=48&&queue.every(p=>{
    if(!p||Object.getPrototypeOf(p)!==Object.prototype||!Array.isArray(p.chairs)
      ||p.chairs.length<1||p.chairs.length>4||typeof p.chairs[0]!=='string')return false
    const slot=resetSlot(p)
    return p.chairs.every((c:unknown)=>typeof c==='string'&&c.startsWith(slot+'-')&&seats.delete(c))
      &&(p.others===undefined||!!p.cups&&Array.isArray(p.others)&&p.others.length>0&&
        p.others.length===p.chairs.length-1&&p.others.every((v:unknown)=>v==='hot'||v==='iced'))
      &&[null,'hot','iced'].includes(p.cups)&&typeof p.water==='boolean'&&typeof p.returned==='boolean'
      &&Number.isInteger(p.plates)&&p.plates>=0&&p.plates<=p.chairs.length&&!!(p.plates||p.cups||p.water)
      &&Number.isFinite(p.from)&&Number.isFinite(p.due)&&p.from>=g.openHour*60&&p.from<=g.time
      &&p.due>g.time&&p.due<=p.from+10
  })
}
