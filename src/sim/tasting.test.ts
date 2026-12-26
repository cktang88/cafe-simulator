import {strict as assert} from 'node:assert'
import test from 'node:test'
import {closeDay,createGame,hire,nextDay,openDay,removeProduct,startOrder,tick,validateGame,type Game} from './index'
import {margin} from './common'
import {setWalkIn} from './customers'
import {drinkStation} from './equipment'
import {wasteNote} from './opening'
import {preparation} from './preparation'
import {beginTasting,evaluateTasting,featureTasting,finishTasting,offerTasting,ownerMinutes,sampleRecipe,tastingStock,tunedUntil} from './tasting'

function brew(g:Game,id='latte-hot'){
  const cup=beginTasting(g,id)
  if(typeof cup==='string')throw new Error(cup)
  const steps=preparation(cup.product,sampleRecipe)
  return {cup,perfect:steps.map(s=>s.target),rushed:steps.map(s=>s.min)}
}
function reload(g:Game){
  const copy=JSON.parse(JSON.stringify(g))
  assert.ok(validateGame(copy))
  return copy
}

test('opening samples use the oldest milk, machine and ingredients exactly once',()=>{
  const g=createGame()
  const milk=g.inventory.milk
  milk.lots=[{qty:40,expires:2},{qty:milk.qty-40,expires:5}]
  const {money,seed}=g,cups=g.inventory.cups.qty,before=margin(g.today),qty=milk.qty
  const {cup,perfect}=brew(g)
  assert.deepEqual(milk.lots,[{qty:qty-210,expires:5}])
  assert.equal(g.inventory.cups.qty,cups)
  assert.equal(g.money,money)
  assert.equal(g.today.waste,cup.product.cost)
  assert.equal(margin(g.today),before-cup.product.cost)
  assert.equal(g.today.served,0)
  assert.equal(g.seed,seed)
  assert.equal(g.equipment.espresso.condition,99.5)
  assert.ok(validateGame(g))
  assert.ok(finishTasting(g,cup,[Number.NaN]))
  assert.ok(finishTasting(g,cup,perfect.map(n=>n*100)))
  assert.ok(finishTasting(reload(g),cup,perfect))
  assert.equal(finishTasting(g,cup,perfect),null)
  assert.ok(finishTasting(g,cup,perfect))
  assert.equal(g.today.tasting?.espresso,'latte-hot')
})

test('one recipe per bar, a poor sample cannot replace a previous success',()=>{
  const g=createGame()
  for(const p of g.products.filter(p=>p.temp)){
    p.enabled=true
    const {cup,perfect,rushed}=brew(g,p.id)
    const station=drinkStation(p)
    const tuned=g.today.tasting?.[station]
    assert.ok(evaluateTasting(p,perfect)?.ready)
    assert.equal(evaluateTasting(p,rushed)?.ready,false)
    assert.equal(finishTasting(g,cup,rushed),null)
    assert.equal(g.today.tasting?.[station],tuned)
    const second=brew(g,p.id)
    assert.equal(finishTasting(g,second.cup,perfect),null)
    assert.equal(g.today.tasting?.[station],p.id)
    assert.ok(validateGame(g),p.name)
  }
  const former=g.today.tasting!.prep!
  assert.equal(removeProduct(g,former),null)
  reload(g)
})

test('samples protect pickup stock and never consume partial ingredients on failure',()=>{
  const g=createGame()
  g.inventory.milk.qty=g.inventory.milk.lots[0].qty=650
  setWalkIn(g,g.time)
  const customer=g.approaching!
  delete g.approaching
  g.visits[customer]={favorite:'latte-hot',day:g.day,rating:5,persona:'Visitor'}
  g.regulars[customer]=2
  g.preorder={customer,productId:'latte-hot',price:5,name:'Latte',modifier:'',until:3}
  const held=structuredClone(g)
  assert.match(String(beginTasting(g,'latte-hot')),/pickup/)
  assert.deepEqual(g,held)
  delete g.preorder
  g.inventory.milk.qty=g.inventory.milk.lots[0].qty=1
  const low=structuredClone(g)
  assert.match(String(beginTasting(g,'latte-hot')),/Restock/)
  assert.ok(typeof beginTasting(g,'cookie')==='string')
  assert.deepEqual(g,low)
})

