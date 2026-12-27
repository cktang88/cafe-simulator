import test from 'node:test'
import {firstPortrait} from '../../sim/game'
import {startShift} from '../../sim/featured'
import {strict as assert} from 'node:assert'
import {createGame,openDay,setHouse,startOrder,finishOrder,serveOrder,hire,tick,chooseEvent,nextDay} from '../../sim/index'
import {publisher,subscriber,bind,framing} from './state'

test('transfers preserve live tickets, visits and the selected oven tray across worker messages',()=>{
  const g=createGame(14)
  setHouse(g,{service:'here'})
  openDay(g)
  const send=publisher(),receive=subscriber()
  const frame=()=>receive(structuredClone(send(g)))
  const shop=frame(),p=shop.products[0],o=shop.orders[0]
  const f=g.orders[0]
  assert.ok(o)
  assert.notEqual(o,f)
  assert.equal(startOrder(g,o.id),null)
  assert.equal(frame(),shop)
  assert.equal(shop.orders[0],o)
  assert.equal(o.status,'making')
  assert.equal(shop.products[0],p)
  assert.equal(finishOrder(g,o.id,.98),null)
  assert.equal(frame().orders[0],o)
  assert.equal(serveOrder(g,o.id),null)
  const v=frame().visits[o.customer]
  assert.ok(v)
  assert.equal(shop.orders.includes(o),false)
  assert.equal(o.status,'ready')
  assert.equal(shop.regulars[o.customer],1)
  assert.notEqual(v,g.visits[o.customer])
  g.guests=[]
  g.visits[o.customer].rating=1.2
  assert.equal(frame().visits[o.customer],v)
  assert.equal(v.rating,1.2)
  assert.equal(send(g).changes.length,0)
  const first={productId:p.id,qty:1,readyAt:13}
  g.batches=[first,{...first}]
  const last=frame().batches[1]
  const focus={bay:'oven' as const,pull:g.batches[1],grip:()=>{}}
  const view=structuredClone(framing(g,{view:'kitchen',speed:1,paused:true,explore:false,backFocus:focus}))
  assert.equal(bind(shop,view,focus.grip,undefined).backFocus?.pull,last)
  g.batches.shift()
  assert.equal(frame().batches[0],last)
  delete g.approaching
  assert.ok(!('approaching' in frame()))
  assert.deepEqual(shop.log,[])
  assert.deepEqual(shop.history,[])
})

test('the background shop sees the same visitors over busy service and morning changes',()=>{
  const g=createGame(9)
  hire(g,g.staff[0].id)
  hire(g,g.staff[1].id)
  const send=publisher(),receive=subscriber()
  for(let i=0;i<3;i++){
    assert.equal(openDay(g),null)
    for(let step=0;step<330;step++){
      if(g.event)chooseEvent(g,g.event.options.findIndex(item=>!item.cost))
      tick(g,1.5)
      const scene=receive(structuredClone(send(g)))
      assert.deepEqual(scene.orders,g.orders)
      assert.deepEqual(scene.guests,g.guests)
      assert.deepEqual(scene.visits,g.visits)
      assert.deepEqual(scene.regulars,g.regulars)
      if(g.phase==='report')break
    }
    assert.equal(g.phase,'report')
    assert.ok(g.today.served>3)
    nextDay(g)
  }
})

test('watching the selected drink crosses the worker boundary independently of walking',()=>{
  const g=createGame(42)
  openDay(g)
  const p={view:'floor' as const,speed:1,paused:true,explore:false,watch:true,ticket:g.orders[0],backFocus:null}
  const frame=structuredClone(framing(g,p))
  const copy=subscriber()(structuredClone(publisher()(g)))
  const bound=bind(copy,frame,undefined,undefined)
  assert.equal(bound.watch,true)
  assert.equal(bound.ticket,copy.orders[0])
  assert.equal(bound.explore,false)
  assert.equal(bound.view,'floor')
  assert(!('watch' in copy))
  assert.equal(framing(g,{...p,watch:false}).watch,false)
})

test('warming the expected first walk-in across renderers cannot change the live guest list',()=>{
  for(let seed=1;seed<=48;seed++){
    const g=createGame(83*seed)
    if(seed%3)hire(g,'jo')
    if(seed%2)g.pace='day'
    if(seed%4)g.openHour=6
    const pristine=structuredClone(g)
    const morningGuest=firstPortrait(g)
    const p={view:'floor' as const,speed:1,paused:false,explore:false,morningGuest,backFocus:null}
    const frame=structuredClone(framing(g,p))
    const copy=subscriber()(structuredClone(publisher()(g)))
    const bound=bind(copy,frame,undefined,undefined)
    assert.deepEqual(g,pristine)
    assert.equal(startShift(g),null)
    assert.equal(g.orders[0]?.portrait,bound.morningGuest)
    assert.equal(firstPortrait(g),undefined)
    assert(!('morningGuest' in g))
    assert(!('morningGuest' in copy))
  }
})

test('final frame tells the worker who has the cup even after that ticket leaves the queue',()=>{
  const g=createGame(702)
  openDay(g)
  const [ticket]=g.orders
  const send=publisher(),receive=subscriber()
  const counter=receive(structuredClone(send(g)))
  const [seen]=counter.orders
  assert.equal(startOrder(g,ticket.id),null)
  assert.equal(finishOrder(g,ticket.id,1),null)
  receive(structuredClone(send(g)))
  assert.equal(serveOrder(g,ticket.id),null)
  receive(structuredClone(send(g)))
  const last=framing(g,{view:'floor',speed:1,paused:false,explore:false,backFocus:null,lastPickup:ticket.id})
  const shot=bind(counter,structuredClone(last),undefined,undefined)
  assert.equal(counter.orders.length,0)
  assert.equal(shot.lastPickup,seen.id)
  assert.equal(shot.ticket,undefined)
  assert.equal(counter.visits[seen.customer]?.day,g.day)
})
