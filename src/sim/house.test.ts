import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createGame,defaultHouse,setHouse,allowsLaptops,activityNow,atmosphere,validateGame} from './index'
import {respondToNoise} from './house'
import type {Guest} from './types'

test('posted rules persist and old saves retain normal service',()=>{
  const g=createGame()
  assert.ok(!g.house)
  assert.ok(validateGame(g))
  assert.equal(setHouse(g,{service:'here',tables:45,laptops:'offPeak'}),null)
  assert.deepEqual(g.house,{...defaultHouse,service:'here',tables:45,laptops:'offPeak'})
  assert.ok(validateGame(JSON.parse(JSON.stringify(g))))
  for(const [key,value] of [['service','walk'],['laptops',false],['tables','0'],['calls','never'],['sound','loud'],['unknown',0]] as const){
    const damaged=structuredClone(g)
    Object.assign(damaged.house!,{[key]:value})
    assert.equal(validateGame(damaged),false)
    const snapshot=JSON.stringify(g)
    assert.ok(setHouse(g,{[key]:value}))
    assert.equal(JSON.stringify(g),snapshot)
  }
  const hours=[7.99,8,9.99,10,11.99,12,13.99,14]
  assert.deepEqual(hours.map(h=>allowsLaptops(g,h*60)),[true,false,false,true,true,false,false,true])
})

test('a call ends and conversations shorten a reader’s stay once',()=>{
  const g=createGame()
  const guest=(customer:string,activity:Guest['activity'],party=1):Guest=>({
    customer,party,portrait:3,since:g.time,until:g.time+66,activity,
  })
  const call=guest('John','call'),reader=guest('Pearl','read')
  g.guests=[call,reader]
  assert.equal(activityNow(g,call),'call')
  g.time+=10
  assert.equal(activityNow(g,call),'phone')
  assert.equal(atmosphere(g).calls,0)
  g.guests.push(...['Amy','Grace','Lisa'].map(name=>guest(name,'chat',3)))
  assert.equal(atmosphere(g).label,'Loud')
  assert.equal(setHouse(g,{sound:'quiet'}),null)
  const quieter=atmosphere(g).noise
  assert.ok(quieter<1)
  assert.equal(setHouse(g,{sound:'social'}),null)
  respondToNoise(g)
  assert.ok(reader.until<g.time+18)
  assert.equal(g.log.length,1)
  const end=reader.until
  respondToNoise(g)
  assert.equal(reader.until,end)
  assert.equal(g.log.length,1)
})
