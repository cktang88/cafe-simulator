import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createGame, addProduct, buyStock, closeDay, dismissOrder, editProduct, hire, openDay, setHouse, validateGame, type Game } from './sim'
import { loadOven } from './sim/oven'
import { endPantrySpecial, openingAction, pantrySpecial, pantryTray, startPantrySpecial } from './backroomAdvice'

function testKitchen(){
  const g=createGame()
  const croissant=g.products.find(p=>p.id==='croissant')!
  croissant.stock=0
  const butter=g.inventory.butter
  butter.lots=[{qty:150,expires:g.day+1},{qty:butter.qty-150,expires:g.day+5}]
  return {g,croissant,butter}
}

test('one suggested tray uses the expiring lot without ordering packs',()=>{
  const {g,croissant,butter}=testKitchen()
  const before=JSON.stringify(g)
  assert.deepEqual(pantryTray(g,'butter'),{recipe:croissant,amount:150})
  assert.equal(JSON.stringify(g),before)
  assert.equal(loadOven(g,croissant.id,1,0),null)
  assert.equal(croissant.stock,6)
  assert.deepEqual(butter.lots,[{qty:850,expires:g.day+5}])
  assert.equal(pantryTray(g,'butter'),undefined)
})

test('perishable remainder excludes reserved portions and unaffected lots',()=>{
  const {g,butter}=testKitchen()
  const ticket={status:'waiting',items:[],ingredients:{butter:1}} as unknown as Game['orders'][number]
  g.orders.push(ticket)
  assert.equal(pantryTray(g,'butter'),undefined)
  ticket.status='making'
  assert.ok(pantryTray(g,'butter'))
  butter.lots[0].expires++
  assert.equal(pantryTray(g,'butter'),undefined)
  assert.equal(pantryTray(g,'flour'),undefined)
})

test('advice prioritizes yield from stock, including original recipes',()=>{
  const {g,croissant}=testKitchen()
  const cookie=g.products.find(p=>p.id==='cookie')!
  cookie.stock=0
  assert.equal(pantryTray(g,'butter')?.recipe.id,croissant.id)
  croissant.enabled=false
  assert.equal(pantryTray(g,'butter')?.recipe.id,cookie.id)
  assert.equal(addProduct(g,{...croissant,name:'Dark and stormy',price:7.5,flavor:'chocolate'}),null)
  assert.equal(pantryTray(g,'butter')?.recipe.name,'Dark and stormy')
  g.inventory.flour={qty:0,lots:[],par:1000}
  assert.equal(pantryTray(g,'butter'),undefined)
})

test('no new trays on a full rack or with poor sales prospects',()=>{
  const {g,croissant}=testKitchen()
  croissant.stock=3
  assert.equal(pantryTray(g,'butter'),undefined)
  croissant.stock=0
  croissant.price=croissant.cost
  assert.equal(pantryTray(g,'butter'),undefined)
  croissant.price=4.25
  assert.equal(openDay(g),null)
  assert.ok(pantryTray(g,'butter'))
  g.time=g.closeHour*60-72
  assert.equal(pantryTray(g,'butter'),undefined)
  g.time-=100
  g.inventory.butter.lots=[{qty:1000,expires:g.day+1}]
  assert.equal(loadOven(g,croissant.id,1,0),null)
  assert.equal(pantryTray(g,'butter'),undefined)
})

