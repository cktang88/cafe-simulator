import assert from 'node:assert/strict'
import {test} from 'node:test'
import {attend,tableOffer,tableContext,type TableReply} from './tableTalk'
import {atmosphere,createGame,openDay,setHouse,startOrder,finishOrder,serveOrder,validateGame} from './index'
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
   assert.equal(g.money,cents(before.money+offer.price))
   assert.equal(g.today.costOfGoods,cents(before.today.costOfGoods+offer.cost))
   assert.equal(g.today.sales,cents(before.today.sales+offer.price))
   assert.equal(offer.stock,before.products.find(p=>p.id===offer.id)!.stock-1)
   assert.equal(g.today.byProduct[offer.id],1)
   assert(!tableOffer(g,q))
 }
 assert(accepted>=4&&declined>=10)
})
