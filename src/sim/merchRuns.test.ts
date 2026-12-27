import assert from 'node:assert/strict'
import {test} from 'node:test'
import {
  addProduct,available,closeDay,createGame,dismissOrder,editProduct,finishOrder,
  nextDay,openDay,orderMerch,serveOrder,setRefill,startOrder,validateGame,
  type Brand,type Game,
} from './index'
import {bookPickup} from './customers'
import {inbound} from './deliveries'
import {setHouse} from './house'
import {cents} from './common'
import {previousPrint,printProof,productBrand} from './merchPrint'
import {setBranding} from './merchRuns'

const ink:Brand={name:'Rook & Pine',logo:'drawing',color:'#254637',layout:'arch',strokes:[[0,1,20,99,67,35],[71,99]]}
const gold:Brand={name:'Days Before',logo:'wheat',color:'#b47638',layout:'wordmark'}
const clay:Brand={name:'Tamarind',logo:'monogram',color:'#6b2d23'}
const item=(g:Game,id='mug')=>g.products.find(p=>p.id===id)!
function reload(g:Game){
  const copy=JSON.parse(JSON.stringify(g))
  assert(validateGame(copy))
  return copy
}
function shop(){
  const g=createGame(702)
  assert.equal(setBranding(g,structuredClone(ink),true),0)
  assert.equal(g.brand.name,ink.name)
  return g
}

test('identity setup follows the owner for starter samples, and a later name change preserves existing work',()=>{
  let g=shop()
  const cash=g.money
  assert.deepEqual(productBrand(item(g),g.brand),ink)
  assert.equal(setBranding(g,structuredClone(gold),true),0)
  assert.deepEqual(productBrand(item(g),g.brand),gold)
  assert.equal(orderMerch(g,'shirt',3),null)
  assert.equal(setBranding(g,structuredClone(ink)),2)
  g=reload(g)
  assert.deepEqual(productBrand(item(g),g.brand),gold)
  assert.deepEqual(productBrand(item(g,'shirt'),g.brand),gold)
  assert.deepEqual(productBrand(item(g,'bottle'),g.brand),ink)
  assert.equal(g.money,cash-3*item(g,'shirt').cost)
  assert.equal(setBranding(g,structuredClone(clay)),2)
  assert.deepEqual(productBrand(item(g),g.brand),gold)
  assert.equal(setBranding(g,structuredClone(gold)),0)
  assert(!previousPrint(item(g),g.brand))
  assert.equal(item(g).stock,4)
})

test('paid overnight runs keep a private copy of a pen drawing through two rebrands and the morning refill',()=>{
  let g=shop()
  assert.equal(editProduct(g,'bottle',{enabled:true}),null)
  assert.equal(setRefill(g,'bottle',5),null)
  assert.equal(openDay(g),null)
  assert.equal(dismissOrder(g,g.orders[0].id),null)
  assert.equal(orderMerch(g,'bottle',2),null)
  g.brand.strokes![0][0]=17
  assert.deepEqual(item(g,'bottle').printed,ink)
  setBranding(g,gold)
  assert.equal(orderMerch(g,'bottle',1),null)
  assert.equal(inbound(g,'bottle','merch'),3)
  g=reload(g)
  setBranding(g,clay)
  assert.equal(closeDay(g),null)
  g=reload(g)
  assert.equal(nextDay(g),null)
  const bottle=item(g,'bottle')
  assert.deepEqual(productBrand(bottle,g.brand),ink)
  assert.equal(bottle.stock,5)
  assert.equal(inbound(g,'bottle','merch'),0)
  assert.equal(g.today.supplies,2*bottle.cost)
  assert.deepEqual(g.brand,clay)
  assert(validateGame(g))
})

test('the last gift remains on its original print while reserved, packing and ready',()=>{
  let g=shop()
  item(g).stock=3
  assert.equal(openDay(g),null)
  assert.equal(dismissOrder(g,g.orders[0].id),null)
  assert(bookPickup(g,'merch'))
  const id=g.orders[0].id
  assert.equal(available(g,item(g)),0)
  setBranding(g,gold)
  assert.deepEqual(item(g).printed,ink)
  assert.equal(startOrder(g,id),null)
  assert.equal(item(g).stock,0)
  setBranding(g,clay)
  assert.equal(finishOrder(g,id,1),null)
  g=reload(g)
  assert.deepEqual(item(g).printed,ink)
  assert.equal(serveOrder(g,id),null)
  assert.equal(g.today.byProduct.mug,3)
  assert.equal(g.today.costOfGoods,3*item(g).cost)
  assert.match(g.log.find(l=>l.kind==='sale')!.text,/3 × Ceramic mug · Rook & Pine \(earlier print\)/)
  assert(!item(g).printed)
  assert.equal(orderMerch(g,'mug',1),null)
  assert.deepEqual(item(g).printed,clay)
  assert(validateGame(g))
})

