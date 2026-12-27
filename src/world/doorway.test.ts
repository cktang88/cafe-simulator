import * as T from 'three'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {collections} from '../sim/design'
import {furnitureMaterials} from './finishes'
import {batch,dispose} from './build'
import {doorway,doorStops} from './doorway'
import {swingDoor} from './doorMotion'
import type {Palette} from './interior'
import {staticMeshes} from './backAO'

function build(theme='oak'){
  const load=T.TextureLoader.prototype.load
  T.TextureLoader.prototype.load=()=>new T.Texture() as any
  try{
    const room=new T.Group(),fixed=new T.Group()
    const m={...furnitureMaterials(collections[theme as keyof typeof collections].design),black:new T.MeshStandardMaterial()} as Palette
    doorStops(fixed,m)
    batch(fixed)
    const leaves=doorway(m)
    room.add(fixed,leaves)
    room.updateMatrixWorld(true)
    const ray=new T.Raycaster()
    function closed(x:number,y:number){
      ray.set(new T.Vector3(x,y,-7.31),new T.Vector3(0,0,-1))
      return ray.intersectObject(room).some(hit=>!(hit.object as T.Mesh<T.BufferGeometry,T.Material>).material.transparent)
    }
    return {room,leaves,m,closed}
  }finally{
    T.TextureLoader.prototype.load=load
  }
}

test('the closed door seals the sill, meeting rails, glazing shoulders and header',()=>{
  const {room,closed}=build()
  for(const side of [-1,1]){
    for(const x of [0,.001,.006,.046,.105,.16,.313,.488,.756,.9,.918,.934]){
      // The narrowest rails and seals occupy fractions of a centimetre.
      for(const y of [.025,.032,.036,.288,.293,.298,.307,.314,1.838,1.86,1.89,1.91,
        2.516,2.531,2.537,2.79,2.798,2.82]){
        assert(closed(x*side,y),'opening at '+[side*x,y])
      }
    }
    for(const x of [0,.003,.008,.115,.849,.901,.915,.918]){
      for(const y of [.533,.897,1.36,1.498,2.116,2.395])assert(closed(x*side,y))
    }
    for(const y of [.45,1.1,1.492,2.15,2.45])assert(!closed(.5*side,y),'glass obstructed')
  }
  dispose(room)
})

test('each side has an independent pivot and a clear opening when fully extended',()=>{
  const {room,leaves,closed}=build()
  for(const [i,leaf] of leaves.children.entries()){
    const side=i?1:-1
    assert.equal(leaf.name,side===1?'departures':'arrivals')
    assert.equal(leaf.position.x,side*.914)
    for(let step=0;step<=20;step++){
      swingDoor(leaf,side,step/20)
      room.updateMatrixWorld(true)
      const bounds=new T.Box3().setFromObject(leaf,true)
      assert(bounds.min.y>=.023&&bounds.max.y<2.8)
      assert(bounds.min.z>=-8.93&&bounds.max.z< -7.84)
      assert(side===1?bounds.min.x>-.003:bounds.max.x<.003,'strike crosses opposite leaf')
    }
    for(const x of [.035,.334,.678,.73]){
      for(const y of [.059,.85,1.19,1.69,2.15])assert(!closed(side*x,y))
    }
    assert(closed(-side*.05,1.35),'other side moved')
    swingDoor(leaf,side,0)
    room.updateMatrixWorld(true)
  }
  dispose(room)
})

test('all finishes share three moving draws per side and keep out of the baked light',()=>{
  for(const theme of Object.keys(collections)){
    const {room,leaves,m}=build(theme)
    assert.equal(leaves.children.length,2)
    assert.equal(staticMeshes(leaves).length,0)
    assert.equal(m.trim.vertexColors,false)
    assert.equal(m.brass.vertexColors,false)
    for(const leaf of leaves.children){
      let draws=0,glass=0,triangles=0
      leaf.traverse(mesh=>{
        if(!(mesh instanceof T.Mesh))return
        draws++
        assert.equal(mesh.userData.noBake,true)
        if(mesh.material.transparent){
          glass++
          assert.equal(mesh.castShadow,false)
        }
        const {normal,position,color}=mesh.geometry.attributes
        triangles+=(mesh.geometry.index??position).count/3
        if(mesh.material.vertexColors)assert.equal(color.count,position.count)
        for(let i=0;i<normal.count;i++){
          assert(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.995)
        }
      })
      assert.equal(draws,3)
      assert.equal(glass,1)
      assert(triangles<4000,String(triangles))
    }
    dispose(room)
  }
})

test('turned pulls, plate faces and a single lock stay with the leaf on both sides',()=>{
  const {room,m,leaves}=build()
  const ray=new T.Raycaster()
  for(const [i,leaf] of leaves.children.entries()){
    const side=i?1:-1
    const hardware=leaf.getObjectByName('door fittings') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
    assert(hardware)
    assert(hardware.material.color.equals(m.brass.color))
    assert.equal(hardware.material.metalness,m.brass.metalness)
    // Look into the edge of a leaf, at the lock body and its keeper.
    // Both must remain visible through the pockets in the joint seal.
    ray.set(new T.Vector3(0,.809,-8),new T.Vector3(side,0,0))
    assert.equal(ray.intersectObject(leaf)[0]?.object,hardware)
    ray.set(new T.Vector3(0,.809,-7.968),new T.Vector3(side,0,0))
    assert(ray.intersectObject(leaf).some(hit=>hit.object!==hardware))
    for(const face of [-1,1]){
      function surface(x:number,y:number){
        ray.set(new T.Vector3(side*x,y,-8+face*.44),new T.Vector3(0,0,-face))
        const hit=ray.intersectObject(hardware)[0]
        return hit?(hit.point.z+8)*face:0
      }
      assert(surface(.069,1.125)>.145,'pull should project from the glazing')
      assert(surface(.091,.93)>.053,'mounting screw')
      assert(surface(.461,.18)>.045,'kick plate must face the viewer')
      assert.equal(surface(.069,.809)>.062,side===1,'one lock')
    }
  }
  dispose(room)
})
