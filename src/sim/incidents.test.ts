import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {atRegister,heldPayments} from './checkout'
import {prepAt} from './phone'
import {takeLine} from './barFlow'
import {MINUTES_PER_SECOND} from './catalog'
import {triggerIncident} from './events'
import {bookPickup,customerPortrait} from './customers'
import {available,buyStock,chooseEvent,closeDay,createGame,finishOrder,freeQty,hire,openDay,serveOrder,startOrder,tick,
  validateGame,type Game} from './index'

function incident(id:string,setup?:(g:Game)=>void) {
  const g=createGame(482)
  assert.equal(openDay(g),null)
  setup?.(g)
  // Sample the normal pool, keeping time and reservations fixed.
  for(let i=0;i<200;i++){
    g.recentIncidents=[]
    g.seed=(i*2654435761)>>>0
    triggerIncident(g)
    if(g.event?.id===id){
      assert(validateGame(g))
      return g
    }
  }
  throw Error('Not eligible for '+id)
}

test('a call ahead creates a real ticket with a quoted price, reserved stock and a single payment',()=>{
  for(const [key,category] of [['pastry-box','bakery'],['tea-run','matcha'],['gift-box','merch']]){
    const g=incident(key)
    const initial=structuredClone(g)
    const loaded:Game=JSON.parse(JSON.stringify(g))
    tick(g,420)
    assert.deepEqual(g,initial)
    assert.equal(chooseEvent(g,0),null)
    assert.equal(chooseEvent(loaded,0),null)
    assert.deepEqual(g,loaded)
    assert.equal(g.orders.length,2)
    const o=g.orders[1]
    const line=o.items[0]
    const product=g.products.find(p=>p.id===line.productId)!
    assert.equal(product.category,category)
    assert(initial.event!.description.includes(product.name))
    assert.equal(line.qty,3)
    assert(o.takeaway)
    assert.equal(g.money,initial.money)
    assert(validateGame(g))
    if(category==='matcha'){
      assert.equal(o.ingredients.cups,3)
      assert.equal(freeQty(g,'matcha'),freeQty(initial,'matcha')-9)
    }else assert.equal(available(g,product),product.stock-3)
    assert.equal(o.pickupAt,435)
    assert(!atRegister(o))
    assert.deepEqual(takeLine(g,g.orders[0]),[g.orders[0]])
    assert.deepEqual(takeLine(g,o),[])
    assert.equal(heldPayments(g),0)
    tick(g,.1)
    if(category==='matcha'){
      assert.equal(o.status,'waiting')
      tick(g,(prepAt(o)-g.time+.01)/MINUTES_PER_SECOND)
    }
    assert.equal(o.status,'making')
    assert(validateGame(g))
    assert.equal(finishOrder(g,o.id,.81),null)
    assert.equal(o.status,'packed')
    for(const invalid of [{status:'ready'},{pickupAt:undefined},{pickupAt:490},{paid:o.total,paidAt:g.time}]){
      const broken=structuredClone(g)
      Object.assign(broken.orders[1],invalid)
      assert(!validateGame(broken))
    }
    assert(serveOrder(g,o.id))
    assert.equal(g.today.sales,0)
    assert.equal(heldPayments(g),0)
    assert(validateGame(g))
    const reload=JSON.parse(JSON.stringify(g))
    assert(validateGame(reload))
    for(const day of [g,reload]){
      tick(day,(o.pickupAt-day.time)/MINUTES_PER_SECOND)
      assert.equal(day.orders[1].status,'ready')
      assert.equal(serveOrder(day,o.id),null)
    }
    assert.deepEqual(g,reload)
    assert.equal(g.today.served,1)
    assert.equal(g.today.sales,o.total)
    assert.equal(g.today.byProduct[product.id],3)
    assert.equal(product.sold,3)
    assert.equal(g.orders.length,1)
    assert(validateGame(g))
    assert.equal(chooseEvent(initial,1),null)
    assert.equal(initial.orders.length,1)
    assert.equal(initial.today.sales,0)
  }
})

test('a staff member can set down a phone order before arrival, work the next guest and close without a walkout',()=>{
  const g=createGame(214)
  hire(g,'jo')
  openDay(g)
  for(let i=0;i<200;i++){
    g.seed=(i*2654435761)>>>0
    g.recentIncidents=[]
    triggerIncident(g)
    if(g.event?.id==='pastry-box')break
  }
  assert.equal(g.event?.id,'pastry-box')
  assert.equal(chooseEvent(g,0),null)
  const [walk,caller]=g.orders
  tick(g,.1)
  assert.equal(caller.assigned,'jo')
  tick(g,(caller.readyAt-g.time+.5)/MINUTES_PER_SECOND)
  assert.equal(caller.status,'packed')
  assert.equal(walk.assigned,'jo')
  assert.equal(g.today.sales,0)
  assert.equal(heldPayments(g),walk.total)
  assert(validateGame(g))
  assert.equal(closeDay(g),null)
  tick(g,240)
  assert.equal(g.phase,'report')
  assert(g.time>=caller.pickupAt!)
  assert.equal(g.today.served,2)
  assert.equal(g.today.sales,walk.total+caller.total)
  assert.equal(g.today.lost,0)
  assert(validateGame(g))
})

