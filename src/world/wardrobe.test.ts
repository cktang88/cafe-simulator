import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import * as T from 'three'
import {wardrobe} from './wardrobe'
import {dispose} from './build'

test('woven layers use the same skeleton and a single folded, textured surface',()=>{
  for(const id of [0,2,10,12,14]){
    const scene=new T.Group(),body=new T.SkinnedMesh()
    body.name='actor_body'
    const bones=['Spine','Spine1','Spine2','Neck'].map(name=>Object.assign(new T.Bone(),{name}))
    body.bind(new T.Skeleton(bones))
    scene.add(body)
    wardrobe(scene,'guest'+id)
    const layer=scene.getObjectByName('woven scarf') as T.SkinnedMesh<T.BufferGeometry,T.MeshStandardMaterial>
    assert.equal(layer.skeleton,body.skeleton)
    const g=layer.geometry
    assert(g.index!.count/3<2800)
    const pos=g.getAttribute('position'),skin=g.getAttribute('skinIndex'),w=g.getAttribute('skinWeight')
    assert.equal(pos.count,w.count)
    for(let i=0;i<pos.count;i++){
      assert(Math.abs(w.getX(i)+w.getY(i)-1)<1e-6)
      assert(skin.getX(i)<bones.length && skin.getY(i)<bones.length)
      assert(pos.getY(i)>.96 && pos.getY(i)<1.62)
    }
    assert(layer.material.map?.generateMipmaps)
    dispose(scene)
  }
})
