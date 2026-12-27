import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createGame,openDay,tick,MINUTES_PER_SECOND,finishOrder,startOrder,serveOrder,setHouse,validateGame,seats,occupied} from './index'
import {arrive} from './customers'
import {resolveDesign} from './design'
import {assignSeats,floorNotes,focusSpot,hasOutlet,sharesSmallTable,validReservations} from './tables'
import {seating} from '../world/seating'
import type {Guest} from './types'

test('a shared table has one duplex outlet and parties face each other',()=>{
  const g=createGame(17)
  g.decor.layout.fill(null)
  g.decor.layout[1]='bistro'
  g.decor.layout[3]='communal'
  g.decor.layout[5]='sofa'
  const {workspaces,powered}=floorNotes(g.decor)
  assert.equal(workspaces,6)
  assert.equal(powered,2)
  const chairs=assignSeats(g,3,'chat')
  assert.ok(chairs.every(c=>c.startsWith('3-')))
  const faces=seating(g.decor.layout).find(t=>t.slot===3)!.seats
    .filter(s=>chairs.includes(s.id)).map(s=>Math.cos(s.yaw))
  assert.ok(Math.min(...faces)<-.95&&Math.max(...faces)>.95)
  for(let i=0;i<3;i++){
    const guest:Guest={chairs:assignSeats(g,1,'laptop'),party:1,customer:'Worker '+i,portrait:4,until:500,activity:'laptop'}
    assert.equal(hasOutlet(g.decor,guest),i<2)
    assert.equal(focusSpot(g,guest,.47).stay,i<2?1.09:.84)
    g.guests.push(guest)
  }
  assert.ok(validReservations(g))
  assert.equal(new Set(g.guests.flatMap(q=>q.chairs)).size,3)
  assert.ok(assignSeats(g,1,'break')[0].startsWith('5-'))
  g.guests[2].chairs=g.guests[0].chairs
  assert.ok(!validReservations(g))
})

test('fabric and rugs soften voices and the grinder carries to the nearby tables',()=>{
  const g=createGame()
  g.decor.layout.fill('bistro')
  const d=resolveDesign(g.decor.theme)
  g.decor.design={...d,floor:'checker',walls:'subway',textile:'timber',rug:'none'}
  const reflective=floorNotes(g.decor).reflect
  g.decor.design.aisle='flatweave'
  const softened=floorNotes(g.decor).reflect
  assert.ok(softened<reflective)
  g.decor.design.aisleWidth=1440
  assert.ok(floorNotes(g.decor).reflect<softened)
  g.decor.design.aisle='mosaic'
  assert.equal(floorNotes(g.decor).reflect,reflective)
  g.decor.design={...d,floor:'parquet',walls:'fluted',textile:'velvet',rug:'woven'}
  assert.ok(floorNotes(g.decor).reflect<reflective*.85)
  assert.equal(openDay(g),null)
  const ticket=g.orders[0]
  const spot={...ticket,chairs:['8-0']}
  assert.equal(focusSpot(g,spot,.5).noise,.5)
  assert.equal(startOrder(g,ticket.id),null)
  assert.ok(focusSpot(g,spot,.5).noise>.6)
  spot.chairs=['3-0']
  assert.ok(focusSpot(g,spot,.5).noise<.48)
})

test('walk-ins book real chairs until leaving, through handoff and reloads',()=>{
  let covers=0,parties=0
  for(let i=0;i<40;i++){
    const g=createGame(254+i)
    const layout=['sofa','bench','stool','communal','bistro',null,'plant','shelf']
    g.decor.layout=g.decor.layout.map((_,j)=>layout[(i+5*j+j*j*3)%8])
    assert.equal(setHouse(g,{service:'here'}),null)
    assert.equal(openDay(g),null)
    for(let j=0;j<24;j++){
      if(g.orders.length<4)arrive(g)
      if(!g.orders.length)continue
      assert.ok(occupied(g)<=seats(g))
      assert.ok(validReservations(g))
      const o=g.orders[0]
      if(o.takeaway)continue
      const {id,chairs,party}=o
      assert.equal(chairs?.length,party)
      assert.equal(startOrder(g,id),null)
      if(o.checkoutAt)tick(g,(o.checkoutAt-g.time)/MINUTES_PER_SECOND)
      assert.equal(finishOrder(g,id,1),null)
      assert.equal(serveOrder(g,id),null)
      assert.deepEqual(g.guests.at(-1)?.chairs,chairs)
      assert.ok(validReservations(g))
      covers+=party
      if(party>1)parties++
    }
    assert.ok(validateGame(JSON.parse(JSON.stringify(g))))
    if(g.guests.length>1){
      g.guests[1].chairs![0]=g.guests[0].chairs![0]
      assert.equal(validateGame(structuredClone(g)),false)
      for(const q of g.guests)delete q.chairs
      assert.ok(validateGame(g))
      assert.equal(assignSeats(g,seats(g)-occupied(g)+1,'chat').length,0)
    }
  }
  assert.ok(covers>300&&parties>5)
})

import {setComfort,atmosphere,activityNow} from './index'
import {respondToNoise} from './house'

