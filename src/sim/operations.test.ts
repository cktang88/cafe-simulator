import assert from 'node:assert/strict'
import test from 'node:test'
import {
  addProduct, bake, borrow, buyStock, chooseEvent, closeDay, createGame, designProduct, editProduct,
  equipmentCatalog, hire, nextDay, openDay, ovenCapacity, serviceEquipment, setAutoService,
  setHours, startOrder, tick, timeFactor, upgradeEquipment, validateGame,
  type Game, type Result,
} from './index'
import { arrive } from './customers'
import { useEquipment } from './equipment'
import { cents } from './common'

const success = (result: Result) => assert.equal(result,null)
const product = (g: Game, id: string) => g.products.find(p => p.id === id)!
const only = (g: Game, ids: string[]) => {
  for (const p of g.products) success(editProduct(g,p.id,{enabled:ids.includes(p.id)}))
}

test('decaf oat recipe switches pantry inputs and never charges a second time', () => {
  const g = createGame()
  const latte = product(g,'latte-iced')
  const recipe = designProduct({...latte,name:'Iced midnight',milk:'oat',decaf:true})
  assert.equal(recipe.suggested,latte.suggested+1)
  assert.deepEqual(recipe.ingredients,{decaf:18,oat:168})
  success(addProduct(g,{...recipe,price:recipe.suggested}))
  const added = g.products.at(-1)!
  only(g,[added.id])
  success(openDay(g))
  assert.equal(g.orders[0].total,added.price)
  success(startOrder(g,g.orders[0].id))
  assert.equal(g.inventory.oat.qty,2000-168)
  assert.equal(g.inventory.decaf.qty,250-18)
  assert.equal(g.inventory.milk.qty,6000)
  assert.equal(g.inventory.beans.qty,1000)
  assert.ok(validateGame(g))
})

test('equipment levels cost cash, speed up new tickets, wear with use and never fully block', () => {
  const g = createGame()
  const {levels,serviceCost} = equipmentCatalog.find(s => s.id === 'espresso')!
  const initial = g.money
  assert.ok(serviceEquipment(g,'espresso'))
  assert.equal(timeFactor(g,'espresso'),1)
  success(upgradeEquipment(g,'espresso'))
  assert.equal(g.money,initial-levels[1].cost)
  assert.equal(timeFactor(g,'espresso'),.85)
  assert.ok(upgradeEquipment(g,'espresso'),'second upgrade exceeds the remaining cash')
  success(borrow(g,1000))
  success(upgradeEquipment(g,'espresso'))
  assert.equal(g.equipment.espresso.level,2)
  assert.ok(upgradeEquipment(g,'espresso'),'top tier must not bill again')
  assert.equal(g.today.improvements,levels[1].cost + levels[2].cost)
  success(openDay(g))
  assert.equal(g.orders[0].duration,2.45)
  assert.ok(upgradeEquipment(g,'prep'))
  success(startOrder(g,g.orders[0].id))
  assert.ok(g.equipment.espresso.condition < 100)
  assert.equal(g.equipment.prep.condition,100)
  useEquipment(g,'espresso',9999)
  assert.equal(g.equipment.espresso.condition,0)
  assert.ok(Math.abs(timeFactor(g,'espresso') - .98)<1e-6)
  success(serviceEquipment(g,'espresso'))
  assert.equal(g.today.other,serviceCost)
  assert.equal(timeFactor(g,'espresso'),.7)
  assert.ok(validateGame(g))
})

test('oven upgrades expand simultaneous capacity and shorten the bake timer', () => {
  const g = createGame()
  assert.equal(ovenCapacity(g),4)
  success(upgradeEquipment(g,'oven'))
  assert.equal(ovenCapacity(g),6)
  success(buyStock(g,'butter',2))
  success(buyStock(g,'chips',1))
  success(setHours(g,6,7))
  success(openDay(g))
  success(bake(g,'cookie',4))
  success(bake(g,'cookie',2))
  assert.ok(bake(g,'cookie',1))
  assert.ok(validateGame(g))
  assert.equal(g.batches[1].readyAt,g.time+14*.85)
  tick(g,8)
  assert.equal(g.batches.length,0)
  tick(g,29)
  assert.ok(bake(g,'muffin'),'avoid starting a batch that would finish after close')
})

