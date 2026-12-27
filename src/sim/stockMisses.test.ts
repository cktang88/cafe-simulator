import test from 'node:test'
import assert from 'node:assert/strict'
import {arrive} from './customers'
import {createGame,editProduct,openDay,setHouse,validateGame} from './index'

function board(){
  const g=createGame(42)
  for(const p of g.products)assert.equal(editProduct(g,p.id,{enabled:p.id==='latte-hot'}),null)
  assert.equal(openDay(g),null)
  assert.ok(validateGame(g))
  return g
}

test('a sole blocker on a stocked board records one possible recovery per lost order',()=>{
  const g=board()
  // The first drink is reserved but has yet to be made.
  const stock=g.inventory.milk
  stock.lots[0].qty=stock.qty=g.orders[0].ingredients.milk
  const seed=g.seed
  assert.equal(g.orders.length,1)
  for(let i=0;i<5;i++)arrive(g)
  assert.notEqual(g.seed,seed)
  assert.equal(g.today.lost,5)
  // A guest seeking a different drink would still have left with
  // fresh milk. Only shortages that cost a plausible sale count.
  const missed=g.today.lostByReason['Sold out']!
  const passed=g.today.lostByReason['No drinks']!
  assert.ok(missed>0&&passed>0)
  assert.equal(missed+passed,g.today.lost)
  assert.deepEqual(g.today.stockMisses,{milk:missed})
  assert.ok(validateGame(g))
  assert.ok(validateGame({...g,today:{...g.today,stockMisses:undefined}}))
  for(const bad of [{milk:missed+1},{milk:6},{milk:1.3},{cups:1},{flour:3,milk:4},{imaginary:1},[]]){
    assert.equal(validateGame({...g,today:{...g.today,stockMisses:bad}}),false)
  }
})

test('a drink short of two ingredients, a high price and an empty pastry case do not suggest an irrelevant pack',()=>{
  for(const reason of ['two','price','bakery']){
    const g=board()
    assert.ok(g.orders[0].ingredients.beans)
    const milk=g.inventory.milk
    milk.lots[0].qty=milk.qty=g.orders[0].ingredients.milk
    if(reason==='two'){
      const beans=g.inventory.beans
      beans.lots[0].qty=beans.qty=g.orders[0].ingredients.beans
    }else if(reason==='price')assert.equal(editProduct(g,'latte-hot',{price:99}),null)
    else{
      assert.equal(editProduct(g,'latte-hot',{enabled:false}),null)
      assert.equal(editProduct(g,'muffin',{enabled:true}),null)
    }
    arrive(g)
    assert.equal(g.today.lost,1)
    assert.equal(g.today.stockMisses,undefined)
    assert.ok(validateGame(g))
  }
})

test('a missing paper cup is recorded separately from a missing drink ingredient',()=>{
  const g=board()
  assert.equal(setHouse(g,{service:'takeaway'}),null)
  const cups=g.inventory.cups
  cups.qty=g.orders[0].ingredients.cups??0
  cups.lots=cups.qty?[{qty:cups.qty,expires:0}]:[]
  for(let i=0;i<12;i++)arrive(g)
  const misses=g.today.lostByReason['No cups']
  assert.ok(misses>0)
  assert.deepEqual(g.today.stockMisses,{cups:misses})
  assert.ok(validateGame(g))
})
