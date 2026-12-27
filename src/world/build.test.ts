import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {batch,dispose,shape} from './build'

test('static batches copy a shared procedural mesh without rebuilding or moving its source',()=>{
  let starts=0
  class Profile extends T.BoxGeometry {
    constructor(){
      super(.35,.72,.48,2)
      starts++
    }
  }
  const source=new Profile()
  const positions=source.attributes.position.array.slice()
  const material=new T.MeshStandardMaterial()
  const root=new T.Group()
  root.position.set(4,.8,-.45)
  const a=shape(root,source,material,-.8,1,.12)
  const b=shape(root,source,material,1,.25,.33)
  b.rotation.y=.8
  b.scale.set(.83,1.15,.6)
  batch(root)
  assert.equal(starts,1)
  assert.equal(root.children.length,1)
  const merged=(root.children[0] as T.Mesh).geometry
  assert.deepEqual(source.attributes.position.array,positions)
  const offset=source.attributes.position.count
  assert.equal(merged.index?.count,source.index!.count*2)
  for(const [index,mesh] of [a,b].entries()){
    for(let i=0;i<offset;i++){
      const expected=new T.Vector3().fromBufferAttribute(source.attributes.position,i).applyMatrix4(mesh.matrix)
      const actual=new T.Vector3().fromBufferAttribute(merged.attributes.position,index*offset+i)
      assert.ok(expected.distanceTo(actual)<.000001)
    }
  }
  dispose(root)
})

test('the early GLTF request and a later placement share a load and allow another try after failure',async t=>{
  const {imageRoot}=await import('../paint')
  imageRoot('https://example.org/')
  t.after(()=>imageRoot(''))
  const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js')
  const {warmModel,model}=await import('./build')
  const template=new T.Group()
  const source=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial())
  template.add(source)
  let requests=0
  t.mock.method(GLTFLoader.prototype,'loadAsync',async ()=>{
    if(++requests===1)throw Error('Offline')
    return {scene:template}
  })
  warmModel('fern-test')
  await assert.rejects(model('fern-test'),/Offline/)
  warmModel('fern-test')
  const [a,b]=await Promise.all([model('fern-test'),model('fern-test')])
  assert.equal(requests,2)
  assert.notEqual(a,b)
  assert.notEqual(a.children[0],source)
  assert.equal((b.children[0] as T.Mesh).geometry,source.geometry)
  assert.equal(a.children[0].userData.shared,true)
})
