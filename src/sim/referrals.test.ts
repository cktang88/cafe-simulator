import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {
  arrangeCover,bake,cancelReferral,chooseEvent,createGame,dismissOrder,editProduct,finishOrder,
  hire,nextDay,openDay,orderMerch,refer,referralOffer,reliefRequest,serveOrder,setHouse,startOrder,
  tick,validateGame,type Game,
} from './index'
import {openingAction} from '../backroomAdvice'
import {ledger} from './common'
import {plannedReferral} from './referrals'
import {freeQty} from './inventory'

function reload(g:Game):Game{
  const h=JSON.parse(JSON.stringify(g))
  assert.ok(validateGame(h))
  return h
}
function end(g:Game){
  g.nextIncident=1441 // Isolate scheduled shifts from illness and other disruptions.
  for(let i=0;i<100&&g.phase!=='report';i++){
    if(g.event)assert.equal(chooseEvent(g,g.event.options.findIndex(o=>!o.cost)),null)
    tick(g,1200)
  }
  assert.equal(g.phase,'report')
  reload(g)
}
function runner(){
  const g=createGame(13)
  assert.equal(hire(g,'jo'),null)
  for(;g.day<6;){
    if(g.day===5)assert.equal(arrangeCover(g,'owner',reliefRequest(g)!.confirm),null)
    assert.equal(openDay(g),null)
    end(g)
    assert.equal(nextDay(g),null)
  }
  return g
}
function accept(g:Game){
  const q=referralOffer(g)!
  assert.ok(q)
  const choice=q.choices[0]
  assert.equal(refer(g,choice.p.id,q.quote),null)
  return choice
}
test('Jo introduces the running club after covering a short shift. Only a handoff earns the actual sale.',()=>{
  const g=runner(),before=structuredClone(g)
  const offer=referralOffer(g)!
  assert.equal(offer.person.id,'jo')
  assert.ok(offer.afterCover)
  assert.ok(offer.choices.every(({p})=>p.category==='coffee'&&p.temp==='iced'))
  assert.deepEqual(g,before)
  const {p,sale,cost}=accept(g)
  assert.equal(g.money,before.money)
  assert.equal(freeQty(g,'cups'),freeQty(before,'cups'))
  reload(g)
  assert.equal(openDay(g),null)
  const o=g.orders[0]
  assert.match(o.quote,/Jo sent us/)
  assert.equal(o.total,sale)
  assert.equal(o.items[0].qty,3)
  assert.equal(o.items[0].productId,p.id)
  assert.equal(freeQty(g,'cups'),freeQty(before,'cups')-3)
  assert.equal(g.today.referral?.paid,undefined)
  reload(g)
  assert.equal(startOrder(g,o.id),null)
  assert.equal(freeQty(g,'cups'),freeQty(before,'cups')-3)
  assert.equal(finishOrder(g,o.id,.97),null)
  assert.equal(serveOrder(g,o.id),null)
  assert.equal(g.today.referral?.paid,sale)
  assert.equal(g.today.sales,sale)
  assert.equal(g.today.costOfGoods,cost)
  reload(g)
  end(g)
  assert.equal(nextDay(g),null)
  assert.equal(referralOffer(g),undefined)
  reload(g)
})
test('Meeting a group is optional. A changed menu cannot commit stale product quotes.',()=>{
  const g=runner()
  const offer=referralOffer(g)!
  assert.equal(refer(g,'decline',offer.quote),null)
  assert.equal(referralOffer(g),undefined)
  reload(g)
  assert.equal(cancelReferral(g),null)
  const item=offer.choices[0].p
  assert.equal(editProduct(g,item.id,{price:item.price+.25}),null)
  assert.ok(refer(g,item.id,offer.quote))
  assert.equal(reload(g).today.referral,undefined)
  accept(g)
  assert.equal(setHouse(g,{service:'here'}),null)
  assert.equal(plannedReferral(g),undefined)
  assert.equal(openDay(g),null)
  assert.equal(g.today.referral?.declined,true)
  assert.equal(g.today.referral?.ticket,undefined)
  assert.ok(!g.orders.some(o=>o.patience===48))
  end(g)
})
test('A group that leaves before paying records no income. Tampered ticket links cannot load.',()=>{
  const g=runner()
  accept(g)
  assert.equal(openDay(g),null)
  const q=g.today.referral!
  for(const change of [{ticket:'order-2'},{ticket:'bad'},{id:'nobody'},{product:'unknown'},
    {paid:5,rating:4},{declined:true},{rating:4}]){
    const invalid=structuredClone(g)
    Object.assign(invalid.today.referral!,change)
    assert.equal(validateGame(invalid),false)
  }
  assert.equal(dismissOrder(g,q.ticket!),null)
  assert.equal(g.today.sales,0)
  assert.equal(q.paid,0)
  assert.equal(g.today.lost,1)
  end(g)
})
test('Mei’s club and Sam’s pottery studio ask for goods in stock. Theo and Ria recommend different drinks.',()=>{
  for(const id of ['mei','sam','theo','ria']){
    const g=runner()
    assert.equal(hire(g,id),null)
    const last=g.history.at(-1)!
    last.relief!.id=id
    last.hours={[id]:6}
    if(id==='mei'){
      assert.equal(referralOffer(g),undefined)
      assert.equal(bake(g,'cookie'),null)
    }
    if(id==='sam')assert.equal(orderMerch(g,'mug',3),null)
    const {p}=accept(g)
    if(id==='mei')assert.equal(p.category,'bakery')
    if(id==='sam')assert.equal(p.base,'mug')
    if(id==='theo')assert.equal(p.temp,'iced')
    if(id==='ria')assert.equal(p.temp,'hot')
    const initial=p.stock
    assert.equal(openDay(g),null)
    const o=g.orders[0]
    assert.equal(startOrder(g,o.id),null)
    if(!p.temp)assert.equal(p.stock,initial-3)
    reload(g)
    end(g)
  }
})
test('A long-serving teammate can introduce a group without a prior favor. Blocked openings take priority.',()=>{
  const g=createGame(17)
  assert.equal(hire(g,'jo'),null)
  g.staff[0].served=350
  for(const day of [24,45,66,87,108]){
    g.day=day
    g.today=ledger(day)
    g.history=Array.from({length:day-1},(_,i)=>({...ledger(i+1),hours:{jo:6}}))
    if(referralOffer(g))break
  }
  assert.equal(referralOffer(g)?.afterCover,false)
  assert.equal(openingAction(g)?.target,'staff')
  g.money=0
  assert.equal(openingAction(g)?.note,'Low cash')
  g.staff[0].served=0
  assert.equal(referralOffer(g),undefined)
})
