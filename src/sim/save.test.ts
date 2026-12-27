import assert from 'node:assert/strict'
import {atRegister} from './checkout'
import test from 'node:test'
import {
  addProduct, bake, buyStock, chooseEvent, closeDay, createGame, editProduct, finishOrder, hire,
  launchCampaign, nextDay, openDay, placeFurniture, profit, schedule, serveOrder, setHours, setRefill,
  startOrder, tick, validateGame, type Game,
} from './index'

const clone = (g: Game): Game => JSON.parse(JSON.stringify(g))

function check(g: Game) {
  assert.equal(validateGame(clone(g)),true,`Save rejected on day ${g.day} at ${g.time} (${g.phase})`)
}

function rejectsChanges(base: Game, mutations: ((g: Game) => void)[]) {
  check(base)
  for (const mutate of mutations) {
    const g = clone(base)
    mutate(g)
    assert.equal(validateGame(g),false,`Accepted corrupt save: ${mutate.toString()}`)
  }
}

test('rejects malformed clocks, unknown versions, identifiers, recipes and numeric ranges', () => {
  for (const value of [null,true,[],{},NaN,Infinity,'{}',1,undefined]) assert.equal(validateGame(value),false)
  const g = createGame()
  rejectsChanges(g,[
    x => x.version++, x => x.seed = Infinity, x => x.seed = -1, x => x.day = 2, x => x.time = -1,
    x => x.brand.color = 'red', x => x.brand.logo = 'unknown', x => x.brand.name = '  ',
    x => x.money = NaN, x => x.loan = -10, x => x.reputation = 0, x => x.delay = 0,
    x => x.openHour = x.closeHour, x => x.staff[0].endHour = 23, x => x.staff[0].id = 'missing',
    x => x.decor.layout.pop(), x => x.decor.layout[0] = 'none', x => x.decor.theme = 'not-a-theme',
    x => x.products[1].id = x.products[0].id, x => x.products[0].name = x.products[1].name,
    x => x.products[0].base = 'air', x => x.products[0].flavor = 'nonexistent',
    x => x.products[0].ingredients = {}, x => x.products[0].price = 5000, x => x.products[0].stock = 4,
    x => x.inventory.beans.qty = -5, x => x.inventory.beans.lots[0].qty = 1,
    x => x.inventory.milk.lots[0].expires = x.day,
    x => x.inventory.milk.lots = [], x => delete x.inventory.cups,
    x => x.today.wages = -100, x => x.today.lost = 10,
    x => x.today.byProduct = JSON.parse('{"__proto__": 1}'),
    x => x.regulars = JSON.parse('{"constructor": 10}'),
  ])
})

test('validates ticket reservations, worker ownership, readiness, and the snapshot price', () => {
  const g = createGame()
  openDay(g)
  const [o] = g.orders
  const itemId = o.items[0].productId
  editProduct(g,itemId,{price:9.5, name:'A new name'})
  rejectsChanges(g,[
    x => x.nextIncident = 0, x => x.nextArrival = x.time-1,
    x => x.orders.push(x.orders[0]), x => x.orders[0].modifier = 'Oat milk',
    x => x.orders[0].assigned = 'player', x => x.orders[0].patience = -1,
    x => x.orders[0].ingredients.beans = 2000, x => x.orders[0].ingredients = {fake:1},
    x => x.orders[0].items = [], x => x.orders[0].items[0].productId = 'missing',
    x => x.orders[0].total += 50, x => x.orders[0].portrait = 18,
    x => { x.inventory.beans.lots = []; x.inventory.beans.qty = 0 },
  ])
  startOrder(g,o.id)
  rejectsChanges(g,[
    x => x.orders[0].assigned = 'not-hired', x => x.orders[0].readyAt = -3,
    x => x.orders[0].status = 'ready', x => x.orders[0].startedAt = x.time+1,
  ])
  finishOrder(g,o.id,.81)
  check(g)
  serveOrder(g,o.id)
  check(g)
  assert.equal(g.today.productNames[itemId],'Latte')
  closeDay(g)
  rejectsChanges(g,[
    x => x.history.pop(), x => x.today.sales = Infinity, x => x.today.ratings = [],
    x => x.today.day++, x => x.today.productNames = {},
  ])
})

