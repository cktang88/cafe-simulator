import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {collectAt} from './checkout'
import {arrive} from './customers'
import {guestLine} from './dialogue'
import {ledger} from './common'
import {meet,remembers} from './familiar'
import {processOrders} from './service'
import {closeDay,createGame,finishOrder,hire,nextDay,serveOrder,startOrder,validateGame,type Game} from './index'
import {localSave} from '../shiftArchive'
import {decodeSave} from '../state'

function usual(day=2){
  const g=createGame(1)
  hire(g,'mei')
  g.history=Array.from({length:day-1},(_,i)=>ledger(i+1))
  for(const stock of Object.values(g.inventory))for(const lot of stock.lots)if(lot.expires)lot.expires+=day-1
  g.day=day
  g.today=ledger(g.day)
  g.phase='open'
  g.nextArrival=g.time+24
  g.nextIncident=g.time+60
  for(const p of g.products){p.enabled=p.id==='latte-hot';p.special=false}
  g.regulars.Ivy=1
  g.visits.Ivy={
    favorite:'latte-hot',day:1,rating:5,base:'latte',temp:'hot',itemName:'Latte',
    party:2,takeaway:true,persona:'Commuter',modifier:'Oat milk',decaf:false,oat:true,
  }
  arrive(g)
  assert.equal(g.orders[0].customer,'Ivy')
  assert.equal(g.orders[0].modifier,'Oat milk')
  assert.ok(validateGame(g))
  return g
}
function start(g:Game){
  g.time+=2.25
  processOrders(g)
  assert.equal(g.orders[0].assigned,'mei')
  assert.ok(validateGame(g))
  return g.orders[0]
}
function finish(g:Game){
  g.time=g.orders[0].readyAt
  processOrders(g)
  assert.equal(g.orders[0].status,'ready')
  g.time=collectAt(g.orders[0])
  processOrders(g)
  assert.equal(g.orders.length,0)
  assert.ok(validateGame(g))
}
const original=()=>({mei:{day:1,item:'latte-hot',modifier:'Oat milk',meetings:1}})
test('a shop regular is new to Mei until her own first handoff, even on an archived shift',()=>{
  const g=usual(15)
  const mei=g.staff.find(e=>e.id==='mei')!
  const first=start(g)
  assert.equal(remembers(g,first,mei),undefined)
  assert.equal(guestLine(g,first),first.quote)
  assert.deepEqual(g.today.welcomes,undefined)
  const before=localSave({game:g,stage:'play'})
  assert.equal(decodeSave(before)?.game.visits.Ivy.hosts,undefined)
  finish(g)
  assert.equal(g.visits.Ivy.hosts?.mei.meetings,1)
  assert.equal(decodeSave(localSave({game:g,stage:'play'}))?.game.visits.Ivy.hosts?.mei.day,15)
  assert.equal(closeDay(g),null)
  assert.equal(nextDay(g),null)
  g.phase='open';g.seed=1
  arrive(g)
  const again=start(g)
  assert.equal(remembers(g,again,mei),'usual')
  assert.match(guestLine(g,again),/Mei.*Oat milk/)
  assert.equal(again.ingredients.oat,420)
  const resumed=decodeSave(localSave({game:g,stage:'play'}))!.game
  finish(g)
  finish(resumed)
  assert.deepEqual(resumed.today,g.today)
  assert.deepEqual(JSON.stringify(resumed.visits),JSON.stringify(g.visits))
  assert.equal(resumed.today.welcomes?.mei?.kind,'usual')
  assert.equal(resumed.today.welcomes?.mei?.count,1)
  assert.equal(resumed.visits.Ivy.hosts!.mei.meetings,2)
})
test('changing the usual or returning after a complaint earns a readback without touching the guest’s actual request',()=>{
  const plain=usual(),repeat=usual(),other=usual(),problem=usual()
  repeat.visits.Ivy.hosts=original()
  other.visits.Ivy.hosts=original()
  other.visits.Ivy.hosts.mei.modifier='Decaf'
  problem.visits.Ivy.hosts=original()
  problem.visits.Ivy.hosts.mei.check=true
  const ordinary=start(plain),fast=start(repeat),changed=start(other),follow=start(problem)
  assert.ok(fast.duration<ordinary.duration)
  assert.ok(changed.duration>ordinary.duration)
  assert.match(guestLine(other,changed),/different/)
  assert.match(guestLine(problem,follow),/checking/)
  assert.deepEqual(changed.ingredients,ordinary.ingredients)
  assert.deepEqual(follow.ingredients,ordinary.ingredients)
  finish(problem)
  assert.equal(problem.today.welcomes?.mei.kind,'check')
  assert.equal(problem.visits.Ivy.hosts?.mei.check,undefined)
  finish(other)
  assert.equal(other.today.welcomes?.mei.kind,'switch')
  assert.equal(other.visits.Ivy.hosts?.mei.modifier,'Oat milk')
})
test('ownership stays personal, respects a gap in attendance and survives an intervening visit to the owner',()=>{
  const g=usual(15)
  const o=g.orders[0],mei=g.staff[1],jo=g.staff[0]
  g.visits.Ivy.hosts=original()
  assert.equal(remembers(g,o,mei),'usual')
  assert.equal(remembers(g,o,jo),undefined)
  assert.equal(remembers({...g,day:28},o,mei),undefined)
  assert.equal(remembers(g,{...o,preorder:true},mei),undefined)
  assert.deepEqual(meet(g,{...o,patience:48},jo),original())
  assert.equal(startOrder(g,o.id),null)
  assert.equal(finishOrder(g,o.id,.94),null)
  assert.equal(serveOrder(g,o.id),null)
  assert.deepEqual(g.visits.Ivy.hosts,original())
  assert.equal(g.today.welcomes,undefined)
  assert.ok(validateGame(g))
})
test('invalid encounters and unsupported return counts cannot be restored',()=>{
  const g=usual()
  g.visits.Ivy.hosts=original()
  start(g);finish(g)
  assert.ok(validateGame(g))
  for(const edit of [{day:3},{meetings:3},{meetings:.5},{item:'missing'},{modifier:'bad'},{check:0}]){
    const copy=structuredClone(g)
    Object.assign(copy.visits.Ivy.hosts!.mei,edit)
    assert(!validateGame(copy))
  }
  for(const edit of [{count:2},{count:0},{customer:'missing'},{kind:'new'},{modifier:'fake'}]){
    const copy=structuredClone(g)
    Object.assign(copy.today.welcomes!.mei,edit)
    assert(!validateGame(copy))
  }
})
