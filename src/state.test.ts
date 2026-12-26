import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fresh,decodeSave} from './state'
import {oak} from './sim/design'

test('load old interiors, reject broken or partial furnishings',()=>{
  const data=fresh()
  data.game.decor.design={...oak}
  const copy=JSON.parse(JSON.stringify(data))
  delete copy.game.decor.design.shelving
  assert.equal(decodeSave(JSON.stringify(copy)),null)
  delete copy.game.decor.design.taskLight
  assert.deepEqual(decodeSave(JSON.stringify(copy)),data)
  const d=copy.game.decor.design
  delete d.privacy
  assert.equal(decodeSave(JSON.stringify(copy)),null)
  delete d.dressing;delete d.curtain
  assert.deepEqual(decodeSave(JSON.stringify(copy)),data)
  delete d.aisle
  assert.equal(decodeSave(JSON.stringify(copy)),null)
  delete d.aisleTint;delete d.aisleWidth
  data.game.decor.design.aisle='none'
  assert.deepEqual(decodeSave(JSON.stringify(copy)),data)
  delete d.wallLight
  assert.equal(decodeSave(JSON.stringify(copy)),null)
  delete d.sconce
  data.game.decor.design.sconce='none'
  assert.deepEqual(decodeSave(JSON.stringify(copy)),data)
  assert.equal(decodeSave('{}'),null)
  assert.equal(decodeSave('oops'),null)
})

import {key,openStore} from './state'
import {openDay} from './sim'
import {volume,setPreference} from './preferences'

function shelf(initial:string|null){
  let data=initial
  return {getItem:(k:string)=>k===key?data:null,setItem:(k:string,s:string)=>{assert.equal(k,key);data=s}}
}
test('unreadable bytes survive automatic saves and explicit recovery replaces them',()=>{
  for(const text of ['','{bad','{}',JSON.stringify({game:{version:14}})]){
    const s=shelf(text),session=openStore(s)
    assert.equal(session.recovery,text)
    assert.equal(session.write(fresh()),'protected')
    assert.equal(s.getItem(key),text)
    const save=fresh()
    assert.equal(session.write(save,true),'saved')
    assert.deepEqual(openStore(s).initial,save)
    assert.equal(session.recovery,null)
  }
})
test('a stale tab cannot erase more recent work when unloaded',()=>{
  const s=shelf(null),a=openStore(s),b=openStore(s)
  assert.equal(a.write(a.initial),'saved')
  assert.equal(b.write(b.initial),'conflict')
  assert.deepEqual(openStore(s).initial,a.initial)
})
test('storage and preference denial do not prevent local play or manual backups',()=>{
  assert.equal(openStore(null).write(fresh()),'unavailable')
  const denied=()=>{throw Error('blocked')}
  const blocked={getItem:denied,setItem:denied}
  assert.equal(openStore(blocked).write(fresh()),'unavailable')
  const storage={getItem:()=>'{bad',setItem:denied}
  const broken=openStore(storage)
  assert.equal(broken.write(fresh(),true),'unavailable')
  assert.equal(broken.recovery,'{bad')
  assert.equal(volume('music',.61),.61)
  assert.doesNotThrow(()=>setPreference('music','.64'))
})
test('restored shifts must enter play, with their original order and stock',()=>{
  const saved=fresh()
  assert.equal(openDay(saved.game),null)
  assert.equal(decodeSave(JSON.stringify(saved)),null)
  saved.stage='play'
  assert.deepEqual(decodeSave(JSON.stringify(saved)),saved)
})

test('pre-bread backups gain unlisted recipes once without changing an active service or customer recipe',()=>{
  const saved=fresh()
  saved.stage='play'
  const g=saved.game
  assert.equal(openDay(g),null)
  delete g.inventory.breadMix
  delete g.inventory.sesame
  g.products=g.products.filter(p=>p.base!=='bagel' && p.base!=='bread')
  const muffin=g.products.find(p=>p.id==='muffin')!
  muffin.name='Sesame bagel'
  const old=JSON.stringify(saved)
  const migrated=decodeSave(old)!
  assert.equal(migrated.game.money,g.money)
  assert.deepEqual(migrated.game.orders,g.orders)
  assert.deepEqual(migrated.game.products.slice(0,g.products.length),g.products)
  assert.equal(migrated.game.products.length,g.products.length+1)
  assert.equal(migrated.game.products.at(-1)!.id,'bread')
  assert(!migrated.game.products.at(-1)!.enabled)
  assert.deepEqual(migrated.game.inventory.sesame,{qty:250,par:250,lots:[{qty:250,expires:0}]})
  const storage=shelf(old)
  const session=openStore(storage)
  assert.equal(session.recovery,null)
  assert.deepEqual(session.initial,migrated)
  assert.equal(session.write(session.initial),'saved')
  assert.deepEqual(openStore(storage).initial,migrated)
  delete migrated.game.inventory.breadMix
  assert.equal(decodeSave(JSON.stringify(migrated)),null)
})
