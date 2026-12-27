import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {arrive,bookPickup} from './customers'
import {planStaff,processOrders,teamPickupAt} from './service'
import {
  chooseEvent,createGame,dismissOrder,editProduct,finishOrder,freeQty,hire,MINUTES_PER_SECOND,nextDay,openDay,orderBlocker,ownerUntil,
  passToTeam,schedule,serveOrder,setOwnerFocus,startOrder,tick,validateGame,type OwnerFocus,
} from './index'

test('the owner can choose a role alongside hired staff and change it mid-shift',()=>{
  const g=createGame()
  assert.equal(g.ownerFocus,undefined)
  assert(validateGame(JSON.parse(JSON.stringify(g))))
  assert(setOwnerFocus(g,'requests'))
  assert.equal(hire(g,'jo'),null)
  assert.equal(setOwnerFocus(g,'requests'),null)
  assert.equal(openDay(g),null)
  assert.equal(setOwnerFocus(g,'specials'),null)
  assert.equal(g.ownerFocus,'specials')
  assert(setOwnerFocus(g,'coffee' as OwnerFocus))
  assert.equal(g.ownerFocus,'specials')
  assert(validateGame(JSON.parse(JSON.stringify(g))))
  assert(!validateGame({...g,ownerFocus:'coffee'}))
  assert(!validateGame({...g,ownerFocus:null}))
  assert(!validateGame({...g,orders:[{...g.orders[0],passed:1}]}))
  assert.equal(setOwnerFocus(g,'shared'),null)
  assert(validateGame(g))
})

function fixture(){
  const g=createGame(4)
  assert.equal(hire(g,'jo'),null)
  assert.equal(openDay(g),null)
  assert.equal(dismissOrder(g,g.orders[0].id),null)
  assert(bookPickup(g,'matcha'))
  assert.equal(setOwnerFocus(g,'specials'),null)
  const o=g.orders[0]
  assert(validateGame(g))
  return {g,o}
}

test('one preferred ticket leaves the crew available for routine work and a second special',()=>{
  const {g,o}=fixture()
  assert(bookPickup(g,'bakery'))
  assert(bookPickup(g,'matcha'))
  const second=g.orders[2]
  const before=structuredClone(g)
  assert.equal(ownerUntil(g,o),430.5)
  assert.equal(ownerUntil(g,second),null)
  assert.equal(planStaff(g,true)[0].order,g.orders[1])
  assert.deepEqual(g,before)
  tick(g,1.7)
  assert.equal(o.status,'waiting')
  assert.equal(g.orders[1].assigned,'jo')
  assert.equal(orderBlocker(g,o),null)
  assert.equal(startOrder(g,o.id),null)
  assert.equal(ownerUntil(g,second),null)
  assert(passToTeam(g,o.id))
  assert(o.checkoutAt)
  tick(g,(o.checkoutAt-g.time)/MINUTES_PER_SECOND)
  assert.equal(finishOrder(g,o.id,.97),null)
  assert.equal(serveOrder(g,o.id),null)
  // While three matchas were being made, Jo finished the pastries and
  // picked up the other unclaimed order. It cannot be double-assigned.
  assert.equal(second.assigned,'jo')
  assert.equal(ownerUntil(g,second),null)
  assert(second.startedAt>=o.startedAt&&second.startedAt<g.time)
  assert(validateGame(g))
})

test('backup can take a ticket while paused without a double charge or a second cup',()=>{
  const {g,o}=fixture()
  const start=g.money,qty=g.inventory.matcha.qty,free=freeQty(g,'matcha')
  assert.equal(passToTeam(g,o.id),null)
  assert.equal(o.startedAt,420)
  assert.equal(o.assigned,'jo')
  assert.equal(o.status,'making')
  assert.equal(o.passed,undefined)
  assert(passToTeam(g,o.id))
  assert(startOrder(g,o.id))
  assert.equal(g.money,start)
  assert.equal(g.inventory.matcha.qty,qty-o.ingredients.matcha)
  assert.equal(freeQty(g,'matcha'),free)
  tick(g,10)
  assert.equal(g.inventory.matcha.qty,free)
  assert.equal(g.today.served,1)
  assert.equal(g.today.sales,o.total)
  assert.equal(g.staff[0].served,1)
  assert(serveOrder(g,o.id))
  assert(validateGame(g))
})

