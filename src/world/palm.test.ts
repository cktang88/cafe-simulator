import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {createCanvas} from '@napi-rs/canvas'
import {dispose} from './build'
import {furnish} from './furnish'
import {surfaces} from './interior'
import {oak} from '../sim/design'

test('a potted palm has a real canopy, a local finish, and a clear path around it',async()=>{
  const load=T.TextureLoader.prototype.load
  T.TextureLoader.prototype.load=()=>new T.Texture() as any
  Object.assign(globalThis,{document:{createElement:()=>createCanvas(16,16)}})
  try{
    // The garden switch belongs to the house, independent of bought furniture.
    const m=surfaces('oak',{...oak,foliage:'none'})
    const layout=Array(12).fill('plant')
    const pieces=layout.map((_,index)=>({turns:index%4,ceramic:index%2?'#341500':'#fdf1df'}))
    const {root,boxes,seats}=await furnish(layout,m,pieces,true)
    assert.equal(boxes.length,layout.length)
    assert.equal(seats.length,0)
    const variants=new Set<T.BufferGeometry>()
    root.updateMatrixWorld()
    for(let slot=0;slot<12;slot++){
      const plant=root.getObjectByName('slot-'+slot)!
      const mesh=plant.getObjectByName('Palm leaflets') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
      assert.equal(mesh.material.side,T.DoubleSide)
      assert(mesh.castShadow&&mesh.receiveShadow)
      const {geometry}=mesh
      variants.add(geometry)
      assert(mesh.userData.shared)
      const {position,normal}=geometry.attributes
      let radius=0,triangles=0,draws=0,glazed=false
      for(let i=0;i<position.count;i++){
        radius=Math.max(radius,Math.hypot(position.getX(i),position.getZ(i)))
        assert.ok(Math.abs(new T.Vector3().fromBufferAttribute(normal,i).length()-1)<.001)
      }
      // Even a drooping leaf must clear the camera's 15.4 cm collision margin.
      assert.ok(radius>.3&&radius<.319+.154)
      const height=new T.Box3().setFromObject(plant,true)
      assert.ok(height.min.y<.001&&height.max.y>1.55&&height.max.y<1.82)
      plant.traverse(o=>{
        if(!(o instanceof T.Mesh))return
        if(o.material.color.getHexString()===pieces[slot].ceramic.slice(1))glazed=true
        triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3
        draws++
      })
      assert.ok(glazed,'slot finish lost')
      assert.ok(triangles<10000&&draws<=5,'palm budget')
    }
    assert.equal(variants.size,3)
    dispose(root)
  }finally{
    T.TextureLoader.prototype.load=load
    Reflect.deleteProperty(globalThis,'document')
  }
})