test('inactive pen drafts, names absent from marks and custom inks do not suggest unnecessary runs',()=>{
  const g=shop()
  assert.equal(editProduct(g,'hat',{edition:{style:'symbol',ink:'#8b4330'}}),null)
  assert.equal(orderMerch(g,'hat',1),null)
  const mark=item(g,'hat')
  const changed={...ink,name:'Meadow',color:'#fffdf0',layout:'seal' as const}
  assert(!previousPrint(mark,changed))
  assert(previousPrint(mark,{...changed,strokes:[[65,64]]}))
  assert.deepEqual(printProof({...gold,initials:'RP',strokes:ink.strokes}),gold)
  assert(!previousPrint({...mark,printed:clay},{...clay,name:'Tahini'}))
  assert(previousPrint({...mark,printed:clay},{...clay,name:'Peach'}))
  setBranding(g,changed)
  assert.equal(addProduct(g,{...mark,name:'New hat'}),null)
  assert.equal(g.products.at(-1)?.printed,undefined)
  assert(validateGame(g))
})

test('malformed print proofs fail validation, while a legacy order still uses its last known mark',()=>{
  const g=shop()
  assert.equal(orderMerch(g,'mug',2),null)
  for(const bad of [null,[],{},'old', {...ink,logo:'New'}, {...ink,name:''},
    {...ink,name:'X'.repeat(23)}, {...ink,color:'black'}, {...ink,paths:[]}, {...ink,strokes:[[101,2]]}]){
    const copy=structuredClone(g)
    item(copy).printed=bad as Brand
    assert(!validateGame(copy))
  }
  const wrong=structuredClone(g)
  item(wrong,'latte-hot').printed=ink
  assert(!validateGame(wrong))
  delete item(g).printed
  assert(validateGame(g))
  const old=reload(g)
  setBranding(old,clay)
  assert.deepEqual(item(old).printed,ink)
  assert(validateGame(old))
})

test('an implicit starter plate keeps its standing order after selling out before a rename',()=>{
  const g=shop()
  const p=item(g)
  p.stock=3
  assert.equal(setRefill(g,p.id,5),null)
  assert.equal(openDay(g),null)
  assert.equal(dismissOrder(g,g.orders[0].id),null)
  assert(bookPickup(g,'merch'))
  const id=g.orders[0].id
  assert.equal(startOrder(g,id),null)
  assert.equal(finishOrder(g,id,1),null)
  assert.equal(serveOrder(g,id),null)
  assert.equal(p.stock,0)
  assert.equal(p.printed,undefined)
  assert.equal(setBranding(g,gold),1)
  assert.deepEqual(p.printed,ink)
  assert.equal(closeDay(g),null)
  assert.equal(nextDay(g),null)
  assert.equal(p.stock,5)
  assert.deepEqual(p.printed,ink)
  assert(validateGame(g))
})

test('a diner keeps the last printed mug through a rename, reprint and reload',()=>{
  let g=shop()
  const mug=item(g)
  mug.stock=1
  mug.edition={style:'symbol',size:'large'}
  const color=mug.color
  assert.equal(setHouse(g,{service:'here'}),null)
  assert.equal(openDay(g),null)
  const o=g.orders[0]
  assert(!o.takeaway)
  o.items.push({productId:mug.id,price:mug.price,qty:1,name:mug.name})
  o.total=cents(o.total+mug.price)
  assert.equal(startOrder(g,o.id),null)
  setBranding(g,gold)
  assert.equal(finishOrder(g,o.id,1),null)
  assert.equal(serveOrder(g,o.id),null)
  assert.equal(mug.stock,0)
  assert.equal(mug.printed,undefined)
  assert.equal(editProduct(g,mug.id,{color:'#000022',edition:{style:'house'}}),null)
  g=reload(g)
  const gift=g.guests[0].gift!
  assert.deepEqual(gift,{base:'mug',qty:1,printed:ink,color,edition:{style:'symbol',size:'large'}})
  for(const invalid of [null,'mug',{},...[{base:'latte'},{color:'#fff'},{printed:{...gold,logo:'unknown'}},
    {qty:0},{qty:5},{edition:{style:'wrong'}}].map(v=>({...gift,...v}))]){
    const copy=structuredClone(g)
    copy.guests[0].gift=invalid as typeof gift
    assert(!validateGame(copy))
  }
  delete g.guests[0].gift
  assert(validateGame(g),'older diners without a bag still load')
})
