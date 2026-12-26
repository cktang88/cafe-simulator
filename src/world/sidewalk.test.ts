import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {pavementAt,streetModels,walkDistance,walkingRoute} from './sidewalk'
import {curbTrees,distant} from './streetTrees'

test('walkers clear the lanterns, cycle rack, shop displays and trees in both directions',()=>{
  for(const reverse of [true,false]){
    let prev=pavementAt(0,reverse)
    for(let d=.01;d<walkDistance(reverse);d+=.01){
      const p=pavementAt(d,reverse)
      const {x,y,z}=p
      assert.ok(y>=-.154&&y<=-.014)
      assert.ok(x<16.31&&z> -18.38)
      for(const [u,,v] of [...curbTrees,...distant]){
        const turn=u>7&&u<15
        const clearance=Math.hypot(Math.max(0,Math.abs(x-u)-(turn?.397:.644)),
                                   Math.max(0,Math.abs(z-v)-(turn?.644:.397)))
        assert.ok(clearance>.211,'tree '+u+' '+v+' at '+[x,z,clearance])
      }
      for(const [u,v] of [[-1.64,-16.52],[14.55,-5.76],[7.45,-.68],[5.437,-10.37]]){
        assert.ok(Math.hypot(u-x,v-z)>.414)
      }
      if(Math.abs(x+.56)<1.61)assert.ok(z< -17.03)
      if(y<-.081)assert.ok(Math.abs(x-6.58)<.89||Math.abs(z+9.79)<.85,'painted crossing')
      const heading=Math.atan2(x-prev.x,z-prev.z)
      assert(Math.abs(Math.sin(heading-p.yaw))<.035)
      assert(Math.cos(heading-p.yaw)>0)
      assert(Math.abs(Math.hypot(x-prev.x,z-prev.z)-.01)<.000003)
      prev=p
    }
  }
})

test('umbrella ribs pass one another, the curb lamps and the tree trunks',()=>{
  // Pole position at the bottom of the canopy in the walker’s frame.
  function center(d:number,reverse:boolean){
    const {x,z,yaw}=pavementAt(d,reverse)
    return [x-.17*Math.cos(yaw)+.126*Math.sin(yaw),
            z+.17*Math.sin(yaw)+.126*Math.cos(yaw)]
  }
  for(const reverse of [true,false]){
    for(let d=0;d<walkDistance(reverse);d+=.051){
      const [x,z]=center(d,reverse)
      assert.ok(x<16.21&&z> -18.26)
      for(const [u,,v] of [...curbTrees,...distant])assert.ok(Math.hypot(x-u,z-v)>.615)
      for(const [u,v] of [[-1.64,-16.52],[14.55,-5.76],[7.45,-.68],[5.437,-10.37]]){
        assert.ok(Math.hypot(u-x,v-z)>.547)
      }
      const opposite=walkDistance(!reverse)-d
      for(let q=opposite-2;q<opposite+2;q+=.079){
        const [u,v]=center(q,!reverse)
        assert.ok(Math.hypot(x-u,z-v)>.925)
      }
    }
  }
})

test('opposing pedestrian streams keep distinct lanes and do not consume simulation randomness',()=>{
  for(let day=1;day<=30;day++)for(let second=0;second<720;second+=.5){
    for(let i=0;i<2;i++){
      const route=walkingRoute(day,second,i)
      const next=walkingRoute(day,second,i+2)
      const other=walkingRoute(day,second,1-i)
      assert.notEqual(next.id,route.id)
      assert.notEqual(other.id,route.id)
      assert.ok(Math.abs(next.distance-route.distance)>17)
      const p=pavementAt(route.distance,route.reverse)
      if(route.distance>walkDistance(route.reverse))continue
      const q=pavementAt(walkDistance(!route.reverse)-route.distance,!route.reverse)
      assert.ok(Math.hypot(q.x-p.x,q.z-p.z)>.63)
      assert.ok(streetModels.includes(route.id))
      assert.deepEqual(walkingRoute(day,second,i),route)
    }
  }
})

test('distant silhouettes each fit one draw and use a reduced walk clip',()=>{
  const file=(name:string)=>{
    const b=readFileSync('public/people/'+name+'.glb')
    assert.equal(b.readUInt32LE(8),b.length)
    assert.ok(b.length<104000)
    return JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString())
  }
  for(const id of streetModels){
    const model=file('walker'+id)
    assert.equal(model.meshes.length,1)
    const [{indices,attributes}]=model.meshes[0].primitives
    assert.ok(model.accessors[indices].count<=3*2000)
    assert.equal(model.materials.length,1)
    const vertices=model.accessors[attributes.POSITION].count
    for(const k of Object.keys(attributes))assert.equal(model.accessors[attributes[k]].count,vertices)
  }
  for(const rig of ['m','f']){
    const {animations}=file('walk-'+rig)
    assert.equal(animations.length,1)
    assert.equal(animations[0].name,'walk')
  }
})
