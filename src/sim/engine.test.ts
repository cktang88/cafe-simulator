import assert from 'node:assert/strict'
import test from 'node:test'
import {
  addProduct, available, bake, bases, borrow, breakEven, buyStock, campaigns, chooseEvent, closeDay,
  comfort, createGame, designProduct, dismissOrder, editProduct, finishOrder, fire, flavors, forecast,
  furnitureQuote, hire, ingredients, INTEREST, launchCampaign, margin, MAX_LOAN, MAX_SPECIALS, MAX_STAFF,
  MINUTES_PER_SECOND, nextDay, occupied, onDuty, openDay, orderMerch, placeFurniture, portions, profit,
  projectedWages, removeProduct, RENT, repay, restock, restockQuote, schedule, seats, serveOrder,
  setAutoRestock, setBudget, setHours, setPar, setRefill, setTheme, spending, startOrder, swapFurniture,
  tick, toppings, train, TRAIN_COST, validateGame,
  type Game, type Product, type Result,
} from './index'
import { cents } from './common'
import { consume, freeQty } from './inventory'

function success(result: Result) { assert.equal(result,null) }
function reject(g: Game, fn: () => Result) {
  const snapshot = structuredClone(g)
  assert.ok(fn(), 'Expected an explanatory error')
  assert.deepEqual(g,snapshot,'Rejected transaction must leave the save unchanged')
}
function product(g: Game, id: string): Product {
  return g.products.find(p => p.id === id)!
}
function stop(g: Game) {
  success(closeDay(g))
  tick(g,10000)
  assert.equal(g.phase,'report')
}
function finishDay(g: Game) {
  // Fast-forward through a shift without skipping interactive incidents.
  for (let i=0; i<20 && g.phase !== 'report'; i++) {
    if (g.event) success(chooseEvent(g,g.event.options.findIndex(o => o.cost === 0)))
    tick(g, 10000)
  }
  assert.equal(g.phase,'report')
}

test('the starter morning grants a longer first ticket and a grace period', () => {
  const g = createGame(42)
  assert.equal(g.phase,'planning')
  tick(g,100)
  assert.equal(g.time,420)
  success(openDay(g))
  assert.equal(g.orders.length,1)
  assert.equal(g.orders[0].patience / MINUTES_PER_SECOND,40)
  assert.equal(g.orders[0].items[0].productId,'latte-hot')
  assert.equal(g.orders[0].party,1)
  tick(g,19)
  assert.equal(g.orders.length,1)
  tick(g,1)
  assert.equal(g.orders.length,2)
  reject(g,() => openDay(g))
  reject(g,() => nextDay(g))
})

test('menu supports every base and temperature with plausible ingredient costs', () => {
  const g = createGame()
  assert.ok(bases.some(b => b.category === 'matcha' && b.temps.length === 2))
  assert.ok(['cup','mug','bottle','shirt','hat'].every(id => product(g,id).category === 'merch'))
  for (const base of bases) {
    for (const temp of base.temps) {
      const template = g.products.find(p => p.base === base.id && p.temp === temp)!
      const extras = base.category !== 'merch'
      for (const flavor of extras ? flavors : flavors.slice(0,1)) {
        for (const topping of extras ? toppings : toppings.slice(0,1)) {
          const p = designProduct({...template, flavor:flavor.id, topping:topping.id})
          assert.ok(p.cost > 0 && p.suggested > p.cost)
          assert.ok(Object.keys(p.ingredients).every(id => ingredients.some(i => i.id === id)))
          assert.ok(!extras || portions(g,p)>0)
        }
      }
    }
  }
})

test('recipes, featured slots, edits and duplicates use stable IDs', () => {
  const g = createGame()
  const cookie = product(g,'cookie')
  const variant = {...cookie, flavor:'berry', topping:'glaze', name:'  Raspberry drop  '}
  success(addProduct(g,variant))
  const added = g.products.at(-1)!
  assert.equal(added.name,'Raspberry drop')
  assert.notEqual(added.id,cookie.id)
  assert.equal(added.stock,0)
  assert.ok(added.ingredients.berries)
  assert.ok(!added.ingredients.chips)
  reject(g,() => addProduct(g,{...variant,name:'raspberry DROP'}))
  reject(g,() => addProduct(g,{...variant,name:'Rhubarb',temp:'iced'}))
  reject(g,() => editProduct(g,added.id,{price:NaN}))
  reject(g,() => editProduct(g,added.id,{name:'   '}))
  reject(g,() => editProduct(g,added.id,{color:'bad'}))
  success(editProduct(g,added.id,{special:true}))
  success(editProduct(g,'mocha-hot',{special:true}))
  assert.equal(g.products.filter(p => p.special).length,MAX_SPECIALS)
  assert.equal(product(g,'mocha-hot').enabled,true)
  reject(g,() => editProduct(g,'mug',{special:true}))
  success(editProduct(g,'mocha-hot',{enabled:false}))
  assert.equal(product(g,'mocha-hot').special,false)
  reject(g,() => removeProduct(g,cookie.id))
  success(removeProduct(g,added.id))
})

