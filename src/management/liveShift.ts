import {atRegister,collectAt} from '../sim/checkout'
import {onRota} from '../sim/week'
import {calledIn,shiftStart,shiftEnd} from '../sim/callOut'
import {steadyHours} from '../sim/relief'
import {extensionQuote,onDuty,ownerUntil,type Game,type Order} from '../sim'
import {planStaff,ringing} from '../sim/service'

export function liveShift(g:Game){
  const waiting=g.orders.filter(atRegister)
  const crew=planStaff(g,true)
  const deadline=(o:Order)=>o.arrivedAt+o.patience
  // Staff call out their own drinks. Point the owner at unattended
  // register work before a teammate's cup or a guest already returning.
  const ready=g.orders.filter(o=>o.status==='ready'&&o.assigned==='player'&&o.calledBackAt===undefined)
    .sort((a,b)=>Number(!!b.concern)-Number(!!a.concern)||collectAt(a)-collectAt(b))[0] as Order|undefined
  const mine=g.orders.find(o=>o.assigned==='player'&&o.status==='making')
  const held=waiting.find(o=>ownerUntil(g,o)!==null)
  // Do not send the owner to a ticket an idle teammate is already
  // moving to collect while another guest has nobody to help them.
  const solo=!g.staff.some(e=>onDuty(g,e))
  const help=waiting.find(o=>!crew.some(q=>q.order===o)&&(!o.passed||solo))
  const ticket=ready??mine??held??help??g.orders.find(o=>o.status==='ready'&&o.calledBackAt===undefined)
  const remaining=ticket?Math.ceil(deadline(ticket)-g.time):0
  const assignments=g.staff.filter(p=>onRota(g,p)||calledIn(g,p)).map(person=>{
    const order=g.orders.find(o=>o.assigned===person.id&&o.status==='making'||ringing(o,person.id))
    const next=crew.find(q=>q.employee===person)?.order
    const duty=onDuty(g,person)
    const ending=shiftEnd(g,person),starting=shiftStart(g,person)
    const sick=g.today.sick?.id===person.id
    const relief=calledIn(g,person)
    const upcoming=g.phase==='open'&&g.time<starting
    const rank=duty||order?0:upcoming?1:2
    const overtime=!!order&&g.time>=ending
    const slowed=duty&&g.time>starting+steadyHours(g,person)*60
    const quote=extensionQuote(g,person.id)
    const count=g.today.byEmployee?.[person.id]??0
    return {person,order,next,duty,upcoming,rank,overtime,slowed,quote,count,starting,ending,sick,relief}
  }).sort((a,b)=>a.rank-b.rank||a.starting-b.starting)
  const working=assignments.filter(a=>a.duty)
  const next=assignments.find(a=>a.upcoming)?.person
  return {assignments,working,waiting,remaining,ticket,held,next}
}
