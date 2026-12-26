import {steadyHours} from '../sim/relief'
import {extensionQuote,onDuty,ownerUntil,type Game,type Order} from '../sim'
import {planStaff} from '../sim/service'

export function liveShift(g:Game){
  const waiting=g.orders.filter(o=>o.status==='waiting')
  const crew=planStaff(g,true)
  const deadline=(o:Order)=>o.arrivedAt+o.patience
  const priority=(o:Order)=>deadline(o)-(o.status==='waiting'?o.duration:0)
  const urgent=(list:Order[])=>list.sort((a,b)=>priority(a)-priority(b))[0] as Order|undefined
  const ready=urgent(g.orders.filter(o=>o.status==='ready'))
  const mine=g.orders.find(o=>o.assigned==='player'&&o.status==='making')
  const held=waiting.find(o=>ownerUntil(g,o)!==null)
  // Do not send the owner to a ticket an idle teammate is already
  // moving to collect while another guest has nobody to help them.
  const solo=!g.staff.some(e=>onDuty(g,e))
  const help=urgent(waiting.filter(o=>!crew.some(q=>q.order===o)&&(!o.passed||solo)))
  const ticket=ready??mine??held??help
  const remaining=ticket?Math.ceil(deadline(ticket)-g.time):0
  const assignments=g.staff.filter(p=>p.hired).map(person=>{
    const order=g.orders.find(o=>o.assigned===person.id)
    const next=crew.find(q=>q.employee===person)?.order
    const duty=onDuty(g,person)
    const ending=person.endHour*60
    const upcoming=g.phase==='open'&&g.time<person.startHour*60
    const rank=duty||order?0:upcoming?1:2
    const overtime=!!order&&g.time>=ending
    const slowed=duty&&g.time>(person.startHour+steadyHours(g,person))*60
    const quote=extensionQuote(g,person.id)
    const count=g.today.byEmployee?.[person.id]??0
    return {person,order,next,duty,upcoming,rank,overtime,slowed,quote,count}
  }).sort((a,b)=>a.rank-b.rank||a.person.startHour-b.person.startHour)
  const working=assignments.filter(a=>a.duty)
  const next=assignments.find(a=>a.upcoming)?.person
  return {assignments,working,waiting,remaining,ticket,held,next}
}
