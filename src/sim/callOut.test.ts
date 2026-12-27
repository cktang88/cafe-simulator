import {callOutFixture} from '../../tools/economy/callOutFixture'
import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {
  chooseEvent,closeDay,extensionQuote,hire,MINUTES_PER_SECOND,nextDay,
  onDuty,openDay,projectedWages,schedule,startOrder,tick,validateGame,type Game,
} from './index'
import {sickCall,shiftStart,shiftEnd} from './callOut'
import {cents} from './common'
import {budgetLeft,callOutBudget} from '../management/shiftPlan'
import {planStaff} from './service'

function reload(g:Game):Game{
  const h=JSON.parse(JSON.stringify(g))
  assert.ok(validateGame(h))
  return h
}
function end(g:Game){
  for(let i=0;i<100&&g.phase!=='report';i++){
    if(g.event)assert.equal(chooseEvent(g,g.event.options.findIndex(o=>!o.cost)),null)
    tick(g,1200)
  }
  assert.equal(g.phase,'report')
  reload(g)
}
const offer=()=>reload(callOutFixture())

test('A real person goes home between tickets. The stand-in clocks in after travelling and earns actual tips.',()=>{
  let g=offer()
  const {cover}=sickCall(g)!
  const {id,start,paid}=cover.relief!
  assert.equal(g.event?.title,'Jo needs to go home')
  assert.ok(start>=g.time+15&&start<g.time+20)
  assert.equal(g.staff.find(s=>s.id===id)!.hired,false)
  const before=g.money
  assert.equal(chooseEvent(g,0),null)
  assert.equal(g.money,cents(before-paid))
  assert.equal(g.today.wages,paid)
  assert.equal(projectedWages(g),128)
  assert.equal(shiftEnd(g,g.staff[0]),cover.at)
  assert.equal(g.staff.filter(e=>onDuty(g,e)).length,0)
  g=reload(g)
  const sub=g.staff.find(s=>s.id===id)!
  assert.equal(shiftStart(g,sub),start)
  tick(g,(start-g.time-.1)/MINUTES_PER_SECOND)
  assert.equal(onDuty(g,sub),false)
  tick(g,.2/MINUTES_PER_SECOND)
  assert.equal(onDuty(g,sub),true)
  assert.equal(onDuty(g,g.staff[0]),false)
  assert.equal(extensionQuote(g,sub.id),undefined)
  for(let i=0;i<90&&!g.orders.some(o=>o.assigned===id);i++)tick(g,1/MINUTES_PER_SECOND)
  assert.ok(g.orders.some(o=>o.assigned===id))
  g=reload(g)
  end(g)
  assert.equal(g.today.hours?.jo,Math.floor((cover.at-420)/15)/4)
  assert.equal(g.today.hours![id],Math.floor((cover.until-start)/15)/4)
  assert.ok(g.today.byEmployee![id]>10)
  assert.ok(g.today.staffTips![id]>0)
  assert.ok(g.today.wages>=paid+128)
  assert.equal(nextDay(g),null)
  assert.equal(openDay(g),null)
  assert.equal(onDuty(g,g.staff[0]),true)
  assert.equal(onDuty(g,g.staff.find(s=>s.id===id)!),false)
  assert.equal(sickCall(g),undefined)
  reload(g)
})

test('With no spare cash, take over immediately at the normal pace. Sick pay stays in payroll.',()=>{
  const g=offer()
  const delay=g.delay
  const paid=g.event!.options[0].cost
  g.money=0
  assert.ok(paid>0)
  assert.ok(chooseEvent(g,0))
  assert.equal(g.today.sick,undefined)
  assert.equal(g.money,0)
  assert.equal(chooseEvent(g,1),null)
  assert.equal(g.delay,delay)
  assert.equal(g.money,0)
  assert.equal(g.today.wages,0)
  assert.equal(projectedWages(g),128)
  assert.equal(g.staff.filter(p=>onDuty(g,p)).length,0)
  for(let i=0;i<80&&!g.orders.length;i++)tick(g,1/MINUTES_PER_SECOND)
  assert.deepEqual(planStaff(g),[])
  assert.equal(startOrder(g,g.orders[0].id),null)
  reload(g)
  end(g)
  assert.equal(g.today.wages,128)
})

