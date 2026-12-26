import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {packing} from './packing'

test('a reader notices a sound once, waits for busy hands, then closes the book',()=>{
  const play=packing(true,4),target=new T.Vector3()
  const event={prop:'read',angle:-1.1,immediate:false} as const
  play.step(1.4,true,event)
  assert.equal(play.glance,0)
  play.step(.68,false,event)
  assert.equal(play.glance,1)
  assert.equal(play.grasp,0)
  play.aim(target,event.angle,.75,.36)
  assert.ok(target.x<-.5&&target.y>1.27)
  play.step(1.27,false,event)
  assert.equal(play.glance,0)
  assert.equal(play.grasp,1)
  const open=play.fold
  assert.ok(open>0&&open<1)
  play.step(.76,true,event)
  play.step(0,false,event)
  assert.equal(play.fold,open)
  play.step(1.16,false,event)
  assert.equal(play.fold,1)
  play.step(10,false,event)
  assert.equal(play.fold,1)
  play.step(0,false,undefined)
  assert.equal(play.grasp,0)
  assert.equal(play.fold,0)
})

test('a saved or reduced-motion worker is already packed up',()=>{
  const play=packing(false,2)
  play.step(0,false,{prop:'laptop',angle:.8,immediate:true})
  assert.equal(play.glance,0)
  assert.equal(play.grasp,1)
  assert.equal(play.fold,1)
})
