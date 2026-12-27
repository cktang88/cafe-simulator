import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {
  addAndPrepare,addProduct,available,bake,BATCH_SIZE,buyStock,createGame,designProduct,editProduct,
  finishOrder,freeQty,openDay,productionQuote,serveOrder,startOrder,tick,validateGame,
  type Game,type ProductDesign,
} from './index'
import {arrive} from './customers'
import {preparation} from './preparation'

function emptyMenu(g:Game) {
  for(const p of g.products)assert.equal(editProduct(g,p.id,{enabled:false}),null)
}

test('the last matcha is reserved for the ticket, spent once, then replenished by the pack',()=>{
  const g=createGame(831)
  emptyMenu(g)
  const recipe:ProductDesign={name:'Double matcha',price:6.75,temp:'iced',base:'matcha',milk:'oat',
    flavor:'matcha',topping:'',color:'#5b7341'}
  assert.equal(addProduct(g,{...recipe,name:'Tea cakes',temp:null,base:'muffin'}),null)
  const cake=g.products.at(-1)!
  assert.equal(editProduct(g,cake.id,{enabled:false}),null)
  assert.equal(addProduct(g,recipe),null)
  const matcha=g.products.at(-1)!
  assert.equal(matcha.ingredients.matcha,5)
  assert.equal(matcha.ingredients.oat,152)
  const bin=g.inventory.matcha
  bin.qty=bin.lots[0].qty=5
  assert.equal(available(g,matcha),1)
  assert.equal(openDay(g),null)
  const order=g.orders[0]
  assert.equal(order.ingredients.matcha,5)
  assert.equal(preparation(matcha,order)[0].target,5)
  assert.equal(available(g,matcha),0)
  assert.equal(freeQty(g,'matcha'),0)
  assert.match(bake(g,cake.id)!,/matcha/i)
  assert.equal(bin.qty,5)
  assert(validateGame(g))
  const broken=structuredClone(g)
  broken.orders[0].ingredients.matcha=3
  assert(!validateGame(broken))
  assert.equal(startOrder(g,order.id),null)
  assert.equal(bin.qty,0)
  assert.equal(bin.lots.length,0)
  assert.equal(finishOrder(g,order.id,1),null)
  assert.equal(serveOrder(g,order.id),null)
  assert.equal(matcha.sold,1)
  assert.equal(bin.qty,0)
  assert.equal(buyStock(g,'matcha',1),null)
  assert.equal(available(g,matcha),0)
  tick(g,20)
  assert(available(g,matcha)>1)
  assert(validateGame(g))
})

test('a custom citrus special moves from design to oven to a standalone pastry sale',()=>{
  const g=createGame(510)
  emptyMenu(g)
  const recipe:ProductDesign={name:'Winter citrus tart',price:6.25,temp:null,base:'tart',
    flavor:'citrus',topping:'glaze',color:'#d3a842'}
  const quote=productionQuote(g,designProduct(recipe))
  const before=g.inventory.lemon.qty
  assert.equal(addAndPrepare(g,recipe,true,quote.charge),null)
  const tart=g.products.at(-1)!
  assert.equal(g.inventory.lemon.qty,before-20*BATCH_SIZE)
  assert(tart.enabled&&tart.special)
  assert.equal(tart.stock,BATCH_SIZE)
  assert.equal(openDay(g),null)
  const order=g.orders[0]
  assert.equal(order.items[0].name,recipe.name)
  assert.equal(available(g,tart),BATCH_SIZE-1)
  assert.equal(preparation(tart,order)[0].label,order.takeaway?'Fold the pastry bag':'Plate the pastry')
  assert.equal(startOrder(g,order.id),null)
  assert.equal(finishOrder(g,order.id,.87),null)
  assert.equal(serveOrder(g,order.id),null)
  assert.equal(tart.stock,BATCH_SIZE-1)
  assert.equal(g.today.byProduct[tart.id],1)
  assert.equal(g.today.productNames[tart.id],recipe.name)
  assert.equal(g.today.sales,recipe.price)
  assert(validateGame(g))
})

test('affordable drinks still leave room for pastry and souvenir customers',()=>{
  const g=createGame(207)
  const visits={drink:0,bakery:0,merch:0}
  for(let i=0;i<1200;i++){
    arrive(g)
    const o=g.orders.shift()
    if(!o)continue
    const p=g.products.find(p=>p.id===o.items[0].productId)!
    if(p.category==='merch'){
      visits.merch++
      assert(o.takeaway)
      assert.equal(o.items.length,1)
      assert.equal(preparation(p,o)[0].action,'pack')
    }else if(p.category==='bakery')visits.bakery++
    else visits.drink++
  }
  assert(visits.drink>950)
  assert(visits.bakery>35)
  assert(visits.merch>5)
})
