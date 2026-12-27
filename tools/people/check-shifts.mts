// node --import tsx tools/people/check-shifts.mts [seeds] [normal|busy|fast|here|owner|solo|hour]
// FROM=5 DETAIL=1 TRAFFIC=1 node --import tsx tools/people/check-shifts.mts 5 owner
// LIVE=1 follows final sales through collection before the report, including owner handoffs.
// LEGACY=1 checks old saves without a reserved queue. FOLLOW='Jane,Deb' traces the named guests.
// Advance the actual shop and cast with empty skeleton roots. This measures
// timing, bookings and routing, including substeps at the highest game speed.
import assert from 'node:assert/strict'
import * as T from 'three'
import {liveStep,finishPickup} from '../../src/lastPickup.ts'
import {fresh} from '../../src/state.ts'
import {startShift,atBreak,minutesPerSecond} from '../../src/sim/featured.ts'
import {MINUTES_PER_SECOND} from '../../src/sim/catalog.ts'
import {campaigns,chooseEvent,hire,launchCampaign,openDay,serveOrder,setHouse,startOrder,tick} from '../../src/sim/index.ts'
import {createCast} from '../../src/world/cast.ts'
import {distance,lane} from '../../src/world/castPath.ts'
import {seating} from '../../src/world/seating.ts'
import type {Role} from '../../src/world/people.ts'

const count=Number(process.argv[2]||3)
const detail=!!process.env.DETAIL
const watch=!!process.env.LIVE
const modes=process.argv.slice(3)
const load=async(id:number,role:Role)=>{
  const root=new T.Group()
  root.userData.rig='ffffmmmmffmmfmfm'[id]
  root.userData.family=role
  return {root,update:()=>{},dispose:()=>root.removeFromParent()}
}

