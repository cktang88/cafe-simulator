import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {createGame,hire,openDay,tick,MINUTES_PER_SECOND} from '../sim'
import {barPlan} from '../sim/barFlow'
import {crewJobs} from './crew'
import {coffeeAnchors} from './barLayout'
import {barX,barY,teaX,teaZ} from './servicePoints'
import {serviceView,watchService,type ServiceView} from './serviceView'
import type {Lens} from './lens'

test('a busy register leads to the actual barista station without a change to service',()=>{
  const g=createGame(42)
  for(const id of ['jo','mei'])hire(g,id)
  openDay(g)
  const ticket=g.orders[0]
  const views=new Set<string>()
  while(g.time<ticket.arrivedAt+5){
    const jobs=crewJobs(g,g.staff.filter(e=>e.hired),new Map())
    const before=JSON.stringify(g)
    const station=serviceView(g,ticket,o=>jobs.get((o.assigned??o.till?.id)!))
    if(ticket.checkoutAt!==undefined)assert.equal(station,'till')
    if(ticket.status==='making')assert.equal(station,'espresso')
    assert.equal(JSON.stringify(g),before)
    views.add(station)
    tick(g,.07/MINUTES_PER_SECOND)
  }
  assert.deepEqual(views,new Set(['espresso','till']))
})

test('hot matcha stays at the milk wand and iced tea and smoothies stay at the back bench',()=>{
  for(const [id,station] of [['matcha-hot','espresso'],['matcha-iced','tea'],['smoothie-iced','blender'],['cookie','pastry']]){
    const g=createGame(42)
    hire(g,'jo')
    openDay(g)
    const o=g.orders[0]
    o.status='making'
    o.assigned='jo'
    o.items=[{...o.items[0],productId:id,qty:1}]
    o.bar=barPlan(g,o,'jo',4).bar
    for(const step of o.bar){
      g.time=(step.from+step.to)/2
      const crew=crewJobs(g,[g.staff.find(e=>e.id==='jo')!],new Map())
      assert.equal(serviceView(g,o,()=>crew.get('jo')),station,id+' '+step.tool)
    }
  }
})

test('quick prep follows the selected drink, with a clear view of the other shots',()=>{
  const g=createGame(42)
  openDay(g)
  const o=g.orders[0]
  o.status='making';o.assigned='player'
  o.bar=barPlan(g,o,'player',3).bar
  const other={...o,id:'iced',items:[{...o.items[0],productId:'smoothie-iced'}]}
  other.bar=barPlan(g,other,'player',3).bar
  const idle={...other,id:'waiting',status:'waiting' as const}
  g.orders=[idle,o,other]
  g.time=o.bar.find(j=>j.tool==='group')!.from+.05
  const free=()=>undefined
  assert.equal(serviceView(g,idle,free),'groups')
  // The second receipt still waits on the first operator's hands.
  assert.equal(serviceView(g,other,free),'groups')
  g.time=other.bar.find(j=>j.tool==='blend')!.from+.05
  assert.equal(serviceView(g,other,free),'motor')
})

test('an idle operator faces the next scheduled step even when the first line is later',()=>{
  const g=createGame(11)
  openDay(g)
  const o=g.orders[0]
  o.status='making';o.assigned='player'
  o.items=['latte-hot','green-tea-hot'].map(productId=>({...o.items[0],productId,qty:1}))
  o.bar=barPlan(g,o,'player',4).bar
  assert.equal(o.bar[0].cup,0)
  g.time=Math.min(...o.bar.map(j=>j.from))-.01
  assert.equal(serviceView(g,o,()=>undefined),'bench')
})