test('owner quick prep saves 10% through the first two hours on exact recipes only',()=>{
  let g=createGame()
  const {cup,perfect}=brew(g)
  assert.equal(finishTasting(g,cup,perfect),null)
  g=reload(g)
  assert.equal(openDay(g),null)
  assert.equal(typeof beginTasting(g,'latte-hot'),'string')
  const order=g.orders[0]
  assert.equal(order.duration,3.5)
  assert.equal(ownerMinutes(g,{...order,modifier:'Oat milk'}),3.5)
  assert.equal(ownerMinutes({...g,time:tunedUntil(g)},order),3.5)
  assert.equal(startOrder(g,order.id),null)
  assert.equal(order.duration,3.15)
  assert.equal(order.readyAt,order.startedAt+3.15)
  reload(g)
  assert.equal(closeDay(g),null)
  tick(g,120)
  assert.match(wasteNote(g.today),/Test pours/)
  assert.equal(nextDay(g),null)
  assert.equal(g.today.tasting,undefined)
  reload(g)
})

test('crew time and tips are independent of the owner’s dial-in',()=>{
  const g=createGame()
  const {cup,perfect}=brew(g)
  assert.equal(finishTasting(g,cup,perfect),null)
  assert.equal(hire(g,'jo'),null)
  assert.equal(openDay(g),null)
  const twin=reload(g)
  delete twin.today.tasting!.espresso
  for(const job of [g,twin])tick(job,7.2)
  assert.equal(g.orders[0].assigned,'jo')
  assert.deepEqual(g.orders,twin.orders)
  for(const job of [g,twin])tick(job,4)
  assert.equal(g.today.served,1)
  assert.deepEqual(g.today.staffTips,twin.today.staffTips)
})

test('the ledger rejects wrong equipment, invalid counts and double-counted stock',()=>{
  const g=createGame()
  const {cup,perfect}=brew(g)
  assert.equal(finishTasting(g,cup,perfect),null)
  reload(g)
  const l=g.today
  for(const fields of [{espresso:'cookie'},{espresso:'matcha-hot'},{cups:0},{prep:'chai-hot'},{cost:25.5},{cost:Number.NaN}])
    assert.ok(!validateGame({...g,today:{...l,tasting:{...l.tasting,...fields}}}))
  const prior=brew(g)
  brew(g,'espresso-hot')
  assert.ok(finishTasting(g,prior.cup,prior.perfect))
  assert.ok(!validateGame({...g,today:{...l,wasteAtClose:{bakery:0,pantry:.01}}}))
})


test('the owner can star a successful sample for one day without changing the menu price',()=>{
  const g=createGame()
  const {cup,perfect}=brew(g)
  const p=cup.product
  assert.ok(featureTasting(g,p.id,p.price))
  assert.equal(finishTasting(g,cup,perfect),null)
  const copy=structuredClone(g)
  assert.ok(featureTasting(g,p.id,p.price+1))
  assert.deepEqual(g,copy)
  assert.equal(featureTasting(g,p.id,p.price),null)
  assert.ok(p.special)
  assert.equal(p.daySpecial,'listed')
  assert.equal(featureTasting(g,p.id,p.price,true),null)
  assert.deepEqual(g,copy)
  assert.equal(featureTasting(g,p.id,p.price),null)
  reload(g)
  assert.equal(openDay(g),null)
  assert.ok(featureTasting(g,p.id,p.price,true))
  assert.equal(closeDay(g),null)
  tick(g,120)
  assert.ok(!p.special&&p.enabled)
  assert.equal(p.daySpecial,undefined)
  assert.equal(p.price,4.75)
  reload(g)
})

test('the tasting slip respects existing placements, bad margins and unavailable packaging',()=>{
  const g=createGame()
  const {cup,perfect}=brew(g)
  assert.equal(finishTasting(g,cup,perfect),null)
  const p=cup.product
  const [one,two]=g.products.filter(item=>item.enabled&&!item.special&&item!==p)
  one.special=two.special=true
  assert.match(offerTasting(g,p)!,/full/)
  one.special=two.special=false
  p.price=.5
  assert.match(offerTasting(g,p)!,/margin/)
  p.price=90
  assert.match(offerTasting(g,p)!,/price/)
  p.price=4.75
  g.inventory.cups={qty:0,lots:[],par:0}
  g.decor.layout.fill(null)
  assert.equal(tastingStock(g,p,true),0)
  assert.match(offerTasting(g,p)!,/servings/)
  assert.ok(tastingStock(g,p)>0)
  g.decor.layout[0]='stool'
  assert.ok(tastingStock(g,p,true)>0)
  p.special=true
  assert.match(offerTasting(g,p)!,/Already/)
  assert.ok(featureTasting(g,p.id,p.price,true))
  assert.ok(p.special)
  reload(g)
})
