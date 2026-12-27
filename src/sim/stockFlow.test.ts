import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {
  bake,buyStock,closeDay,createGame,dismissOrder,nextDay,openDay,startOrder,validateGame,
} from './index'
import {decodeSave} from '../state'
import {openingPlan} from './opening'

test('purchases and reservations leave usage alone, mixing and a canceled drink debit it once',()=>{
  const g=createGame(17)
  assert.equal(buyStock(g,'beans',1),null)
  assert.deepEqual(g.today.stockFlow?.used,{})
  assert.equal(bake(g,'croissant'),null)
  assert.deepEqual(g.today.stockFlow?.used,{flour:270,butter:150,sugar:36,milk:84,egg:1})
  const used:Record<string,number>={...g.today.stockFlow!.used}
  assert.equal(openDay(g),null)
  const o=g.orders[0]
  assert.deepEqual(g.today.stockFlow?.used,used)
  for(const [id,n] of Object.entries(o.ingredients))used[id]=(used[id]??0)+n
  assert.equal(startOrder(g,o.id),null)
  assert.equal(dismissOrder(g,o.id),null)
  assert.equal(closeDay(g),null)
  assert.deepEqual(g.today.stockFlow?.used,used)
  assert.ok(validateGame(g))
  const snapshot=JSON.stringify(g)
  openingPlan(g)
  assert.equal(JSON.stringify(g),snapshot)
  assert.equal(nextDay(g),null)
  assert.deepEqual(g.today.stockFlow?.used,{})
  assert.deepEqual(g.history[0].stockFlow?.used,used)
})

test('the shelf records exact expired quantities once and keeps newer lots',()=>{
  const g=createGame(21)
  const s=g.inventory.milk
  s.lots=[{qty:275,expires:2},{qty:s.qty-275,expires:3}]
  assert.equal(openDay(g),null)
  assert.equal(dismissOrder(g,g.orders[0].id),null)
  assert.equal(closeDay(g),null)
  assert.equal(s.qty,5725)
  assert.deepEqual(g.today.stockFlow,{used:{},expired:{milk:275}})
  assert.equal(g.today.wasteAtClose?.pantry,.52)
  const saved=JSON.stringify({stage:'play',game:g})
  const loaded=decodeSave(saved)!.game
  assert.deepEqual(loaded.today.stockFlow,g.today.stockFlow)
  for(const expired of [{milk:250},{unknown:3},{cups:1},{milk:-1},[],null]){
    assert(!validateGame({...g,today:{...g.today,stockFlow:{used:{},expired}}}))
  }
  for(const used of [{unknown:3},{milk:-1},{egg:1.3},[],null]){
    assert(!validateGame({...g,today:{...g.today,stockFlow:{used,expired:{milk:275}}}}))
  }
})

test('an old shift with no usage history never invents a partial record on reload',()=>{
  const g=createGame(3)
  delete g.today.stockFlow
  assert.ok(validateGame(g))
  assert.equal(bake(g,'cookie'),null)
  assert.equal(g.today.stockFlow,undefined)
  assert.equal(openDay(g),null)
  assert.equal(dismissOrder(g,g.orders[0].id),null)
  assert.equal(closeDay(g),null)
  assert.equal(nextDay(g),null)
  assert.equal(g.history[0].stockFlow,undefined)
  assert.deepEqual(g.today.stockFlow,{used:{}})
  assert.ok(validateGame(g))
})
