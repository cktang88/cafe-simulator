// node --import tsx tools/people/check-shifts.mts [seeds] [normal|busy|fast|here|owner]
// FROM=13 DETAIL=1 TRAFFIC=1 node --import tsx tools/people/check-shifts.mts 13 owner
// Advance the actual shop and cast with empty skeleton roots. This measures
// timing, bookings and routing, including substeps at the highest game speed.
import assert from 'node:assert/strict'
import * as T from 'three'
import {fresh} from '../../src/state.ts'
import {campaigns,chooseEvent,hire,launchCampaign,openDay,serveOrder,setHouse,startOrder,tick} from '../../src/sim/index.ts'
import {createCast} from '../../src/world/cast.ts'
import {distance,lane} from '../../src/world/castPath.ts'
import {seating} from '../../src/world/seating.ts'
import type {Role} from '../../src/world/people.ts'

const count=Number(process.argv[2]||3)
const detail=!!process.env.DETAIL
const modes=process.argv.slice(3)
const load=async(id:number,role:Role)=>{
  const root=new T.Group()
  root.userData.rig='ffffmmmmffmmfmfm'[id]
  root.userData.family=role
  return {root,update:()=>{},dispose:()=>root.removeFromParent()}
}

for(const mode of modes.length?modes:['normal','busy','fast','here']){
 const speed=mode==='fast'?4:1
 const totals={mode,sales:0,atCounter:0,absent:0,wrongPortrait:0,covers:0,friends:0,sat:0,wrongChair:0,peak:0}
 for(let seed=+(process.env.FROM||1);seed<=count;seed++){
  const game=fresh(seed).game
  if(mode!=='owner')for(const id of ['jo','mei'])hire(game,id)
  if(mode!=='normal')for(const ad of campaigns)launchCampaign(game,ad.id)
  if(mode==='here')setHouse(game,{service:'here'})
  const actors=new T.Group(),camera=new T.PerspectiveCamera()
  camera.position.set(0,1.5,.89)
  camera.lookAt(0,1.3,-5)
  const chairs=seating(game.decor.layout,game.decor.pieces).flatMap(f=>f.seats)
  const cast=createCast({actors,camera,software:!!process.env.SOFTWARE,quality:true},game,chairs,load)
  const arrived=new Set<string>(),seated=new Set<string>(),mismatch=new Set<string>(),switched=new Set<string>()
  const known=new Map<string,string>()
  const nearest=new Map<string,number>()
  assert.equal(openDay(game),null)
  for(let i=0;i<6000&&game.phase!=='report';i++){
   if(game.event)assert.equal(chooseEvent(game,0),null)
   cast.sync(game.orders.find(o=>o.status==='waiting')??game.orders[0])
   await Promise.resolve()
   cast.animate(.1,true,speed)
   const find=(name:string,member=0)=>actors.children.find(a=>a.userData.customer===name&&a.userData.member===member)
   const describe=(actor?:T.Object3D)=>actor?[actor.userData.activity,actor.position.x.toFixed(2),actor.position.z.toFixed(2)].join(' '):'missing'
   const live=actors.children.filter(a=>a.userData.family==='guest')
   if(process.env.TRAFFIC&&i%50===0&&live.length>9){
    const line=live.map(p=>[p.userData.customer,p.userData.member,p.userData.activity,p.userData.task,
      p.position.x.toFixed(2),p.position.z.toFixed(2),p.userData.carry?.userData.kind].join(' '))
    console.log(seed,i,Math.round(game.time),live.length,line.join(' / '))
   }
   totals.peak=Math.max(totals.peak,live.length)
   for(const ticket of game.orders){
    const person=find(ticket.customer)
    if(!person?.userData.activity)continue
    if(person.userData.portrait!==ticket.portrait)mismatch.add(ticket.id)
    for(const [i,id] of (ticket.companions??[]).entries()){
     const friend=find(ticket.customer,i+1)
     if(friend&&friend.userData.portrait!==id)mismatch.add(ticket.id+'#'+(i+1))
    }
    const d=distance(person.position,lane(0))
    nearest.set(ticket.id,Math.min(d,nearest.get(ticket.id)??100))
    if(d<.9)arrived.add(ticket.id)
   }
   const occupied=new Set<string>()
   for(const q of game.guests)for(let j=0;j<q.party;j++){
    const person=find(q.customer,j)
    const key=q.customer+'#'+j
    if(j&&!known.has(key))totals.friends++
    const expected=j?q.companions?.[j-1]:q.portrait
    if(expected===undefined||person&&person.userData.portrait!==expected)mismatch.add(key)
    known.set(key,[Math.round(game.time),q.chairs?.[j],Math.round(q.until-(q.since??game.time)),describe(person)].join(' '))
    if(person?.userData.activity!=='seated')continue
    seated.add(key)
    const seat=person.userData.seat
    assert.ok(!occupied.has(seat),'duplicate chair '+seat)
    occupied.add(seat)
    if(q.chairs&&q.chairs[j]!==seat)switched.add(key)
   }
   const before=game.orders.slice()
   if(mode==='owner'){
    for(const order of before)if(order.status==='ready')assert.equal(serveOrder(game,order.id),null)
    for(const order of before)if(order.status==='waiting'&&!startOrder(game,order.id))break
   }
   tick(game,speed*.1)
   for(const order of before){
    if(game.orders.includes(order)||!game.visits[order.customer])continue
    totals.sales++
    if(arrived.has(order.id))totals.atCounter++
    else{
     const a=find(order.customer)
     if(!a?.userData.activity)totals.absent++
     if(detail)console.log(mode,seed,'handoff',Math.round(game.time),order.customer,
       order.persona,(game.time-order.arrivedAt).toFixed(2),nearest.get(order.id)?.toFixed(2),describe(a))
    }
   }
  }
  assert.equal(game.phase,'report')
  totals.covers+=known.size
  totals.sat+=seated.size
  totals.wrongChair+=switched.size
  totals.wrongPortrait+=mismatch.size
  if(detail)for(const [key,where] of known)if(!seated.has(key))console.log(mode,seed,'diner',key,where)
  cast.dispose()
 }
 console.log(JSON.stringify(totals))
 assert.ok(!totals.wrongChair&&!totals.wrongPortrait&&!totals.absent)
 // Owner seeds 1, 7 and 13 cover the window bench, departing companions
 // and someone returning mid-exit. A blocked lane once collected 93 people.
 assert.ok(totals.peak<32,'doorway backed up')
 assert.ok(totals.sales&&totals.atCounter/totals.sales>.86,'counter traffic')
 assert.ok(totals.covers&&totals.sat/totals.covers>(process.env.SOFTWARE?.64:.84),'seated visitors')
}