test('waiting reservations, manual timing, locked prices and one-time handoff', () => {
  const g = createGame()
  const latte = product(g,'latte-hot')
  const before = available(g,latte)
  success(openDay(g))
  const [order] = g.orders
  assert.equal(available(g,latte),before-1)
  const initial = g.money
  const beans = g.inventory.beans.qty
  const originalPrice = latte.price
  success(editProduct(g,latte.id,{price:10,name:'New latte'}))
  assert.equal(order.total,originalPrice)
  assert.equal(order.items[0].name,'Latte')
  reject(g,() => removeProduct(g,latte.id))
  reject(g,() => serveOrder(g,order.id))
  success(startOrder(g,order.id))
  assert.equal(g.inventory.beans.qty,beans - 18)
  assert.equal(available(g,latte),before-1)
  reject(g,() => startOrder(g,order.id))
  reject(g,() => finishOrder(g,order.id,1.1))
  success(finishOrder(g,order.id,1))
  assert.equal(order.status,'ready')
  reject(g,() => finishOrder(g,order.id,1))
  success(serveOrder(g,order.id))
  reject(g,() => serveOrder(g,order.id))
  assert.equal(g.money,cents(initial+originalPrice+g.today.tips))
  assert.ok(g.today.tips >= .47)
  assert.equal(g.regulars[order.customer],1)
  assert.equal(g.today.byProduct[latte.id],1)
  assert.equal(latte.sold,1)
  assert.equal(g.today.served,1)
  assert.equal(g.today.costOfGoods,cents(latte.cost+(order.takeaway ? .17 : 0)))
})

test('timed prep lets the owner work another ticket and finish in either order', () => {
  const g = createGame()
  success(openDay(g))
  tick(g,20)
  const [a,b] = g.orders
  success(startOrder(g,a.id))
  success(startOrder(g,b.id))
  assert.equal(b.status,'waiting')
  // The terminal resets before the first grind finishes. The next guest
  // checks out during extraction, once the owner's hands are free.
  const shot=a.bar!.find(j=>j.tool==='group')!
  assert.ok(b.checkoutAt!>g.tillFreeAt!)
  assert.ok(b.checkoutAt!>shot.from&&b.checkoutAt!<shot.to)
  assert.ok(validateGame(g))
  tick(g,(b.checkoutAt!-g.time)/MINUTES_PER_SECOND)
  assert.equal(b.status,'making')
  assert.ok(validateGame(g))
  tick(g,(a.readyAt-g.time) / MINUTES_PER_SECOND)
  assert.equal(a.status,'ready')
  reject(g,() => startOrder(g,b.id))
  success(serveOrder(g,a.id))
  stop(g)
  assert.equal(g.today.served,2)
  assert.equal(g.today.lost,0)
  assert.equal(g.today.sales,a.total+b.total)
  reject(g,()=>serveOrder(g,b.id))
})

test('canceling before prep releases stock, canceling after prep records waste', () => {
  const g = createGame()
  success(openDay(g))
  const first = g.orders[0]
  assert.equal(freeQty(g,'beans'),g.inventory.beans.qty-18)
  success(dismissOrder(g,first.id))
  assert.equal(freeQty(g,'beans'),g.inventory.beans.qty)
  assert.equal(g.today.waste,0)
  tick(g,20)
  success(startOrder(g,g.orders[0].id))
  success(dismissOrder(g,g.orders[0].id))
  assert.ok(g.today.waste > 0)
  assert.equal(g.today.sales,0)
  assert.equal(g.today.lost,2)
  assert.ok(g.reputation<4)
})

test('reserved milk cannot be spent on a pastry mid-order', () => {
  const g = createGame()
  consume(g,{milk:g.inventory.milk.qty - 220})
  success(openDay(g))
  assert.equal(freeQty(g,'milk'),10)
  assert.equal(portions(g,product(g,'muffin')),0)
  reject(g,() => bake(g,'muffin'))
  success(startOrder(g,g.orders[0].id))
  assert.equal(g.inventory.milk.qty,10)
})

