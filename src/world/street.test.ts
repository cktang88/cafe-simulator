import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {dispose, mat} from './build'
import {StreetMesh} from './streetMesh'
import {trees} from './streetTrees'
import {shops} from './streetShops'
import {paving} from './streetPaving'
import {street} from './street'
import {artBounds,sheetWidth,sheetHeight,shopNames} from './streetPrint'
import {pavementAt,walkDistance} from './sidewalk'

test('façade frames turn around the corner and retain exterior normals',()=>{
  const b = new StreetMesh(2), g = new T.Group()
  b.frame(16,-5,-Math.PI/2)
  b.face(0xfff2cb,0,2,0,6.4,4)
  const mesh = b.draw(g,'wall',mat(0xffffff))
  const box = new T.Box3().setFromObject(mesh,true)
  assert.ok(Math.abs(box.min.z+8.2)<1e-5)
  assert.ok(Math.abs(box.max.x-16)<1e-5)
  assert.equal(mesh.geometry.getAttribute('normal').getX(0),-1)
  assert.equal(mesh.geometry.getAttribute('uv').getY(2),2)
  assert.equal(mesh.castShadow,false)
  assert.equal(mesh.userData.noBake,true)
  dispose(g)
})


// TextureLoader only needs an image target to build the graph. Keep image
// downloads out of geometry checks. Full renders use the local WebP files.
function geometryOnly(make:()=>T.Group) {
  Object.assign(globalThis,{document:{createElementNS:()=>({addEventListener(){}})}})
  try {
    return make()
  } finally {
    Reflect.deleteProperty(globalThis,'document')
  }
}

test('tree crowns clear the café and no trunk blocks the entrance',()=>{
  const group = geometryOnly(()=>{
    const g=new T.Group()
    trees(g)
    return g
  })
  assert.equal(group.children.length,2)
  for (const o of group.children as T.Mesh[]) {
    assert.ok(o.castShadow && o.userData.noBake)
    const p = o.geometry.getAttribute('position')
    assert.ok(p.array.every(Number.isFinite))
    for (let i=0;i<p.count;i++) {
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      if (x>-5 && x<5 && z>-8 && z<4.3 && y<4) assert.fail('Branch in shop '+[x,y,z])
      if (Math.abs(x)<5 && y>2.63 && z>-9.11 && z<-7.9) assert.fail('Crown over sign '+[x,y,z])
      if (Math.abs(x)<.95 && z>-12 && y<2) assert.fail('Blocked approach '+[x,y,z])
    }
  }
  dispose(group)
})

test('neighborhood lines both streets with recessed shops and covered displays',()=>{
  const group = geometryOnly(()=>{
    const g=new T.Group()
    shops(g)
    return g
  })
  const b = group.getObjectByName('shops and window joinery') as T.Mesh
  const edge = new T.Box3().setFromObject(b,true)
  assert.ok(edge.min.z < -30 && edge.max.x > 30)
  const glass=group.getObjectByName('display glass') as T.Mesh
  assert.ok(glass.material instanceof T.MeshStandardMaterial && glass.material.transparent)
  assert.ok(group.getObjectByName('florist displays'))
  for(const name of ['shops and window joinery','sash windows']){
    const geo=(group.getObjectByName(name) as T.Mesh).geometry
    const coord=geo.getAttribute('displayCoord')
    assert.equal(coord.count,geo.getAttribute('position').count)
    let lit=0
    for(let i=0;i<coord.count;i++){
      const power=coord.getZ(i)
      if(!power)continue
      assert.ok(Number.isFinite(coord.getX(i)+coord.getY(i)))
      assert.equal(power>0,name==='sash windows')
      lit++
    }
    assert(lit>100&&lit<coord.count)
  }
  for(const mesh of group.children as T.Mesh[]) {
    assert.ok(mesh.userData.noBake && !mesh.castShadow)
    const p=mesh.geometry.getAttribute('position')
    for(let i=0;i<p.count;i++){
      assert.ok(p.getX(i)>=14 || p.getZ(i)<=-16 || p.getX(i)<-5.2 || p.getZ(i)>4.5)
    }
  }
  dispose(group)
})

test('the eight shops share one print sheet, with readable lettering on both sides of hanging signs',()=>{
  const shop=geometryOnly(street)
  const signs=shop.getObjectByName('street lettering and print editions') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  assert.equal(signs.material.map?.name,'street-type-d')
  assert.equal(signs.material.emissiveMap,signs.material.map)
  const {uv,normal,position}=signs.geometry.attributes
  const lintels=new Set<number>()
  let shields=0
  for(let i=0;i<uv.count;i+=4){
    const x=uv.getX(i)*sheetWidth,y=(1-uv.getY(i+2))*sheetHeight
    const width=(uv.getX(i+1)-uv.getX(i))*sheetWidth
    const height=(uv.getY(i+2)-uv.getY(i))*sheetHeight
    assert.ok(width>0&&height>0&&x>0&&y>0&&x+width<sheetWidth&&y+height<sheetHeight)
    if(y<256){
      const n=shopNames.findIndex((_,index)=>{
        const r=artBounds('lintel',index)
        return Math.abs(r.x+2-x)<.01&&Math.abs(r.y+2-y)<.01
      })
      assert.ok(n>=0&&!lintels.has(n))
      lintels.add(n)
    }
    if(y>256&&y<384&&position.getY(i)>2){
      if(!(shields%2)){
        const opposite=normal.getX(i)*normal.getX(i+4)+normal.getZ(i)*normal.getZ(i+4)
        assert.ok(opposite<-.999)
      }
      shields++
    }
  }
  assert.equal(lintels.size,shopNames.length)
  assert.equal(shields,10)
})

