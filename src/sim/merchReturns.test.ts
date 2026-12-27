import test from 'node:test'
import assert from 'node:assert/strict'
import {
  available,closeDay,createGame,dismissOrder,finishOrder,MINUTES_PER_SECOND,
  nextDay,openDay,orderMerch,serveOrder,startOrder,tick,validateGame,type Game,
} from './index'
import {cents} from './common'
import {bookPickup} from './customers'
import {charge,heldPayments} from './checkout'
import {inbound,merchSpace,onTickets,retailRoom} from './deliveries'
import {ingredientCost} from './inventory'
import {setBranding} from './merchRuns'

const mug=(g:Game)=>g.products.find(p=>p.id==='mug')!
const replacement={name:'Rook & Oak',color:'#294933',logo:'leaf'}
function gifts(at?:number){
  const g=createGame(702)
  assert.equal(openDay(g),null)
  assert.equal(dismissOrder(g,g.orders[0].id),null)
  assert(bookPickup(g,'merch',at))
  assert(validateGame(g))
  return g
}

test('cancel before or after charging and packing releases each sealed piece just once',()=>{
  for(const stage of ['unpaid','paid','making','ready']){
    const g=gifts()
    const o=g.orders[0],p=mug(g),cash=g.money
    const initial=structuredClone(g.brand)
    assert.equal(available(g,p),1)
    if(stage==='paid')charge(g,o,true)
    if(stage==='making'||stage==='ready')assert.equal(startOrder(g,o.id),null)
    if(stage==='ready')assert.equal(finishOrder(g,o.id,1),null)
    assert.equal(heldPayments(g),stage==='unpaid'?0:o.total)
    assert.equal(available(g,p),1)
    assert.equal(onTickets(g,p),3)
    assert.equal(onTickets(g,p,true),stage==='unpaid'||stage==='paid'?0:3)
    assert.equal(merchSpace(g,p),96)
    assert.equal(retailRoom(g),116)
    assert.equal(setBranding(g,replacement),1)
    assert(validateGame(g),stage)
    assert.equal(dismissOrder(g,o.id),null)
    assert.equal(available(g,p),4)
    assert.equal(onTickets(g,p),0)
    assert.deepEqual(p.printed,initial)
    assert.equal(g.today.waste,0)
    assert.equal(g.today.costOfGoods,0)
    assert.equal(g.money,cash)
    assert.equal(heldPayments(g),0)
    assert.equal(g.today.sales,0)
    assert(dismissOrder(g,o.id))
    assert.equal(p.stock,4)
    assert(validateGame(g))
  }
})

test('a mixed receipt spoils only made drinks and food when cancelled',()=>{
  const g=createGame(702)
  assert.equal(openDay(g),null)
  const o=g.orders[0]
  const pastry=g.products.find(p=>p.id==='cookie')!
  assert(o.items.every(i=>g.products.find(p=>p.id===i.productId)!.temp))
  for(const p of [pastry,mug(g)]){
    o.items.push({productId:p.id,name:p.name,qty:1,price:p.price})
    o.total=cents(o.total+p.price)
  }
  assert(validateGame(g))
  const stock=pastry.stock
  assert.equal(startOrder(g,o.id),null)
  assert.equal(mug(g).stock,3)
  assert.equal(dismissOrder(g,o.id),null)
  assert.equal(mug(g).stock,4)
  assert.equal(pastry.stock,stock-1)
  assert.equal(g.today.waste,cents(ingredientCost(o.ingredients)+pastry.cost))
  assert.equal(g.today.sales,0)
  assert(validateGame(g))
})

test('packing leaves room for a return alongside paid deliveries until handoff',()=>{
  const g=gifts()
  const o=g.orders[0],p=mug(g)
  assert.equal(startOrder(g,o.id),null)
  assert.equal(p.stock,1)
  assert(orderMerch(g,p.id,97))
  assert.equal(orderMerch(g,p.id,96),null)
  assert.equal(orderMerch(g,'shirt',20),null)
  assert.equal(retailRoom(g),0)
  assert(orderMerch(g,'shirt',1))
  assert.equal(inbound(g,p.id,'merch'),96)
  const cancel=structuredClone(g)
  assert.equal(dismissOrder(cancel,o.id),null)
  assert.equal(mug(cancel).stock,4)
  assert.equal(retailRoom(cancel),0)
  assert(validateGame(cancel))
  assert.equal(closeDay(cancel),null)
  assert.equal(nextDay(cancel),null)
  assert.equal(mug(cancel).stock,100)
  assert.equal(retailRoom(cancel),0)
  assert.equal(finishOrder(g,o.id,1),null)
  assert.equal(serveOrder(g,o.id),null)
  assert.equal(merchSpace(g,p),3)
  assert.equal(retailRoom(g),3)
  assert.equal(orderMerch(g,'shirt',3),null)
  assert(validateGame(g))
})

test('phone pickups remain sealed across closing and reload until collected or cancelled',()=>{
  const g=gifts(435)
  assert.equal(closeDay(g),null)
  tick(g,5/MINUTES_PER_SECOND)
  assert.equal(g.orders[0].status,'packed')
  assert.equal(onTickets(g,mug(g),true),3)
  assert.equal(mug(g).stock,1)
  assert.equal(retailRoom(g),116)
  assert.equal(heldPayments(g),0)
  assert.equal(setBranding(g,replacement),1)
  const copy=JSON.parse(JSON.stringify(g))
  assert(validateGame(copy))
  assert.equal(dismissOrder(copy,copy.orders[0].id),null)
  assert.equal(mug(copy).stock,4)
  assert.equal(copy.today.waste,0)
  assert.equal(copy.today.sales,0)
  tick(copy,1)
  assert.equal(copy.phase,'report')
  assert.equal(mug(copy).stock,4)
  assert.equal(mug(copy).printed?.name,'Honey & Oak')
  tick(g,20/MINUTES_PER_SECOND)
  assert.equal(g.phase,'report')
  assert.equal(g.today.byProduct.mug,3)
  assert.equal(mug(g).stock,1)
  assert.equal(retailRoom(g),119)
  assert(validateGame(copy))
  assert(validateGame(g))
})

test('a legacy save with overbooked shelf space preserves the paid order',()=>{
  const g=gifts()
  const o=g.orders[0],p=mug(g)
  assert.equal(startOrder(g,o.id),null)
  assert.equal(orderMerch(g,p.id,96),null)
  // Before the return allowance, owners could book all 99 empty slots
  // while three further pieces were sitting in a sealed bag at the pass.
  g.deliveries![0].count+=3
  g.today.supplies+=p.cost*3
  g.money-=p.cost*3
  assert(validateGame(g))
  assert.equal(dismissOrder(g,o.id),null)
  assert.equal(p.stock,1)
  assert.equal(g.today.waste,p.cost*3)
  assert(g.log.some(l=>l.text.includes('donated')))
  assert(validateGame(g))
  assert.equal(closeDay(g),null)
  assert.equal(nextDay(g),null)
  assert.equal(p.stock,100)
  assert(validateGame(g))
})
