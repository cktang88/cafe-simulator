import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame,hire,openDay,closeDay,dismissOrder,nextDay,setHouse,tick,chooseEvent,validateGame} from './index'
import {forecastCopy} from './forecastCopy'
import {respondToNoise} from './house'
import {portraitRoster} from './customers'

test('a preview can change a seated reader’s review without changing the real ledger',()=>{
  const g=createGame(7)
  g.today.ratings=[5]
  g.visits.Pearl={favorite:'latte-hot',rating:5,day:1}
  g.regulars.Pearl=1
  g.guests=[{customer:'Pearl',portrait:12,party:1,activity:'read',ratingIndex:0,until:g.time+66}]
  for(const customer of ['Amy','Grace','Lisa'])g.guests.push({customer,portrait:3,activity:'chat',party:3,until:g.time+66})
  setHouse(g,{sound:'social'})
  const before=structuredClone(g)
  const forecast=forecastCopy(g,'service')
  respondToNoise(forecast)
  assert.equal(forecast.visits.Pearl.rating,5)
  assert.ok(forecast.guests[0].noiseAt)
  forecast.time=forecast.guests[0].noiseAt
  respondToNoise(forecast)
  assert.equal(forecast.visits.Pearl.rating,4)
  assert.equal(forecast.today.ratings[0],4)
  assert.deepEqual(g,before)
})

test('long walk-in previews keep the exact sequence and leave repeat counts and preferences alone',()=>{
  const g=createGame(17)
  for(const {name} of portraitRoster().slice(0,180).reverse()){
    g.regulars[name]=3
    g.visits[name]={day:1,rating:4,favorite:'latte-hot'}
    Object.freeze(g.visits[name])
  }
  assert.equal(openDay(g),null)
  for(const order of [...g.orders])assert.equal(dismissOrder(g,order.id),null)
  assert.equal(closeDay(g),null)
  assert.equal(nextDay(g),null)
  assert.equal(hire(g,'jo'),null)
  assert.equal(openDay(g),null)
  assert.ok(validateGame(g))
  const control=structuredClone(g)
  const copy=forecastCopy(g,'service')
  const expected=structuredClone({...g,history:[],log:[]})
  for(const s of [copy,expected]){
    let steps=0
    while(s.phase!=='report'){
      assert.ok(++steps<100)
      if(s.event)assert.equal(chooseEvent(s,s.event.options.findIndex(o=>!o.cost)),null)
      tick(s,1200)
    }
  }
  assert.ok(copy.today.served>20)
  assert.deepEqual(copy,expected)
  assert.deepEqual(g,control)
})
