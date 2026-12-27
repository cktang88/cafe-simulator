import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import {dispose} from './build'
import {decodeGrips,decodeServiceGrips,hold} from './prepGrip'
import {OwnerHand} from './ownerHand'

for(const [name,decode] of [['grip',decodeGrips],['service',decodeServiceGrips]] as const){
  const data=readFileSync('public/bar/'+name+'.mesh')
  decode(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength) as ArrayBuffer)
}

test('turning a wrist bends the cotton sleeve without stretching it or moving the other arm',()=>{
  const root=new T.Group()
  const a=new OwnerHand(root,'handle',1)
  const b=new OwnerHand(root,'handle',-1)
  assert.notEqual(a.sleeve.geometry,b.sleeve.geometry)
  assert.equal(a.cuff.geometry,b.cuff.geometry)
  const other=b.sleeve.geometry.attributes.position
  const original=other.array.slice()
  const point=new T.Vector3(),normal=new T.Vector3()
  for(const target of [[.02,1.14,.25],[.327,1.34,.658],[-.12,1.5,.531]]){
    a.grasp(new T.Vector3(...target))
    root.updateMatrixWorld()
    const {position:p,normal:n}=a.sleeve.geometry.attributes
    const version=(p as T.BufferAttribute).version
    a.grasp(new T.Vector3(...target))
    assert.equal((p as T.BufferAttribute).version,version)
    const wrist=a.cuff.getWorldPosition(new T.Vector3())
    const start=a.sleeve.getWorldPosition(new T.Vector3())
    assert(start.distanceTo(wrist)<1e-6)
    assert.equal(a.sleeve.scale.y,1)
    let bends=0
    for(let i=0;i<p.count;i++){
      point.fromBufferAttribute(p,i)
      if(point.y>400&&Math.hypot(point.x,point.z)>125)bends++
      assert(point.length()<1260)
      assert(Math.abs(normal.fromBufferAttribute(n,i).length()-1)<.005)
    }
    assert(bends>0)
    assert.deepEqual(other.array,original)
  }
  let released=0
  a.sleeve.geometry.addEventListener('dispose',()=>released++)
  b.sleeve.geometry.addEventListener('dispose',()=>released++)
  a.cuff.geometry.addEventListener('dispose',()=>assert.fail('shared cuff released'))
  dispose(root)
  assert.equal(released,2)
})

test('the glove cuff stays inside the rib and the separate manual grips stay untouched',()=>{
  const root=new T.Group()
  const plain=hold(root,'glass',0,0,0,0)!.children[0] as T.Mesh
  const a=new OwnerHand(root,'glass',1),b=new OwnerHand(root,'glass',-1)
  const glove=a.hand.children[0] as T.Mesh
  const twin=b.hand.children[0] as T.Mesh
  assert.equal(glove.geometry,twin.geometry)
  assert.notEqual(glove.geometry,plain.geometry)
  const before=plain.geometry.attributes.position
  const {position,normal}=glove.geometry.attributes
  const point=new T.Vector3()
  let end=0
  for(let i=0;i<position.count;i++){
    const original=point.fromBufferAttribute(before,i).clone()
    end=Math.max(end,original.z)
    point.fromBufferAttribute(position,i)
    assert(point.z<130)
    if(original.z<95)assert.equal(point.distanceTo(original),0)
    assert(Math.abs(point.fromBufferAttribute(normal,i).length()-1)<.02)
  }
  assert(end>145)
})
