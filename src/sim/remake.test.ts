import assert from 'node:assert/strict'
import {test} from 'node:test'
import {arrive,bookPickup} from './customers'
import {cents} from './common'
import {amountDue,staffConcern} from './cupCheck'
import {makeRight,remedies} from './remake'
import {ingredientCost} from './inventory'
import {preparation} from './preparation'
import {
  createGame,openDay,hire,validateGame,setHouse,startOrder,finishOrder,serveOrder,closeDay,
  MINUTES_PER_SECOND,freeQty,dismissOrder,tick,type Game,type Order,
} from './index'

function missedCup(){
  const g=createGame(40)
  setHouse(g,{service:'takeaway'})
  openDay(g)
  const o=g.orders[0],p=g.products.find(p=>p.id===o.items[0].productId)!
  assert.equal(p.base,'latte')
  const readings=preparation(p,o).map(s=>s.action==='steam'?24:s.target)
  assert.equal(startOrder(g,o.id),null)
  assert.equal(finishOrder(g,o.id,.75,readings),null)
  assert.equal(remedies(g,o)?.concern,'cool')
  return {g,o}
}

test('a second cup reserves no new seat and keeps the same order through a reload',()=>{
  const {g,o}=missedCup()
  const before=structuredClone(g)
  assert.equal(makeRight(g,o.id,'remake'),null)
  assert.equal(o.status,'making')
  assert.equal(o.assigned,'player')
  assert.equal(g.orders.length,1)
  assert.equal(g.today.served,0)
  assert.equal(g.today.waste,ingredientCost(o.ingredients))
  assert.equal(g.money,before.money)
  assert.equal(g.inventory.beans.qty,before.inventory.beans.qty-18)
  assert.equal(g.inventory.milk.qty,before.inventory.milk.qty-210)
  assert.equal(g.inventory.cups.qty,before.inventory.cups.qty-1)
  assert.equal(g.equipment.espresso.condition,before.equipment.espresso.condition-.5)
  assert.equal(g.seed,before.seed)
  assert.equal(o.arrivedAt,before.orders[0].arrivedAt)
  assert.equal(o.patience,before.orders[0].patience)
  const restored=JSON.parse(JSON.stringify(g))
  assert(validateGame(restored))
  assert(makeRight(g,o.id,'credit'))
  assert(makeRight(g,o.id,'remake'))
  assert(finishOrder(g,o.id,1))
  assert(serveOrder(g,o.id))
  assert.deepEqual(JSON.parse(JSON.stringify(g)),restored)
  tick(restored,o.duration/MINUTES_PER_SECOND+.01)
  assert.equal(restored.orders[0].status,'ready')
  assert(!remedies(restored,restored.orders[0]))
  assert(makeRight(restored,o.id,'remake'))
  assert(validateGame(restored))
  assert.equal(serveOrder(restored,o.id),null)
  assert.equal(restored.today.served,1)
  assert.equal(restored.today.byProduct[o.items[0].productId],1)
  assert.equal(restored.today.sales,o.total)
  assert.equal(restored.today.costOfGoods,ingredientCost(o.ingredients))
  assert.equal(restored.today.dining?.cups,1)
  assert.equal(restored.visits[o.customer].remedy,'remake')
  assert.equal(restored.visits[o.customer].concern,'cool')
  assert(validateGame(restored))
  const forged=structuredClone(restored)
  forged.visits[o.customer].concern='icy'
  assert.equal(validateGame(forged),false)
  assert.equal(serveOrder(before,o.id),null)
  assert.ok(restored.today.ratings[0]>before.today.ratings[0])
  assert.equal(before.today.tips,0)
})

test('a credit adjusts one cup, including its surcharge, while keeping food, gifts and unit sales intact',()=>{
  const g=createGame(450)
  openDay(g)
  let o:Order|undefined
  for(let i=0;i<1000&&!o;i++){
    g.orders=[]
    arrive(g)
    const next=g.orders[0]
    if(next?.items.length>1&&next.party>1&&next.modifier==='Oat milk')o=next
  }
  assert(o)
  assert.equal(startOrder(g,o.id),null)
  assert.equal(finishOrder(g,o.id,.72),null)
  o.concern='weak'
  const credit=cents((o.items[0].price+.75)*.25)
  assert.equal(remedies(g,o)?.discount,credit)
  const before=structuredClone(g)
  assert.equal(makeRight(g,o.id,'credit'),null)
  const price=cents(o.total-credit)
  assert.equal(amountDue(o),price)
  assert.equal(g.money,before.money)
  assert.equal(g.today.waste,0)
  assert.deepEqual(g.inventory,before.inventory)
  assert.deepEqual(g.products,before.products)
  assert.deepEqual(g.equipment,before.equipment)
  assert(!remedies(g,o))
  assert(makeRight(g,o.id,'credit'))
  assert(makeRight(g,o.id,'remake'))
  assert(validateGame(JSON.parse(JSON.stringify(g))))
  assert.equal(serveOrder(g,o.id),null)
  assert.equal(g.money,cents(before.money+price+g.today.tips))
  assert.equal(g.today.sales,price)
  assert.equal(g.today.served,1)
  assert.equal(g.regulars[o.customer],1)
  assert.equal(g.visits[o.customer].remedy,'credit')
  for(const {productId} of o.items)assert.equal(g.today.byProduct[productId],
    o.items.filter(i=>i.productId===productId).reduce((qty,i)=>qty+i.qty,0))
  assert(validateGame(g))
  const replay=structuredClone(before)
  const old=replay.orders[0]
  assert.equal(makeRight(replay,old.id,'remake'),null)
  const lead=before.products.find(p=>p.id===old.items[0].productId)!
  assert.equal(replay.inventory.oat.qty,before.inventory.oat.qty-lead.ingredients.milk)
  assert.equal(replay.inventory.milk.qty,before.inventory.milk.qty)
  assert.deepEqual(replay.products,before.products)
  assert(validateGame(replay))
})

