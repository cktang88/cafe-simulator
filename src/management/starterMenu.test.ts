import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createGame,editProduct,validateGame,addProduct} from '../sim'
import {applyListings,previewMenu,starterMenus} from './starterMenu'

const [house,bar,tea]=starterMenus
test('all fresh starter menus switch in place without inheriting earlier stars',()=>{
  const g=createGame(17)
  const original=structuredClone(g)
  for(const menu of [tea,bar,house,tea,house,bar,tea,house]){
    const result=previewMenu(g,menu)
    assert.equal(result.preset,true)
    assert.equal(applyListings(g,result.after),null)
    assert.deepEqual(g.products.filter(p=>p.special).map(p=>p.id),[menu.special])
    assert.ok(validateGame(g))
  }
  assert.deepEqual(g,original)
})

test('any owner change leaves the confirmation before switching menus',()=>{
  for(const patch of [{name:'Bright'},{price:7},{pour:'rosetta' as const},{special:true},{enabled:false}]){
    const g=createGame()
    assert.equal(editProduct(g,'latte-hot',patch),null)
    const old=structuredClone(g)
    assert.equal(previewMenu(g,tea).preset,false)
    assert.deepEqual(g,old)
  }
})

test('an active starter menu leaves added specials and prices alone',()=>{
  const g=createGame(43)
  assert.equal(editProduct(g,'latte-hot',{price:6.25,special:true}),null)
  const original=structuredClone(g)
  const preview=previewMenu(g,house)
  assert.ok(preview.unchanged)
  assert.deepEqual(preview.after,preview.before)
  assert.equal(applyListings(g,preview.after),null)
  assert.deepEqual(g,original)
})

test('preview is read only, the new menu keeps player recipes and compatible specials, and undo restores every listing',()=>{
  const g=createGame()
  const latte=g.products.find(p=>p.id==='latte-hot')!
  assert.equal(editProduct(g,latte.id,{name:'Nightcap',price:5.25,special:true}),null)
  assert.equal(addProduct(g,{...latte,name:'Custom latte',topping:'foam'}),null)
  const custom=g.products.at(-1)!
  assert.equal(editProduct(g,custom.id,{special:true}),null)
  const original=structuredClone(g)
  const preview=previewMenu(g,bar)
  assert.deepEqual(g,original)
  assert.ok(preview.removed.some(p=>p.id==='matcha-iced'&&p.special))
  assert.ok(preview.added.some(p=>p.id==='flat-white-hot'))
  assert.equal(applyListings(g,preview.after),null)
  assert.ok(latte.special)
  assert.equal(latte.name,'Nightcap')
  assert.equal(latte.price,5.25)
  assert.deepEqual(custom,original.products.at(-1))
  assert.ok(g.products.find(p=>p.id==='flat-white-hot')!.special)
  assert.ok(validateGame(g))
  assert.equal(applyListings(g,preview.before),null)
  assert.deepEqual(g,original)
})

test('a full board skips an extra special, missing recipes stay removed, failed edits are atomic',()=>{
  const g=createGame()
  assert.equal(editProduct(g,'cookie',{special:true}),null)
  assert.equal(editProduct(g,'mug',{special:true}),null)
  const full=previewMenu(g,tea)
  assert.equal(full.preset,false)
  assert.equal(full.feature,undefined)
  g.products=g.products.filter(p=>p.id!=='chai-iced')
  const preview=previewMenu(g,tea)
  assert.equal(preview.feature,undefined)
  assert.equal(preview.listed.length,9)
  const original=structuredClone(g)
  assert.ok(applyListings(g,[...preview.after,{id:'missing',enabled:true,special:true}]))
  assert.deepEqual(g,original)
  assert.equal(applyListings(g,preview.after),null)
  assert.ok(g.products.find(p=>p.id==='matcha-tonic-iced')!.enabled)
  assert.ok(!g.products.find(p=>p.id==='matcha-tonic-iced')!.special)
  assert.equal(g.products.filter(p=>p.special).length,3)
  assert.ok(validateGame(g))
})

test('replacing a timed special cancels its expiry and undo restores it',()=>{
  for(const special of [{daySpecial:'off' as const},{rotation:{through:1,listed:false}}]){
    const g=createGame(19)
    const matcha=g.products.find(p=>p.id==='matcha-iced')!
    Object.assign(matcha,special)
    const original=structuredClone(g)
    assert.ok(validateGame(g))
    const preview=previewMenu(g,bar)
    assert.equal(preview.preset,false)
    assert.equal(applyListings(g,preview.after),null)
    assert.equal(matcha.daySpecial,undefined)
    assert.equal(matcha.rotation,undefined)
    assert.ok(validateGame(g))
    assert.equal(applyListings(g,preview.before),null)
    assert.deepEqual(g,original)
  }
})
