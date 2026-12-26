import {test} from 'node:test'
import assert from 'node:assert/strict'
import {addProduct,createGame,closeDay,dismissOrder,editProduct,forecast,MAX_PRODUCTS,nextDay,openDay,setHouse,validateGame,type Game} from '../sim'
import {triggerIncident} from '../sim/events'
import {arrive} from '../sim/customers'
import {ledger} from '../sim/common'
import {season,seasonEnd} from '../sim/seasons'
import {decodeSave} from '../state'
import {localSave} from '../shiftArchive'
import {endSeasonal,postSeasonal,postSeasonalDesign,seasonalMenu} from './seasonalMenu'

function morning(day=1){
  const g=createGame(7)
  g.day=day
  for(const stock of Object.values(g.inventory))for(const lot of stock.lots)if(lot.expires)lot.expires+=day-1
  g.today=ledger(day)
  g.history=Array.from({length:day-1},(_,i)=>ledger(i+1))
  return g
}
function close(g:Game){
  for(const o of [...g.orders])assert.equal(dismissOrder(g,o.id),null)
  assert.equal(closeDay(g),null)
  assert.equal(g.phase,'report')
  assert.ok(validateGame(g))
}
function reload(g:Game){
  const save=decodeSave(localSave({game:g,stage:'play'}))
  assert.deepEqual(save?.game,JSON.parse(JSON.stringify(g)))
  return save!.game
}
test('four two-week seasons rotate on the morning after the final close',()=>{
  assert.deepEqual([1,14,15,28,29,42,43,56,57].map(day=>season(day).name),
    ['Spring','Spring','Summer','Summer','Autumn','Autumn','Winter','Winter','Spring'])
  assert.equal(seasonEnd(14),14)
  assert.equal(seasonEnd(15),28)
  assert.equal(seasonEnd(57),70)
  const g=morning()
  g.weather='Rain'
  assert.equal(seasonalMenu(g).best.p.temp,'hot')
  g.weather='Heat'
  assert.equal(seasonalMenu(g).best.p.temp,'iced')
  assert.equal(g.seed,7)
})

test('a rotation survives intervening reports and compact reloads, then keeps the custom recipe off menu',()=>{
  let g=morning(27)
  const amount=g.money,stock=structuredClone(g.inventory),sequence=g.sequence
  assert.equal(postSeasonal(g,'idea-0',28),null)
  const id=g.products.at(-1)!.id
  assert.equal(g.money,amount)
  assert.deepEqual(g.inventory,stock)
  assert.equal(g.sequence,sequence+1)
  assert.equal(openDay(g),null)
  assert.equal(editProduct(g,id,{price:6.25,name:'Brambles'}),null)
  g=reload(g)
  close(g)
  g=reload(g)
  assert.equal(seasonalMenu(g).feature!.p.name,'Brambles')
  assert.equal(nextDay(g),null)
  assert.equal(openDay(g),null)
  close(g)
  g=reload(g)
  const recipe=g.products.at(-1)!
  assert.equal(recipe.id,id)
  assert.equal(recipe.price,6.25)
  assert.equal(recipe.enabled,false)
  assert.equal(recipe.special,false)
  assert.equal(recipe.rotation,undefined)
  assert.equal(seasonalMenu(g).choices.find(c=>c.id===id)!.p,recipe)
  assert.equal(nextDay(g),null)
  assert.equal(seasonalMenu(g).current.name,'Autumn')
  assert.equal(postSeasonal(g,id,g.day),null)
  assert.equal(g.products.at(-1)!.id,id)
  assert.equal(openDay(g),null)
  close(g)
  assert.equal(recipe.enabled,false)
})

test('swapping a special mid-order respects the old price, stock reservation and original listing',()=>{
  const g=morning()
  assert.equal(openDay(g),null)
  const first=g.orders[0]
  const id=first.items[0].productId
  assert.equal(id,'latte-hot')
  const promise=structuredClone(first)
  const p=g.products.find(p=>p.id===id)!
  assert.equal(postSeasonal(g,id,1),null)
  assert.equal(editProduct(g,id,{price:p.price+.5}),null)
  assert.equal(postSeasonal(g,'idea-1',14),null)
  const rotated=g.products.at(-1)!
  assert.equal(p.enabled,true)
  assert.equal(p.special,false)
  assert.equal(postSeasonal(g,rotated.id,1),null)
  assert.equal(postSeasonal(g,rotated.id,14),null)
  assert.deepEqual(first,promise)
  assert.equal(endSeasonal(g,rotated.id),null)
  assert.equal(rotated.enabled,false)
  assert.equal(g.products.find(q=>q.id==='matcha-iced')!.special,true)
  assert.ok(validateGame(g))
})

