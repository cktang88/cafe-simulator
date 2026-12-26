import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import * as T from 'three'
import {wardrobe,dressGuest} from './wardrobe'
import {dispose} from './build'
import {apronFabric} from './textiles'

test('woven layers use the same skeleton and a single folded, textured surface',()=>{
  for(const id of [0,2,10,12,14]){
    const scene=new T.Group(),body=new T.SkinnedMesh()
    body.name='actor_body'
    const bones=['Pelvis','Spine','Spine1','Spine2','Neck','Head'].map(name=>Object.assign(new T.Bone(),{name}))
    for(const side of ['L','R']){
      for(const [i,part] of ['UpperArm','Forearm','Hand'].entries()){
        const bone=new T.Bone()
        bone.name=side+part
        bone.position.set((side==='L'?1:-1)*(.172+i*.173),1.38-i*.159,0)
        bones.push(bone)
      }
    }
    body.bind(new T.Skeleton(bones))
    scene.add(body)
    wardrobe(scene,'guest'+id)
    if(id===2){
      const coat=scene.getObjectByName('field jacket') as T.SkinnedMesh
      assert.equal(coat.skeleton,body.skeleton)
      assert(coat.geometry.index!.count/3<3800)
      const attr=coat.geometry.getAttribute('skinIndex')
      for(let i=0;i<attr.count;i++)assert(attr.getX(i)<bones.length && attr.getY(i)<bones.length)
    }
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
    const collar=scene.getObjectByName('roll neck') as T.SkinnedMesh|undefined
    if(id===0||id===2){
      assert(collar)
      assert.equal(collar.skeleton,body.skeleton)
      assert(collar.geometry.index!.count/3<2800)
      assert.equal(collar.visible,false)
      const vertices=collar.geometry.getAttribute('position')
      const weights=collar.geometry.getAttribute('skinWeight')
      for(let k=0;k<vertices.count;k++){
        assert(vertices.getY(k)>1.2&&vertices.getY(k)<1.54)
        assert(Math.abs(weights.getX(k)+weights.getY(k)-1)<1e-6)
      }
    }
    // Clones share their skinned meshes and maps. Each visitor wears at
    // most one neck layer, and changing a second outfit leaves it alone.
    const names=({0:['Ivy','Mei'],2:['Nia','Mabel'],10:['Carl','Tom'],
      12:['Lila','Pearl'],14:['Priya','Anya']} as Record<number,string[]>)[id]
    for(const [i,name] of names.entries()){
      const guest=scene.clone()
      dressGuest(guest,id,name,0)
      assert.equal(guest.getObjectByName('woven scarf')!.visible,i===0,name)
      assert.equal(!!guest.getObjectByName('roll neck')?.visible,i===1&&!!collar,name)
      assert(layer.visible)
      assert(!collar?.visible)
    }
    dispose(scene)
  }
})


test('uniform weave stays attached to the fabric as the bones move',()=>{
  const geo=new T.PlaneGeometry(.4,.7,4,4),mat=new T.MeshStandardMaterial()
  const apron=new T.SkinnedMesh(geo,mat)
  apronFabric(apron,mat)
  const u=geo.getAttribute('uv')
  assert(u.getX(0)<u.getX(4) && u.getY(0)>u.getY(20))
  assert.equal(mat.bumpMap,mat.map)
  assert(mat.bumpScale>0 && mat.bumpScale<.001)
  assert.equal(mat.map!.wrapS,T.RepeatWrapping)
  assert.equal(mat.map!.wrapT,T.RepeatWrapping)
  assert(mat.map!.generateMipmaps)
  dispose(apron)
})

test('both caps follow the head and sit above the eyes',()=>{
  for(const [key,name] of [['guest10','newsboy cap'],['guest13','wool cap']]){
    const scene=new T.Group(),body=new T.SkinnedMesh()
    body.name='actor_body'
    const bones=['Pelvis','Spine','Spine1','Spine2','Neck','Head'].map(name=>Object.assign(new T.Bone(),{name}))
    body.bind(new T.Skeleton(bones))
    scene.add(body)
    wardrobe(scene,key)
    const hat=scene.getObjectByName(name) as T.SkinnedMesh
    assert.equal(hat.skeleton,body.skeleton)
    assert(hat.geometry.index!.count/3<2300)
    const p=hat.geometry.getAttribute('position'),idx=hat.geometry.getAttribute('skinIndex')
    for(let i=0;i<p.count;i++){
      assert.equal(idx.getX(i),5)
      if(p.getZ(i)>.106 && Math.abs(p.getX(i))<.062)assert(p.getY(i)>1.691)
      assert(p.getY(i)<1.91)
    }
    dispose(scene)
  }
})
