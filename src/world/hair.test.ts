import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import * as T from 'three'
import {scalpWeight} from './hair'
import {flyaways} from './flyaways'
import {tintStrands} from './localPaint'

test('the hair lobe follows the crown, leaving the ears, eyes, beard and scarf alone',()=>{
  const head=new T.SkinnedMesh()
  const eye=new T.Vector3(.002,1.6,.09)
  const points=[
    [0,.14,-.063],[-.103,.05,-.046],[.103,.05,-.046],[0,-.035,-.173],
    [0,0,0],[0,-.093,.021],[-.071,-.023,-.08],[.071,-.023,-.08],[0,-.164,-.051],
  ]
  head.geometry.setAttribute('position',new T.Float32BufferAttribute(
    points.flatMap(p=>new T.Vector3(...p).add(eye).toArray()),3))
  const measure=()=>head.geometry.getAttribute('scalp')
  scalpWeight(head,eye,'guest7')
  assert.equal(measure().array.byteLength,points.length)
  assert.deepEqual(points.map((_,i)=>measure().getX(i)),[1,1,1,1,0,0,0,0,0])
  scalpWeight(head,eye,'guest3')
  assert.ok(points.every((_,i)=>measure().getX(i)===0))
})

test('loose strands share the skull bind pose and stop short of the eyes',()=>{
  const scene=new T.Group(),head=new T.SkinnedMesh()
  head.name='actor_head'
  head.bind(new T.Skeleton([new T.Bone(),Object.assign(new T.Bone(),{name:'Head'})]))
  scene.add(head)
  const origin=new T.Vector3(.002,1.615,.036)
  flyaways(scene,'guest3',origin)
  assert.equal(scene.children.length,1)
  for(const key of ['guest0','guest1','guest4','guest14']){
    flyaways(scene,key,origin)
    const hair=scene.getObjectByName('temple hair') as T.SkinnedMesh<T.BufferGeometry,T.MeshStandardMaterial>
    assert.equal(hair.skeleton,head.skeleton)
    const {position,normal,skinIndex}=hair.geometry.attributes
    assert(hair.geometry.index!.count/3<1500)
    for(let i=0;i<position.count;i++){
      const p=new T.Vector3().fromBufferAttribute(position,i).sub(origin)
      assert(p.length()<.277)
      assert(p.y>.033||Math.abs(p.x)>.057)
      assert(Math.abs(new T.Vector3().fromBufferAttribute(normal,i).length()-1)<.00001)
      assert.equal(skinIndex.getX(i),1)
    }
    const base=hair.material,source=base.color.clone()
    const dye=new T.Color(.5,.3,.4)
    tintStrands(scene,dye)
    assert(hair.material.color.equals(source.clone().multiply(dye)))
    assert(base.color.equals(source))
    assert(hair.userData.localPaint)
    assert.equal(hair.material.onBeforeCompile,base.onBeforeCompile)
    hair.geometry.dispose()
    base.dispose()
    hair.material.dispose()
    scene.remove(hair)
  }
})