test('work stays clear of the receipt and controls at phone, tablet and desktop sizes',()=>{
  const points:Record<ServiceView,number[][]>={
    espresso:[[-1.585,1.61,.8],[-1.45,1.29,.33],[-1.97,1.16,.32]],
    groups:[[-1.82,1.21,.17],[-1.32,1.21,.17]],
    bench:[[.14,1.162,3.59],[-.10,1.385,4.03]],
    motor:[[-.82,1.43,3.94],[-.596,1.065,3.578]],
    case:[[1.43,1.474,.29],[1.328,1.17,.45]],
    middle:[[1.77,1.474,.29],[1.679,1.17,.45]],
    far:[[2.032,1.474,.29],[1.94,1.17,.45]],
    tea:[[.165,1.49,3.215],[.14,1.065,3.575]],
    blender:[[-.765,1.50,3.215],[-.596,1.065,3.578]],
    payment:[[1.05,1.251,.067],[.87,1.164,.027]],
    till:[[.814,1.50,.833],[.98,1.22,.025]],
    pastry:[[1.448,1.50,.833],[1.448,1.25,.371]],
  }
  const problems:string[]=[]
  for(const [w,h] of [[1280,760],[1000,620],[768,1024],[390,844],[320,568],[667,375]]){
    const camera=new PerspectiveCamera(54,w/h,.014,70)
    const l={camera,config:{focus:{value:1},aperture:{value:1}}} as Lens
    for(const id of Object.keys(points) as ServiceView[]){
      watchService(l,id,w,h)
      camera.updateMatrixWorld()
      for(const [x,y,z] of points[id]){
        const p=new Vector3(x,y,z).project(camera)
        const px=(1+p.x)*w/2,py=(1-p.y)*h/2
        const split=w<=760&&h>560
        const edge=split?w:w-(w<761?262:w<=920?290:w<=1070?321:355)
        if(!(px>24&&px<edge&&py>95&&py<(split?.478:.84)*h))problems.push(
          [id,w,h,x,y,z,Math.round(px),Math.round(py)].join(' '))
      }
    }
  }
  assert.deepEqual(problems,[])
})

test('the operator can reach the third smoothie glass without leaving the frame',()=>{
  for(const [w,h] of [[1440,966],[1280,760],[1000,620],[930,694],[840,860],[768,1024],[390,844],[320,568],[667,375]]){
    const camera=new PerspectiveCamera(54,w/h,.014,70)
    const lens={camera,config:{focus:{value:1},aperture:{value:1}}} as Lens
    const phone=w<=760&&h>560
    const right=phone?w:w-(w<761?262:w<=920?290:w<=1070?321:Math.max(355,.29*w))
    const left=w<=920||h<=560?62:.026*w+198
    for(const [view,points] of [
      ['motor',[[-.961,1.458,.086],[-.284,1.255,-.38],[-.309,.94,-.312],[-1.018,1.314,-.263]]],
      ['bench',[[-.212,.94,-.226],[.224,1.255,-.16],[-.242,1.399,.188]]],
    ] as const){
      watchService(lens,view,w,h)
      camera.updateMatrixWorld()
      for(const [x,y,z] of points){
        const p=new Vector3(teaX+x,y,teaZ+z).project(camera)
        const px=(1+p.x)*w/2,py=(1-p.y)*h/2
        assert(px>left&&px<right&&py>95&&py<h*(phone?.48:.74),
          [view,w,h,x,y,z,Math.round(px),Math.round(py)].join(' '))
      }
    }
  }
})

test('owner grips clear the guest queue and receipt on single, double and triple machines',()=>{
  for(const [w,h] of [[1440,966],[1280,760],[1000,620],[930,694],[768,1024],[390,844],[320,568],[667,375]]){
    const camera=new PerspectiveCamera(54,w/h,.014,70)
    const lens={camera,config:{focus:{value:1},aperture:{value:1}}} as Lens
    const phone=w<=760&&h>560
    const right=phone?w:w-(w<761?262:w<=920?290:w<=1070?321:Math.max(355,.29*w))
    const left=w<=920?62:.026*w+198
    for(const level of [0,1,2]){
      const {grinder,jug}=coffeeAnchors(level)
      watchService(lens,'groups',w,h,level)
      camera.updateMatrixWorld()
      for(const [x,y,z] of [[grinder+.094,.1166,.19],[-.422,.075,.419],[jug+.047,.148,.25],[.2,.2,.52],[-.04,0,.46]]){
        const p=new Vector3(barX+x,barY+y,z).project(camera)
        const px=(1+p.x)*w/2,py=(1-p.y)*h/2
        assert(px>left&&px<right&&py>95&&py<h*(phone?.48:.71),
          [w,h,level,x,y,z,Math.round(px),Math.round(py)].join(' '))
      }
    }
  }
})
