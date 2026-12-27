import * as T from 'three'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Stage} from './lens'
import {relight} from './daylight'
import {hangLamps} from './pendantLight'
import {oak} from '../sim/design'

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


test('a cached studio and service room retain separate fixture and task-light settings',()=>{
  const service=new Stage(),studio=new Stage()
  const golden=new T.DirectionalLight(),white=new T.DirectionalLight()
  hangLamps(service,golden,{...oak,taskLight:0,bulb:2200,brightness:15,drop:1520,diameter:180})
  hangLamps(studio,white,{...oak,taskLight:100,bulb:5000,brightness:160,drop:920,diameter:460})
  assert.equal(service.config.taskLight.value,0)
  assert.equal(studio.config.taskLight.value,1)
  assert.ok(service.config.lampTint.value.b<studio.config.lampTint.value.b)
  assert.equal(service.config.lampSettings.value.x,-.44)
  assert.equal(studio.config.lampSettings.value.x,.16)
  assert.equal(service.config.lampSettings.value.z,.15)
  assert.equal(studio.config.lampSettings.value.z,1.6)
  assert.ok(golden.intensity<white.intensity)
  assert.ok(golden.color.equals(service.config.lampTint.value))
})

test('longer summer service, early winter dusk and an identical first morning the next year',async()=>{
  const {sunlight}=await import('./daylight')
  for(const hour of [5,7,12,18,20]){
    assert.deepEqual(sunlight(1,hour),sunlight(57,hour))
  }
  assert.ok(sunlight(15,12).high>sunlight(43,12).high*1.6)
  assert.ok(sunlight(15,6).level>sunlight(43,6).level)
  assert.ok(sunlight(15,19).level>.8)
  assert.equal(sunlight(43,19).level,0)
  for(let day=1;day<=56;day++)for(let h=5;h<=23;h+=.5){
    const {high,level}=sunlight(day,h)
    assert.ok(high>=0&&high<=1.12&&level>=0&&level<=1)
  }
})
test('solar light replaces general fill in sun and leaves the night and fallback unchanged',()=>{
  const room=new Stage()
  const lamps={sun:new T.DirectionalLight(),sky:new T.HemisphereLight(),bounce:new T.DirectionalLight()}
  function light(hour:number,weather:'Sunny'|'Overcast',map:T.Data3DTexture|null){
    room.config.solarMap.value=map
    relight(room,lamps,hour,weather)
    return [lamps.sky.intensity,room.scene.environmentIntensity]
  }
  const volume=new T.Data3DTexture()
  assert.deepEqual(light(22,'Sunny',null),light(22,'Sunny',volume))
  assert.deepEqual(light(12,'Overcast',null),light(12,'Overcast',volume))
  const fallback=light(12,'Sunny',null)
  assert(light(12,'Sunny',volume).every((value,i)=>value<fallback[i]))
  volume.dispose()
})
