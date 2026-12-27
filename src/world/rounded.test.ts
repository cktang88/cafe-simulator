import test from 'node:test'
import assert from 'node:assert/strict'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {rounded} from './rounded'

test('prepared fillet profiles match every vertex, normal, UV seam and face range',()=>{
 for(const detail of [1,2] as const){
   for(const [w,h,d,r] of [[.15,.26,.07,.01],[.17,.1,.055,.12],[100,15,48,2.4],[34,34,34,17],[3,1,5,.013]]){
     const source=new RoundedBoxGeometry(w,h,d,detail,r)
     const shape=rounded(w,h,d,r,detail)
     assert.equal(shape.index,source.index)
     assert.deepEqual(shape.groups,source.groups)
     for(const name of ['position','normal','uv']){
       assert.deepEqual(shape.attributes[name].array,source.attributes[name].array)
     }
   }
 }
})

test('painting and transforming one tool does not alter future fillets',()=>{
 const make=()=>rounded(.1,.3,.12,.04)
 const old=make(),other=make()
 old.rotateY(.81)
 old.attributes.uv.setXY(0,.8,.8)
 for(const name of ['position','normal','uv']){
   assert.notDeepEqual(other.attributes[name].array,old.attributes[name].array)
   assert.deepEqual(other.attributes[name].array,make().attributes[name].array)
 }
})
