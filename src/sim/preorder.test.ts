import {strict as assert} from 'node:assert'
import test from 'node:test'
import {
  chooseEvent, closeDay, createGame, dismissOrder, editProduct, finishOrder, freeQty, hire,
  nextDay, openDay, openingHelp, removeProduct, serveOrder, setHours, setHouse,
  startOrder, tick, validateGame, type Game, type Result,
} from './index'
import {cancelPreorder, neighborhoodOffer, preorderPlan, supplyPreorder} from './preorder'
import {openingPlan} from './opening'
import {character,prompts, respond} from './dialogue'

const ok=(result:Result)=>assert.equal(result,null)
function finish(g:Game) {
  while(g.phase!=='report'){
    if(g.event)ok(chooseEvent(g,g.event.options.findIndex(o=>!o.cost)))
    tick(g,1200)
  }
  assert.ok(validateGame(g))
}
function tuesday(seed=23){
  const g=createGame(seed)
  ok(hire(g,'jo'))
  ok(openDay(g))
  finish(g)
  assert.equal(neighborhoodOffer(g),undefined)
  ok(nextDay(g))
  ok(openDay(g))
  finish(g)
  return g
}
function reload(g:Game){
  const data=JSON.parse(JSON.stringify(g))
  assert.ok(validateGame(data))
  return data
}
test('a satisfied regular proposes a three-day run with no inventory, labor or sales posted up front',()=>{
  const g=tuesday()
  const before=structuredClone(g)
  const plan=neighborhoodOffer(g)!
  const guest=g.visits[plan.customer]
  assert.ok(guest.rating>=4)
  assert.ok(g.regulars[plan.customer]>=2)
  assert.equal(guest.favorite,plan.productId)
  assert.equal(guest.modifier,plan.modifier)
  assert.equal(plan.until,5)
  const no=openingPlan(g)
  const yes=openingPlan(g,undefined,undefined,true)
  assert.ok(yes.invitation)
  assert.deepEqual(yes.invitation,no.invitation)
  assert.deepEqual(no.lines,yes.lines)
  assert.equal(yes.total,no.total)
  assert.equal(yes.committed,no.committed)
  assert.deepEqual(g,before)
  ok(nextDay(before))
  assert.equal(before.preorder,undefined)
  ok(nextDay(g,undefined,undefined,true))
  assert.deepEqual(g.preorder,plan)
  assert.deepEqual(g.inventory,before.inventory)
  assert.deepEqual(g.equipment,before.equipment)
  assert.deepEqual(g.today,before.today)
  assert.equal(g.sequence,before.sequence)
  assert.equal(g.time,before.time)
  assert.equal(g.money,before.money)
  assert.equal(g.orders.length,0)
  assert.ok(validateGame(g))
})
test('the crew takes normal paid prep time for three consecutive openings and preserves the regular’s usual party size',()=>{
  const g=tuesday()
  const plan=neighborhoodOffer(g)!
  const last=g.visits[plan.customer]
  const visits=g.regulars[plan.customer]
  for(let day=3;day<=5;day++){
    ok(nextDay(g,undefined,undefined,day===3?true:undefined))
    assert.ok(validateGame(g))
    const quoted=preorderPlan(g)!
    const stock=g.inventory.cups.qty
    ok(openDay(g))
    const order=g.orders[0]
    assert.equal(order.preorder,true)
    assert.equal(g.nextArrival,g.time+3)
    assert.ok(g.approaching&&g.approaching!==plan.customer)
    assert.deepEqual(order,quoted.ticket)
    assert.equal(g.inventory.cups.qty,stock)
    assert.equal(freeQty(g,'cups'),stock-3)
    assert.equal(g.today.sales,0)
    tick(g,2)
    assert.equal(order.assigned,'jo')
    assert.equal(order.status,'making')
    assert.equal(g.inventory.cups.qty,stock-3)
    assert.equal(g.today.sales,0)
    reload(g)
    tick(g,7)
    assert.equal(g.regulars[plan.customer],visits+day-2)
    assert.equal(g.visits[plan.customer].party,last.party)
    assert.equal(g.visits[plan.customer].favorite,last.favorite)
    assert.ok(g.today.sales>=order.total)
    assert.ok(g.today.costOfGoods>=quoted.cost)
    assert.ok(validateGame(g))
    finish(g)
    assert.equal(!!g.preorder,day<5)
  }
})
test('a pickup conversation carries over to the next morning without replacing table preferences',()=>{
  // Find an actual talkative office regular. Differences in payout
  // timing can change who is in the shop during each of the first days.
  let g:Game|undefined
  for(let seed=1;seed<24;seed++){
    const shop=tuesday(seed)
    const pickup=neighborhoodOffer(shop)
    if(!pickup||character(pickup)==='reserved')continue
    const v=shop.visits[pickup.customer]
    if(v.persona==='Office run'&&!v.concern&&v.topic===undefined){g=shop;break}
  }
  assert(g)
  const guest=neighborhoodOffer(g)!.customer
  const usual=g.visits[guest]
  Object.assign(usual,{takeaway:false,wantsSeat:true})
  ok(nextDay(g,undefined,undefined,true))
  ok(openDay(g))
  const ticket=g.orders[0]
  assert.equal(ticket.persona,'Office run')
  const question=prompts(g,ticket).chat
  assert.match(question,/office|work/)
  ok(respond(g,ticket.id,'chat'))
  assert.equal(ticket.engaged,true)
  assert.ok(ticket.topic!==undefined)
  finish(g)
  assert.equal(g.visits[guest].topic,ticket.topic)
  assert.equal(g.visits[guest].takeaway,false)
  assert.equal(g.visits[guest].wantsSeat,true)
  ok(nextDay(g))
  ok(openDay(g))
  const second=g.orders[0]
  assert.match(prompts(g,second).chat,question.includes('office')?/moved in/:/new colleague/)
  ok(respond(g,second.id,'chat'))
  finish(g)
  assert.equal(g.visits[guest].topic,undefined)
  assert.equal(g.visits[guest].party,usual.party)
  reload(g)
})
test('a rushed, late handoff earns the sale but loses tomorrow’s reservation',()=>{
  const g=tuesday()
  ok(nextDay(g,undefined,undefined,true))
  ok(openDay(g))
  const ticket=g.orders[0]
  // A late acknowledgement still matters. Once paid, they will collect.
  for(const person of g.staff)person.hired=false
  ok(closeDay(g))
  tick(g,(ticket.arrivedAt+ticket.patience-1-g.time)/1.5)
  ok(startOrder(g,ticket.id))
  ok(finishOrder(g,ticket.id,0))
  ok(serveOrder(g,ticket.id))
  assert.equal(g.today.sales,ticket.total)
  assert.ok(g.visits[ticket.customer].rating<3)
  assert.equal(g.preorder,undefined)
  tick(g,.1)
  reload(g)
})
test('quote uses tomorrow’s prep time and protects walk-in stock before any crew clock in',()=>{
  const g=tuesday()
  g.delay=1.8
  const final=openingPlan(g,undefined,undefined,true)
  const today=preorderPlan(g,neighborhoodOffer(g))!
  assert.ok(final.invitation!.ticket.duration<today.ticket.duration)
  ok(nextDay(g,undefined,undefined,true))
  assert.deepEqual(preorderPlan(g),final.invitation)
  // Reserve the last three cups. Opening sales must leave these untouched.
  g.inventory.cups={qty:3,par:0,lots:[{qty:3,expires:0}]}
  g.staff[0].startHour++
  ok(openDay(g))
  const firstWalkIn=g.approaching
  tick(g,2.1)
  assert.notEqual(g.approaching,firstWalkIn)
  assert.equal(g.orders[0].status,'waiting')
  assert.equal(g.inventory.cups.qty,3)
  assert.equal(freeQty(g,'cups'),0)
  reload(g)
})
test('a missing pack pauses opening and a buy or a cancellation clears it without phantom sales',()=>{
  const g=tuesday()
  ok(nextDay(g,undefined,undefined,true))
  g.inventory.cups={qty:0,par:0,lots:[]}
  const plan=preorderPlan(g)!
  assert.equal(plan.charge,8.5)
  assert.equal(openingHelp(g)?.pickup,true)
  assert.ok(openDay(g))
  const before=structuredClone(g)
  assert.ok(supplyPreorder(g,'stale'))
  assert.deepEqual(g,before)
  ok(supplyPreorder(g,plan.confirmation))
  assert.equal(g.inventory.cups.qty,50)
  assert.equal(g.money,before.money-8.5)
  assert.ok(supplyPreorder(g,plan.confirmation))
  assert.equal(openingHelp(g),null)
  assert.ok(validateGame(g))
  ok(cancelPreorder(before))
  assert.equal(openingHelp(before),null)
  assert.equal(before.today.sales,0)
  assert.ok(validateGame(before))
})
test('a missed pickup ends the run and only a batch already in prep creates waste',()=>{
  for(const started of [true,false]){
    const g=tuesday()
    ok(nextDay(g,undefined,undefined,true))
    const plan=preorderPlan(g)!
    const stock=g.inventory.cups.qty
    ok(openDay(g))
    const id=g.orders[0].id
    if(started)ok(startOrder(g,id))
    ok(dismissOrder(g,id))
    assert.equal(g.today.waste,started?plan.cost:0)
    assert.equal(g.inventory.cups.qty,started?stock-3:stock)
    assert.equal(g.today.sales,0)
    assert.equal(g.preorder,undefined)
    assert.ok(validateGame(g))
  }
})
test('the promised price and modifiers survive policy, hours and menu changes',()=>{
  const g=tuesday()
  const plan=neighborhoodOffer(g)!
  ok(nextDay(g,undefined,undefined,true))
  assert.ok(removeProduct(g,plan.productId))
  ok(editProduct(g,plan.productId,{price:18.75,name:'New signature',enabled:false}))
  ok(setHouse(g,{service:'here'}))
  assert.match(openDay(g)!,/takeaway/)
  ok(setHouse(g,{service:'both'}))
  ok(setHours(g,11,15))
  assert.match(openDay(g)!,/10 AM/)
  ok(setHours(g,7,15))
  ok(openDay(g))
  const order=g.orders[0]
  assert.equal(order.items[0].price,plan.price)
  assert.equal(order.items[0].name,plan.name)
  assert.equal(order.modifier,plan.modifier)
  assert.equal(g.today.sales,0)
  ok(startOrder(g,order.id))
  ok(closeDay(g))
  tick(g,(order.duration+.001)/1.5)
  assert.equal(order.status,'ready')
  ok(serveOrder(g,order.id))
  tick(g,.1)
  assert.equal(g.today.sales,order.total)
  assert.equal(g.today.dining?.cups,3)
  assert.ok(validateGame(g))
})
test('preorder saves reject altered identity, product, modifier, quantity and dates',()=>{
  const g=tuesday()
  ok(nextDay(g,undefined,undefined,true))
  reload(g)
  const changed=g.preorder!.modifier==='Oat milk'?'Decaf':'Oat milk'
  for(const patch of [{price:999},{customer:'No guest'},{modifier:changed},{until:15},{productId:'mug'}]){
    assert.equal(validateGame({...g,preorder:{...g.preorder,...patch}}),false)
  }
  ok(openDay(g))
  reload(g)
  assert.equal(validateGame({...g,preorder:undefined}),false)
  assert.equal(validateGame({...g,orders:[{...g.orders[0],preorder:undefined}]}),false)
})

