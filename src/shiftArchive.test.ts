import {test} from 'node:test'
import assert from 'node:assert/strict'
import {decodeSave,fresh,key,openStore,type Save} from './state'
import {chooseEvent,hire,nextDay,openDay,tick,type Game} from './sim'
import {ledger} from './sim/common'
import {portraitRoster} from './sim/customers'

function morning(day=15){
  const s=fresh(23),g=s.game
  s.stage='play'
  g.day=day
  for(const stock of Object.values(g.inventory))for(const lot of stock.lots)if(lot.expires)lot.expires+=day-1
  g.today=ledger(day)
  g.history=Array.from({length:day-1},(_,i)=>ledger(i+1))
  g.brand.name='Jo & 藤 🌿'
  assert.equal(hire(g,'jo'),null)
  // Keep the order deliberately different from the base roster. Old
  // saves have no persona, milk or other preferences in their visits.
  for(const {name} of portraitRoster().slice(0,160).reverse()){
    g.regulars[name]=1
    g.visits[name]={day:day-1,rating:4,favorite:'latte-hot'}
  }
  return s
}
function shelf(data:string){
  return {data,denied:false,count:0,
    getItem(k:string){assert.equal(k,key);return this.data},
    setItem(k:string,text:string){
      assert.equal(k,key)
      if(this.denied)throw Error('QuotaExceededError')
      this.count++
      this.data=text
    },
  }
}
function step(g:Game){
  if(g.event)assert.equal(chooseEvent(g,g.event.options.findIndex(o=>!o.cost)),null)
  tick(g,20)
}
function match(actual:Save,expected:Save){
  // The simulation relies on guest insertion order as well as exact values.
  assert.deepEqual(Object.keys(actual.game.visits),Object.keys(expected.game.visits))
  assert.deepEqual(JSON.parse(JSON.stringify(actual)),JSON.parse(JSON.stringify(expected)))
}

test('a shop can cross the second week, reload during service and keep every appointment, ledger and guest',()=>{
  const opening=morning(14),store=shelf(JSON.stringify(opening))
  let tab=openStore(store),s=tab.initial
  const control=structuredClone(opening)
  function checkpoint(){
    assert.equal(tab.write(s),'saved')
    const before=store.count
    tab=openStore(store)
    assert.equal(tab.recovery,null)
    s=tab.initial
    match(s,control)
    const exporting=JSON.stringify(s)
    assert.ok(!('archive' in JSON.parse(exporting)))
    match(decodeSave(exporting)!,control)
    assert.equal(tab.write(s),'saved')
    assert.equal(store.count,before,'reload did not rewrite identical work')
  }
  for(let i=0;i<3;i++){
    checkpoint()
    assert.equal(!!JSON.parse(store.data).archive,i!==0)
    for(const copy of [s,control])assert.equal(openDay(copy.game),null)
    let count=0
    while(control.game.phase!=='report'){
      step(s.game);step(control.game)
      if(++count%3===0)checkpoint()
      assert.ok(count<100)
    }
    checkpoint()
    assert.equal(s.game.history.length,14+i)
    for(const copy of [s,control])assert.equal(nextDay(copy.game),null)
  }
  checkpoint()
})

test('a returning guest can revise today’s rating and a different café can replace the same day',()=>{
  const first=morning(),store=shelf(JSON.stringify(first))
  const tab=openStore(store),s=tab.initial
  assert.equal(tab.write(s),'saved')
  const visit=s.game.visits.Ivy
  visit.day=s.game.day
  visit.rating=3
  s.game.regulars.Ivy++
  assert.equal(tab.write(s),'saved')
  visit.rating=5
  assert.equal(tab.write(s),'saved')
  match(openStore(store).initial,s)
  const other=morning()
  other.game.visits.Ivy.rating=1
  other.game.history[5].sales=37.75
  assert.equal(tab.write(other,true),'saved')
  match(openStore(store).initial,other)
})

test('quota failure retains the old bytes and a stale tab cannot write over a completed sale',()=>{
  const store=shelf(JSON.stringify(morning()))
  const a=openStore(store),b=openStore(store),prior=store.data
  store.denied=true
  a.initial.game.money++
  assert.equal(a.write(a.initial),'unavailable')
  assert.equal(store.data,prior)
  store.denied=false
  assert.equal(a.write(a.initial),'saved')
  const changed=store.data
  assert.ok(changed.length<prior.length)
  assert.equal(b.write(b.initial),'conflict')
  assert.equal(b.write(fresh(),true),'conflict')
  assert.equal(store.data,changed)
  const c=openStore(store)
  assert.equal(openDay(c.initial.game),null)
  step(c.initial.game)
  assert.equal(c.write(c.initial),'saved')
  assert.equal(a.write(a.initial),'conflict')
  match(openStore(store).initial,c.initial)
})

test('truncated, overlong and damaged archives stay protected on load',()=>{
  const store=shelf(JSON.stringify(morning()))
  const original=openStore(store)
  assert.equal(original.write(original.initial),'saved')
  const packed=JSON.parse(store.data)
  const {data,length}=packed.archive
  for(const archive of [
    {data:data.slice(0,-4),length},{data,length:length-1},{data,length:length+1},
    {data,length:32*1024*1024},{data:'??',length},{data,length:0},null,
  ]){
    const invalid=JSON.stringify({...packed,archive}),storage=shelf(invalid)
    const tab=openStore(storage)
    assert.equal(tab.recovery,invalid)
    assert.equal(tab.write(tab.initial),'protected')
    assert.equal(storage.data,invalid)
  }
  const corrupt=Buffer.from(data,'base64')
  corrupt[corrupt.length-1]^=1
  packed.archive.data=corrupt.toString('base64')
  assert.equal(decodeSave(JSON.stringify(packed)),null)
})