function shortDate(id='berries'){
  const g=createGame()
  g.inventory[id].lots[0].expires=g.day+1
  return g
}
function settle(g:Game){
  assert.equal(openDay(g),null)
  for(const order of [...g.orders])assert.equal(dismissOrder(g,order.id),null)
  assert.equal(closeDay(g),null)
  assert.equal(g.phase,'report')
  assert.equal(validateGame(g),true)
}
test('a shelf feature restores the previous menu at close and survives a reload',()=>{
  const g=shortDate()
  const before=structuredClone(g)
  const choice=pantrySpecial(g,'berries')!
  assert.equal(choice.recipe.base,'smoothie')
  assert.equal(choice.count,5)
  assert.equal(choice.amount,475)
  assert.equal(choice.recipe.enabled,false)
  assert.deepEqual(g,before)
  const {id,price}=choice.recipe
  assert.equal(startPantrySpecial(g,'berries',id),null)
  assert.equal(choice.recipe.daySpecial,'off')
  assert.equal(choice.recipe.price,price)
  assert.equal(choice.recipe.enabled,true)
  assert.equal(choice.recipe.special,true)
  assert.deepEqual(g.inventory,before.inventory)
  assert.equal(g.money,before.money)
  const reload:Game=JSON.parse(JSON.stringify(g))
  assert.ok(validateGame(reload))
  settle(reload)
  const menu=(game:Game)=>game.products.map(({id,enabled,special,daySpecial})=>({id,enabled,special,daySpecial}))
  assert.deepEqual(menu(reload),menu(before))
  assert.ok(!validateGame({...reload,products:g.products}))
  assert.ok(!validateGame({...g,products:g.products.map(p=>p.id===id?{...p,daySpecial:42}:p)}))
})
test('preserve the player’s specials, special limit and explicit menu changes',()=>{
  const g=shortDate('cold')
  const choice=pantrySpecial(g,'cold')!
  const p=choice.recipe
  assert.equal(p.enabled,true)
  assert.equal(startPantrySpecial(g,'cold',p.id),null)
  assert.equal(p.daySpecial,'listed')
  assert.equal(endPantrySpecial(g,p.id),null)
  assert.equal(p.special,false)
  assert.equal(p.enabled,true)
  assert.equal(startPantrySpecial(g,'cold',p.id),null)
  assert.equal(editProduct(g,p.id,{enabled:false}),null)
  assert.equal(p.daySpecial,undefined)
  assert.equal(editProduct(g,p.id,{special:true}),null)
  assert.equal(pantrySpecial(g,'cold'),undefined)
  assert.ok(endPantrySpecial(g,p.id))
  assert.equal(editProduct(g,'espresso-hot',{special:true}),null)
  g.inventory.berries.lots[0].expires=g.day+2
  assert.equal(pantrySpecial(g,'berries'),undefined)
  settle(g)
  assert.equal(p.special,true)
  assert.equal(g.products.filter(p=>p.special).length,3)
})
test('trays use dated stock once, never auto-purchase and respect the final hour',()=>{
  const g=shortDate('cream')
  const choice=pantrySpecial(g,'cream')!
  assert.equal(choice.recipe.base,'tart')
  assert.equal(choice.amount,168)
  const before=g.inventory.cream.qty
  assert.equal(startPantrySpecial(g,'cream',choice.recipe.id),null)
  assert.equal(g.inventory.cream.qty,before-choice.amount)
  assert.equal(choice.recipe.stock,6)
  assert.equal(g.today.supplies,0)
  assert.ok(startPantrySpecial(g,'cream',choice.recipe.id))
  assert.equal(g.inventory.cream.qty,before-choice.amount)
  assert.ok(validateGame(g))
  settle(g)
  assert.equal(choice.recipe.enabled,false)
  const late=shortDate('cream')
  assert.equal(openDay(late),null)
  late.time=late.closeHour*60-62
  assert.equal(pantrySpecial(late,'cream'),undefined)
  const empty=shortDate('cream')
  empty.inventory.flour={qty:0,lots:[],par:1000}
  assert.equal(pantrySpecial(empty,'cream'),undefined)
})
test('cup cost, price tolerance and reservations gate a special without discounting custom drinks',()=>{
  const g=shortDate()
  const smoothie=pantrySpecial(g,'berries')!.recipe
  assert.equal(editProduct(g,smoothie.id,{price:99}),null)
  assert.equal(pantrySpecial(g,'berries'),undefined)
  assert.equal(addProduct(g,{...smoothie,name:'Orchard oat shake',price:9.75,flavor:'berry',topping:'foam',milk:'oat'}),null)
  const custom=g.products.at(-1)!
  assert.equal(pantrySpecial(g,'berries')!.recipe,custom)
  assert.equal(startPantrySpecial(g,'berries',custom.id),null)
  assert.equal(custom.price,9.75)
  assert.equal(endPantrySpecial(g,custom.id),null)
  assert.equal(editProduct(g,custom.id,{price:custom.cost+.1}),null)
  assert.equal(pantrySpecial(g,'berries'),undefined)
  assert.equal(setHouse(g,{service:'here'}),null)
  assert.equal(pantrySpecial(g,'berries')!.recipe,custom)
  assert.equal(setHouse(g,{service:'takeaway'}),null)
  assert.equal(editProduct(g,custom.id,{price:9.75}),null)
  g.inventory.cups={qty:1,par:100,lots:[{qty:1,expires:0}]}
  assert.equal(pantrySpecial(g,'berries')!.count,1)
  g.orders.push({status:'waiting',ingredients:{cups:1}} as unknown as Game['orders'][number])
  assert.equal(pantrySpecial(g,'berries'),undefined)
  g.orders[0].ingredients={berries:475}
  assert.equal(pantrySpecial(g,'berries'),undefined)
  const before=structuredClone(g)
  assert.ok(startPantrySpecial(g,'berries',custom.id))
  assert.deepEqual(g,before)
})

test('opening hint prioritizes blockers and critical wages, then routes to a useful shelf',()=>{
  const g=createGame()
  assert.equal(openingAction(g),undefined)
  g.inventory.berries.lots[0].expires=g.day+1
  const before=structuredClone(g)
  assert.equal(openingAction(g)!.target,'visit:stock/berries')
  assert.deepEqual(g,before)
  assert.equal(hire(g,'jo'),null)
  g.money=0
  assert.equal(openingAction(g)!.target,'staff')
  for(const p of g.products)assert.equal(editProduct(g,p.id,{enabled:false}),null)
  assert.equal(openingAction(g)!.target,'menu')
  assert.equal(editProduct(g,'espresso-hot',{enabled:true}),null)
  g.money=500
  assert.equal(startPantrySpecial(g,'berries','smoothie-iced'),null)
  assert.equal(openingAction(g),undefined)
  assert.equal(openDay(g),null)
  assert.equal(openingAction(g),undefined)
})

test('prepaid flour still on the truck cannot be used for a pantry special',()=>{
  const {g}=testKitchen()
  g.inventory.flour={qty:0,par:2000,lots:[]}
  assert.equal(openDay(g),null)
  assert.equal(buyStock(g,'flour',1),null)
  const saved=structuredClone(g)
  assert.equal(pantryTray(g,'butter'),undefined)
  assert.equal(pantrySpecial(g,'butter'),undefined)
  assert.ok(startPantrySpecial(g,'butter','croissant'))
  assert.deepEqual(g,saved)
})