test('an oat milk regular gets three oat drinks and pays for all three substitutions',()=>{
  const g=tuesday()
  const guest=neighborhoodOffer(g)!.customer
  const favorite=g.products.find(p=>p.id==='latte-hot')!
  // Isolate a single eligible offer without backdating anyone’s visits.
  for(const [name,v] of Object.entries(g.visits))if(name!==guest)v.rating=3
  Object.assign(g.visits[guest],{
    favorite:favorite.id,base:favorite.base,temp:'hot',itemName:favorite.name,
    modifier:'Oat milk',oat:true,decaf:false,
  })
  assert.ok(validateGame(g))
  assert.equal(neighborhoodOffer(g)?.modifier,'Oat milk')
  ok(nextDay(g,undefined,undefined,true))
  g.inventory.milk={qty:0,lots:[],par:0}
  ok(openDay(g))
  const t=g.orders[0]
  assert.deepEqual(t.ingredients,{cups:3,beans:54,oat:630})
  assert.equal(t.total,3*(favorite.price+.75))
  assert.equal(t.customer,guest)
  reload(g)
})
test('declining or cancelling a trial does not create another pickup or touch the regular record',()=>{
  const g=tuesday()
  const last=structuredClone(g.visits)
  const no=structuredClone(g)
  ok(nextDay(no))
  ok(nextDay(g,undefined,undefined,false))
  assert.deepEqual(g,no)
  const trial=tuesday()
  ok(nextDay(trial,undefined,undefined,true))
  assert.ok(trial.preorder)
  ok(cancelPreorder(trial))
  assert.deepEqual(trial.visits,last)
  assert.equal(trial.preorder,undefined)
  ok(openDay(trial))
  assert.ok(!trial.orders.some(q=>q.preorder))
  reload(trial)
})