test('remakes share the bar and still honor reservations and deadlines',()=>{
  const {g,o}=missedCup()
  assert(bookPickup(g,'matcha'))
  const reserved=g.orders[1]
  assert.ok(reserved.ingredients.milk>0)
  const milk=g.inventory.milk
  milk.qty=milk.lots[0].qty=reserved.ingredients.milk
  assert.equal(freeQty(g,'milk'),0)
  assert.match(remedies(g,o)!.blocked!,/restock whole milk/i)
  function unavailable(){
    const before=structuredClone(g)
    assert(makeRight(g,o.id,'remake'))
    assert.deepEqual(g,before)
    assert(validateGame(g))
  }
  unavailable()
  milk.qty=milk.lots[0].qty=1000
  assert.equal(startOrder(g,reserved.id),null)
  const alongside=structuredClone(g)
  assert.equal(remedies(alongside,alongside.orders[0])!.blocked,null)
  assert.equal(makeRight(alongside,o.id,'remake'),null)
  assert.equal(alongside.orders.filter(q=>q.status==='making').length,2)
  assert.ok(validateGame(alongside))
  assert.equal(finishOrder(g,reserved.id,1),null)
  o.patience=4
  assert.match(remedies(g,o)!.blocked!,/leave/)
  unavailable()
  assert.equal(makeRight(g,o.id,'credit'),null)
  assert.equal(g.inventory.milk.qty,1000-reserved.ingredients.milk)
  assert(validateGame(g))
})

function crew(){
  const g=createGame(2)
  hire(g,'jo')
  openDay(g)
  dismissOrder(g,g.orders[0].id)
  assert(bookPickup(g,'matcha'))
  const o=g.orders[0],p=g.products.find(p=>p.id===o.items[0].productId)!
  const e=g.staff[0]
  for(let i=0;i<10000;i++){
    o.id='order-'+ ++g.sequence
    if(staffConcern(g,o,p,e,false))return g
  }
  throw Error('No staff issue in sample')
}
function finish(g:Game){
  const o=g.orders[0]
  tick(g,1.5)
  assert.equal(o.assigned,'jo')
  tick(g,(o.readyAt-g.time)/MINUTES_PER_SECOND+.001)
  assert(validateGame(JSON.parse(JSON.stringify(g))))
  return o
}
test('trained staff handle a complaint under the active rule and finish on schedule',()=>{
  const source=crew()
  for(const scenario of ['remake','credit','no stock']){
    const g=structuredClone(source)
    setHouse(g,{complaints:scenario==='credit'?'credit':'remake'})
    if(scenario==='no stock')g.inventory.matcha.qty=g.inventory.matcha.lots[0].qty=g.orders[0].ingredients.matcha
    const before=structuredClone(g)
    const o=finish(g)
    const remade=scenario==='remake'
    assert.equal(o.remedy,remade?'remake':'credit')
    assert.equal(g.today.served,remade?0:1)
    assert.equal(g.inventory.matcha.qty,before.inventory.matcha.qty-(remade?12:9))
    assert.equal(g.inventory.cups.qty,before.inventory.cups.qty-(remade?4:3))
    if(remade){
      assert.equal(o.assigned,'jo')
      assert.equal(o.status,'making')
      assert.equal(g.today.waste,ingredientCost({matcha:3,milk:152,cups:1}))
      tick(g,o.duration/MINUTES_PER_SECOND+.01)
    }
    assert.equal(g.today.served,1)
    assert.equal(g.today.sales,amountDue(o))
    assert.equal(g.staff[0].served,1)
    assert.equal(g.today.byProduct[o.items[0].productId],3)
    assert.equal(g.visits[o.customer].remedy,o.remedy)
    assert.equal(g.log.filter(e=>e.kind==='sale').length,1)
    assert(validateGame(g))
    const jump=structuredClone(before)
    tick(jump,(g.time-jump.time)/MINUTES_PER_SECOND)
    assert.deepEqual(jump.today,g.today)
    assert.deepEqual(jump.inventory,g.inventory)
  }
})
test('a timed-out replacement writes off both cups, with no sale or double disposal',()=>{
  const {g,o}=missedCup()
  assert.equal(closeDay(g),null)
  assert.equal(makeRight(g,o.id,'remake'),null)
  tick(g,100)
  assert.equal(g.today.waste,cents(2*ingredientCost(o.ingredients)+g.today.wasteAtClose!.bakery))
  assert.equal(g.today.lost,1)
  assert.equal(g.today.served,0)
  assert.equal(g.today.sales,0)
  assert(validateGame(g))
})
