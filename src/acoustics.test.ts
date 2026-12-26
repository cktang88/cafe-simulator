import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createGame} from './sim/game'
import {setHouse} from './sim/house'
import type {Guest,Order} from './sim/types'
import {roomMix,fieldFor,listenFrom,direction,layers,tableGains} from './acoustics'

const guest=(activity:Guest['activity'],chairs=['7-0']):Guest=>({
  activity,chairs,portrait:3,customer:'Ruby',party:chairs.length,until:512,since:420,
})
const floor=()=>{const g=createGame();g.phase='open';return g}

test('walking, seated and busy guests follow the available pose, including when held',()=>{
  const g=floor()
  g.guests=[guest('laptop')]
  const person={visible:true,userData:{customer:'Ruby',activity:'moving',pastime:'laptop',tableVoice:0,checking:false,drinking:0,typing:1}}
  const gain=(moving=true)=>fieldFor(roomMix(g,'floor'),'typing',undefined,tableGains([person],moving)).gain
  assert.equal(gain(),0)
  person.userData.activity='seated'
  assert.ok(gain()>.5)
  person.userData.typing=0
  assert.equal(gain(),0)
  assert.ok(gain(false)>.5)
  person.userData.typing=1
  person.userData.drinking=1
  assert.ok(gain()<.1)
  assert.ok(gain(false)>.5)
  person.userData.drinking=0
  person.userData.checking=true
  assert.equal(gain(),0)
  person.userData.checking=false
  person.userData.pastime='call'
  g.guests[0].activity='call'
  const caller=roomMix(g,'floor')
  const field=(moving=true)=>fieldFor(caller,'call',undefined,tableGains([person],moving))
  const still=field(false)
  assert.ok(field().gain<still.gain*.1)
  person.userData.tableVoice=.78
  assert.deepEqual(field(),still)
  person.userData.tableVoice=0
  person.visible=false
  assert.deepEqual(field(),still)
  assert.deepEqual(fieldFor(caller,'call',undefined,tableGains([],true)),still)
})

test('a silent actor cannot pan the other table and a speaking partner takes over',()=>{
  const g=floor()
  g.decor.layout[4]='bistro'
  g.guests=[guest('chat',['4-0','4-1']),{...guest('chat',['7-0','7-1']),customer:'Jo'}]
  const party=roomMix(g,'floor')
  const actor=(customer:string,tableVoice:number,activity='seated')=>({visible:true,userData:{customer,activity,pastime:'chat',tableVoice}})
  const one=tableGains([actor('Ruby',.74),actor('Jo',0,'moving')],true)
  const two=tableGains([actor('Ruby',.74),actor('Jo',0),actor('Jo',.74)],true)
  assert.ok(fieldFor(party,'conversation',undefined,one).pan<-.2)
  assert.equal(two.get('Jo'),1)
  assert.ok(Math.abs(fieldFor(party,'conversation',undefined,two).pan)<.002)
})

test('visiting one party quiets both its speaker and their friends without muting the next table',()=>{
  const person=(customer:string,checking=false,interrupted=false)=>({visible:true,userData:{
    customer,checking,interrupted,activity:'seated',pastime:'chat',tableVoice:.73,
  }})
  for(const moving of [true,false]){
    const gains=tableGains([person('Mei',true),person('Mei',false,true),person('Ivy')],moving)
    assert.equal(gains.get('Mei'),0)
    assert.equal(gains.get('Ivy'),1)
  }
})

test('a takeout ticket, reserved laptop, caller, and active laptop have different sound',()=>{
  const g=floor()
  g.orders.push({status:'waiting',takeaway:true} as Order)
  const one=roomMix(g,'floor').levels
  assert.equal(one.conversation+one.call+one.typing+one.room,0)
  Object.assign(g.orders[0],{takeaway:false,activity:'laptop',chairs:['6-0']})
  assert.equal(roomMix(g,'floor').levels.typing,0)
  g.orders=[]
  g.guests.push(guest('call'))
  const caller=roomMix(g,'floor').levels
  assert.ok(caller.call>.5)
  assert.equal(caller.room+caller.conversation,0)
  g.time+=11
  assert.equal(roomMix(g,'floor').levels.call,0)
  g.time-=11
  assert.equal(setHouse(g,{calls:'outside'}),null)
  assert.equal(roomMix(g,'floor').levels.call,0)
  g.guests=[guest('laptop')]
  assert.ok(roomMix(g,'floor').levels.typing>.5)
  g.guests[0].shortened=true
  assert.equal(roomMix(g,'floor').levels.typing,0)
})