test('loading mid-incident cannot change prices or yield impossible options', () => {
  const g = createGame()
  openDay(g)
  tick(g,1000)
  assert.ok(g.event)
  rejectsChanges(g,[
    x => x.event!.id = 'unknown', x => x.event!.options.pop(), x => x.event!.options[0].cost -= 1,
    x => x.event!.options[0].detail = '', x => x.recentIncidents.push('impossible'),
  ])
  check(g)
})

test('a month of mixed service round trips with consistent cash, stock and history', () => {
  let g = createGame(101)
  assert.equal(hire(g,'jo'),null)
  assert.equal(setRefill(g,'mug',5),null)
  assert.equal(setRefill(g,'cookie',2),null)
  const tea = g.products.find(p => p.id === 'green-tea-iced')!
  assert.equal(addProduct(g,{...tea,name:'Garden fizz',flavor:'citrus',topping:'berries'}),null)
  const weather = new Set<string>(), events = new Set<string>(), modifiers = new Set<string>()
  const people = new Set<string>(), profiles = new Set<string>()
  let regulars = 0
  for (let day=1;day<=30;day++) {
    const initial = g.money
    if (day>1) assert.equal(nextDay(g),null)
    weather.add(g.weather)
    if (day%4 === 1) assert.equal(launchCampaign(g,'social'),null)
    if (day === 7) {
      assert.equal(placeFurniture(g,2,'sofa'),null)
      assert.equal(hire(g,'mei'),null)
    }
    if (day === 14) {
      assert.equal(setHours(g,5,23),null)
      assert.equal(schedule(g,'jo',5,15,'barista'),null)
      assert.equal(schedule(g,'mei',14,23,'cashier'),null)
    }
    if (day === 22) assert.equal(setHours(g,8,16),null)
    if(g.inventory.beans.qty<3000)assert.equal(buyStock(g,'beans',1),null)
    check(g)
    assert.equal(openDay(g),null)
    if (day%3===0) assert.equal(bake(g,'croissant'),null)
    let steps = 0
    while (g.phase !== 'report') {
      if (g.event) {
        events.add(g.event.id)
        check(g)
        g = clone(g)
        assert.equal(chooseEvent(g,day%2),null)
      }
      for (const o of [...g.orders]) {
        modifiers.add(o.modifier)
        profiles.add(o.persona)
        people.add(o.customer)
        if (o.regular) regulars++
        if (atRegister(o) && !g.orders.some(p => p.assigned==='player' && p.status==='making'))
          assert.equal(startOrder(g,o.id),null)
        if (o.status === 'ready') assert.equal(serveOrder(g,o.id),null)
      }
      if (++steps % 50 === 0) check(g)
      assert.ok(steps<500, 'The clock must eventually reach close')
      tick(g,4)
    }
    check(g)
    g = clone(g)
    assert.equal(g.history.length,day)
    assert.equal(g.today.served,g.today.ratings.length)
    assert.equal(g.today.lost,Object.values(g.today.lostByReason).reduce((sum,n) => sum+n,0))
    assert.ok(Math.abs(g.money - initial - profit(g.today))<.001)
    assert.ok(g.money>0)
  }
  assert.ok(people.size>100)
  assert.ok(regulars>20)
  assert.ok(weather.size>=4)
  assert.ok(profiles.size>=9)
  assert.ok(events.size>=10)
  assert.ok(modifiers.size>=6)
})

test('temperature requests must match the reserved drink',()=>{
  const latte=createGame()
  openDay(latte)
  rejectsChanges(latte,[g=>g.orders[0].modifier='Light ice'])
  latte.orders[0].modifier='Extra hot'
  check(latte)
  for(const id of ['latte-iced','americano-hot','mug']){
    const g=createGame()
    for(const p of g.products)editProduct(g,p.id,{enabled:p.id===id})
    openDay(g)
    rejectsChanges(g,[x=>x.orders[0].modifier='Extra hot'])
    if(id==='latte-iced'){
      g.orders[0].modifier='Light ice'
      check(g)
    }
  }
})
