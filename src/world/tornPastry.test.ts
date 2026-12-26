import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {createGame} from '../sim'
import {bases} from '../sim/catalog'
import {makePastry} from './pastry'
import {portions,tornPastry} from './tornPastry'
import {dispose} from './build'

test('a torn edge opens ten bakery families in plate space, including colored crust and garnish',async()=>{
  const g=createGame()
  for(const base of bases.filter(p=>p.category==='bakery')){
    const recipe=g.products.find(p=>p.base===base.id)!
    const food=await makePastry(recipe,false)
    const dish=new T.Group()
    dish.rotation.y=-.49
    dish.position.set(2.49,.753,-1.83)
    food.scale.setScalar(.81)
    food.position.y=.007
    dish.add(food)
    const take=tornPastry(food,recipe)
    let previous=-Infinity
    for(let i=1;i<portions;i++){
      assert.equal(take(i),true)
      assert.equal(take(i-1),false)
      const face=food.getObjectByName('torn crumb') as T.Mesh
      assert.ok(face.visible&&face.geometry.index!.count>6,base.id)
      const box=new T.Box3().setFromBufferAttribute(face.geometry.attributes.position as T.BufferAttribute)
      assert.ok(box.min.x>previous&&box.max.x<.1&&box.max.y<.1&&box.min.y>-.001,base.id)
      previous=box.min.x
      food.traverseVisible(o=>{
        if(!(o instanceof T.Mesh))return
        const {position,uv,normal,color}=o.geometry.attributes
        for(const a of [position,uv,normal,color]){
          assert.equal(a.count,position.count)
          assert.ok(a.array.every(Number.isFinite))
        }
        assert.ok(o.geometry.index.array.every((k:number)=>k<position.count))
      })
    }
    assert.ok(take(portions))
    assert.equal(food.visible,false)
    dispose(dish)
  }
})

test('slicing a scan frees local buffers once and preserves the untouched display model and paint',()=>{
  const recipe=createGame().products.find(p=>p.base==='croissant')!
  const food=new T.Group()
  const shared=new T.Mesh(new T.SphereGeometry(.05,15,15),new T.MeshStandardMaterial())
  const piece=shared.clone()
  piece.userData.shared=true
  food.add(piece)
  let original=0,cut=0
  shared.geometry.addEventListener('dispose',()=>original++)
  shared.material.addEventListener('dispose',()=>original++)
  const take=tornPastry(food,recipe)
  take(1)
  piece.geometry.addEventListener('dispose',()=>cut++)
  assert.equal(cut,0)
  take(3)
  assert.equal(cut,1)
  assert.notEqual(piece.geometry,shared.geometry)
  assert.equal(piece.material,shared.material)
  piece.geometry.addEventListener('dispose',()=>cut++)
  dispose(food)
  assert.equal(cut,2)
  assert.equal(original,0)
  dispose(shared)
  assert.equal(original,2)
})

test('the cut face of a berry tart keeps the color of exposed fruit above the custard',async()=>{
  const recipe={...createGame().products.find(p=>p.base==='tart')!,topping:'berries'}
  const food=await makePastry(recipe,false)
  const take=tornPastry(food,recipe)
  let berry=0
  for(let i=1;i<portions;i++){
    take(i)
    const face=food.getObjectByName('torn crumb') as T.Mesh
    const {position,color}=face.geometry.attributes
    for(let k=0;k<position.count;k++){
      if(position.getY(k)>.028&&color.getX(k)>3*color.getY(k))berry++
    }
  }
  assert.ok(berry>24,'missing a cut berry')
  dispose(food)
})
