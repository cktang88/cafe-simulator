import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {sunVolume} from './sunBounce'
import {solarGrid,solarPoints,solarStride,solarKeys,sunPosition} from './solarGrid'
import {sunlight} from './daylight'

test('the sun crosses the corner without reversing or leaving the shadow frustum',()=>{
  for(const day of [1,15,29,43]){
    let yaw=-Infinity
    for(let hour=5;hour<=21;hour+=.25){
      const p=new T.Vector3(...sunPosition(hour,sunlight(day,hour).high)).multiplyScalar(3.8)
      assert(p.length()>21&&p.length()<28)
      assert(Math.atan2(p.z,p.x)>yaw)
      yaw=Math.atan2(p.z,p.x)
    }
  }
})

test('only the active solar volume reaches the GPU, in wall coordinates with linear time blending',()=>{
  const input=readFileSync('public/mat/sunlight.bin')
  const {width,height,depth}=solarGrid
  assert.equal(input.length,solarStride*solarKeys.length)
  assert.throws(()=>sunVolume(input.subarray(1)),/Incomplete/)
  const {map,set,dispose}=sunVolume(input)
  const pixels=map.image.data!
  assert.equal(pixels.length,solarPoints*24)
  assert.equal(map.image.width,width*6)
  assert.equal(map.image.height,height)
  assert.equal(map.image.depth,depth)
  assert.equal(map.minFilter,T.LinearFilter)
  set(5)
  const first=map.version
  set(5.5)
  assert.equal(map.version,first)
  set(7.5)
  assert.equal(map.version,first+1)
  set(7.5)
  assert.equal(map.version,first+1)
  for(let i=0;i<solarPoints;i+=width)for(let x=0;x<width;x++)for(let k=0;k<6;k++){
    const p=((i+x)*6+k)*3
    const q=(i*6+x+k*width)*4
    assert.equal(pixels[q+3],255)
    for(let c=0;c<3;c++)assert.equal(pixels[q+c],Math.round((2*input[p+c+solarStride]+input[p+c+2*solarStride])/3))
  }
  set(23)
  assert.equal(pixels[0],input.at(-solarStride))
  let released=0
  map.addEventListener('dispose',()=>released++)
  dispose()
  assert.equal(released,1)
})

test('bounced sun varies in both direction and color across the day',()=>{
  const input=readFileSync('public/mat/sunlight.bin')
  const probes=solarKeys.map((_,i)=>input.subarray(i*solarStride,(i+1)*solarStride))
  const cell=(13*solarGrid.height+3)*solarGrid.width+9
  // At the register, a sunlit floor returns more energy upward than
  // the dark ceiling sends down to the crown of a head.
  const sample=(key:number,k:number,c=0)=>probes[key][(cell*6+k)*3+c]
  assert(sample(1,3)>sample(1,2))
  assert(sample(1,3,0)>sample(1,3,2))
  for(let i=1;i<probes.length;i++)assert(!probes[i].equals(probes[i-1]))
})
