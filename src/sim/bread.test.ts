import assert from 'node:assert/strict'
import {test} from 'node:test'
import {
  addAndPrepare,addProduct,available,bake,BATCH_SIZE,createGame,editProduct,finishOrder,
  openDay,prepareStock,productionQuote,serveOrder,startOrder,validateGame,type Game,
} from './index'
import {preparation} from './preparation'
import {loadOven,pullTray} from './oven'
import {planDisplay} from '../world/retailPlan'

const product=(g:Game,id:string)=>g.products.find(p=>p.id===id)!
for(const id of ['bagel','bread']){
  test(id+' goes from tray to display, reservation, sale and saved book',()=>{
    const g=createGame(510)
    const item=product(g,id)
    assert.equal(g.money,1150)
    assert(!item.enabled)
    assert.equal(item.stock,0)
    for(const p of g.products)assert.equal(editProduct(g,p.id,{enabled:p===item}),null)
    assert.equal(bake(g,id),null)
    assert.equal(g.inventory.breadMix.qty,2000-(id==='bread'?132:78)*BATCH_SIZE)
    assert.equal(g.inventory.sesame.qty,id==='bread'?250:220)
    assert.equal(g.inventory.flour.qty,2000)
    assert.equal(item.stock,BATCH_SIZE)
    assert.equal(g.money,1150)
    const display=()=>planDisplay(g,'none').trays.reduce((n,t)=>n+(t?.count??0),0)
    assert.equal(display(),BATCH_SIZE)
    assert.equal(openDay(g),null)
    const order=g.orders[0]
    assert.equal(order.items[0].productId,id)
    const name=id==='bread'?'loaf':'bagel'
    for(const takeaway of [false,true]){
      const [step]=preparation(item,{...order,takeaway})
      assert.equal(step.label,(takeaway?'Wrap the ':'Plate the ')+name)
    }
    assert.equal(available(g,item),BATCH_SIZE-1)
    assert.equal(display(),BATCH_SIZE-1)
    assert.equal(startOrder(g,order.id),null)
    assert.equal(display(),BATCH_SIZE-1)
    assert.equal(finishOrder(g,order.id,.99),null)
    assert.equal(serveOrder(g,order.id),null)
    assert.equal(item.sold,1)
    assert.equal(g.today.sales,item.price)
    assert.equal(g.today.byProduct[id],1)
    assert(validateGame(JSON.parse(JSON.stringify(g))))
  })
}

test('a plain ring skips sesame and a second loaf tray quotes only the missing flour pack',()=>{
  const g=createGame()
  const ring={...product(g,'bagel'),name:'Plain kettle ring',topping:'',price:3.25}
  assert.equal(addAndPrepare(g,ring,true,0),null)
  assert.equal(g.inventory.sesame.qty,250)
  assert.equal(g.inventory.sugar.qty,976)
  assert.equal(g.inventory.breadMix.qty,1532)
  const loaf=product(g,'bread')
  const quote=productionQuote(g,loaf,2)
  assert.equal(quote.units,12)
  assert.deepEqual(quote.packs,[{id:'breadMix',name:'Bread flour & starter',packs:1,cost:6.4}])
  assert.equal(prepareStock(g,'bread',2,quote.charge),null)
  assert.equal(g.money,1143.6)
  assert.equal(g.inventory.breadMix.qty,1948)
  assert.equal(loaf.stock,12)
  assert.ok(addProduct(g,{...product(g,'latte-hot'),name:'Invalid drink',topping:'sesame'}))
  assert(validateGame(g))
})

test('the timed oven can run, save and recover a hand-loaded seeded country loaf',()=>{
  const g=createGame(831)
  assert.equal(addProduct(g,{...product(g,'bread'),name:'Seeded wheat',topping:'sesame'}),null)
  const id=g.products.at(-1)!.id
  assert.equal(openDay(g),null)
  const quote=productionQuote(g,product(g,id))
  assert.equal(loadOven(g,id,1,quote.charge),null)
  assert.equal(g.batches[0].readyAt,quote.readyAt)
  assert.equal(g.inventory.sesame.qty,220)
  assert.equal(product(g,id).stock,0)
  const loaded=JSON.parse(JSON.stringify(g))
  assert(validateGame(loaded))
  const [tray]=loaded.batches
  loaded.time=tray.readyAt
  assert.equal(pullTray(loaded,tray),null)
  assert.equal(product(loaded,id).stock,6)
  assert.equal(loaded.inventory.sesame.qty,220)
  assert.equal(loaded.inventory.breadMix.qty,1208)
})
