import assert from 'node:assert/strict'
import {test} from 'node:test'
import {decodeSave} from '../state'
import {arrive,bookPickup,customerPortrait,setWalkIn} from './customers'
import {assignCompanions,departing,facePriority} from './party'
import {closeDay,createGame,finishOrder,openDay,serveOrder,setHouse,startOrder,validateGame,type Guest} from './index'

function group(){
  // Use a real family ticket, including reserved chairs and recipe.
  for(let seed=1;seed<100;seed++){
    const g=createGame(seed)
    setHouse(g,{service:'here'})
    openDay(g)
    for(let i=0;i<5;i++){
      arrive(g)
      if(g.orders.some(o=>o.party>1&&!o.takeaway))return g
    }
  }
  assert.fail('expected a group')
}

test('a companion keeps the same chair and face through payment and a saved game',()=>{
  const g=group()
  const o=g.orders.find(o=>o.party>1)!
  const {companions,chairs,customer,portrait}=o
  assert.equal(companions?.length,o.party-1)
  assert.equal(new Set([portrait,...companions!]).size,o.party)
  assert.equal(startOrder(g,o.id),null)
  assert.equal(finishOrder(g,o.id,1),null)
  const loaded=decodeSave(JSON.stringify({game:g,stage:'play'}))!.game
  assert.equal(serveOrder(loaded,o.id),null)
  const seated=loaded.guests.find(q=>q.customer===customer)!
  assert.deepEqual(seated.companions,companions)
  assert.deepEqual(seated.chairs,chairs)
  assert.equal(seated.portrait,portrait)
  assert(validateGame(loaded))
  for(const party of [o,seated]){
    const original=party.companions
    for(const invalid of [[],[portrait],[0,0],[17],[-1],[1.25],['2'],false]){
      Object.assign(party,{companions:invalid})
      assert(!validateGame(party===o?g:loaded))
    }
    party.companions=original
  }
})

test('legacy group bookings gain faces once without touching the customer stream or their original ticket',()=>{
  const g=group()
  const o=g.orders.find(o=>o.party>1)!
  delete o.companions
  setWalkIn(g,g.time+7)
  const old=JSON.stringify({game:g,stage:'play'})
  const copy=decodeSave(old)!
  assert(copy)
  const restored=copy.game.orders.find(q=>q.id===o.id)!
  assert.equal(restored.companions?.length,o.party-1)
  assert(!restored.companions?.includes(customerPortrait(g.approaching!)!))
  assert.deepEqual(decodeSave(JSON.stringify(copy)),copy)
  delete restored.companions
  assert.deepEqual(copy.game,JSON.parse(old).game)
})

test('walk-ins and callers avoid the faces of seated friends and people still walking out',()=>{
  const g=createGame(891)
  openDay(g)
  const party:Guest={customer:'Book club',party:4,portrait:(g.orders[0].portrait+1)%16,until:g.time+55}
  const seed=g.seed
  assignCompanions(g,party)
  assert.equal(g.seed,seed)
  const faces=[party.portrait,...party.companions!]
  assert.equal(new Set(faces).size,4)
  assert(!faces.includes(g.orders[0].portrait))
  for(const seated of [true,false]){
    if(seated)g.guests.push(party)
    else{
      g.guests=[]
      departing(g,party)
      assert(validateGame(g))
    }
    for(let i=0;i<100;i++){
      setWalkIn(g,g.time+4)
      assert(!faces.includes(customerPortrait(g.approaching!)!))
      const copy=structuredClone(g)
      assert(bookPickup(copy,'matcha'))
      assert(!faces.includes(copy.orders.at(-1)!.portrait))
    }
  }
  for(const invalid of [null,[{at:g.time+1,portrait:1}],[{at:g.time,portrait:17}],g.departures!.concat(g.departures!)]){
    assert(!validateGame({...g,departures:invalid}))
  }
  g.time+=30
  for(const id of faces)assert.equal(facePriority(g)[id],0)
  g.orders=[]
  assert.equal(closeDay(g),null)
  assert.equal(g.departures,undefined)
})

test('a full house still gives each member of one party a different face',()=>{
  const g=createGame()
  g.guests=Array.from({length:16},(_,portrait)=>({customer:'Group '+portrait,portrait,party:1,until:500}))
  const club:Guest={customer:'Book club',portrait:7,party:4,until:510}
  assignCompanions(g,club)
  assert.equal(new Set([club.portrait,...club.companions!]).size,4)
})

test('new visitors rotate through available faces before reusing the oldest exit, even across a save',()=>{
  const g=createGame(86)
  g.phase='open'
  g.nextIncident=g.time+120
  const faces=new Set<number>()
  for(let i=0;i<16;i++){
    const original=structuredClone(g)
    original.departures=g.departures?.filter(d=>g.time-d.at<16)
    setWalkIn(original,g.time+3)
    setWalkIn(g,g.time+3)
    assert.equal(g.seed,original.seed)
    if(!faces.has(customerPortrait(original.approaching!)!))assert.equal(g.approaching,original.approaching)
    const portrait=customerPortrait(g.approaching!)!
    assert(!faces.has(portrait))
    faces.add(portrait)
    g.time=g.nextArrival
    departing(g,{portrait})
    delete g.approaching
  }
  const loaded=decodeSave(JSON.stringify({game:g,stage:'play'}))!.game
  assert.equal(loaded.departures?.length,16)
  setWalkIn(loaded,loaded.time+3)
  assert.equal(customerPortrait(loaded.approaching!),[...faces][0])
  loaded.time+=60
  const original=createGame(loaded.seed)
  setWalkIn(original,loaded.time+3)
  setWalkIn(loaded,loaded.time+3)
  assert.equal(loaded.approaching,original.approaching)
})
