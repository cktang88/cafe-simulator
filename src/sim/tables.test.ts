import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createGame,openDay,finishOrder,startOrder,serveOrder,setHouse,validateGame,seats,occupied} from './index'
import {arrive} from './customers'
import {resolveDesign} from './design'
import {assignSeats,floorNotes,focusSpot,hasOutlet,validReservations} from './tables'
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