test('automatic maintenance respects opt-out, condition threshold and available cash', () => {
  const g = createGame()
  const cash = equipmentCatalog.find(s => s.id === 'prep')!.serviceCost
  success(openDay(g))
  success(closeDay(g))
  tick(g,999)
  g.equipment.prep.condition = 35
  g.equipment.oven.condition = 36
  success(nextDay(g))
  assert.equal(g.today.other,cash)
  assert.equal(g.equipment.prep.condition,100)
  assert.equal(g.equipment.oven.condition,36)
  success(setAutoService(g,false))
  g.equipment.prep.condition = 10
  success(openDay(g))
  success(closeDay(g))
  tick(g,999)
  success(nextDay(g))
  assert.equal(g.today.other,0)
  assert.equal(g.equipment.prep.condition,10)
  success(setAutoService(g,true))
  success(openDay(g))
  success(closeDay(g))
  tick(g,999)
  g.money = 0
  success(nextDay(g))
  assert.equal(g.equipment.prep.condition,10)
  assert.equal(g.money,0)
  assert.ok(g.log.some(e => e.text.includes('service the drink station')))
})

test('hot and cold preferences respond to weather with the same customer sample', () => {
  function icedCount(weather: Game['weather']): number {
    const g = createGame(996)
    g.weather = weather
    only(g,['latte-hot','latte-iced'])
    let count = 0
    for (let i=0;i<350;i++) {
      arrive(g)
      if (g.orders[0]?.items[0].productId === 'latte-iced') count++
      g.orders = []
    }
    return count
  }
  assert.ok(icedCount('Heat') > icedCount('Cold') + 180)
})

test('customers avoid unreasonable prices and tell the owner why', () => {
  const g = createGame()
  only(g,['latte-hot'])
  success(editProduct(g,'latte-hot',{price:50}))
  arrive(g)
  assert.equal(g.orders.length,0)
  assert.equal(g.today.lostByReason['High prices'],1)
  success(editProduct(g,'latte-hot',{price:4}))
  arrive(g)
  assert.equal(g.orders.length,1)
})

test('specials receive attention, while guests retain a memory of favorites', () => {
  function chosenCount(mode: 'regular'|'special'|'none'): number {
    const g = createGame(818)
    only(g,['americano-hot','latte-hot'])
    if (mode === 'regular') g.campaigns.push({id:'loyalty',untilDay:500})
    if (mode === 'special') success(editProduct(g,'latte-hot',{special:true}))
    let count = 0
    for (let i=0;i<400;i++) {
      arrive(g)
      const o = g.orders[0]
      if (!o) continue
      if (o.items[0].productId === 'latte-hot') count++
      if (mode === 'regular') g.visits[o.customer] = {day:1, favorite:'latte-hot', rating:5}
      g.day++
      g.orders = []
    }
    return count
  }
  const baseline = chosenCount('none')
  assert.ok(chosenCount('special')>baseline+50)
  assert.ok(chosenCount('regular')>baseline+80)
})

test('staff finish tickets crossing the end of a shift with prorated overtime', () => {
  const g = createGame()
  success(setHours(g,7,8))
  success(hire(g,'jo'))
  success(openDay(g))
  // A large final ticket just before the end of the shift.
  const order = g.orders[0]
  order.arrivedAt = 468
  order.patience = 32
  order.duration = 15
  g.time = 473
  g.nextArrival = 490
  tick(g,.5)
  assert.equal(order.assigned,'jo')
  assert.ok(order.readyAt>480)
  const hours = (order.readyAt-420)/60
  tick(g,20)
  assert.equal(g.phase,'report')
  assert.equal(g.today.served,1)
  assert.equal(g.today.wages,cents(g.staff[0].wage * hours))
  assert.ok(validateGame(g))
})

test('shift and traffic bounds hold through random station upgrades and long days', () => {
  const cases: Array<[number,number]> = [[5,6],[5,23],[8,15],[17,23],[22,23]]
  for (let i=0;i<cases.length;i++) {
    const g = createGame(999*i)
    success(setHours(g,...cases[i]))
    success(hire(g,'ria'))
    success(upgradeEquipment(g,['espresso','prep','oven'][i%3] as keyof Game['equipment']))
    success(openDay(g))
    while (g.phase !== 'report') {
      if (g.event) success(chooseEvent(g,g.event.options.findIndex(o => o.cost===0)))
      tick(g,9999)
      assert.ok(validateGame(g))
    }
    assert.ok(g.time >= g.closeHour*60)
    assert.ok(g.time <= g.closeHour*60+100)
    assert.ok(g.today.served + g.today.lost > 0)
  }
})
