import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {cpuMask} from './clip/frame'
import {visibleGeometry} from './visibility'

const moduleBytes=Uint8Array.from(readFileSync('public/engine/raster.wasm')).buffer
const camera=()=>new T.PerspectiveCamera(48,1,.014,70)
const plane=(size:number,z:number,x=0)=>{
  const o=new T.Mesh(new T.PlaneGeometry(size,size,13,13),new T.MeshStandardMaterial())
  o.position.set(x,0,z)
  return o
}
test('only solids block surfaces, with visible objects restored before shadow or room edits',async()=>{
  const c=camera(),root=new T.Group()
  const wall=plane(3,-2),page=plane(.4,-3,-.5),glass=plane(.5,-1,.2)
  glass.material.transparent=true
  root.add(wall,page,glass)
  const mask=await cpuMask(root,moduleBytes)
  const originals=[wall,page,glass].map(o=>o.geometry)
  mask.render(c,320,320)
  assert.ok(wall.geometry.drawRange.count>100)
  assert.ok(page.geometry.drawRange.count<page.geometry.index!.count*.17)
  assert.ok(glass.geometry.drawRange.count>100)
  mask.restore()
  for(const [i,o] of [wall,page,glass].entries())assert.equal(o.geometry,originals[i])
  wall.material.alphaTest=.5
  mask.render(c,320,320)
  assert.equal(page.geometry.drawRange.count,page.geometry.index!.count)
  mask.restore()
  wall.material.alphaTest=0
  wall.position.x=4
  mask.render(c,320,320)
  assert.equal(page.geometry.drawRange.count,page.geometry.index!.count)
  mask.dispose()
  assert.equal(page.geometry,originals[1])
})

test('preserve reflected geometry, near-plane crossings and resized perspective frames',async()=>{
  const c=camera(),root=new T.Group()
  const a=plane(.48,-2)
  const b=a.clone()
  b.scale.x=-1
  b.position.x=.59
  const geom=new T.BufferGeometry()
  geom.setAttribute('position',new T.Float32BufferAttribute([-.3,-.21,-1,.3,-.21,-1,0,.3,.42],3))
  const crossing=new T.Mesh(geom,new T.MeshBasicMaterial({side:T.DoubleSide}))
  root.add(a,b,crossing)
  const src=a.geometry
  const pass=await cpuMask(root,moduleBytes)
  for(const [w,h] of [[160,160],[289,220],[728,414]]){
    c.aspect=w/h
    c.updateProjectionMatrix()
    pass.render(c,w,h)
    assert.notEqual(a.geometry,b.geometry)
    assert.equal(crossing.geometry.drawRange.count,3)
    assert.ok(a.geometry.drawRange.count>0&&b.geometry.drawRange.count>0)
    pass.restore()
    assert.equal(src,a.geometry)
  }
  pass.dispose()
})

test('do not retain stale passages after invisible, rebuilt or moved meshes',async()=>{
  const c=camera(),root=new T.Group(),near=plane(2,-2),far=plane(.3,-3)
  root.add(near,far)
  const pass=await cpuMask(root,moduleBytes)
  pass.render(c,284,284)
  pass.restore()
  near.visible=false
  pass.render(c,284,284)
  assert.equal(far.geometry.drawRange.count,far.geometry.index!.count)
  pass.restore()
  near.visible=true
  near.geometry=new T.PlaneGeometry(.1,.1,2,2)
  const replacement=near.geometry
  pass.render(c,284,284)
  assert.equal(far.geometry.drawRange.count,far.geometry.index!.count)
  pass.dispose()
  assert.equal(near.geometry,replacement)
})


test('failed, corrupt and late modules retain ordinary visibility and restore geometry',async()=>{
  const scene=new T.Group()
  const wall=plane(2,-2)
  scene.add(wall)
  const geometry=wall.geometry
  for(const source of [
    ()=>Promise.reject(new Error('Offline')),
    async()=>new ArrayBuffer(4),
    async()=>moduleBytes,
  ]){
    const filter=visibleGeometry(scene,source)
    await filter.ready
    const before=filter.trim(camera(),330,250)
    if(before)assert.ok(before.keep>0)
    filter.restore()
    assert.equal(wall.geometry,geometry)
    assert.equal(filter.trim(camera(),4100,2200),undefined)
    assert.notEqual(wall.geometry,geometry)
    filter.restore()
    assert.equal(wall.geometry,geometry)
    filter.dispose()
  }
  let resume!:(buf:ArrayBuffer)=>void
  const filter=visibleGeometry(scene,()=>new Promise(r=>resume=r))
  filter.dispose()
  resume(moduleBytes)
  await filter.ready
  assert.equal(wall.geometry,geometry)
})

test('the loaded visibility pass selects a real subset of a covered draw',async()=>{
  const root=new T.Group()
  const shelf=plane(2,-1),hidden=plane(.4,-2)
  root.add(shelf,hidden)
  const filter=visibleGeometry(root,async()=>moduleBytes)
  await filter.ready
  const data=filter.trim(camera(),256,165)
  assert.ok(data?.keep&&data.memory<3000000)
  filter.restore()
  filter.dispose()
})