for(const mode of modes.length?modes:['normal','busy','fast','here']){
 const speed=mode==='fast'?4:1
 const hour=mode==='hour'||mode==='solo'
 const owner=mode==='owner'||mode==='solo'
 const totals={mode,finals:0,cut:0,longest:0,carried:0,carryLate:0,readyAtEnd:0,missing:0,tapped:0,doorSamples:0,closest:1,contact:0,sales:0,atCounter:0,absent:0,wrongPortrait:0,covers:0,friends:0,sat:0,wrongChair:0,peak:0}
 for(let seed=+(process.env.FROM||1);seed<=count;seed++){
  const game=fresh(seed).game
  if(!owner)for(const id of ['jo','mei'])hire(game,id)
  if(mode!=='normal')for(const ad of campaigns)launchCampaign(game,ad.id)
  if(mode==='here')setHouse(game,{service:'here'})
  const actors=new T.Group(),camera=new T.PerspectiveCamera()
  camera.position.set(0,1.5,.89)
  camera.lookAt(0,1.3,-5)
  const chairs=seating(game.decor.layout,game.decor.pieces).flatMap(f=>f.seats)
  const leaves=['arrivals','departures'].map((name,i)=>{
    const hinge=new T.Group()
    hinge.name=name
    actors.add(hinge)
    return {hinge,side:i?1:-1}
  })
  const cast=createCast({actors,camera,software:!!process.env.SOFTWARE,quality:true},game,chairs,load)
  const tapped=new Set<string>(),seenParcel=new Set<string>()
  const pending=new Map<string,{name:string;age:number}>()
  const seen=new Map<string,string>()
  const arrived=new Set<string>(),seated=new Set<string>(),mismatch=new Set<string>(),switched=new Set<string>()
  const known=new Map<string,string>()
  const nearest=new Map<string,number>()
  game.pace=hour?'hour':'day'
  // Start through the player's action. The lower-level openDay has no
  // reserved walk-ins and is only representative of older saved games.
  assert.equal(process.env.LEGACY?openDay(game):startShift(game),null)
  let final:{id:string;start:number;shown?:number;settled:typeof game}|undefined
  let i=0
  for(;i<6000&&game.phase!=='report';i++){
   if(atBreak(game))break
   if(game.event)assert.equal(chooseEvent(game,0),null)
   cast.sync(game.orders.find(o=>o.status==='waiting')??game.orders[0])
   await Promise.resolve()
   cast.animate(.1,true,final?1:speed)
   const find=(name:string,member=0)=>actors.children.find(a=>a.userData.customer===name&&a.userData.member===member)
   const describe=(actor?:T.Object3D)=>actor?[actor.userData.activity,actor.position.x.toFixed(2),actor.position.z.toFixed(2)].join(' '):'missing'
   const live=actors.children.filter(a=>a.userData.family==='guest')
   for(const a of live){
    const item=a.userData.carry
    if(item){
      const id=item.name.slice('carrying-'.length)
      assert(seen.has(id),'Unrecognized item '+id)
      assert.equal(a.userData.customer,seen.get(id),'Wrong guest for '+id)
      assert.equal(a.userData.member,0)
      assert.equal(item.parent,a)
      if(!seenParcel.has(id)){
        const sale=pending.get(id)
        assert(sale,'Item in hand before payment '+id)
        if((i-sale.age)*.1*speed>3){
          totals.carryLate++
          if(detail)console.log(mode,seed,'delayed',id,sale.name,((i-sale.age)*.1*speed).toFixed(1))
        }
        totals.carried++
        seenParcel.add(id)
        pending.delete(id)
      }
    }
    if(!a.visible)continue
    const {x,z}=a.position
    if(Math.abs(z+8)>1.26||Math.abs(x)>1.28)continue
    totals.doorSamples++
    for(const {side,hinge} of leaves){
      const r=hinge.rotation.y,dx=x-side*.914,dz=z+8
      const along=-side*(dx*Math.cos(r)-dz*Math.sin(r)),normal=dx*Math.sin(r)+dz*Math.cos(r)
      const timber=Math.hypot(along-T.MathUtils.clamp(along,0,.906),normal)-.052
      const grip=Math.hypot(along-.845,normal-T.MathUtils.clamp(normal,-.133,.133))-.017
      const closest=Math.min(timber,grip)
      totals.closest=Math.min(closest,totals.closest)
      if(closest<.19){
        if(totals.contact<8||detail)console.log(mode,seed,i,a.userData.customer,a.userData.member,describe(a),side,r.toFixed(3),timber.toFixed(3),grip.toFixed(3))
        totals.contact++
      }
    }
   }
   const reading=live.filter(a=>a.userData.paymentTime!==undefined)
   assert.ok(reading.length<2,'two guests at the card reader')
   const receipt=reading[0]
   if(receipt){
     const name=receipt.userData.customer
     if(!tapped.has(name)){
       tapped.add(name)
       totals.tapped++
       if(process.env.TAPS)console.log('Tap',game.time.toFixed(2),name,game.orders.find(o=>o.customer===name)?.status??'sold')
     }
   }
   if(process.env.FOLLOW&&i%4===0){
     for(const name of process.env.FOLLOW.split(',')){
       const target=find(name)
       if(!target)continue
       const ticket=game.orders.find(o=>o.customer===name)
       const q=ticket?.status??(game.approaching===name?'next':'-')
       const near=live.filter(a=>a!==target&&a.visible&&distance(a.position,target.position)<.9)
       console.log(game.time.toFixed(1),name,q,ticket?.paidAt?.toFixed(1)??'-',describe(target),target.userData.task,target.userData.paymentTime?.toFixed(2)??'-',target.userData.carry?.userData?.kind??'-',
         near.map(a=>[a.userData.customer,a.userData.member,describe(a)].join(' ')).join(', '))
     }
   }
   if(process.env.TRAFFIC&&i%Number(process.env.EVERY||50)===0&&live.length>6){
    const line=live.map(p=>[p.userData.customer,p.userData.member,p.userData.activity,p.userData.task,
      p.position.x.toFixed(2),p.position.z.toFixed(2),p.userData.carry?.userData.kind].join(' '))
    console.log(seed,i,Math.round(game.time),live.length,line.join(' / '))
   }
   totals.peak=Math.max(totals.peak,live.length)
   for(const ticket of game.orders){
    seen.set(ticket.id,ticket.customer)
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
   if(final){
    const {id,start,settled}=final
    const age=(i-start)*.1
    const hand=live.find(a=>a.visible&&a.userData.carry?.name==='carrying-'+id)
    const motion=hand?.userData.carry?.userData.collect
    if(hand&&(!motion||motion.age>=.62))final.shown??=i
    if(final.shown!==undefined?(i-final.shown)*.1<.8:age<8)continue
    if(!final.shown){
      totals.cut++
      if(detail)console.log(mode,seed,'cut',id,seen.get(id),describe(find(seen.get(id)!)))
    }
    totals.longest=Math.max(totals.longest,age)
    finishPickup(game)
    assert.deepEqual(game,settled,'watching collection changed the settlement')
    continue
   }
   const before=game.orders.slice()
   let manual:string|undefined
   if(owner){
    for(const order of before)if(order.status==='ready'){
     assert.equal(serveOrder(game,order.id),null)
     manual=order.id
    }
    for(const order of before)if(order.status==='waiting'&&!startOrder(game,order.id))break
   }
   const interval=speed*.1*minutesPerSecond(game)/MINUTES_PER_SECOND
   if(watch){
    const id=manual&&game.phase==='closing'&&!game.orders.length?manual:liveStep(game,interval)?.id
    if(id){
     const settled=structuredClone(game)
     tick(settled,interval)
     assert.equal(settled.phase,'report')
     final={id,start:i,settled}
     totals.finals++
    }
   }else tick(game,interval)
   for(const order of before){
    if(game.orders.includes(order)||!game.visits[order.customer])continue
    totals.sales++
    pending.set(order.id,{name:order.customer,age:i})
    if(arrived.has(order.id))totals.atCounter++
    else{
     const a=find(order.customer)
     if(!a?.userData.activity)totals.absent++
     if(detail)console.log(mode,seed,'handoff',Math.round(game.time),order.customer,
       order.persona,(game.time-order.arrivedAt).toFixed(2),nearest.get(order.id)?.toFixed(2),describe(a))
    }
   }
  }
  if(hour)assert.ok(atBreak(game))
  else assert.equal(game.phase,'report')
  // A report or the break can freeze a walk in progress. Record those
  // separately from handoffs missing after ample time to cross the room.
  for(const [id,sale] of pending){
    const age=(i-sale.age)*.1*speed
    if(age<12){
      totals.readyAtEnd++
      if(detail)console.log(mode,seed,atBreak(game)?'break':'closed',id,sale.name,age.toFixed(1))
    }
    else {
      totals.missing++
      if(detail)console.log(mode,seed,'uncollected',id,sale.name,age.toFixed(1))
    }
  }
  totals.covers+=known.size
  totals.sat+=seated.size
  totals.wrongChair+=switched.size
  totals.wrongPortrait+=mismatch.size
  if(detail)for(const [key,where] of known)if(!seated.has(key))console.log(mode,seed,'diner',key,where)
  cast.dispose()
 }
 console.log(JSON.stringify(totals))
 assert.equal(totals.sales,totals.carried+totals.readyAtEnd+totals.missing)
 assert.equal(totals.missing,0,'a paid order never reached its guest')
 assert.equal(totals.contact,0,'guest intersected door or pull')
 assert.ok(!totals.wrongChair&&!totals.wrongPortrait&&!totals.absent)
 // Owner seeds 1, 7 and 13 cover the window bench, departing companions
 // and someone returning mid-exit. A blocked lane once collected 93 people.
 assert.ok(totals.peak<32,'doorway backed up')
 assert.ok(totals.sales&&totals.atCounter/totals.sales>.86,'counter traffic')
 assert.ok(totals.covers&&totals.sat/totals.covers>(process.env.SOFTWARE?.64:.84),'seated visitors')
}