test('four-way crossing has connected paths and clear curb heights',()=>{
  const g=geometryOnly(()=>{
    const group=new T.Group()
    paving(group)
    return group
  })
  const ground=(x:number,z:number)=>{
    const ray=new T.Raycaster(new T.Vector3(x,.5,z),new T.Vector3(0,-1,0))
    return ray.intersectObjects(g.children)[0]?.point.y
  }
  for(const [x,z] of [[0,-8.15],[0,-10.8],[1,-17.5],[6,0],[15,0],[15,-17]]) {
    assert.ok(Math.abs(ground(x,z)+.015)<.001,'sidewalk at '+[x,z])
  }
  for(const [x,z] of [[0,-13.4],[11,-13.7],[11.4,-3],[11,-25]]) {
    assert.ok(ground(x,z)<-.13,'road at '+[x,z])
  }
  for(const reverse of [false,true])for(let d=0;d<walkDistance(reverse);d+=.087){
    const {x,y,z}=pavementAt(d,reverse)
    if(y>=-.016||y<=-.147)continue
    const surface=ground(x,z)
    assert.ok(Math.abs(y-surface)<.009,'shoe above or below the lowered curb '+[x,z,y,surface])
  }
  dispose(g)
})

test('one indexed draw per street finish stays inside the static scene budget',()=>{
  const group=geometryOnly(street)
  let triangles=0
  for(const mesh of group.children as T.Mesh[]) {
    assert.ok(mesh.userData.noBake && mesh.geometry.index)
    triangles+=mesh.geometry.index.count/3
    for(const attr of Object.values(mesh.geometry.attributes) as T.BufferAttribute[]){
      assert.ok(attr.array.every(Number.isFinite))
    }
  }
  assert.ok(group.children.length<=20)
  assert.ok(triangles<90000,String(triangles))
  const path=group.getObjectByName('cycle, lanterns and ironwork') as T.Mesh
  const p=path.geometry.getAttribute('position')
  for(let i=0;i<p.count;i++) {
    if (Math.abs(p.getX(i))<1.1 && p.getZ(i)>-11.2) assert.fail('Obstructed doorway')
  }
  dispose(group)
})

test('studio and service share immutable street buffers but keep independent scene nodes',()=>{
  const a=geometryOnly(street),b=geometryOnly(street)
  const active=b.getObjectByName('street canopy') as T.Mesh<T.BufferGeometry,T.Material>
  const other=a.getObjectByName('street canopy') as T.Mesh
  assert.notEqual(other,active)
  assert.equal(other.geometry,active.geometry)
  assert.equal(other.material,active.material)
  let releases=0
  active.geometry.addEventListener('dispose',()=>releases++)
  active.material.addEventListener('dispose',()=>releases++)
  other.position.x=8
  dispose(a)
  assert.equal(active.position.x,0)
  assert.equal(active.parent,b)
  assert.equal(releases,0)
})

test('one neighborhood keeps its branch positions as seasons change across rooms and saves',async()=>{
  const {streetSeason}=await import('./streetSeason')
  const a=geometryOnly(street),b=geometryOnly(()=>street(29))
  const crown=(g:T.Group)=>g.getObjectByName('street canopy') as T.Mesh
  const spring=crown(a).geometry,autumn=crown(b).geometry
  const wood=a.getObjectByName('street branches') as T.Mesh
  assert.equal(wood.geometry,(b.getObjectByName('street branches') as T.Mesh).geometry)
  assert.notEqual(spring,autumn)
  assert.equal(a.userData.season,'Spring')
  assert.equal(streetSeason(a,14),false)
  assert.equal(streetSeason(a,15),true)
  const summer=crown(a).geometry
  assert.notEqual(summer.attributes.color,autumn.attributes.color)
  assert.equal(summer.attributes.position,autumn.attributes.position)
  assert.equal(streetSeason(a,29),true)
  assert.equal(crown(a).geometry,autumn)
  const pavement=(g:T.Group)=>(g.getObjectByName('pavement foliage') as T.Mesh).geometry
  assert.equal(streetSeason(a,43),true)
  assert.equal(crown(a).visible,false)
  assert.equal(crown(b).visible,true)
  assert.ok(pavement(a).index!.count<pavement(b).index!.count)
  assert.equal(streetSeason(a,57),true)
  assert.equal(crown(a).visible,true)
  assert.equal(crown(a).geometry,spring)
  for(const mesh of [spring,summer,autumn,pavement(a),pavement(b)]){
    assert.ok(mesh.attributes.color.array.every(Number.isFinite))
    assert.ok(mesh.attributes.position.array.every(Number.isFinite))
    assert.ok(mesh.index!.array.every(i=>i<mesh.attributes.position.count))
  }
  dispose(a)
  dispose(b)
})
