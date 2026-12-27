import assert from 'node:assert/strict'
import {test} from 'node:test'
import {attend,tableOffer,tableContext,type TableReply} from './tableTalk'
import {arrive} from './customers'
import {foodChoices} from './foodChoices'
import {addProduct,atmosphere,bake,editProduct,createGame,openDay,setHouse,startOrder,finishOrder,serveOrder,validateGame} from './index'
import {leaveTables} from './house'
import {cents} from './common'

function coffee(seed=14){
 const g=createGame(seed)
 assert.equal(setHouse(g,{service:'here'}),null)
 openDay(g)
 const o=g.orders[0]
 assert.equal(startOrder(g,o.id),null)
 assert.equal(finishOrder(g,o.id,.72),null)
 assert.equal(serveOrder(g,o.id),null)
 const q=g.guests[0]
 assert(q)
 assert(validateGame(g))
 return {g,q}
}

test('friends lower their voices and callers hang up without changing house rules',()=>{
 for(const activity of ['chat','call'] as const){
   const {g,q}=coffee()
   q.activity=activity
   const before=atmosphere(g)
   assert.equal(attend(g,q.customer,'volume'),null)
   assert(before.noise>atmosphere(g).noise)
   assert.equal(g.house?.sound,'social')
   assert.equal(q.activity,activity==='call'?'phone':'chat')
   assert(validateGame(g))
   assert(!validateGame({...g,guests:[{...q,lowVoices:'yes'}]}))
 }
})

test('attention affects one provisional review once and leaves the original ticket settled',()=>{
 for(const kind of ['chat','water'] as TableReply[]){
   const {g,q}=coffee()
   g.weather='Heat'
   q.activity='call'
   g.today.ratings[0]=g.visits[q.customer].rating=4
   const seed=g.seed
   assert.equal(attend(g,q.customer,kind),null)
   assert.equal(g.today.ratings[0],kind==='chat'?3:5)
   assert.equal(g.visits[q.customer].rating,g.today.ratings[0])
   const copy=JSON.parse(JSON.stringify(g))
   assert(validateGame(copy))
   assert.equal(tableContext(copy,copy.guests[0]).line,q.attention?.line)
   assert.equal(g.seed,seed)
   for(const next of ['water','volume','chat','pastry'] as TableReply[]){
     assert(attend(g,q.customer,next))
     assert.deepEqual(JSON.parse(JSON.stringify(g)),copy)
   }
   assert(!validateGame({...copy,guests:[{...q,attention:null}]}))
   assert(!validateGame({...copy,guests:[{...q,attention:{kind:'leave',line:'Oops'}}]}))
   leaveTables(g,true)
   assert(attend(g,q.customer,'water'))
 }
})

test('guests may decline a pastry and accepting extends the receipt without double counting the visit',()=>{
 let accepted=0,declined=0
 for(let seed=1;seed<=100;seed++){
   const {g,q}=coffee(seed)
   const offer=tableOffer(g,q)
   if(!offer)continue
   const before=structuredClone(g)
   for(const wrong of [undefined,{id:offer.id,price:0},{id:'wrong',price:offer.price}]){
     assert(attend(g,q.customer,'pastry',wrong))
     assert.deepEqual(g,before)
   }
   assert.equal(attend(g,q.customer,'pastry',offer),null)
   assert.equal(g.today.served,1)
   assert.equal(g.today.ratings.length,1)
   assert.equal(g.regulars[q.customer],1)
   assert.equal(g.visits[q.customer].favorite,before.visits[q.customer].favorite)
   assert.equal(g.today.tips,before.today.tips)
   assert(validateGame(g))
   if(!q.pastry){
     declined++
     assert.equal(g.money,before.money)
     assert.deepEqual(g.products,before.products)
     continue
   }
   accepted++
   assert.equal(q.pastry,offer.id)
   assert.equal(q.portions,1)
   assert.equal(q.mealLeft,cents(before.guests[0].mealLeft!-offer.price))
   assert.equal(g.money,cents(before.money+offer.price))
   assert.equal(g.today.costOfGoods,cents(before.today.costOfGoods+offer.cost))
   assert.equal(g.today.sales,cents(before.today.sales+offer.price))
   assert.equal(offer.stock,before.products.find(p=>p.id===offer.id)!.stock-1)
   assert.equal(g.today.byProduct[offer.id],1)
   assert(!tableOffer(g,q))
 }
 assert(accepted>=4&&declined>=10)
})

