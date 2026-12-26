import assert from 'node:assert/strict'
import {test} from 'node:test'
import {assignSeats} from './tables'
import {leaveTables} from './house'
import {clearTable,leaveDishes,resetSlot,waitingSeats} from './clearing'
import {closeDay,createGame,finishOrder,hire,MINUTES_PER_SECOND,openDay,serveOrder,setHouse,startOrder,tick,validateGame} from './index'
import type {Game,TableReset} from './types'

function seated(team=false){
  const g=createGame(702)
  g.decor.layout.fill(null)
  g.decor.layout[3]='bistro'
  if(team)assert.equal(hire(g,'theo'),null)
  assert.equal(setHouse(g,{service:'here'}),null)
  assert.equal(openDay(g),null)
  const order=g.orders[0]
  assert.equal(startOrder(g,order.id),null)
  assert.equal(finishOrder(g,order.id,.87),null)
  assert.equal(serveOrder(g,order.id),null)
  const q=g.guests[0]
  q.until=g.time+3
  assert.equal(validateGame(g),true)
  return g
}
function departed(team=false){
  const g=seated(team)
  tick(g,3/MINUTES_PER_SECOND)
  assert.equal(g.guests.length,0)
  assert.equal(g.clearing!.length,1)
  return g
}

test('the party leaves once, the empty place stays unavailable until the next automatic pass',()=>{
  const g=departed(),p=g.clearing![0],sale=JSON.stringify(g.today)
  assert.equal(p.cups,g.visits[Object.keys(g.visits)[0]].temp)
  assert.equal(waitingSeats(g),p.chairs.length)
  assert.equal(assignSeats(g,2,'chat').length,0)
  assert.ok(validateGame(g))
  const reloaded:Game=JSON.parse(JSON.stringify(g))
  tick(g,(p.due-g.time-.01)/MINUTES_PER_SECOND)
  assert.equal(waitingSeats(g),p.chairs.length)
  tick(g,.02/MINUTES_PER_SECOND)
  assert.equal(waitingSeats(g),0)
  assert.equal(assignSeats(g,2,'chat').length,2)
  tick(reloaded,(p.due+.01-reloaded.time)/MINUTES_PER_SECOND)
  assert.ok(Math.abs(reloaded.time-g.time)<1e-8)
  assert.deepEqual({...reloaded,time:0},JSON.parse(JSON.stringify({...g,time:0})))
  assert.equal(JSON.stringify(g.today),sale)
})

test('a free all-rounder helps turn tables and self-return varies by party',()=>{
  const staffed=departed(true),solo=departed()
  assert.ok(staffed.clearing![0].due<solo.clearing![0].due)
  const g=seated()
  assert.equal(setHouse(g,{clearing:'return'}),null)
  let returned=0
  for(let i=0;i<64;i++){
    g.day=i+1
    const q=g.guests[0]
    leaveDishes(g,q)
    const reset=g.clearing![0]
    if(reset.returned){
      returned++
      assert.ok(reset.due-g.time<2)
    }
    delete g.clearing
  }
  assert.ok(returned>35&&returned<64)
})

test('a one-tap clear does not evict neighbours or accidentally clear a later party',()=>{
  const g=departed()
  const {from}=g.clearing![0]
  g.decor.layout[3]='communal'
  g.guests.push({customer:'Mira',party:1,chairs:['3-3'],portrait:7,until:g.time+12})
  assert.ok(clearTable(g,3,from-1))
  assert.equal(g.clearing!.length,1)
  assert.equal(clearTable(g,3,from),null)
  assert.ok(clearTable(g,3,from))
  assert.equal(g.guests[0].customer,'Mira')
  assert.equal(waitingSeats(g),0)
  assert.equal(assignSeats(g,3,'chat').length,3)
})

test('invalid dirty places are rejected at the save boundary and closing clears all outstanding work',()=>{
  const g=departed()
  const p=g.clearing![0]
  assert.ok(validateGame(g))
  assert.equal(resetSlot(p),3)
  for(const change of [{due:p.from-1},{from:g.time+.1},{due:g.time+40},{chairs:['3-0','3-0']},
    {chairs:['12-0']},{plates:-1},{cups:'warm'},{water:1},{returned:undefined}]){
    const edit=structuredClone(g)
    Object.assign(edit.clearing![0],change)
    assert.equal(validateGame(edit),false)
  }
  for(const invalid of [12,'wrong',null,[null],[p,p]]){
    const edit={...g,clearing:invalid as TableReset[]}
    assert.equal(validateGame(edit),false)
  }
  assert.equal(closeDay(g),null)
  assert.ok(!g.clearing&&validateGame(g))
  assert.ok(!validateGame({...g,clearing:[p]}))
})

test('older rules load and visits without a physical chair never leave unreachable dishes',()=>{
  const g=seated()
  delete g.house!.clearing
  delete g.guests[0].chairs
  assert.ok(validateGame(g))
  g.time=g.guests[0].until
  leaveTables(g)
  assert.equal(waitingSeats(g),0)
  assert.ok(validateGame(g))
})

test('self-return lowers only dine-in service tips and consumes no extra randomness',()=>{
  let income=0
  for(const service of ['here','takeaway'] as const){
    for(let i=1;i<=24;i++){
      const g=createGame(400+i)
      setHouse(g,{service})
      openDay(g)
      const order=g.orders[0]
      if(!order)continue
      startOrder(g,order.id)
      finishOrder(g,order.id,.9)
      const copy=structuredClone(g)
      setHouse(copy,{clearing:'return'})
      serveOrder(g,order.id)
      serveOrder(copy,order.id)
      assert.equal(copy.seed,g.seed)
      assert.equal(copy.today.sales,g.today.sales)
      if(service==='takeaway')assert.equal(copy.today.tips,g.today.tips)
      else {
        assert.ok(copy.today.tips<=g.today.tips)
        income+=g.today.tips-copy.today.tips
      }
    }
  }
  assert.ok(income>.2)
})
