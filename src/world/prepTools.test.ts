import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import * as T from 'three'
import {instrument,type Tool} from './prepTools'

test('portable bar tools reuse the measured equipment geometry without sharing transforms',()=>{
  const tools:Tool[]=['basket','filterCone','infusion','citrus','sieve','whisk','scoop','kettle','bowl','pitcher','scale']
  for(const name of tools) {
    const one=instrument(name),two=instrument(name)
    const bounds=new T.Box3().setFromObject(one,true)
    const span=bounds.getSize(new T.Vector3()).length()
    assert(span>.08&&span<.41,name)
    one.position.y+=.1
    assert.equal(two.position.y,0)
    for(const [i,obj] of one.children.entries()) {
      assert(obj instanceof T.Mesh)
      assert.equal(obj.geometry,(two.children[i] as T.Mesh).geometry)
      assert.equal(obj.userData.shared,true)
      assert(obj.geometry.attributes.position.array.every(Number.isFinite))
    }
  }
})
