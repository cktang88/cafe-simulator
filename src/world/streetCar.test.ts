import * as T from 'three'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {dispose} from './build'
import {streetCar,vehicles} from './streetCar'
import {carHalfLength,carHalfWidth} from './traffic'

test('car bodies stay inside the lane forecast, with rotating wheels and brighter stop lamps',()=>{
  for(let i=0;i<5;i++){
    const {root,pose}=streetCar(i)
    const axles=root.children.filter(o=>o.name==='wheels') as T.Mesh[]
    assert.equal(axles.length,2)
    assert.equal(axles[0].geometry,axles[1].geometry)
    assert.ok(root.children.length<=8)
    assert.equal(root.userData.street,true)
    let triangles=0
    for(const child of root.children as T.Mesh[]){
      const geo=child.geometry as T.BufferGeometry
      assert.ok(geo.index)
      triangles+=geo.index.count/3
      for(const attribute of Object.values(geo.attributes))assert.ok(attribute.array.every(Number.isFinite))
      if(child.name==='road contact')continue
      const box=new T.Box3().setFromObject(child,true)
      assert.ok(Math.max(-box.min.x,box.max.x)<carHalfLength)
      assert.ok(Math.max(-box.min.z,box.max.z)<carHalfWidth)
      if(child.name==='wheels')assert.ok(Math.abs(box.min.y)<1e-5)
      else assert.ok(box.min.y>0)
    }
    assert.ok(triangles<7600)
    const lamps=(root.getObjectByName('brakes') as T.Mesh).material as T.MeshStandardMaterial
    pose(0,false)
    const cruising=lamps.emissiveIntensity
    pose(2*Math.PI*.316,true)
    for(const wheel of axles)assert.ok(Math.abs(wheel.rotation.z+2*Math.PI)<.00001)
    assert.ok(lamps.emissiveIntensity>cruising*5)
    dispose(root)
  }
})

test('the visible car waits for both pedestrians, then advances, hides, reuses resources and retires cleanly',()=>{
  const actors=new T.Group()
  const traffic=vehicles(actors,2)
  const view=new T.Frustum()
  const camera=new T.PerspectiveCamera(57,1.9,.02,70)
  const look=(x:number,z:number)=>{
    camera.position.set(4.66,1.52,-5.7)
    camera.lookAt(x,1.12,z)
    camera.updateMatrixWorld()
    view.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  }
  look(-4,-4)
  traffic.step(1,8.3,false,view)
  assert.equal(actors.children.length,0)
  look(12.63,-5.8)
  assert.equal(traffic.step(1,8.3,false,view),true)
  const parked=actors.children[0]
  const at=parked.position.clone()
  for(const t of [9,11.5,14.2,16.7,16.7]){
    assert.equal(traffic.step(1,t,false,view),false)
    assert.ok(parked.visible)
    assert.deepEqual(parked.position,at)
  }
  traffic.step(1,18.27,false,view)
  assert.ok(parked.position.z<at.z-.2)
  assert.equal(traffic.hide(),true)
  assert.equal(traffic.hide(),false)
  traffic.step(1,19.03,false,view)
  assert.ok(parked.visible)
  assert.equal(actors.children.length,1)
  let releases=0
  const wheel=parked.getObjectByName('wheels') as T.Mesh
  wheel.geometry.addEventListener('dispose',()=>releases++)
  for(let t=30;t<500;t++){
    traffic.step(1,t,false,view)
    assert.ok(actors.children.length<=5)
    assert.ok(actors.children.filter(o=>o.visible).length<=1)
  }
  traffic.dispose()
  assert.equal(actors.children.length,0)
  assert.equal(releases,1)
})
