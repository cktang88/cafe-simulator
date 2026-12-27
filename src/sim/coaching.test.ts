import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {
  chooseEvent,coach,createGame,closeDay,finishOrder,fire,hire,nextDay,
  openDay,schedule,serveOrder,startOrder,tick,validateGame,type Game,type Skill,
} from './index'
import {arrive} from './customers'
import {collectAt} from './checkout'
import {canTeach,handoffLesson,practicing,workStation} from './coaching'
import {planStaff,processOrders} from './service'

function shop(id='theo',focus:Skill='coffee',seed=14){
  const g=createGame(seed)
  assert.equal(hire(g,id),null)
  for(const p of g.products){p.enabled=p.id==='latte-hot';p.special=false}
  assert.equal(coach(g,id,focus),null)
  return g
}
function staffTicket(g:Game){
  g.time+=2.25
  processOrders(g)
  const o=g.orders[0]
  assert.ok(o.assigned)
  g.time=o.readyAt
  processOrders(g)
  assert.equal(o.status,'ready')
  g.time=collectAt(o)
  processOrders(g)
  assert(!g.orders.includes(o))
  return o
}
function byHand(g:Game,score:number){
  const id=g.orders[0].id
  assert.equal(startOrder(g,id),null)
  assert.equal(finishOrder(g,id,score),null)
  assert.equal(serveOrder(g,id),null)
}
function reload(g:Game):Game{
  const data=JSON.parse(JSON.stringify(g))
  assert.ok(validateGame(data))
  return data
}
function finish(g:Game){
  while(g.phase!=='report'){
    if(g.event)assert.equal(chooseEvent(g,g.event.options.findIndex(o=>!o.cost)),null)
    tick(g,1200)
  }
  assert.ok(validateGame(g))
}

test('a precise owner demonstration needs a matching good handoff before it counts',()=>{
  const g=shop()
  openDay(g)
  const e=g.staff[2]
  assert.equal(workStation(g,g.orders[0]),'coffee')
  assert.equal(canTeach(g.staff[2],'coffee'),false)
  assert.ok(coach(g,e.id,'counter'))
  byHand(g,.99)
  assert.equal(e.practice,undefined)
  assert.deepEqual(g.today.lessons?.theo,{skill:'coffee',teacher:'player',observed:true,served:0,demonstrations:0})
  const resumed=reload(g)
  for(const world of [g,resumed]){
    arrive(world)
    const next=staffTicket(world)
    assert.equal(next.assigned,e.id)
    assert.equal(world.today.lessons!.theo.demonstrations,1)
    assert.equal(world.today.lessons!.theo.observed,undefined)
    assert.equal(world.staff[2].practice?.coffee,3) // first handoff, demonstration, Theo's extra
    assert.ok(validateGame(world))
  }
  assert.deepEqual(reload(g),reload(resumed))
})

test('misses, a different station, group deliveries and an absent or busy learner never earn points',()=>{
  const g=shop()
  openDay(g)
  const e=g.staff[2],o=g.orders[0]
  const sample={...o,assigned:'player',precision:.96,startedAt:g.time} as const
  const bad={...sample,precision:.7}
  for(const order of [bad,{...sample,preorder:true as const},{...sample,patience:48},{...sample,concern:'weak' as const}])
    handoffLesson(g,order,5)
  handoffLesson(g,sample,3)
  e.learning='drinks'
  handoffLesson(g,sample,5)
  e.learning='coffee'
  e.startHour++
  handoffLesson(g,sample,5)
  e.startHour--
  o.assigned=e.id
  o.status='making'
  handoffLesson(g,sample,5)
  handoffLesson(g,{...o,concern:'weak'},5,e)
  handoffLesson(g,o,3,e)
  assert.equal(g.today.lessons,undefined)
  assert.equal(e.practice,undefined)
})

