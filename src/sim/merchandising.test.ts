import assert from 'node:assert/strict'
import test from 'node:test'
import {arrive} from './customers'
import {oak} from './design'
import {addProduct,createGame,editProduct,orderMerch,validateGame,type Game} from './index'
import {displayGoods,giftDisplay,setSpotlight} from './merchandising'

const item=(g:Game,id:string)=>g.products.find(p=>p.id===id)!

test('a full chalkboard still permits one spotlight, lost when taken off sale',()=>{
  const g=createGame(37)
  const mug=item(g,'mug')
  for(const id of ['cookie','croissant'])assert.equal(editProduct(g,id,{special:true}),null)
  assert.equal(setSpotlight(g,'mug',true),null)
  assert.equal(g.products.filter(p=>p.special).length,3)
  assert.equal(displayGoods(g).shelves[3]?.product,mug)
  assert.ok(setSpotlight(g,'croissant',true))
  assert.ok(setSpotlight(g,'shirt',true))
  assert.equal(mug.spotlight,true)
  assert.equal(addProduct(g,{...mug,name:'Lipstick mug'}),null)
  assert.equal(g.products.at(-1)!.spotlight,undefined)
  assert.equal(validateGame(JSON.parse(JSON.stringify(g))),true)
  assert.equal(editProduct(g,'hat',{enabled:true}),null)
  assert.equal(orderMerch(g,'hat',1),null)
  assert.equal(setSpotlight(g,'hat',true),null)
  assert.equal(mug.spotlight,undefined)
  assert.equal(displayGoods(g).shelves[1]?.product.id,'hat')
  assert.equal(editProduct(g,'hat',{enabled:false}),null)
  assert.equal(item(g,'hat').spotlight,undefined)
  assert.ok(validateGame(g))
})

test('single hanging sample follows reservations, restock and changes to the room',()=>{
  const g=createGame()
  const shirt=item(g,'shirt')
  assert.equal(editProduct(g,shirt.id,{enabled:true}),null)
  assert.equal(addProduct(g,{...shirt,name:'Night run'}),null)
  const second=g.products.at(-1)!
  assert.equal(orderMerch(g,second.id,9),null)
  assert.equal(orderMerch(g,shirt.id,1),null)
  assert.equal(displayGoods(g).shirt?.product,second)
  assert.equal(setSpotlight(g,shirt.id,true),null)
  assert.deepEqual(displayGoods(g).shirt,{product:shirt,count:1})
  const weights=giftDisplay(g,[shirt,second])
  assert.equal(weights.interest,weights.attention(shirt))
  assert(weights.attention(shirt)>1&&weights.attention(second)<1)
  assert.equal(giftDisplay(g,[item(g,'mug')]).interest,1,'an unaffordable spotlight must not boost demand')
  g.orders=[{status:'waiting',items:[{productId:shirt.id,qty:1}]}] as Game['orders']
  assert.equal(displayGoods(g).shirt?.product,second)
  assert.equal(orderMerch(g,shirt.id,5),null)
  assert.deepEqual(displayGoods(g).shirt,{product:shirt,count:1})
  g.orders=[]
  g.decor.design={...oak,retail:'none'}
  assert.equal(displayGoods(g).shirt,null)
  assert.ok(setSpotlight(g,second.id,true))
  assert.equal(giftDisplay(g,[shirt,second]).attention(shirt),weights.attention(second))
  g.decor.design.retail='shelves'
  assert.equal(displayGoods(g).shirt?.product,shirt)
  assert.equal(setSpotlight(g,shirt.id,false),null)
  assert.equal(displayGoods(g).shirt?.product,second)
})

test('altered saves reject conflicted, hidden, non-retail and malformed spotlights',()=>{
  for(const id of ['cookie','mug','cup','latte-hot']){
    const g=createGame()
    Object.assign(item(g,id),{spotlight:id==='mug'?'yes':true})
    assert.equal(validateGame(g),false)
  }
  const g=createGame()
  item(g,'shirt').enabled=true
  item(g,'mug').spotlight=item(g,'shirt').spotlight=true
  assert.equal(validateGame(g),false)
})

test('guests discover more gifts with a display and buy at the counter with no rack',()=>{
  function customers(style:'counter'|'rack'|'spotlight'){
    const g=createGame()
    if(style==='counter')g.decor.design={...oak,retail:'none'}
    if(style==='spotlight')assert.equal(setSpotlight(g,'mug',true),null)
    let main=0,extra=0,noticed=0
    for(let i=1;i<=2100;i++){
      g.seed=i*17371
      arrive(g)
      const order=g.orders.shift()
      if(!order)continue
      if(order.items[0].productId==='mug')main++
      if(order.items.slice(1).some(p=>p.productId==='mug'))extra++
      if(/featured design|on your display/.test(order.quote))noticed++
    }
    return {main,extra,noticed}
  }
  const counter=customers('counter'),normal=customers('rack'),feature=customers('spotlight')
  assert.equal(counter.noticed,0)
  assert.ok(feature.noticed>0&&normal.noticed>0)
  for(const key of ['main','extra'] as const){
    assert.ok(counter[key]>0&&counter[key]<normal[key]&&normal[key]<feature[key],
      JSON.stringify({counter,normal,feature}))
  }
})
