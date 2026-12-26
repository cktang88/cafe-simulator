import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import * as T from 'three'
import {cutPanels,dressGuest,wovenPanels} from './dyes'
import {dispose} from './build'
import {neighborhoodIndex} from '../sim/customers'

function jacket(){
  const geo=new T.BufferGeometry()
  const p=[.01,1.11,.02, .4,1.11,.02, .53,1.05,.04, -.53,1.05,.04, .02,1.36,.05, .11,.84,.05]
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute([.51,.62, .82,.32, .88,.21, .12,.21, .5,.50, .16,.62],2))
  cutPanels(geo,1)
  const shared=new T.MeshStandardMaterial({name:'body',map:new T.Texture()})
  wovenPanels(shared)
  const create=(name:string,member=0)=>{
    const actor=new T.Group(),body=new T.SkinnedMesh(geo,shared)
    body.name='actor_body'
    body.userData.shared=true
    actor.add(body)
    dressGuest(actor,1,name,member)
    const shader={uniforms:{} as Record<string,{value:T.Vector4}>,
      vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader}
    Reflect.apply(body.material.onBeforeCompile,body.material,[shader,{}])
    assert.match(shader.vertexShader,/panel=clothPanel/)
    assert.match(shader.fragmentShader,/#define WOVEN_PANEL/)
    assert.match(shader.fragmentShader,/outgoingLight\+=panel/)
    const tone=shader.uniforms.clothTone?.value.toArray().join(',')??'original'
    return {actor,body,tone}
  }
  return {geo,shared,create}
}

test('the jacket excludes hand, neck and trouser islands on the same texture',()=>{
  const {geo}=jacket()
  assert.deepEqual(Array.from(geo.getAttribute('clothPanel').array),[255,255,0,0,0,0])
})

test('the original twelve names per face have stable distinct palettes across visits',()=>{
  const {create}=jacket()
  const names='Ruby Molly Nora Isla Jane Rae Alice Erin Amelia Rose Heidi Violet'.split(' ')
  const looks=names.map(name=>create(name).tone)
  assert.equal(new Set(looks).size,names.length)
  for(const [i,name] of names.entries()){
    assert.equal(neighborhoodIndex(name),i)
    assert.equal(create(name).tone,looks[i])
    assert.notEqual(create(name+' B.').tone,looks[i])
  }
  assert.equal(neighborhoodIndex('Event guest'),undefined)
  assert.equal(create('Event guest',2).tone,create('Event guest',2).tone)
})

test('disposal frees only this person’s local material and keeps the shared scans',()=>{
  const {create,shared,geo}=jacket()
  const ruby=create('Ruby'),molly=create('Molly')
  assert.notEqual(ruby.body.material,shared)
  assert.notEqual(ruby.body.material,molly.body.material)
  assert.equal(ruby.body.geometry,geo)
  assert.equal(ruby.body.material.map,shared.map)
  assert.equal(ruby.body.material.customProgramCacheKey(),molly.body.material.customProgramCacheKey())
  const released:string[]=[]
  shared.addEventListener('dispose',()=>released.push('shared'))
  shared.map!.addEventListener('dispose',()=>released.push('map'))
  geo.addEventListener('dispose',()=>released.push('geometry'))
  ruby.body.material.addEventListener('dispose',()=>released.push('Ruby'))
  molly.body.material.addEventListener('dispose',()=>released.push('Molly'))
  dispose(ruby.actor)
  assert.deepEqual(released,['Ruby'])
  dispose(molly.actor)
  assert.deepEqual(released,['Ruby','Molly'])
})

test('visitors with the same portrait and a surname initial keep their own dye lot',()=>{
  const {create}=jacket()
  const names='Ruby Molly Nora Isla Jane Rae Alice Erin Amelia Rose Heidi Violet'.split(' ')
  const swatches=['',...'BCHKPST'.split('').map(k=>' '+k+'.')].flatMap(suffix=>
    names.map(name=>create(name+suffix).tone))
  assert.equal(new Set(swatches).size,96)
  assert.notEqual(create('Ruby',1).tone,create('Ruby',2).tone)
})

test('the full ribbed sleeve is dyed down to the cuff without touching the hand',()=>{
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute([.51,1.027,0,.52,1.052,0,.18,.83,0],3))
  geo.setAttribute('uv',new T.Float32BufferAttribute([.93,.584,.87,.158,.91,.568],2))
  cutPanels(geo,0)
  assert.deepEqual(Array.from(geo.getAttribute('clothPanel').array),[255,0,0])
})

test('a visitor releases a complete set of local hair and eyelash materials once, preserving shared maps',()=>{
  const map=new T.Texture(),hair=new T.MeshStandardMaterial({map}),lashes=new T.MeshBasicMaterial({map})
  const mesh=new T.Mesh(new T.PlaneGeometry(),[hair,lashes,hair])
  Object.assign(mesh.userData,{shared:true,localPaint:true})
  const released:string[]=[]
  hair.addEventListener('dispose',()=>released.push('hair'))
  lashes.addEventListener('dispose',()=>released.push('lashes'))
  mesh.geometry.addEventListener('dispose',()=>released.push('geometry'))
  map.addEventListener('dispose',()=>released.push('map'))
  dispose(mesh)
  assert.deepEqual(released,['hair','lashes'])
})