test('a pickup cannot be accepted with a changed quote, missing stock or reserved cups',()=>{
  const offer=incident('gift-box')
  offer.products.find(p=>p.id==='mug')!.stock=2
  assert(!validateGame(offer))
  const before=structuredClone(offer)
  assert.match(chooseEvent(offer,0)!,/stock/)
  assert.deepEqual(offer,before)
  const g=incident('tea-run')
  g.event!.description+=' $0'
  assert(!validateGame({...g}))
  g.inventory.cups.qty=g.inventory.cups.lots[0].qty=2
  assert(!bookPickup(g,'matcha'))
})

test('cooler loss records the cost of one liter without borrowing from an active ticket',()=>{
  const g=incident('cooler',g=>{
    g.inventory.milk.qty=g.inventory.milk.lots[0].qty=1210
    g.money=0
  })
  const before=structuredClone(g)
  assert.match(chooseEvent(g,0)!,/need/)
  assert.deepEqual(g,before)
  assert.equal(chooseEvent(g,1),null)
  assert.equal(g.today.waste,1.9)
  assert.equal(g.inventory.milk.qty,210)
  assert.equal(freeQty(g,'milk'),0)
  assert.equal(startOrder(g,g.orders[0].id),null)
  assert.equal(g.inventory.milk.qty,0)
  assert(validateGame(g))
})

test('emergency oat delivery adds the dated stock first and separates the courier fee',()=>{
  const g=incident('oat-drop',g=>{
    g.inventory.oat.qty=g.inventory.oat.lots[0].qty=370
    g.inventory.oat.lots[0].expires=2
  })
  const cash=g.money
  assert.equal(chooseEvent(g,0),null)
  assert.equal(g.money,cash-8)
  assert.equal(g.inventory.oat.qty,1370)
  assert.deepEqual(g.inventory.oat.lots,[{qty:370,expires:2},{qty:1000,expires:8}])
  assert.equal(g.today.supplies,3.4)
  assert.equal(g.today.other,4.6)
  assert(validateGame(g))
})

test('declining the emergency carton keeps the standard wait even if Stock is opened immediately',()=>{
  const g=incident('oat-drop',g=>{
    g.inventory.oat.qty=g.inventory.oat.lots[0].qty=370
  })
  const original=structuredClone(g)
  assert.ok(buyStock(g,'oat',1))
  assert.deepEqual(g,original)
  assert.equal(chooseEvent(g,1),null)
  assert.equal(buyStock(g,'oat',1),null)
  assert.equal(g.today.supplies,3.4)
  assert.equal(g.today.other,0)
  assert.equal(g.inventory.oat.qty,370)
  assert.equal(g.deliveries?.[0].due,450)
  assert.ok(validateGame(g))
  tick(g,20)
  assert.equal(g.inventory.oat.qty,1370)
  assert.ok(validateGame(g))
})

test('event promises respect existing reservations, posted rules and room geometry before charging',()=>{
  const g=incident('party',g=>{g.decor.layout[2]='communal'})
  const current=structuredClone(g)
  assert.equal(chooseEvent(current,0),null)
  assert.deepEqual(current.guests[0].chairs!.slice().sort(),['2-0','2-1','2-2','2-3'])
  assert.ok(validateGame(current))
  g.decor.layout[2]=null
  assert.equal(validateGame(structuredClone(g)),false)
  const before=structuredClone(g)
  assert.ok(chooseEvent(g,0))
  assert.deepEqual(g,before)
  const band=incident('band')
  const silent=structuredClone(band)
  silent.house={service:'both',tables:45,laptops:'always',calls:'outside',sound:'quiet'}
  assert.equal(validateGame(structuredClone(silent)),false)
  assert.ok(chooseEvent(silent,0))
  assert.equal(chooseEvent(band,0),null)
  for(const shop of [current,band]){
    const host=shop.guests[0]
    const faces=[host.portrait,...host.companions!]
    assert.equal(new Set(faces).size,host.party)
    assert(!faces.includes(customerPortrait(shop.approaching!)!))
    assert(!faces.includes(shop.orders[0].portrait))
  }
  const ids=band.guests[0].chairs!
  assert.equal(ids.length,2)
  const slot=Number(ids[0].split('-')[0])
  assert.ok(slot<4||slot%4===3)
  assert.ok(ids.every(id=>id.startsWith(slot+'-')))
})

test('router failures inconvenience an actual worker, who can leave for the library',()=>{
  const g=incident('wifi',g=>{
    g.guests.push({customer:'Amaya',portrait:4,activity:'laptop',party:1,until:g.time+61})
  })
  const invalid=structuredClone(g)
  invalid.guests[0].activity='read'
  assert.equal(validateGame(invalid),false)
  assert.equal(chooseEvent(g,1),null)
  assert.equal(g.guests[0].activity,'break')
  assert.equal(g.guests[0].until,g.time+4)
})