test('no split parties or shared small tables without permission',()=>{
  const g=createGame()
  g.decor.layout.fill(null)
  g.decor.layout[0]=g.decor.layout[1]='bistro'
  assert.deepEqual(assignSeats(g,3,'chat'),[])
  for(let i=0;i<2;i++){
    g.guests.push({party:1,customer:'Guest '+i,portrait:i,until:500,chairs:[i+'-0']})
  }
  assert.deepEqual(assignSeats(g,1,'break'),[])
  assert.equal(setHouse(g,{sharing:'open'}),null)
  assert.equal(assignSeats(g,1,'break').length,1)
  assert.deepEqual(assignSeats(g,1,'read','ordinary',false),[])
  assert.deepEqual(assignSeats(g,2,'chat'),[])
  g.decor.layout[1]='communal'
  assert.equal(setHouse(g,{sharing:'shared'}),null)
  assert.equal(assignSeats(g,3,'chat').length,3)
  assert.equal(setHouse(g,{sharing:'private'}),null)
  assert.deepEqual(assignSeats(g,1,'break'),[])
  delete g.house!.sharing
  assert.equal(assignSeats(g,3,'chat').length,3)
})

test('concealed acoustic lining affects voices and a worker packing up stops typing',()=>{
  const g=createGame()
  g.guests=[{customer:'Ari',activity:'chat',party:3,portrait:5,until:500}]
  const noisy=atmosphere(g)
  assert.equal(setComfort(g,'fern'),null)
  const quiet=atmosphere(g)
  assert.ok(quiet.noise<noisy.noise)
  assert.equal(setComfort(g,'walnut'),null)
  assert.equal(quiet.voices,atmosphere(g).voices)
  const worker:Guest={customer:'Eli',activity:'laptop',party:1,portrait:2,until:510,chairs:['3-1']}
  g.weather='Heat'
  const cool=focusSpot(g,worker,.2)
  assert.equal(setComfort(g,'oak'),null)
  assert.ok(focusSpot(g,worker,.2).stay<cool.stay)
  g.guests.push(worker,...['Mina','Jade','Sue'].map(name=>({...g.guests[0],customer:name})))
  assert.equal(atmosphere(g).laptops,1)
  respondToNoise(g)
  assert.equal(activityNow(g,worker),'laptop')
  assert(worker.noiseAt!==undefined)
  g.time=worker.noiseAt
  respondToNoise(g)
  assert.equal(activityNow(g,worker),'break')
  assert.equal(atmosphere(g).laptops,0)
})

test('ask first respects both sides of a request before and after handoff',()=>{
  const g=createGame(28)
  g.decor.layout.fill(null)
  g.decor.layout[0]='bistro'
  assert.equal(setHouse(g,{service:'here',sharing:'open'}),null)
  assert.equal(openDay(g),null)
  const booked=g.orders[0]
  assert.ok(booked&&!booked.takeaway)
  Object.assign(booked,{party:1,customer:'Theo',activity:'read',chairs:['0-0']})
  assert.equal(sharesSmallTable('Theo','read'),false)
  assert.equal(sharesSmallTable('Theo','break'),true)
  assert.deepEqual(assignSeats(g,1,'phone'),[])
  booked.activity='break'
  assert.deepEqual(assignSeats(g,1,'phone'),['0-1'])
  assert.deepEqual(assignSeats(g,1,'phone','ordinary',false),[])
  g.orders=[]
  g.guests.push({...booked,until:g.time+30,activity:'laptop'})
  assert.deepEqual(assignSeats(g,1,'phone'),[])
  g.decor.layout[1]='bistro'
  assert.ok(assignSeats(g,1,'break')[0].startsWith('1-'))
  g.decor.layout[1]=null
  g.decor.layout[0]='communal'
  assert.equal(assignSeats(g,3,'chat').length,3)
  assert.deepEqual(g.guests[0].chairs,['0-0'])
})

test('a third party at a bench still needs consent from its other two occupants',()=>{
  const g=createGame()
  g.decor.layout.fill(null)
  g.decor.layout[3]='bench'
  assert.equal(setHouse(g,{sharing:'open'}),null)
  g.guests=['Hana','Ethan'].map((customer,i)=>({customer,party:1,portrait:i,chairs:['3-'+i],until:480}))
  assert.deepEqual(assignSeats(g,1,'phone'),[])
  g.guests[1].customer='Carmen'
  assert.deepEqual(assignSeats(g,1,'phone'),['3-2'])
})

test('only guests who could use the vacated table mention waiting for it to be cleared',()=>{
  function arriving(seed:number){
    const g=createGame(seed)
    g.decor.layout.fill(null)
    g.decor.layout[3]='bistro'
    assert.equal(openDay(g),null)
    g.orders=[]
    g.clearing=[{chairs:['3-0','3-1'],from:g.time,due:g.time+3,cups:'hot',returned:false,plates:0,water:false}]
    return g
  }
  const stay=arriving(2),clean=structuredClone(stay)
  delete clean.clearing
  arrive(stay)
  arrive(clean)
  assert.equal(clean.orders[0].takeaway,false)
  assert.equal(stay.today.lostByReason['No seating'],1)
  assert.match(stay.log[0].text,/a table to be cleared/)
  const go=arriving(6)
  arrive(go)
  assert.ok(go.orders[0].wantsSeat&&go.orders[0].takeaway)
  assert.match(go.orders[0].quote,/just left/)
  assert.ok(validateGame(go))
  const group=arriving(68)
  group.decor.layout[0]='stool'
  // The two dirty places plus the single stool still cannot seat three.
  arrive(group)
  assert.match(group.log[0].text,/couldn’t find a seat/)
})
