import * as T from 'three'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Stage} from './lens'
import {relight} from './daylight'

test('morning rays sweep across the floor and leave interior lighting after sunset',()=>{
  const room=new Stage()
  room.scene.background=new T.Color()
  const lamps={sun:new T.DirectionalLight(),sky:new T.HemisphereLight(),bounce:new T.DirectionalLight()}
  relight(room,lamps,7,'Sunny')
  const high=lamps.sun.intensity
  const env=room.scene.environmentIntensity
  const morning=lamps.sun.position.clone()
  assert(morning.z<0&&high>8)
  relight(room,lamps,12,'Sunny')
  assert(lamps.sun.position.y>morning.y)
  relight(room,lamps,16.5,'Sunny')
  assert(lamps.sun.position.z>0)
  relight(room,lamps,7,'Rain')
  assert(lamps.sun.intensity<high*.15)
  assert.equal(room.config.rain.value,1)
  relight(room,lamps,21,'Cold')
  assert.equal(room.config.night.value,1)
  assert.equal(room.config.rain.value,0)
  assert.equal(lamps.sun.intensity,0)
  assert(room.scene.environmentIntensity<env&&room.scene.environmentIntensity>.2)
  relight(room,lamps,7,'Sunny',true)
  assert.equal(lamps.sun.intensity>0,true)
  assert.equal(room.scene.environmentIntensity<env,true)
  assert.equal(room.config.night.value>0,true)
})
