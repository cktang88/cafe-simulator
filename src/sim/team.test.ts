import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {closeDay,createGame,dismissOrder,finishOrder,hire,nextDay,openDay,schedule,serveOrder,startOrder,tick,validateGame} from './index'
import {bookPickup} from './customers'
import {planStaff,processOrders} from './service'

test('the opening guest can wait for the owner but idle staff help at the usual time',()=>{
  const g=createGame(24)
  hire(g,'jo')
  openDay(g)
  const first=g.orders[0]
  assert.equal(first.patience,60)
  tick(g,1.4)
  assert.equal(first.assigned,null)
  tick(g,.2)
  assert.equal(first.assigned,'jo')
  assert.equal(first.paidAt,first.arrivedAt+2.25)
  assert.equal(first.paid,first.total)
  assert(validateGame(g))
})

test('daily staff counts record only completed staff handoffs, and old saves retain career counts',()=>{
  const g=createGame(24)
  hire(g,'jo')
  openDay(g)
  const first=g.orders[0]
  assert.equal(startOrder(g,first.id),null)
  assert.equal(finishOrder(g,first.id,.92),null)
  assert.equal(serveOrder(g,first.id),null)
  assert.deepEqual(g.today.byEmployee,{})
  assert(bookPickup(g,'matcha'))
  assert.equal(closeDay(g),null)
  tick(g,1.6)
  assert.deepEqual(g.today.byEmployee,{})
  const old=structuredClone(g)
  delete old.today.byEmployee
  for(const shop of [g,old]){
    tick(shop,120)
    assert.equal(shop.today.served,2)
    assert.equal(shop.staff[0].served,1)
    assert.ok(validateGame(shop))
  }
  assert.deepEqual(g.today.byEmployee,{jo:1})
  assert.equal(old.today.byEmployee,undefined)
  for(const bad of [{jo:-1},{jo:2,mei:1},{jo:1.2},{unknown:1},null]){
    assert.equal(validateGame({...g,today:{...g.today,byEmployee:bad}}),false)
  }
  assert.equal(nextDay(g),null)
  assert.deepEqual(g.today.byEmployee,{})
  assert.deepEqual(g.history[0].byEmployee,{jo:1})
  assert.ok(validateGame(g))
})

test('staff preview lets the team move ahead of a ticket without taking it from the player',()=>{
  const g=createGame(24)
  assert.equal(hire(g,'jo'),null)
  assert.equal(hire(g,'mei'),null)
  assert.equal(openDay(g),null)
  assert.equal(dismissOrder(g,g.orders[0].id),null)
  assert(bookPickup(g,'bakery'))
  assert(bookPickup(g,'matcha'))
  const before=structuredClone(g)
  assert.deepEqual(planStaff(g),[])
  const preview=planStaff(g,true)
  assert.deepEqual(preview.map(p=>p.employee.id),['mei'])
  assert.deepEqual(g,before)
  processOrders(g)
  assert.deepEqual(g,before)
  g.time+=2.25
  processOrders(g)
  assert.deepEqual(g.orders.map(o=>o.assigned),['mei',null])
  assert.equal(planStaff(g,true).length,0)
  g.time=g.tillFreeAt!
  processOrders(g)
  assert.deepEqual(g.orders.map(o=>o.assigned),['mei','jo'])
  assert.equal(planStaff(g,true).length,0)
  assert(validateGame(g))
})

test('a free worker rescues a time-sensitive customer before an unhurried group order',()=>{
  const g=createGame()
  hire(g,'jo')
  openDay(g)
  const patient=g.orders[0]
  patient.patience=28
  assert(bookPickup(g,'bakery'))
  const urgent=g.orders[1]
  urgent.patience=6
  g.time+=3
  processOrders(g)
  assert.equal(urgent.assigned,'jo')
  assert.equal(patient.assigned,null)
  assert.equal(g.orders[0],patient)
  assert(validateGame(g))
})

test('equally capable staff avoid overtime when a full shift is available',()=>{
  const g=createGame()
  hire(g,'jo');hire(g,'mei')
  schedule(g,'jo',7,8,'barista')
  schedule(g,'mei',7,15,'barista')
  g.staff[1].speed=g.staff[0].speed
  openDay(g)
  const o=g.orders[0]
  o.arrivedAt=473;o.patience=25
  g.time=479
  processOrders(g)
  assert.equal(o.assigned,'mei')
})

test('routine service grows experience below the training ceiling',()=>{
  for(const initial of [82,92]){
    const g=createGame()
    hire(g,'jo')
    g.staff[0].served=89
    g.staff[0].speed=initial
    openDay(g)
    tick(g,11)
    assert.equal(g.staff[0].served,90)
    assert.equal(g.staff[0].speed,initial===82?83:initial)
    assert(validateGame(g))
  }
})
