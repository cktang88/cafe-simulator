import assert from 'node:assert/strict'
import test from 'node:test'
import {Group,Mesh,type ShaderMaterial,type BufferGeometry} from 'three'
import {createGame,openDay,startBatch,defaultHouse,tick,MINUTES_PER_SECOND} from '../sim'
import {arrive} from '../sim/customers'
import {barPlan,espressoHeads,pouring} from '../sim/barFlow'
import {liveBar} from './liveBar'
import {barLayout} from './barLayout'

function orders(heads:number,drink='espresso-hot'){
  const g=createGame(1)
  g.equipment.espresso.level=heads-1
  openDay(g)
  g.orders=[]
  g.house={...defaultHouse,service:'takeaway'}
  delete g.approaching
  for(const p of g.products){p.enabled=p.id===drink;p.special=false}
  for(let i=0;i<20&&g.orders.length<3;i++)arrive(g)
  assert.equal(startBatch(g,g.orders[0].id),null)
  tick(g,(g.orders[0].batchAt!-g.time+1e-7)/MINUTES_PER_SECOND)
  return g
}

test('each live head follows its own ticket, shot time, and real grinder queue',()=>{
  for(const count of [1,2,3]){
    const actors=new Group(),g=orders(count)
    const bar=liveBar(actors,g,0,0)
    const heads=actors.children[0].children.filter(m=>m.name==='Extraction')
    const mill=actors.getObjectByName('Dosing')!
    const warm=actors.getObjectByName('Steam milk')!
    assert.equal(heads.length,espressoHeads(g))
    assert.equal(bar.sync(),true)
    assert(mill.visible)
    assert(!warm.visible)
    assert(!heads.some(h=>h.visible))
    g.time+=[.64,.57,.51][count-1]
    assert.equal(bar.sync(),true)
    assert.equal(bar.sync(),false)
    assert(!mill.visible)
    const expected=pouring(g)
    assert.equal(expected.length,count)
    for(const [i,head] of heads.entries()){
      assert(head.visible)
      assert.equal(head.userData.order,expected[i]!.id)
      assert.equal(head.position.x,barLayout(count-1).groups[i]*.001)
      assert(head.getObjectByName('cup-seal'))
      const jet=head.getObjectByName('Split extraction') as Mesh
      for(const attr of Object.values(jet.geometry.attributes))assert(attr.array.every(Number.isFinite))
    }
    g.time=g.orders[0].bar!.find(j=>j.tool==='group')!.to+.01
    assert(bar.sync())
    assert(!heads[0].visible)
    g.time+=6
    bar.sync()
    assert(!heads.some(h=>h.visible))
    assert(!mill.visible)
    assert.equal(bar.sync(),false)
    bar.dispose()
    assert.equal(actors.children.length,0)
  }
})

test('an active steam booking lifts a pitcher to the correct side and shuts off on completion',()=>{
  const actors=new Group(),g=orders(2,'latte-hot')
  const bar=liveBar(actors,g,0,0)
  const j=g.orders.flatMap(o=>o.bar!).find(j=>j.tool==='steam')!
  const wands=actors.children[0].children.filter(m=>m.name==='Steam milk')
  assert.equal(wands.length,2)
  g.time=j.from+.01
  assert(bar.sync())
  assert(wands[j.lane].visible)
  assert(wands[j.lane].getObjectByName('steam')!.visible)
  g.orders=[]
  assert(bar.sync())
  assert(wands.every(w=>!w.visible))
  bar.dispose()
})

test('a ticket change at a frozen time only releases the affected head',()=>{
  const actors=new Group(),g=orders(3)
  const service=liveBar(actors,g,0,0)
  g.time+=.51
  const heads=actors.children[0].children.filter(m=>m.name==='Extraction')
  assert(service.sync())
  assert(heads.every(h=>h.visible))
  const panel=actors.getObjectByName('Backplate reflections') as Mesh<BufferGeometry,ShaderMaterial>
  assert(panel.visible)
  const cups=panel.material.uniforms.cups.value
  assert.equal(cups[2].x,.248)
  assert(cups[1].w>.05)
  const removed=g.orders.splice(1,1)[0]
  assert(service.sync())
  assert.deepEqual(heads.map(h=>h.visible),[true,false,true])
  assert.equal(cups[1].w,0)
  assert(cups[2].w>.05)
  assert(!service.sync())
  g.orders.push(removed)
  assert(service.sync())
  assert(heads.every(h=>h.visible))
  assert(cups[1].w>.05)
  g.orders=[]
  assert(service.sync())
  assert(!panel.visible)
  service.dispose()
})

