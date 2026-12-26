import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {cornerTree} from './cornerTree'
import {planters} from './planting'

test('front planters clear the sill, panels, art, turned benches and walking camera',()=>{
  const seen=new Set<string>()
  for(const {x,z,scale,yaw,index,radius} of planters('spare')){
    const pot=new T.Group()
    pot.scale.setScalar(scale)
    pot.position.set(x,0,z)
    pot.rotation.y=yaw
    const plant=cornerTree(pot,index,index?.368:.385)
    pot.updateMatrixWorld()
    assert.equal(plant.children.length,2)
    const position=new T.Vector3()
    let triangles=0
    for(const mesh of plant.children){
      assert(mesh instanceof T.Mesh&&mesh.castShadow&&mesh.receiveShadow)
      assert(mesh.userData.shared&&mesh.userData.noBake)
      triangles+=mesh.geometry.index.count/3
      if(mesh.material.side===T.DoubleSide)seen.add(mesh.name)
      const p=mesh.geometry.attributes.position,n=mesh.geometry.attributes.normal
      for(let i=0;i<p.count;i++){
        assert.ok(position.fromBufferAttribute(n,i).length()>.99)
        const v=position.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld)
        assert.ok(v.z> -7.91&&Math.abs(v.x)<4.865,'window frame or wall art')
        if(v.y<1.08)assert.ok(v.x> -4.84,'panel cap')
        if(v.y>.635&&v.y<.818&&v.z> -7.86)assert.ok(v.x<4.771,'sill')
        if(v.y<.93)assert.ok(Math.abs(v.x)>4.43||v.z< -7.43,'bench')
        if(v.y>1.31&&v.y<1.69){
          const reach=Math.max(Math.abs(v.x-x),Math.abs(v.z-z))
          assert.ok(reach<radius+.154,'walk camera inside leaf')
        }
      }
    }
    assert.ok(triangles<6000)
    const height=new T.Box3().setFromObject(plant,true).max.y
    assert.ok(height>1.72&&height<2.08)
  }
  assert.deepEqual(seen,new Set(['Dragon tree','Rubber tree']))
})
