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