test('a subpixel paper edge can round to a front face in the driver',async()=>{
  const c=camera(),root=new T.Group()
  const g=new T.BufferGeometry()
  // Project through a sample center with a width smaller than the
  // fixed-point edge uncertainty. Reverse the thinnest triangle.
  g.setAttribute('position',new T.Float32BufferAttribute([
    -.3,0,-1, 0,.00004,-1, .3,0,-1,
    -.3,0,-1, 0,.20,-1, .3,0,-1,
  ],3))
  const paper=new T.Mesh(g,new T.MeshStandardMaterial())
  root.add(paper)
  const pass=await cpuMask(root,moduleBytes)
  pass.render(c,455,291)
  assert.equal(paper.geometry.drawRange.count,3)
  assert.deepEqual([...paper.geometry.index!.array.slice(0,3)],[0,1,2])
  pass.dispose()
})

test('empty draws skip shader work without hiding children or changing shared layer masks',async()=>{
  const root=new T.Group()
  const c=camera(),back=plane(.42,-2)
  const wall=new T.BufferGeometry()
  wall.setAttribute('position',new T.Float32BufferAttribute([-2,-1,-1,2,-1,-1,0,2,-1],3))
  const near=new T.Mesh(wall,new T.MeshStandardMaterial())
  const child=plane(.2,1.4)
  back.add(child)
  root.add(near,back)
  const mask=await cpuMask(root,moduleBytes)
  const original=back.layers
  child.layers=original
  original.enable(2)
  const expected=original.mask
  mask.render(c,320,320)
  assert.equal(back.geometry.drawRange.count,0)
  assert.ok(!back.layers.test(c.layers))
  assert.ok(child.layers.test(c.layers))
  assert.ok(child.geometry.drawRange.count>0)
  mask.restore()
  assert.equal(back.layers,original)
  assert.equal(back.layers.mask,expected)
  near.visible=false
  mask.render(c,320,320)
  assert.ok(back.layers.test(c.layers))
  mask.dispose()
  assert.equal(back.layers,original)
})

test('directional shadows keep reversed sides, cutout silhouettes and every off-camera light caster',async()=>{
  const root=new T.Group(),sun=new T.DirectionalLight()
  sun.position.set(0,0,8)
  sun.shadow.mapSize.set(2048,2048)
  const front=plane(.8,0),rear=plane(.8,-.3),both=plane(.8,0,2.9)
  const custom=plane(.8,0,-1.5),skip=plane(.8,-1)
  rear.rotation.y=Math.PI
  both.material.side=T.DoubleSide
  both.material.alphaTest=.8
  for(const item of [front,rear,both,custom])item.castShadow=true
  custom.customDepthMaterial=new T.MeshDepthMaterial()
  root.add(front,rear,both,custom,skip)
  const originals=root.children.map(o=>(o as T.Mesh).geometry)
  const filter=visibleGeometry(root,async()=>moduleBytes)
  await filter.ready
  const frame=filter.sunlight(sun)
  assert.ok(frame&&frame.memory<3000000)
  assert.equal(front.geometry.drawRange.count,0)
  assert.equal(rear.geometry.drawRange.count,originals[1].index!.count)
  assert.equal(both.geometry.drawRange.count,originals[2].index!.count)
  assert.equal(custom.geometry,originals[3])
  assert.equal(skip.geometry,originals[4])
  filter.restore()
  front.material.shadowSide=T.FrontSide
  front.scale.x=-1
  filter.sunlight(sun)
  assert.equal(front.geometry.drawRange.count,originals[0].index!.count)
  filter.dispose()
  root.children.forEach((o,i)=>assert.equal((o as T.Mesh).geometry,originals[i]))
})

test('the light pass restores the original room after an interrupted draw and skips mixed shadows',async()=>{
  const {Stage,castShadows}=await import('./lens')
  const stage=new Stage(),view=camera(),sun=new T.DirectionalLight()
  const mesh=plane(.8,-3,3),original=mesh.geometry
  mesh.castShadow=true
  sun.position.set(0,0,8)
  sun.castShadow=true
  stage.scene.add(sun,sun.target)
  stage.staticRoot.add(mesh)
  const filter=visibleGeometry(stage.staticRoot,async()=>moduleBytes)
  await filter.ready
  let mixed=false
  const renderer={
    shadowMap:{type:T.PCFShadowMap},
    render(){
      if(mixed)assert.equal(mesh.geometry,original)
      else assert.equal(mesh.geometry.drawRange.count,0)
      throw Error('Interrupted')
    },
  } as unknown as T.WebGLRenderer
  for(const another of [false,true]){
    mixed=another
    if(mixed){
      const bulb=new T.PointLight()
      bulb.castShadow=true
      stage.scene.add(bulb)
    }
    assert.throws(()=>castShadows(renderer,stage.scene,view,filter),/Interrupted/)
    assert.equal(mesh.geometry,original)
    assert.equal(mesh.layers.mask,1)
    assert.equal(view.layers.mask,1)
    assert.equal(sun.shadow.camera.layers.mask,1)
  }
  filter.dispose()
})
