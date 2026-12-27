import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {join} from './join'

test('static assembly preserves indexed and nonindexed pieces, seams, paint and transformed normals',()=>{
 const a=new T.BoxGeometry(),b=new T.SphereGeometry(.2,12,8).toNonIndexed()
 const parts=[a,b,a]
 for(const g of parts){
   const values=new Uint8Array(g.attributes.position.count*3).fill(g===a?61:210)
   g.setAttribute('color',new T.BufferAttribute(values,3,true))
 }
 const original=a.attributes.position.array.slice()
 const matrices=parts.map((_,i)=>new T.Matrix4().makeRotationY(.4321*i)
   .scale(new T.Vector3(.7,.8,.9)).setPosition(i+1,3.25,5))
 const reference=mergeGeometries(parts.map((g,i)=>{
   const copy=new T.BufferGeometry().copy(g)
   if(!copy.index)copy.setIndex(Array.from({length:copy.attributes.position.count},(_,i)=>i))
   return copy.applyMatrix4(matrices[i])
 }))
 const out=join(parts,matrices)!
 assert.deepEqual(a.attributes.position.array,original)
 assert.deepEqual(out.index!.array,reference.index!.array)
 for(const key of ['position','normal','uv','color']){
    assert.deepEqual(out.attributes[key].array,reference.attributes[key].array)
    assert.equal(out.attributes[key].normalized,reference.attributes[key].normalized)
 }
})

test('the highest 16 bit index never becomes a primitive restart',()=>{
 function strip(count:number){
    const geometry=new T.BufferGeometry()
    return geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(count*3),3))
 }
 const g=strip(65532)
 assert.ok(join([g,strip(3)])!.index!.array instanceof Uint16Array)
 const index=join([g,strip(6)])!.index!.array
 assert.ok(index instanceof Uint32Array)
 assert.deepEqual([...index.slice(-3)],[65535,65536,65537])
})

test('incompatible inputs stay separate and keep their morph targets',()=>{
 const a=new T.PlaneGeometry(),b=new T.PlaneGeometry()
 a.deleteAttribute('uv')
 assert.equal(join([a,b]),undefined)
 b.deleteAttribute('uv')
 b.morphAttributes.position=[b.attributes.position]
 assert.equal(join([a,b]),undefined)
})
