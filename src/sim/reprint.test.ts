import {test} from 'node:test'
import assert from 'node:assert/strict'
import {
  addProduct,available,closeDay,createGame,dismissOrder,editProduct,finishOrder,
  MAX_PRODUCTS,nextDay,openDay,orderMerch,serveOrder,setRefill,startOrder,validateGame,
  type Game,
} from './index'
import {inbound,retailRoom} from './deliveries'
import {bookPickup} from './customers'
import {repeatCandidates,removeProduct} from './products'
import {reprintQuote,reprint} from './reprint'
import {displayGoods,setSpotlight} from './merchandising'
import {setBranding} from './merchRuns'
import {productBrand,previousPrint} from './merchPrint'

const mug=(g:Game)=>g.products.find(p=>p.id==='mug')!
const berry={name:'Berry Brew',logo:'drawing',color:'#7f122e',strokes:[[3,5,90,99],[31,23]]}
function start(){
  const g=createGame(702)
  assert.equal(setSpotlight(g,'mug',true),null)
  assert.equal(setRefill(g,'mug',8),null)
  setBranding(g,structuredClone(berry))
  return g
}
function run(g:Game,qty=2,move=false){
  const q=reprintQuote(g,mug(g),qty,move)
  assert.equal(q.blocked,null)
  assert.equal(reprint(g,'mug',qty,move,q.confirmation),null)
  assert(validateGame(JSON.parse(JSON.stringify(g))))
  return g.products.find(p=>p.name===q.target.name)!
}

test('a new paid print joins the original on the shelf and takes the refill only on request',()=>{
  const g=start()
  const original=mug(g)
  const cash=g.money,space=retailRoom(g),count=g.products.length
  const p=run(g,2,true)
  assert.deepEqual(productBrand(p,g.brand),berry)
  assert(!previousPrint(p,g.brand))
  assert(previousPrint(original,g.brand))
  assert.equal(p.name,original.name+' · No. 2')
  assert.equal(p.stock,2)
  assert.equal(original.stock,4)
  assert.equal(original.refill,0)
  assert.equal(p.refill,8)
  assert.equal(original.spotlight,true)
  assert.equal(p.spotlight,undefined)
  const wall=displayGoods(g).shelves
  assert(wall.some(slot=>slot?.product===p))
  assert(wall.some(slot=>slot?.product===original))
  assert.equal(retailRoom(g),space-2)
  assert.equal(g.money,cash-p.cost*2)
  assert.equal(g.today.supplies,p.cost*2)
  assert.equal(g.today.waste,0)
  const refill=reprintQuote(g,original,4)
  const more=run(g,4)
  assert.equal(more,p)
  assert(reprint(g,original.id,4,false,refill.confirmation),'a stale refill cannot be charged twice')
  assert.equal(p.stock,6)
  assert.equal(g.products.length,count+1)
  assert.equal(g.money,cash-p.cost*6)
  assert.equal(orderMerch(g,'mug',1),null)
  assert.equal(original.stock,5)
  assert(previousPrint(original,g.brand))
})

test('the previous print can be checked out during a paid overnight run, including a reload',()=>{
  const g=start()
  assert.equal(openDay(g),null)
  assert.equal(dismissOrder(g,g.orders[0].id),null)
  assert(bookPickup(g,'merch'))
  assert.equal(available(g,mug(g)),1)
  const newer=run(g,3)
  assert.equal(newer.stock,0)
  assert.equal(inbound(g,newer.id,'merch'),3)
  assert.equal(mug(g).refill,8)
  assert.equal(newer.refill,0)
  const id=g.orders[0].id
  assert.equal(startOrder(g,id),null)
  assert.equal(finishOrder(g,id,1),null)
  assert.equal(serveOrder(g,id),null)
  assert.equal(g.today.byProduct.mug,3)
  assert.equal(g.today.byProduct[newer.id],undefined)
  assert.equal(available(g,mug(g)),1)
  assert(previousPrint(mug(g),g.brand))
  assert.equal(closeDay(g),null)
  const next=JSON.parse(JSON.stringify(g))
  assert(validateGame(next))
  assert.equal(nextDay(next),null)
  assert.equal(next.products.find(p=>p.id===newer.id)!.stock,3)
  assert.equal(mug(next).stock,8)
  assert.equal(next.today.supplies,7*mug(g).cost)
  assert(validateGame(next))
})

