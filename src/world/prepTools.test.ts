import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import * as T from 'three'
import {filterPaper,instrument,type Tool} from './prepTools'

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

test('the filter wicks coffee independently of the shared dry paper and retains its pour position',()=>{
  const cup=instrument('filterCone'),other=instrument('filterCone')
  cup.position.set(.1,.16,.063)
  cup.rotation.y=.29
  const live=new T.Group()
  const wet=filterPaper(cup,live)
  const paper=live.children[0] as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  assert.equal(paper.name,'prep-filterCone / dry')
  assert(paper.userData.localPaint)
  assert.notEqual(paper.material,(other.getObjectByName(paper.name) as T.Mesh).material)
  assert(paper.position.distanceTo(cup.position)<1e-7)
  const shader={uniforms:{} as Record<string,T.IUniform>,vertexShader:'',fragmentShader:''}
  Reflect.apply(paper.material.onBeforeCompile,paper.material,[shader,{}])
  wet(.45)
  assert.equal(shader.uniforms.wetting.value,.45)
  wet(2)
  assert.equal(shader.uniforms.wetting.value,1)
  paper.material.dispose()
})