test('supply purchases are atomic, case-rounded and drawn from oldest expiry', () => {
  const g = createGame()
  const beans = g.inventory.beans
  assert.equal(restockQuote(g),0)
  reject(g,() => buyStock(g,'milk',.5))
  reject(g,() => setPar(g,'milk',30000))
  reject(g,() => buyStock(g,'beans',100))
  success(setPar(g,'beans',1100))
  assert.equal(restockQuote(g),22)
  g.money = 21
  reject(g,() => restock(g))
  g.money = 22
  success(restock(g))
  assert.equal(beans.qty,2000)
  assert.equal(g.money,0)
  assert.equal(g.today.supplies,22)
  assert.equal(beans.lots.length,1)
  success(setAutoRestock(g,false))
  success(openDay(g))
  stop(g)
  success(nextDay(g))
  success(borrow(g,300))
  success(buyStock(g,'beans',1))
  assert.equal(beans.lots.length,2)
  consume(g,{beans:2100})
  assert.deepEqual(beans.lots,[{qty:900, expires:23}])
  assert.equal(beans.qty,900)
})

test('perishables expire at close without a second cash charge', () => {
  const g = createGame()
  success(setAutoRestock(g,false))
  for (let day=1; day<=5; day++) {
    success(openDay(g))
    stop(g)
    assert.equal(g.today.supplies,0)
    assert.equal(g.money,1150 - day*RENT)
    if (day < 5) success(nextDay(g))
  }
  assert.equal(g.inventory.milk.qty,0)
  assert.equal(g.inventory.beans.qty,1000)
  assert.ok(g.today.waste >= 11.4)
  assert.ok(margin(g.today) < profit(g.today))
})

test('batches use measured ingredients, occupy oven trays and clear at close', () => {
  const g = createGame()
  const cookie = product(g,'cookie')
  const initial = cookie.stock
  const eggs = g.inventory.egg.qty
  success(bake(g,cookie.id))
  assert.equal(cookie.stock, initial+6)
  assert.equal(g.inventory.egg.qty,eggs-1)
  success(openDay(g))
  success(bake(g,cookie.id,4))
  assert.equal(cookie.stock,initial+6)
  reject(g,() => bake(g,'muffin'))
  tick(g,9)
  assert.equal(g.batches.length,1)
  tick(g,1)
  assert.equal(g.batches.length,0)
  assert.equal(cookie.stock,initial+30)
  stop(g)
  assert.equal(cookie.stock,0)
  assert.ok(g.today.waste >= cookie.cost*(initial+30))
})

test('morning prep and merchandise refills follow independent product targets', () => {
  const g = createGame()
  success(setAutoRestock(g,false))
  success(setRefill(g,'mug',9))
  success(setRefill(g,'cookie',2))
  success(setRefill(g,'croissant',1))
  success(editProduct(g,'croissant',{enabled:false}))
  reject(g,() => setRefill(g,'latte-hot',2))
  reject(g,() => setRefill(g,'cookie',5))
  success(orderMerch(g,'mug',1))
  reject(g,() => orderMerch(g,'cookie',3))
  success(openDay(g))
  stop(g)
  assert.equal(product(g,'mug').stock,5)
  success(nextDay(g))
  assert.equal(product(g,'cookie').stock,12)
  assert.equal(product(g,'croissant').stock,0)
  assert.equal(product(g,'mug').stock,9)
  assert.equal(g.today.supplies,4*product(g,'mug').cost)
})

test('payroll, shift constraints, training limits and paid overtime', () => {
  const g = createGame()
  const [jo] = g.staff
  success(hire(g,jo.id))
  reject(g,() => hire(g,jo.id))
  assert.equal(onDuty(g,jo),false)
  success(schedule(g,jo.id,7,9,'cashier'))
  assert.equal(projectedWages(g),jo.wage*2)
  const speed = jo.speed
  success(train(g,jo.id))
  assert.equal(jo.speed,speed+8)
  assert.equal(g.today.other,TRAIN_COST)
  reject(g,() => train(g,jo.id))
  success(setHours(g,12,14))
  assert.equal(jo.startHour,12)
  assert.equal(jo.endHour,14)
  reject(g,() => schedule(g,jo.id,7,15,'barista'))
  success(openDay(g))
  assert.ok(onDuty(g,jo))
  tick(g,1)
  assert.equal(g.orders[0].assigned,null)
  tick(g,.5)
  assert.equal(g.orders[0].assigned,jo.id)
  reject(g,() => fire(g,jo.id))
  reject(g,() => setHours(g,10,13))
  stop(g)
  assert.equal(g.today.served,1)
  assert.equal(jo.served,1)
  assert.equal(g.today.wages,jo.wage*2)
  success(nextDay(g))
  for (const e of g.staff.slice(1,MAX_STAFF)) success(hire(g,e.id))
  reject(g,() => hire(g,g.staff[MAX_STAFF].id))
  success(fire(g,jo.id))
  assert.equal(jo.hired,false)
})