test('an extra shot and a red eye pull a separate 18 ml single for the correct guest',()=>{
  for(const productId of ['latte-hot','filter-hot']){
    const g=orders(2,'latte-hot')
    const order=g.orders[0]
    g.orders=[order]
    order.modifier=''
    const line=order.items[0]
    order.items=[{...line,qty:1},{...line,qty:1,productId,modifier:'Extra shot'}]
    order.bar=barPlan(g,order,'player',5).bar
    const actors=new Group(),bar=liveBar(actors,g,0,0)
    const groups=order.bar.filter(j=>j.tool==='group')
    assert.equal(groups.length,productId==='filter-hot'?2:3)
    for(const j of groups){
      g.time=j.to-.0001
      assert(bar.sync())
      const head=actors.children[0].children.filter(c=>c.name==='Extraction')[j.lane]
      const cup=head.children.find(c=>c.visible&&c.getObjectByName('Crema'))!
      const single=j===groups.at(-1)
      const crema=cup.getObjectByName('Crema')!
      assert.equal(cup.name,single?'Transfer cup':'Branded takeaway')
      const base=single?.0138:.029,h=crema.position.y-(single?.013:.007)
      const r=crema.scale.x
      const ml=1e6*Math.PI*h*(base**2+base*r+r**2)/3
      assert(Math.abs(ml-(single?18:36))<.1)
    }
    bar.dispose()
  }
})

test('the split starts and ends in independent beads, with continuous narrowing jets in between',()=>{
  const g=orders(1,'latte-hot'),actors=new Group()
  const bar=liveBar(actors,g,0,0)
  const job=g.orders[0].bar!.find(j=>j.tool==='group')!
  const jet=actors.getObjectByName('Split extraction') as Mesh<BufferGeometry>
  const panel=actors.getObjectByName('Backplate reflections') as Mesh<BufferGeometry,ShaderMaterial>
  const {position:p,color:c}=jet.geometry.attributes
  const sample=(phase:number)=>{
    g.time=job.from+(job.to-job.from)*phase
    assert(bar.sync())
    assert.equal(jet.geometry.attributes.position,p)
    assert.equal(jet.geometry.attributes.color,c)
    for(const attr of Object.values(jet.geometry.attributes))assert(attr.array.every(Number.isFinite))
    return panel.material.uniforms.flow.value.x
  }
  const edge=p.count/2-1
  assert.equal(sample(.02),0)
  assert(p.getY(0)-p.getY(edge)<.012)
  assert(p.getY(0)>p.getY(edge+1))
  assert.equal(sample(.4),1)
  assert(p.getY(0)-p.getY(edge)>.086)
  assert(p.getZ(0)>p.getZ(edge-7))
  const early=c.array.slice()
  assert.equal(sample(.83),1)
  const sum=()=>Array.from(c.array).reduce((a,b)=>a+b)
  const late=sum()
  sample(.4)
  assert.deepEqual(c.array,early)
  assert(sum()<late)
  assert.equal(sample(.989),0)
  assert(p.getY(0)-p.getY(edge)<.012)
  g.time=job.to
  assert(bar.sync())
  assert(!jet.parent!.visible)
  assert(!panel.visible)
  bar.dispose()
})

test('render samples advance an active stream without starting a waiting head or mutating bookings',()=>{
  const g=orders(2)
  const actors=new Group()
  const bar=liveBar(actors,g,0,0)
  const first=g.orders[0].bar!.find(j=>j.tool==='group')!
  const second=g.orders[1].bar!.find(j=>j.tool==='group')!
  const heads=actors.children[0].children.filter(o=>o.name==='Extraction')
  g.time=first.from+.078
  const saved=JSON.stringify(g)
  bar.sync()
  const stream=heads[0].getObjectByName('Split extraction') as Mesh
  const points=stream.geometry.attributes.position
  const before=points.array.slice()
  assert(bar.sync(g.time+.02))
  assert.notDeepEqual(before,points.array)
  assert(!bar.sync(g.time+.02))
  assert(bar.sync(second.from+.003))
  assert(heads[0].visible&&!heads[1].visible)
  assert.equal(JSON.stringify(g),saved)
  g.time=second.from+.003
  assert(bar.sync(g.time))
  assert(heads[0].visible&&heads[1].visible)
  bar.dispose()
})
