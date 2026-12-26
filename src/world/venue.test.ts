import test from 'node:test'
import assert from 'node:assert/strict'
import {rooms} from './venue'
import {Stage} from './lens'

test('front counter and both drink stations share one cast even if still loading',async()=>{
  let visits=0,releases=0
  const cache=rooms(async()=>({id:++visits,dispose:()=>releases++}))
  const one=cache.visit('floor','oak')
  assert.equal(cache.visit('bar','oak'),one)
  assert.equal(cache.visit('tea','oak'),one)
  const cold=cache.visit('stock',''),oven=cache.visit('kitchen','')
  assert.equal(await cache.visit('floor','oak'),await one)
  assert.equal((await one).id,1)
  assert.equal(visits,3)
  const edit=cache.visit('bar','walnut')
  assert.equal(await cache.visit('stock',''),await cold)
  assert.equal(await cache.visit('kitchen',''),await oven)
  assert.equal(releases,1)
  assert.notEqual(await one,await edit)
  cache.close()
  cache.close()
  await Promise.resolve()
  assert.equal(releases,4)
})

test('a superseded build is released on completion, stale failures never evict the replacement',async()=>{
  const events:string[]=[]
  let finish!:(a:{dispose():void})=>void
  let fail!:(error:Error)=>void
  const one=new Promise<{dispose():void}>((resolve)=>finish=resolve)
  const two=new Promise<{dispose():void}>((_,reject)=>fail=reject)
  const cache=rooms(view=>view==='tea'?one:view==='bar'?two:Promise.resolve({dispose:()=>events.push('ready')}))
  cache.visit('tea','a')
  const stale=cache.visit('bar','b')
  const loaded=cache.visit('floor','c')
  fail(Error('offline'))
  await assert.rejects(stale)
  assert.equal(cache.visit('bar','c'),loaded)
  cache.close()
  finish({dispose:()=>events.push('late')})
  await Promise.resolve()
  assert.deepEqual(events,['ready','late'])
})

test('room-specific uniforms, actors and station rules never bleed into other views',()=>{
  const a=new Stage(),b=new Stage()
  a.config.night.value=1
  a.detail.push(()=>{})
  assert.equal(b.detail.length,0)
  assert.equal(b.config.night.value,0)
  assert.equal(b.scene.children[1],b.actors)
  assert.notEqual(a.actors,b.actors)
})

test('software shadows retain distant casters and restore all camera layers after a failed submission',async()=>{
  const T=await import('three')
  const {castShadows}=await import('./lens')
  const camera=new T.PerspectiveCamera()
  camera.layers.enable(2)
  const scene=new T.Scene()
  const sun=new T.DirectionalLight(),lamp=new T.PointLight(),hidden=new T.SpotLight()
  for(const light of [sun,lamp,hidden])light.castShadow=true
  lamp.shadow.camera.layers.enable(4)
  hidden.layers.set(5)
  const mesh=new T.Mesh()
  mesh.position.set(14,0,7)
  scene.add(mesh,sun,lamp,hidden)
  const renderer={render(){
    assert.equal(mesh.layers.test(camera.layers),false)
    assert.ok(sun.layers.test(camera.layers))
    assert.ok(lamp.layers.test(camera.layers))
    assert.ok(!hidden.layers.test(camera.layers))
    assert.equal(hidden.shadow.camera.layers.mask,1)
    assert.ok(mesh.layers.test(sun.shadow.camera.layers))
    assert.ok(sun.shadow.camera.layers.isEnabled(2))
    assert.ok(lamp.shadow.camera.layers.isEnabled(4))
    assert.ok(!lamp.shadow.camera.layers.isEnabled(2))
    throw Error('Interrupted')
  }} as unknown as import('three').WebGLRenderer
  assert.throws(()=>castShadows(renderer,scene,camera),/Interrupted/)
  assert.equal(camera.layers.mask,5)
  assert.equal(sun.layers.mask,1)
  assert.equal(lamp.layers.mask,1)
  assert.equal(sun.shadow.camera.layers.mask,1)
  assert.equal(lamp.shadow.camera.layers.mask,17)
})