test('decor affects seats and comfort, moving is free and themes are owned', () => {
  const g = createGame()
  const before = g.money
  const places = seats(g), vibe = comfort(g)
  success(swapFurniture(g,0,2))
  assert.equal(g.decor.layout[2],'plant')
  assert.equal(g.money,before)
  assert.equal(seats(g),places)
  assert.equal(comfort(g),vibe)
  success(placeFurniture(g,0,'sofa'))
  assert.equal(seats(g),places+2)
  assert.ok(comfort(g)>vibe)
  const refund = furnitureQuote(g,0,null)
  assert.equal(refund,-137.5)
  success(placeFurniture(g,0,null))
  assert.equal(g.money,before+refund)
  reject(g,() => placeFurniture(g,-1,'sofa'))
  reject(g,() => swapFurniture(g,1.5,5))
  success(setTheme(g,'fern'))
  const paid = g.money
  success(setTheme(g,'oak'))
  success(setTheme(g,'fern'))
  assert.equal(g.money,paid)
  success(openDay(g))
  reject(g,() => placeFurniture(g,2,null))
  assert.ok(occupied(g)<=seats(g))
})

test('campaigns bill once, raise demand and expire on their stated day', () => {
  const g = createGame()
  const [ad] = campaigns
  const base = forecast(g,9)
  success(launchCampaign(g,ad.id))
  assert.ok(forecast(g,9)>base)
  assert.equal(g.today.advertising,ad.cost)
  reject(g,() => launchCampaign(g,ad.id))
  for(let day=1;day<=ad.days;day++) {
    assert.equal(g.campaigns.length,1)
    success(openDay(g))
    stop(g)
    success(nextDay(g))
  }
  assert.equal(g.campaigns.length,0)
  assert.equal(g.today.advertising,0)
})

test('loans change cash, interest changes earnings, purchases do not double charge', () => {
  const g = createGame()
  const starting = g.money
  success(borrow(g,MAX_LOAN))
  assert.equal(g.money,starting + MAX_LOAN)
  assert.equal(profit(g.today),0)
  reject(g,() => borrow(g,1))
  success(repay(g,500))
  reject(g,() => repay(g,MAX_LOAN))
  success(setBudget(g,5))
  success(buyStock(g,'beans',2))
  assert.equal(profit(g.today),-44)
  assert.equal(margin(g.today),0)
  assert.ok(Number.isFinite(breakEven(g)))
  success(openDay(g))
  stop(g)
  assert.equal(g.today.other, cents((MAX_LOAN-500)*INTEREST))
  assert.equal(spending(g.today),RENT+g.today.other+44)
  assert.equal(g.money,starting+g.loan+profit(g.today))
  assert.ok(g.log.some(e => e.text.includes('target')))
  reject(g,() => buyStock(g,'beans',1))
})

test('an event freezes the world, survives save/load and provides a free way out', () => {
  const g = createGame(9)
  success(openDay(g))
  tick(g,5000)
  assert.ok(g.event)
  const paused = JSON.stringify(g)
  tick(g,9999)
  assert.equal(JSON.stringify(g),paused)
  reject(g,() => chooseEvent(g,99))
  reject(g,() => closeDay(g))
  const reloaded: Game = JSON.parse(paused)
  assert.ok(validateGame(reloaded))
  reloaded.money = -10
  success(chooseEvent(reloaded,g.event.options.findIndex(o => o.cost===0)))
  assert.equal(reloaded.event,null)
  finishDay(reloaded)
  assert.equal(reloaded.history.length,1)
})

test('time slicing and save boundaries preserve the sequence of world changes', () => {
  const g = createGame(667)
  success(hire(g,'jo'))
  success(launchCampaign(g,'social'))
  success(openDay(g))
  const copy: Game = JSON.parse(JSON.stringify(g))
  tick(g,64)
  for(let i=0;i<256;i++) tick(copy,.25)
  assert.deepEqual(g,copy)
  finishDay(g)
  finishDay(copy)
  assert.deepEqual(g,copy)
  assert.ok(g.today.served>25)
  assert.equal(g.orders.length,0)
  assert.equal(g.guests.length,0)
  assert.equal(g.event,null)
  assert.ok(g.history[0].ratings.every(v => v>=1 && v<=5))
})
