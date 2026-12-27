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
