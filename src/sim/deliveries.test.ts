import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {createGame,openDay,closeDay,nextDay,tick} from './game'
import {openingPlan} from './opening'
import {dismissOrder,orderMerch,removeProduct,editProduct,setRefill} from './index'
import {validateGame} from './save'
import {ingredients} from './catalog'
import {buyStock,eta,handDelivery,inbound,packSpace,printGoods,stockQuote} from './deliveries'

const oat=ingredients.find(i=>i.id==='oat')!

test('the route has a ten-minute cutoff and deliveries never reach the shelf early',()=>{
  const g=createGame()
  assert.equal(openDay(g),null)
  const stock=g.inventory.oat
  const start=stock.qty
  assert.equal(buyStock(g,'oat',1),null)
  assert.equal(buyStock(g,'oat',1),null)
  assert.equal(stock.qty,start)
  assert.equal(g.deliveries?.length,1)
  assert.equal(inbound(g,'oat'),2)
  assert.equal(g.today.supplies,6.8)
  assert.equal(eta({...g,time:440}),450)
  assert.equal(eta({...g,time:440.1}),480)
  assert.ok(validateGame(g))
  tick(g,19)
  assert.equal(stock.qty,start)
  tick(g,1)
  assert.equal(stock.qty,start+2*oat.pack)
  assert.equal(g.deliveries,undefined)
  assert.ok(validateGame(g))
})

test('rush courier takes eight minutes and the same $8 as express oat in the incident',()=>{
  const g=createGame()
  assert.equal(openDay(g),null)
  const start=g.inventory.oat.qty
  assert.equal(stockQuote(g,oat,1,'courier').cost,8)
  assert.ok(buyStock(g,'oat',4,'courier'))
  assert.ok(handDelivery(g,'oat'))
  assert.equal(buyStock(g,'oat',1,'courier'),null)
  assert.equal(g.today.supplies,3.4)
  assert.equal(g.today.other,4.6)
  assert.equal(g.inventory.oat.qty,start)
  const resumed=JSON.parse(JSON.stringify(g))
  assert.ok(validateGame(resumed))
  for(const change of [{id:'invalid'},{count:3},{due:427},{kind:'route'},{placed:421}]){
    const altered=structuredClone(g)
    Object.assign(altered.deliveries![0],change)
    assert.equal(validateGame(altered),false)
  }
  tick(resumed,8/1.5)
  assert.equal(resumed.inventory.oat.qty,start+oat.pack)
  assert.ok(validateGame(resumed))
})

test('capacity includes booked cartons and pre-opening stock',()=>{
  const g=createGame()
  assert.ok(buyStock(g,'milk',100))
  assert.equal(buyStock(g,'oat',packSpace(g,oat)-1),null)
  assert.equal(openDay(g),null)
  assert.equal(buyStock(g,'oat',1),null)
  assert.equal(packSpace(g,oat),0)
  const before=structuredClone(g)
  assert.ok(buyStock(g,'oat',1,'courier'))
  assert.deepEqual(g,before)
  assert.ok(validateGame(g))
})

test('off-hours print runs and early-close food orders arrive before standing refills',()=>{
  const g=createGame()
  g.autoRestock=false
  assert.equal(openDay(g),null)
  const mug=g.products.find(p=>p.id==='mug')!
  const start=mug.stock
  const qty=g.inventory.oat.qty
  assert.equal(printGoods(g,mug,7),null)
  assert.ok(printGoods(g,mug,100))
  assert.equal(mug.stock,start)
  assert.equal(buyStock(g,'oat',1),null)
  assert.ok(validateGame(g))
  for(const o of [...g.orders])assert.equal(dismissOrder(g,o.id),null)
  assert.equal(closeDay(g),null)
  assert.equal(g.phase,'report')
  assert.ok(validateGame(g))
  assert.equal(nextDay(g),null)
  assert.equal(g.deliveries,undefined)
  assert.equal(mug.stock,start+7)
  assert.equal(g.inventory.oat.qty,qty+oat.pack)
  assert.equal(g.today.supplies,0)
  assert.ok(validateGame(g))
})

test('the print shop reserves physical space and standing orders fill only the remaining gap',()=>{
  const g=createGame()
  assert.equal(setRefill(g,'mug',10),null)
  assert.equal(openDay(g),null)
  assert.equal(orderMerch(g,'mug',4),null)
  assert.equal(orderMerch(g,'shirt',2),null)
  const before=structuredClone(g)
  assert.match(editProduct(g,'shirt',{color:'#abcdef'})!,/variation/)
  assert.ok(removeProduct(g,'shirt'))
  assert.ok(orderMerch(g,'mug',100))
  assert.deepEqual(g,before)
  assert.equal(editProduct(g,'shirt',{price:22}),null)
  for(const order of [...g.orders])assert.equal(dismissOrder(g,order.id),null)
  assert.equal(closeDay(g),null)
  const report=structuredClone(g)
  const forecast=openingPlan(g)
  assert.equal(forecast.lines.find(l=>l.id==='mug')?.quantity,2)
  assert.equal(forecast.lines.find(l=>l.id==='mug')?.cost,14)
  assert.deepEqual(g,report)
  assert.equal(nextDay(g),null)
  assert.equal(g.products.find(p=>p.id==='mug')?.stock,10)
  assert.equal(g.products.find(p=>p.id==='shirt')?.stock,2)
  assert.equal(g.money,forecast.balance)
  assert.ok(validateGame(g))
})