test('a busy teammate picks up the passed ticket when free, including after a reload',()=>{
  const {g,o}=fixture()
  assert(bookPickup(g,'bakery'))
  tick(g,1.6)
  const prior=g.orders[1]
  assert.equal(prior.assigned,'jo')
  const qty=g.inventory.cups.qty
  assert.equal(passToTeam(g,o.id),null)
  assert(o.passed)
  assert.equal(g.inventory.cups.qty,qty)
  assert.equal(ownerUntil(g,o),null)
  assert.equal(o.status,'waiting')
  assert.equal(orderBlocker(g,o),null)
  const restored=JSON.parse(JSON.stringify(g))
  assert(validateGame(restored))
  tick(restored,(prior.readyAt-g.time)/MINUTES_PER_SECOND+.01)
  assert.equal(restored.orders.length,1)
  assert.equal(restored.orders[0].assigned,'jo')
  assert.equal(restored.orders[0].startedAt,prior.readyAt)
  assert.equal(restored.inventory.cups.qty,qty-3)
  assert(!('passed' in restored.orders[0]))
  assert(validateGame(restored))
})

test('the backup window is independent of frame length and leaves time to finish',()=>{
  const {g,o}=fixture()
  const due=ownerUntil(g,o)!
  const copy=structuredClone(g)
  for(let i=0;i<175;i++)tick(copy,.08)
  tick(g,14)
  assert.equal(o.startedAt,due)
  assert.equal(g.staff[0].served,1)
  for(const key of ['orders','today','visits','inventory','equipment'] as const)assert.deepEqual(copy[key],g[key])
  assert(validateGame(copy))
  assert(validateGame(g))
})

test('urgent orders, lack of stock and time off duty cannot promise an owner slot',()=>{
  const {g,o}=fixture()
  o.patience=7
  assert.equal(ownerUntil(g,o),null)
  assert.equal(teamPickupAt(g,o),422.25)
  o.patience=30
  g.inventory.matcha.qty=0
  assert.equal(ownerUntil(g,o),null)
  assert(passToTeam(g,o.id))
  tick(g,3)
  assert.equal(o.assigned,null)
  const solo=createGame(4)
  hire(solo,'jo')
  schedule(solo,'jo',9,10,'barista')
  setOwnerFocus(solo,'requests')
  openDay(solo)
  for(let i=0;i<4;i++)arrive(solo)
  const request=solo.orders.find(q=>q.modifier)!
  assert(request)
  assert.equal(ownerUntil(solo,request),null)
  assert(passToTeam(solo,request.id))
  assert(validateGame(solo))
})

test('request mode holds only a guest modification and releases it for the end of a shift',()=>{
  const g=createGame(4)
  hire(g,'jo')
  schedule(g,'jo',7,8,'barista')
  openDay(g)
  for(let i=0;i<4;i++)arrive(g)
  const request=g.orders.find(q=>q.modifier)!
  assert(request)
  setOwnerFocus(g,'requests')
  assert(ownerUntil(g,request))
  assert(g.orders.every(q=>q===request||!ownerUntil(g,q)))
  setOwnerFocus(g,'shared')
  assert.equal(ownerUntil(g,request),null)
  setOwnerFocus(g,'specials')
  assert.equal(editProduct(g,request.items[0].productId,{special:true}),null)
  g.orders=[request]
  request.arrivedAt=g.time=474
  assert.equal(ownerUntil(g,request),478.5)
  g.time=478.5
  processOrders(g)
  assert.equal(request.assigned,'jo')
})

test('both owner roles work across a staffed day, a restock and a hands-off day',()=>{
  for(const focus of ['specials','requests'] as const){
    const g=createGame(121)
    assert.equal(hire(g,'jo'),null)
    assert.equal(setOwnerFocus(g,focus),null)
    assert.equal(openDay(g),null)
    let made=0
    while(g.phase!=='report'){
      if(g.event)assert.equal(chooseEvent(g,g.event.options.findIndex(o=>!o.cost)),null)
      const preferred=g.orders.filter(o=>ownerUntil(g,o))
      assert(preferred.length<=1)
      const ready=g.orders.find(o=>o.assigned==='player'&&o.status==='ready')
      if(ready){
        assert.equal(serveOrder(g,ready.id),null)
        made++
      }else if(preferred.length){
        const [order]=preferred
        assert.equal(startOrder(g,order.id),null)
        if(order.checkoutAt)tick(g,(order.checkoutAt-g.time)/MINUTES_PER_SECOND)
        if(!g.event)assert.equal(finishOrder(g,order.id,.91),null)
      }
      tick(g,1.25)
    }
    assert(made>0&&made<g.today.served)
    assert.equal(g.today.served,made+g.staff[0].served)
    assert.equal(nextDay(g),null)
    assert.equal(g.ownerFocus,focus)
    const prior=g.staff[0].served
    assert.equal(openDay(g),null)
    const copy=structuredClone(g)
    for(const game of [g,copy]){
      while(game.phase!=='report'){
        if(game.event)assert.equal(chooseEvent(game,game.event.options.findIndex(o=>!o.cost)),null)
        tick(game,game===g?1.5:1200)
      }
      assert(validateGame(game))
      assert.equal(game.today.served,game.staff[0].served-prior)
    }
    assert.deepEqual(g.today,copy.today)
  }
})
