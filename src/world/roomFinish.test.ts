import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {roomFinish,finishIndex} from './roomFinish'
import {fast} from './fast'

function code(m:T.Material,fragmentShader:string){
  const shader={vertexShader:'',fragmentShader,uniforms:{}}
  Reflect.apply(m.onBeforeCompile,m,[shader,{}])
  return shader.fragmentShader
}

test('shared finishes keep independent native keys and run at the intended lighting stage',()=>{
  const keys=new Set(),ids=new Set()
  const base=T.ShaderLib.standard.fragmentShader
  const end='#include <opaque_fragment>',light='#include <emissivemap_fragment>'
  for(const [name,hook] of Object.entries(roomFinish)){
    const material=new T.MeshStandardMaterial()
    material.onBeforeCompile=hook
    const fragment=code(material,base)
    assert.ok(fragment.length>base.length)
    assert.ok(fragment.startsWith(base.substring(0,base.indexOf(light))))
    assert.ok(fragment.endsWith(base.substring(base.indexOf(end))))
    if(name==='opal')assert.ok(fragment.indexOf('totalEmissiveRadiance*=')>fragment.indexOf(light))
    keys.add(material.customProgramCacheKey())
    ids.add(finishIndex(material))
  }
  assert.equal(keys.size,Object.keys(roomFinish).length)
  assert.equal(ids.size,keys.size)
  assert.ok(!ids.has(undefined)&&!ids.has(0))
})

test('software materials retain every finish in one program and leave custom hooks independent',()=>{
  const scene=new T.Scene()
  const panel=()=>new T.Mesh(new T.PlaneGeometry(),new T.MeshStandardMaterial())
  const custom=panel()
  custom.material.onBeforeCompile=shader=>{shader.fragmentShader+='\n// local finish'}
  const meshes=[panel(),...Object.values(roomFinish).map(hook=>{
    const mesh=panel()
    mesh.material.onBeforeCompile=hook
    return mesh
  })]
  scene.add(custom,...meshes)
  const renderer=fast(scene)
  Reflect.apply(scene.onBeforeRender,scene,[])
  const proxies=meshes.map(({material}:T.Mesh)=>{
    assert.ok(material instanceof T.RawShaderMaterial)
    return material
  })
  const shader=code(proxies[0],proxies[0].fragmentShader)
  assert.match(shader,/uniform int uFinish;/)
  assert.match(shader,/float through/)
  assert.match(shader,/float opal/)
  assert.match(shader,/nightPrint/)
  assert.match(shader,/paperLight/)
  assert.equal(new Set(proxies.map(o=>o.customProgramCacheKey())).size,1)
  assert.equal(new Set(proxies.map(o=>o.uniforms.uFinish.value)).size,meshes.length)
  assert.notEqual(custom.material.customProgramCacheKey(),proxies[0].customProgramCacheKey())
  assert.match(code(custom.material,''),/local finish/)
  Reflect.apply(scene.onAfterRender,scene,[])
  renderer.dispose()
})