test('no partial writes on no cups, active incidents, full books, occupied stars or expired choices',()=>{
  const blocked=(g:Game,id='idea-1',through=1)=>{
    const before=structuredClone(g)
    assert.ok(postSeasonal(g,id,through))
    assert.deepEqual(g,before)
  }
  const g=morning()
  blocked(g,'idea-0',15)
  blocked(g,'idea-0',2)
  blocked(g,'matcha-iced')
  assert.equal(setHouse(g,{service:'takeaway'}),null)
  g.inventory.cups={qty:1,par:0,lots:[{qty:1,expires:0}]}
  assert.equal(openDay(g),null)
  blocked(g)
  const incident=morning()
  assert.equal(openDay(incident),null)
  triggerIncident(incident)
  blocked(incident)
  const h=morning()
  assert.equal(editProduct(h,'latte-hot',{special:true}),null)
  assert.equal(editProduct(h,'latte-iced',{special:true}),null)
  blocked(h)
  assert.equal(editProduct(h,'latte-hot',{special:false}),null)
  assert.equal(postSeasonal(h,'idea-0',1),null)
  while(h.products.length<MAX_PRODUCTS){
    assert.equal(addProduct(h,{...h.products[0],name:'Decaf '+h.products.length}),null)
  }
  blocked(h)
  assert.equal(postSeasonal(h,'latte-hot',14),null)
  assert.equal(h.products.find(p=>p.rotation)!.id,'latte-hot')
  assert.ok(validateGame(h))
})

test('a failed draft keeps the prior special and ID, a valid draft keeps milk choice and price',()=>{
  const g=morning(15)
  assert.equal(postSeasonal(g,'idea-1',28),null)
  const old=g.products.at(-1)!
  const design={...seasonalMenu(g).ideas[0],name:'Berry month',milk:'oat' as const}
  const before=structuredClone(g)
  assert.ok(postSeasonalDesign(g,{...design,name:old.name},28))
  assert.ok(postSeasonalDesign(g,{...design,price:.5},28))
  assert.deepEqual(g,before)
  assert.equal(postSeasonalDesign(g,design,28),null)
  assert.equal(old.enabled,false)
  assert.equal(g.sequence,before.sequence+1)
  const now=g.products.at(-1)!
  assert.equal(now.price,design.price)
  assert.ok(now.ingredients.oat)
  assert.equal(now.ingredients.milk,undefined)
  assert.ok(validateGame(g))
  assert.equal(endSeasonal(g,now.id),null)
  assert.equal(now.enabled,false)
})

test('removing a star cancels the schedule, and damaged or ambiguous schedules are rejected',()=>{
  const g=morning()
  assert.equal(postSeasonal(g,'idea-0',1),null)
  const p=g.products.at(-1)!
  const damaged=(update:(copy:Game,item:typeof p)=>void)=>{
    const h=structuredClone(g)
    update(h,h.products.at(-1)!)
    assert.equal(decodeSave(JSON.stringify({stage:'play',game:h})),null)
  }
  damaged((_,q)=>q.rotation!.through=15)
  damaged((_,q)=>q.rotation!.through=3)
  damaged((_,q)=>q.rotation!.through=0)
  damaged((_,q)=>q.daySpecial='off')
  damaged((_,q)=>q.special=false)
  damaged((copy,q)=>copy.products.find(p=>p.id==='matcha-iced')!.rotation=q.rotation)
  assert.equal(editProduct(g,p.id,{special:false}),null)
  assert.equal(p.rotation,undefined)
  assert.equal(openDay(g),null)
  close(g)
  assert.equal(p.enabled,true)
})

// Same price, persona, weather, seed and weekday. Only the seasonal fit
// changes. Draw actual walk-ins with two competing cups, reset the queue.
test('a summer berry drink or winter mocha wins more orders in its season with unchanged foot traffic',()=>{
  function served(day:number,base:'berry'|'mocha',featured=true){
    const g=morning(day)
    for(const p of g.products)p.enabled=p.special=false
    const model=g.products.find(p=>p.id===(base==='berry'?'matcha-iced':'mocha-hot'))!
    model.enabled=true
    const flavor=base==='berry'?'berry':'hazelnut'
    assert.equal(addProduct(g,{...model,flavor,name:'Seasonal',price:model.suggested+(base==='berry'?.75:.5)}),null)
    const drink=g.products.at(-1)!
    if(featured)assert.equal(postSeasonal(g,drink.id,g.day),null)
    else assert.equal(editProduct(g,drink.id,{special:true}),null)
    const traffic=forecast(g,8)
    const draws=[]
    for(let i=1;i<=240;i++){
      g.seed=391*97*i
      g.orders=[]
      arrive(g)
      draws.push(g.orders[0]?.items[0].productId===drink.id)
    }
    return {traffic,draws,count:draws.filter(Boolean).length}
  }
  for(const [kind,peak,off] of [['berry',15,43],['mocha',43,15]] as const){
    const busy=served(peak,kind),quiet=served(off,kind)
    assert.equal(busy.traffic,quiet.traffic)
    assert.ok(busy.count>=quiet.count+8,kind+' '+busy.count+' vs '+quiet.count)
    assert.deepEqual(quiet,served(off,kind,false))
  }
})

test('new visitors can notice a seasonal sign while particular guests still ask about their order',()=>{
  const g=morning(15)
  g.weather='Heat'
  for(const p of g.products)p.enabled=p.special=false
  assert.equal(postSeasonal(g,'idea-0',g.day),null)
  const remarks:string[]=[]
  for(let i=1;i<=150;i++){
    g.seed=29991*i
    g.orders=[]
    arrive(g)
    if(g.orders.length)remarks.push(g.orders[0].quote)
  }
  assert.ok(remarks.includes('I saw the Iced berry matcha on the board outside.'))
  assert.ok(remarks.some(s=>s.includes('special')))
  assert.ok(remarks.some(s=>s.includes('double-check')||s.includes('oat milk')||s.includes('my order')))
})
