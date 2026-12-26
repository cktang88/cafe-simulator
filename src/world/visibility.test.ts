import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {trimmedGeometry,visibleGeometry} from './visibility'

test('the clipped triangle stream preserves the camera plane, one-sided faces and the source index',()=>{
  const vertices=[
    -.5,-.2,-1, .5,-.2,-1, 0,.2,-1, // front
    .5,-.2,-1, -.5,-.2,-1, 0,.2,-1, // back
    -.5,-.2,-1, .5,-.2,-1, 0,.2,.1, // near plane crossing
    -.2,-.2,.5, .2,-.2,.5, 0,.2,.5, // behind
    1.2,-.2,-1, 1.4,-.2,-1, 1.3,.2,-1, // outside the right edge
    -3,-1,-1, 3,-1,-1, 0,3,-1, // covers the screen with vertices off-screen
  ]
  const c=new T.PerspectiveCamera(80,1,.014,70)
  for(const indexed of [false,true]){
    const geom=new T.BufferGeometry()
    const positions=Array.from({length:48},()=>vertices).flat()
    geom.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    if(indexed)geom.setIndex(positions.filter((_,i)=>i%3===0).map((_,i)=>i))
    const orig=geom.index?.array.slice()
    const list=trimmedGeometry(geom)!
    assert.equal(list.geo.attributes,geom.attributes)
    const update=(side:T.Side)=>list.update(c.projectionMatrix,side,c.position)
    assert.equal(update(T.DoubleSide),48*4*3)
    assert.deepEqual([...list.geo.index!.array.slice(0,12)],[0,1,2,3,4,5,6,7,8,15,16,17])
    update(T.FrontSide)
    assert.deepEqual([...list.geo.index!.array.slice(0,3)],[0,1,2])
    update(T.BackSide)
    assert.deepEqual([...list.geo.index!.array.slice(0,3)],[3,4,5])
    assert.deepEqual(geom.index?.array,orig)
    list.dispose()
    assert.equal(geom.attributes.position.count,positions.length/3)
  }
})

test('repeated furniture shares attributes but keeps a separate index for each placement',()=>{
  const root=new T.Group()
  const c=new T.PerspectiveCamera(68,1,.014,70)
  const geo=new T.SphereGeometry(.8,32,16),mat=new T.MeshStandardMaterial()
  const a=new T.Mesh(geo,mat),b=new T.Mesh(geo,mat)
  a.position.set(0,0,-3)
  b.position.set(1.84,0,-2.4)
  b.scale.x=-1
  root.add(a,b)
  const pass=visibleGeometry(root)
  pass.trim(c)
  assert.notEqual(a.geometry,b.geometry)
  const lists=[a.geometry,b.geometry]
  for(const g of lists){
    assert.equal(g.attributes,geo.attributes)
    assert.ok(g.drawRange.count>0&&g.drawRange.count<geo.index!.count)
  }
  assert.notEqual(a.geometry.drawRange.count,b.geometry.drawRange.count)
  pass.restore()
  assert.equal(a.geometry,geo);assert.equal(b.geometry,geo)
  pass.trim(c)
  assert.equal(a.geometry,lists[0])
  let freed=0
  for(const g of lists)g.addEventListener('dispose',()=>freed++)
  pass.dispose()
  pass.dispose()
  assert.equal(freed,2)
  assert.equal(a.geometry,geo)
  assert.equal(b.geometry,geo)
  assert.ok(geo.attributes.normal)
})

test('leave partial draws, transparent actor rigs and instances to Three',()=>{
  const root=new T.Group()
  const c=new T.PerspectiveCamera(70,1,.014,70)
  const geo=new T.SphereGeometry(.8,32,16),partial=geo.clone()
  partial.setDrawRange(27,612)
  const m=new T.MeshStandardMaterial({transparent:true})
  const a=new T.InstancedMesh(geo,m,4),b=new T.SkinnedMesh(geo,m)
  const mesh=new T.Mesh(partial,m)
  root.add(a,b,mesh)
  root.position.z=-2
  const pass=visibleGeometry(root)
  pass.trim(c)
  assert.equal(geo,a.geometry)
  assert.equal(geo,b.geometry)
  assert.equal(partial,mesh.geometry)
  pass.dispose()
})