test('Even with a full team, the employee coming in was off the roster. The others carry on.',()=>{
  const g=offer()
  // Recreate a full three-person roster at the same point in service.
  g.phase='planning'
  g.event=null
  assert.equal(hire(g,'theo'),null)
  assert.equal(hire(g,'ria'),null)
  assert.equal(schedule(g,'ria',7,14,'cashier'),null)
  g.phase='open'
  const call=sickCall(g)!
  g.event=call.incident
  const id=call.cover.relief!.id
  assert.ok(['mei','sam'].includes(id))
  assert.equal(chooseEvent(g,0),null)
  assert.equal(g.staff.filter(e=>onDuty(g,e)).length,2)
  tick(g,22/MINUTES_PER_SECOND)
  assert.equal(g.staff.filter(e=>onDuty(g,e)).length,3)
  assert.equal(g.staff.filter(e=>e.hired).length,3)
  end(g)
  assert.equal(Object.keys(g.today.hours!).length,4)
})

test('A guaranteed relief shift pays once, even if the owner closes before the bus arrives',()=>{
  const g=offer()
  const {paid,id}=sickCall(g)!.cover.relief!
  assert.equal(chooseEvent(g,0),null)
  assert.equal(closeDay(g),null)
  end(g)
  assert.equal(g.today.hours?.[id],undefined)
  assert.equal(g.today.wages,paid+128)
})

test('An offer cannot vanish, change workers, leak a sick worker onto the floor, or book impossible pay on reload',()=>{
  const g=offer()
  const bad=structuredClone(g)
  bad.event!.options[0].cost-=1
  assert.equal(validateGame(bad),false)
  assert.equal(chooseEvent(g,0),null)
  const sick=g.today.sick!,sub=sick.relief!
  for(const changes of [{id:'eve'},{id:sub.id},{at:g.time+1},{until:1234},{until:'900'},
    {relief:{...sub,paid:1}},{relief:{...sub,start:g.time}},{relief:{...sub,id:'jo'}}]){
    const invalid=structuredClone(g)
    Object.assign(invalid.today.sick!,changes)
    assert.equal(validateGame(invalid),false)
  }
  const invalid=structuredClone(g)
  invalid.staff.find(p=>p.id===sub.id)!.hired=true
  assert.equal(validateGame(invalid),false)
  const active=structuredClone(g)
  for(let i=0;i<90&&!active.orders.some(o=>o.assigned===sub.id);i++)tick(active,1/MINUTES_PER_SECOND)
  active.orders.find(o=>o.assigned===sub.id)!.assigned=sick.id
  assert.equal(validateGame(active),false)
})

test('a returning stand-in earns weekly overtime only for actual work and the incident budget previews it',()=>{
  const g=reload(callOutFixture(true))
  const {id,start,paid}=sickCall(g)!.cover.relief!
  assert.equal(id,'mei')
  assert.equal(paid,90)
  const before=structuredClone(g)
  assert.deepEqual(callOutBudget(g),{extra:39.38,over:24.38})
  assert.deepEqual(g,before)
  assert.equal(chooseEvent(g,0),null)
  assert.equal(g.today.wages,paid)
  assert.equal(budgetLeft(g),-24.38)
  tick(g,(start-g.time+16)/MINUTES_PER_SECOND)
  assert.equal(closeDay(g),null)
  end(g)
  assert.equal(g.today.hours?.mei,.25)
  assert.equal(g.today.weekPremium,1.88)
  assert.equal(g.today.wages,128+paid+1.88)
})
