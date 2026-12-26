import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {
  borrow,cashChange,closeDay,createGame,dismissOrder,margin,openDay,profit,repay,validateGame,
} from './index'

test('credit advances and payments change cash without inflating income or spending',()=>{
  const g=createGame()
  const cash=g.money
  assert.equal(borrow(g,240.23),null)
  assert.equal(repay(g,160.18),null)
  assert.equal(g.today.creditChange,80.05)
  assert.equal(cashChange(g.today),80.05)
  assert.equal(profit(g.today),0)
  assert.equal(margin(g.today),0)
  assert.equal(openDay(g),null)
  for(const o of [...g.orders])assert.equal(dismissOrder(g,o.id),null)
  assert.equal(closeDay(g),null)
  assert.equal(g.money,cash+cashChange(g.today))
  assert(validateGame(g))
})

test('supplier balances must reconcile against dated advances and payments on reload',()=>{
  const g=createGame()
  assert(validateGame(g))
  g.supplierDebt=120.5
  assert(!validateGame({...g}))
  g.today.supplierDrawn=120.5
  assert(validateGame(g))
  for(const amount of [120,NaN,-1,120.501,null,'120.50']){
    assert(!validateGame({...g,supplierDebt:amount}))
    assert(!validateGame({...g,today:{...g.today,supplierDrawn:amount}}))
    assert(!validateGame({...g,today:{...g.today,supplierPaid:amount}}))
  }
  assert.equal(openDay(g),null)
  for(const o of [...g.orders])assert.equal(dismissOrder(g,o.id),null)
  assert.equal(closeDay(g),null)
  const loaded=JSON.parse(JSON.stringify(g))
  assert(validateGame(loaded))
  assert(!validateGame({...loaded,history:[{...loaded.today,supplierDrawn:100}]}))
})