function table(name:string,seed:number){
  const g=createGame(seed)
  assert.equal(setHouse(g,{service:'here'}),null)
  assert.equal(editProduct(g,'bagel',{enabled:true}),null)
  assert.equal(bake(g,'bagel'),null)
  assert.equal(openDay(g),null)
  g.orders=[]
  g.approaching=name
  arrive(g)
  const o=g.orders[0]
  assert.equal(o.customer,name)
  assert(o.mealLeft!==undefined)
  assert(validateGame(g))
  assert(!validateGame({...g,orders:[{...o,mealLeft:-1}]}))
  assert.equal(startOrder(g,o.id),null)
  assert.equal(finishOrder(g,o.id,.8),null)
  assert.equal(serveOrder(g,o.id),null)
  const q=g.guests[0]
  assert(q&&!q.pastry)
  assert.equal(q.mealLeft,o.mealLeft)
  assert(validateGame(g))
  return {g,q}
}

test('seated visitors skip an incompatible special and a shared plate fits every companion',()=>{
  assert(foodChoices('Deb').skipDairy)
  assert(!foodChoices('Linda').skipDairy)
  assert(foodChoices('Linda#1').skipDairy)
  for(const {g,q} of [table('Deb',3),table('Linda',103)]){
    assert.equal(q.party,q.customer==='Deb'?1:2)
    const butter=g.products.find(p=>p.id==='croissant')!
    assert.equal(editProduct(g,butter.id,{special:true}),null)
    assert.equal(tableOffer(g,q)?.id,'bagel')
    assert.equal(editProduct(g,'bagel',{enabled:false}),null)
    assert.equal(tableOffer(g,q),undefined)
    const before=structuredClone(g)
    assert(attend(g,q.customer,'pastry',butter))
    assert.deepEqual(g,before)
    assert(validateGame(g))
  }
})

test('a praline topping and a phone call each rule out a sale',()=>{
  const {g,q}=table('Luca',3)
  assert(foodChoices(q.customer).skipNuts)
  const bagel=g.products.find(p=>p.id==='bagel')!
  assert.equal(addProduct(g,{...bagel,name:'Praline bagel',topping:'nuts'}),null)
  const praline=g.products.at(-1)!
  assert.equal(editProduct(g,praline.id,{special:true}),null)
  praline.stock=4
  praline.bakedDay=g.day
  assert.notEqual(tableOffer(g,q)?.id,praline.id)
  q.activity='call'
  assert.equal(tableOffer(g,q),undefined)
  assert(attend(g,q.customer,'pastry',praline))
  assert.equal(q.attention,undefined)
  assert.equal(q.activity,'call')
  assert(validateGame(g))
})

test('the last few dollars of a meal budget carry through a save and a table offer',()=>{
  const {g,q}=table('Derek',3)
  const croissant=g.products.find(p=>p.id==='croissant')!
  assert(q.mealLeft!<croissant.price)
  assert.equal(editProduct(g,croissant.id,{special:true}),null)
  assert.equal(editProduct(g,'bagel',{price:3}),null)
  assert.equal(tableOffer(g,q)?.id,'bagel')
  for(const id of ['bagel','cookie'])assert.equal(editProduct(g,id,{enabled:false}),null)
  for(const mealLeft of [-1,0.001,23,'3'])assert(!validateGame({...g,guests:[{...q,mealLeft}]}))
  const copy=JSON.parse(JSON.stringify(g))
  assert(validateGame(copy))
  assert.equal(copy.guests[0].mealLeft,q.mealLeft)
  const balance=copy.money
  assert.equal(attend(copy,q.customer,'pastry',croissant),null)
  assert.match(copy.guests[0].attention!.line,/spend/)
  assert.equal(copy.guests[0].mealLeft,q.mealLeft)
  assert.equal(copy.money,balance)
  assert(validateGame(copy))
  delete q.mealLeft
  assert(validateGame(g))
  assert.equal(tableOffer(g,q)?.id,croissant.id)
})