test('an experienced on-duty barista can teach, with no credit for two observations in a row',()=>{
  const g=shop()
  hire(g,'jo')
  openDay(g)
  const [jo,mei,theo]=g.staff
  const o={...g.orders[0],startedAt:g.time,assigned:jo.id}
  handoffLesson(g,o,5,mei)
  assert.equal(g.today.lessons,undefined)
  assert.ok(canTeach(jo,'coffee'))
  handoffLesson(g,o,5,jo)
  handoffLesson(g,o,5,jo)
  assert.deepEqual(g.today.lessons,{theo:{skill:'coffee',served:0,demonstrations:0,observed:true,teacher:'jo'}})
  assert.equal(theo.practice,undefined)
  handoffLesson(g,o,5,theo)
  assert.deepEqual(theo.practice,{coffee:3})
})

test('a quiet ticket goes to the learner, a tight deadline goes to the faster barista',()=>{
  const g=shop()
  hire(g,'jo')
  schedule(g,'theo',7,15,'barista')
  openDay(g)
  const ticket=g.orders[0]
  const before=structuredClone(g)
  assert.equal(planStaff(g,true)[0].employee.id,'theo')
  assert.deepEqual(g,before)
  ticket.patience=6
  assert.equal(planStaff(g,true)[0].employee.id,'jo')
})

test('trade early prep time for durable skill on the chosen station, without losing paid training',()=>{
  const g=shop()
  const plain=structuredClone(g)
  assert.equal(coach(plain,'theo'),null)
  const grad=structuredClone(g)
  const learner=g.staff[2]
  for(let day=1;day<=3;day++){
    if(day>1)assert.equal(nextDay(g),null)
    openDay(g)
    finish(g)
    assert.equal(g.today.lessons?.theo.served,day===3?1:4)
    assert.equal(learner.practice?.coffee,Math.min(12,day*5))
    reload(g)
  }
  assert.equal(learner.learning,undefined)
  assert.equal(g.today.lessons?.theo.finished,true)
  assert.ok(canTeach(learner,'coffee'))
  nextDay(g)
  assert.ok(coach(g,learner.id,'coffee'))
  assert.equal(coach(g,learner.id,'drinks'),null)
  assert.equal(fire(g,learner.id),null)
  assert.equal(learner.learning,undefined)
  assert.equal(hire(g,learner.id),null)
  assert.equal(learner.practice?.coffee,12)
  reload(g)
  grad.staff[2].practice=learner.practice
  delete grad.staff[2].learning
  const making=(world:Game)=>{
    openDay(world);world.time+=10.5;processOrders(world)
    return world.orders[0].duration
  }
  const regularTime=making(plain)
  assert.ok(making(shop())>regularTime)
  assert.ok(making(grad)<regularTime)
})

test('late start, rush booking, pending demonstration and unearned signoffs have bounded save rules',()=>{
  const g=shop()
  assert.ok(coach(g,'jo','coffee'))
  assert.ok(coach(g,'theo','pastry' as Skill))
  openDay(g)
  byHand(g,1)
  const original=reload(g)
  assert.equal(practicing(g,{...original.orders[0],preorder:true},g.staff[2]),undefined)
  for(const focus of [{practice:{foo:12}},{learning:'foo'},{practice:{coffee:12}},{practice:{drinks:13}}]){
    const copy=structuredClone(g)
    Object.assign(copy.staff[2],focus)
    assert(!validateGame(copy))
  }
  for(const change of [{teacher:'theo'},{teacher:'ghost'},{served:6},{finished:true},{skill:'counter'},{demonstrations:2}]){
    const copy=structuredClone(g)
    Object.assign(copy.today.lessons!.theo,change)
    assert(!validateGame(copy))
  }
  assert.equal(closeDay(g),null)
  assert.equal(nextDay(g),null)
  assert.equal(g.today.lessons,undefined)
  assert.equal(g.staff[2].practice,undefined)
  assert.equal(g.staff[2].learning,'coffee')
  reload(g)
})
