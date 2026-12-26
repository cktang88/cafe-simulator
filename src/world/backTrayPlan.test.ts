import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bake, createGame, openDay, tick, upgradeEquipment } from '../sim'
import { loadOven, pullTray } from '../sim/oven'
import { railY, trayPlan, upper } from './backTrayPlan'

test('preview, rising dough, and pulling use matching runners without moving neighboring trays',()=>{
  const g=createGame()
  const trays=trayPlan(g)
  const slots=()=>trays.oven.map(t=>t?.product.id)
  const first=trays.update({bay:'oven',item:'cookie',load:2})
  assert.ok(upper(first))
  assert.equal(trays.oven.filter(Boolean).length,2)
  assert.equal(g.batches.length,0)
  assert.equal(openDay(g),null)
  assert.equal(loadOven(g,'cookie',2,0),null)
  assert.equal(bake(g,'croissant'),null)
  trays.update()
  const second=slots().indexOf('croissant')
  assert.equal(slots()[first],'cookie')
  assert.ok(!upper(second))
  assert.equal(trays.oven[first]?.rise,0)
  const a=g.batches[0]
  g.time=(g.time+a.readyAt)/2
  trays.update()
  assert.equal(trays.oven[first]?.rise,.5)
  assert.equal(trays.update({bay:'oven',pull:a}),-1,'nothing to pull early')
  g.time=a.readyAt
  assert.equal(trays.update({bay:'oven',pull:a}),first)
  assert.equal(pullTray(g,a),null)
  trays.update()
  assert.equal(slots()[second],'croissant')
  assert.equal(slots().filter(Boolean).length,1)
  assert.equal(trays.rack.filter(t=>t?.product.id==='cookie').reduce((n,t)=>n+t!.pieces,0),18)
})

test('eight distinct usable rails at the highest oven upgrade',()=>{
  const g=createGame()
  g.money=10000
  for(let i=0;i<2;i++)assert.equal(upgradeEquipment(g,'oven'),null)
  assert.equal(openDay(g),null)
  assert.equal(loadOven(g,'cookie',4,0),null)
  const trays=trayPlan(g)
  trays.update({bay:'oven',load:4,item:'muffin'})
  const y=trays.oven.map((_,i)=>railY(i)).sort((a,b)=>a-b)
  assert.ok(trays.oven.every(Boolean))
  for(let i=1;i<8;i++) assert.ok(y[i]-y[i-1]>.10)
})

test('a staged sheet stays in the lower chamber through auto-unload, dragging and confirmation',()=>{
  const g=createGame()
  assert.equal(openDay(g),null)
  assert.equal(loadOven(g,'cookie',2,0),null)
  const trays=trayPlan(g)
  const stage={bay:'oven',item:'croissant',load:1} as const
  assert.equal(trays.lead(stage),1)
  assert.equal(trays.update(stage),1)
  tick(g,19.5)
  assert.equal(g.batches.length,0)
  assert.equal(trays.update(stage),1,'the pan stayed in the lower chamber')
  assert.equal(trays.lead({...stage,drag:.5}),1,'the camera has the same target during the drag')
  assert.equal(trays.oven[1]?.product.id,'croissant')
  assert.equal(trays.oven[4],undefined)
  assert.equal(loadOven(g,'croissant',1,0),null)
  assert.equal(trays.lead({bay:'oven'}),-1)
  trays.update()
  assert.equal(trays.oven[1]?.batch,g.batches[0],'confirmed bake stays on its original runners')
  assert.equal(trays.update(stage),4,'next bake can use the now free upper chamber')
})