test('the same table moves across the stereo image as the camera turns',()=>{
  const g=floor()
  g.guests.push(guest('laptop'))
  const mix=roomMix(g,'floor'),eye={x:0,z:-4}
  const forward=listenFrom('floor',eye,{x:0,z:-1})
  const reverse=listenFrom('floor',eye,{x:0,z:24})
  const right=fieldFor(mix,'typing',forward)
  const left=fieldFor(mix,'typing',reverse)
  assert.ok(right.pan>.6&&left.pan<-.6)
  const table=mix.sources.typing[0]
  const near=direction(listenFrom('floor',{x:table.x,z:table.z+1},forward.front),table)
  const far=direction(listenFrom('floor',{x:table.x,z:table.z+8},forward.front),table)
  assert.ok(near.gain>2*far.gain&&near.cutoff>far.cutoff)
  const behind=direction(listenFrom('floor',{x:table.x,z:table.z-1},forward.front),table)
  assert.ok(behind.cutoff<near.cutoff/2)
  assert.equal(direction(listenFrom('floor',table,{x:0,z:0}),table).pan,0)
})

test('opposite tables, angled chairs, privacy and changes in volume affect the heard direction',()=>{
  const g=floor()
  g.decor.layout[4]='bistro'
  g.guests=[guest('chat',['4-0','4-1']),guest('chat',['7-0','7-1'])]
  const start=roomMix(g,'floor')
  assert.ok(Math.abs(fieldFor(start,'conversation').pan)<.002)
  g.guests[0].lowVoices=true
  const low=roomMix(g,'floor')
  assert.ok(fieldFor(low,'conversation').pan>.19)
  assert.ok(low.levels.conversation<start.levels.conversation)
  setHouse(g,{sound:'quiet'})
  const quiet=roomMix(g,'floor')
  assert.ok(quiet.levels.conversation<low.levels.conversation*.66)
  g.guests=[guest('laptop')]
  const chair=roomMix(g,'floor').sources.typing[0]
  g.decor.pieces=g.decor.layout.map((_,i)=>i===7?{turns:1}:null)
  assert.notDeepEqual(roomMix(g,'floor').sources.typing[0],chair)
  delete g.guests[0].chairs
  assert.equal(fieldFor(roomMix(g,'floor'),'typing').pan,0)
})

test('back rooms muffle the floor, weather follows the windows, and pausing ducks ambience without changing saves',()=>{
  const g=floor()
  g.weather='Rain'
  g.guests=[guest('chat',['6-0','6-1']),guest('call'),guest('laptop',['1-0'])]
  const snapshot=JSON.stringify(g)
  const mix=roomMix(g,'floor')
  for(const place of ['kitchen','stock']){
    const back=roomMix(g,place)
    for(const track of ['conversation','room','typing','call'] as const){
      assert.ok(back.levels[track]<mix.levels[track]*.21)
      assert.ok(fieldFor(back,track).cutoff<1750)
    }
  }
  const near=listenFrom('floor',{x:-2,z:-7.8},{x:0,z:-1})
  assert.ok(fieldFor(mix,'shower',near).gain>fieldFor(mix,'shower').gain)
  for(const focus of ['paused','office','talk','prep'] as const){
    const levels=roomMix(g,'floor',focus).levels
    for(const layer of layers)assert.ok(levels[layer]>0&&levels[layer]<mix.levels[layer])
  }
  assert.equal(JSON.stringify(g),snapshot)
  g.phase='report'
  g.weather='Sunny'
  const levels=roomMix(g,'floor').levels
  assert.equal(levels.conversation+levels.room+levels.typing+levels.call+levels.shower,0)
})
