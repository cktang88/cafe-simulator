// Run real opening hours with no staff. Advance in 50 ms increments at
// normal speed and follow each paid slip in turn. No DOM, canvas or GPU.
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {campaigns,chooseEvent,createGame,launchCampaign,MINUTES_PER_SECOND,serveOrder,takeOrders,tick} from '../../src/sim/index.ts'
import {atBreak,minutesPerSecond,startShift} from '../../src/sim/featured.ts'
import {atRegister} from '../../src/sim/checkout.ts'
import {serviceView,watchTicket,watchedStep} from '../../src/world/serviceView.ts'
import {ownerTools} from '../../src/world/ownerTools.ts'
import {decodeGrips,decodeServiceGrips} from '../../src/world/prepGrip.ts'
import {liveTea} from '../../src/world/liveTea.ts'
import {liveBar} from '../../src/world/liveBar.ts'
import {barX,barY,teaX,teaY,teaZ} from '../../src/world/servicePoints.ts'

for(const [file,decode] of [['grip',decodeGrips],['service',decodeServiceGrips]]){
  const b=readFileSync('public/bar/'+file+'.mesh')
  decode(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength))
}

const hours=Number(process.env.HOURS||6)
assert(Number.isInteger(hours)&&hours>0)
const seen=new Set(),tasks={}
let samples=0,active=0
for(let i=0;i<hours;i++){
  const seed=164+i,g=createGame(seed)
  if(i%3===2)g.equipment.espresso.level=g.equipment.prep.level=2
  if(i%2)for(const ad of campaigns)assert.equal(launchCampaign(g,ad.id),null)
  assert.equal(startShift(g),null)
  const step=.05*minutesPerSecond(g)/MINUTES_PER_SECOND
  const root=new T.Group()
  const hands=ownerTools(root,g)
  const bar=liveBar(root,g,barX,barY)
  const tea=liveTea(root,g,teaX,teaY,teaZ)
  const coffee=root.getObjectByName('Running coffee bar')
  const cold=root.getObjectByName('Running drink station')
  while(g.phase!=='report'&&!atBreak(g)){
    if(g.event)assert.equal(chooseEvent(g,g.event.options.findIndex(o=>o.cost===0)),null)
    const front=g.orders.find(atRegister)
    if(front)takeOrders(g,front.id)
    const served=g.orders.find(o=>o.status==='ready')
    if(served)serveOrder(g,served.id)
    bar.sync()
    tea.sync()
    const making=g.orders.filter(o=>o.status==='making')
    if(making.length)active++
    for(const order of making){
      const station=serviceView(g,order,()=>undefined)
      const ticket=watchTicket(g,order)
      const j=watchedStep(ticket,g.time)
      const context=[seed,g.time.toFixed(3),ticket.id,j?.tool,j?.cup,station].join(' ')
      hands.sync(g.time,station,order)
      seen.add(seed+'/'+order.id)
      const held=root.getObjectByName('Owner hands')
      const match=n=>n.visible&&n.userData.order===ticket.id&&n.userData.cup===j?.cup
      // A timer can control the pump or steeping basket. All other
      // steps need at least one of the owner's hands at the station.
      if(station==='payment'){
        assert(ticket.checkoutAt>g.time&&!ticket.till,context)
        assert.equal(held?.userData.order,ticket.id,context)
        assert(held?.getObjectByName('Right glove'),context)
      }else if(j?.tool==='group'){
        assert.equal(station,'groups',context)
        assert(coffee.children.some(match),context)
      }else if(j?.tool==='filter'||j?.tool==='tea'){
        assert.equal(station,'bench',context)
        assert(cold.children.some(match),context)
      }else{
        assert(held?.children.some(c=>c.name.endsWith('glove')),context)
      }
      const task=j?.tool??station
      tasks[task]=(tasks[task]??0)+1
      samples++
    }
    tick(g,step)
  }
  hands.dispose()
  tea.dispose()
  bar.dispose()
}
assert(seen.size>0)
console.log({hours,tickets:seen.size,active,samples,tasks})