test('a matching new plate reuses its own name, menu switch and price without replacing another refill',()=>{
  const g=start()
  const p=run(g)
  assert.equal(setRefill(g,p.id,4),null)
  assert.equal(editProduct(g,p.id,{price:20,name:'Series two',enabled:false}),null)
  const q=reprintQuote(g,mug(g),1,true)
  assert.equal(q.target,p)
  assert.equal(q.transfer,false)
  assert(q.blocked)
  assert.equal(run(g,1),p)
  assert(!p.enabled)
  assert.equal(p.price,20)
  assert.equal(p.refill,4)
  assert.equal(mug(g).refill,8)
  assert.equal(p.name,'Series two')
})

test('limited stock space, duplicate names, stale quotes and credit limits never alter another order',()=>{
  const g=start()
  const p=mug(g)
  const reject=(qty:number,quote:string)=>{
    const before=structuredClone(g)
    assert(reprint(g,p.id,qty,false,quote))
    assert.deepEqual(g,before)
  }
  const quote=reprintQuote(g,p,2).confirmation
  reject(3,quote)
  g.brand.strokes![0][0]=56
  reject(2,quote)
  g.money=6.99
  reject(1,reprintQuote(g,p,1).confirmation)
  g.money=10_000
  assert.equal(editProduct(g,p.id,{name:'Honey pot'}),null)
  assert.equal(addProduct(g,{...p,name:'Honey pot · No. 2',color:'#222222'}),null)
  const current=reprintQuote(g,p,1)
  assert.equal(current.target.name,'Honey pot · No. 3')
  assert.equal(orderMerch(g,'shirt',100),null)
  assert.equal(orderMerch(g,'hat',16),null)
  assert.equal(retailRoom(g),0)
  reject(1,current.confirmation)
  assert(validateGame(g))
})

test('a full design book refuses a new plate but a matching line still accepts a paid run',()=>{
  for(const exists of [false,true]){
    const g=start()
    if(exists)run(g,1)
    while(g.products.length<MAX_PRODUCTS){
      assert.equal(addProduct(g,{...mug(g),color:'#333338',name:'Piece '+g.products.length}),null)
    }
    const before=structuredClone(g)
    const q=reprintQuote(g,mug(g),3)
    assert.equal(!!q.blocked,!exists)
    if(exists){assert.equal(run(g,3).stock,4);continue}
    assert(reprint(g,'mug',3,false,q.confirmation))
    assert.deepEqual(g,before)
  }
})

test('a standing order survives selling the final piece and can move without recreating old stock',()=>{
  const g=start()
  mug(g).stock=3
  assert.equal(openDay(g),null)
  assert.equal(dismissOrder(g,g.orders[0].id),null)
  assert(bookPickup(g,'merch'))
  const id=g.orders[0].id
  assert.equal(startOrder(g,id),null)
  assert.equal(finishOrder(g,id,1),null)
  assert.equal(serveOrder(g,id),null)
  assert.equal(mug(g).stock,0)
  assert(previousPrint(mug(g),g.brand))
  const rollover=structuredClone(g)
  closeDay(rollover)
  nextDay(rollover)
  assert.equal(mug(rollover).stock,8)
  assert(previousPrint(mug(rollover),rollover.brand))
  const p=run(g,2,true)
  assert(previousPrint(mug(g),g.brand))
  assert.equal(reprintQuote(g,mug(g),1).target.id,p.id)
  closeDay(g)
  assert(!repeatCandidates(g).some(row=>row.id==='mug'))
  nextDay(g)
  assert.equal(p.stock,8)
  assert(!previousPrint(p,g.brand))
  assert.equal(mug(g).stock,0)
  assert(previousPrint(mug(g),g.brand))
  assert.equal(removeProduct(g,'mug'),null)
  assert(g.products.includes(p))
  assert(validateGame(g))
})

test('a sold-out edition remains distinct until its companion plate is retired',()=>{
  const g=start()
  mug(g).stock=3
  const p=run(g,3,true)
  assert.equal(openDay(g),null)
  assert.equal(dismissOrder(g,g.orders[0].id),null)
  const sell=()=>{
    assert(bookPickup(g,'merch'))
    const id=g.orders.at(-1)!.id
    assert.equal(startOrder(g,id),null)
    assert.equal(finishOrder(g,id,1),null)
    assert.equal(serveOrder(g,id),null)
  }
  sell()
  assert.equal(mug(g).stock,0)
  assert(previousPrint(mug(g),g.brand))
  assert.equal(reprintQuote(g,mug(g),2).target,p)
  sell()
  assert.equal(p.stock,0)
  assert.equal(setRefill(g,p.id,0),null)
  assert.equal(removeProduct(g,p.id),null)
  assert(!mug(g).printed)
  assert.equal(orderMerch(g,'mug',1),null)
  assert.deepEqual(mug(g).printed,g.brand)
  assert(validateGame(g))
})
