import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createGame,openDay,startOrder,finishOrder,serveOrder,validateGame} from './sim'
import {arrive} from './sim/customers'
import {amountDue} from './sim/cupCheck'
import {respond} from './sim/dialogue'
import {makeRight} from './sim/remake'
import {goodbye,receiptFor} from './farewell'

function counter(seed=14){
 const game=createGame(seed)
 assert.equal(openDay(game),null)
 const order=game.orders[0]
 assert.equal(startOrder(game,order.id),null)
 assert.equal(finishOrder(game,order.id,.94),null)
 return {game,order}
}
test('owner handoffs show the receipt, tip and rating without advancing the game',()=>{
 let tipped=0
 for(let i=0;i<36;i++){
   const {game,order}=counter(i+1)
   const before=game.money,tips=game.today.tips
   assert.equal(serveOrder(game,order.id),null)
   const original=structuredClone(game)
   const r=receiptFor(game,order,tips)
   assert.equal(r.rating,game.visits[order.customer].rating)
   assert.equal(r.price,order.total)
   assert.ok(Math.abs(game.money-before-r.price-r.tip)<.001)
   if(r.tip)tipped++
   assert.ok(r.line.length>1&&r.line.length<60)
   assert.deepEqual(r,receiptFor(game,order,tips))
   assert.deepEqual(game,original)
   assert.ok(validateGame(game))
 }
 assert.ok(tipped>0)
})

test('sale details survive a credit, but the next customer always owns the caption',()=>{
 const {game,order}=counter()
 order.concern='cool'
 assert.equal(makeRight(game,order.id,'credit'),null)
 for(let i=0;!game.orders[1]&&i<12;i++)arrive(game)
 assert.ok(game.orders[1])
 assert.equal(serveOrder(game,order.id),null)
 const r=receiptFor(game,order,0)
 assert.equal(r.price,amountDue(order))
 assert.ok(r.price<order.total)
 assert.equal(r.line,'')
 assert.match(goodbye(game,order,r.rating),/discount|off/)
})

test('the guest reacts to what actually happened at the counter',()=>{
 const {game,order}=counter()
 order.modifier='Oat milk'
 assert.equal(respond(game,order.id,'confirm'),null)
 assert.match(goodbye(game,order,5),/milk/)
 order.concern='cool'
 assert.match(goodbye(game,order,2),/off|leave it/)
 order.remedy='remake'
 assert.match(goodbye(game,order,5),/better|Yes/)
 delete order.remedy
 delete order.concern
 game.time=order.arrivedAt+order.patience*.83
 assert.match(goodbye(game,order,2),/run|close|missed|wait/)
})
