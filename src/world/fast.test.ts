import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {environmentProbe} from './fastLight'
import {fast} from './fast'
import {nearby} from './backLight'
import {localReflections} from './barLight'

function hdr(direction=false){
  const w=128,h=64,data=new Uint16Array(w*h*4)
  for(let i=0;i<w*h;i++){
    data[i*4]=T.DataUtils.toHalfFloat(direction&&i>=w*h/2?0:2)
    data[i*4+1]=T.DataUtils.toHalfFloat(.25)
    data[i*4+2]=data[i*4+3]=T.DataUtils.toHalfFloat(1)
  }
  const tex=new T.DataTexture(data,w,h,T.RGBAFormat,T.HalfFloatType)
  tex.mapping=T.EquirectangularReflectionMapping
  tex.flipY=true
  return tex
}
const begin=(s:T.Scene)=>Reflect.apply(s.onBeforeRender,s,[])
const end=(s:T.Scene)=>Reflect.apply(s.onAfterRender,s,[])
const converted=(m:T.Mesh)=>{
  const result=m.material
  assert.ok(result instanceof T.RawShaderMaterial)
  return result
}

test('half-float equirectangular light probes preserve constant radiance and positive-Y orientation',()=>{
  const source=hdr(),uniform=environmentProbe(source)
  assert.equal(environmentProbe(source),uniform)
  assert.ok(uniform[0].distanceTo(new T.Vector3(2,.25,1))<.0001)
  for(const band of uniform.slice(1))assert.ok(band.length()<.001)
  const b=environmentProbe(hdr(true))
  assert.ok(Math.abs(b[2].x-1)<.001)
  assert.ok(b[2].y<.001)
})

test('a frame borrows visible meshes and restores originals before editing, replacement or disposal',()=>{
  const scene=new T.Scene(),root=new T.Group(),map=hdr()
  const sun=new T.DirectionalLight(0xffffff,6)
  sun.castShadow=true
  scene.add(sun,root)
  scene.environment=map
  let before=0,after=0
  scene.onBeforeRender=()=>{before++}
  scene.onAfterRender=()=>{after++}
  const source=new T.MeshStandardMaterial({color:0x804735,vertexColors:true})
  const a=new T.Mesh(new T.BoxGeometry(),source)
  const b=a.clone(),outside=a.clone()
  root.add(a,b)
  scene.add(outside)
  const f=fast(scene,root)
  begin(scene)
  const p=converted(a)
  assert.equal(converted(b),p)
  assert.equal(outside.material,source)
  assert.equal(p.uniforms.uSunLight.value.r,6)
  assert.equal(p.uniforms.uFlags.value.w,1)
  const env=p.uniforms.uEnv.value as T.Texture
  assert.equal(env.mapping,T.UVMapping)
  assert.equal(env.generateMipmaps,true)
  assert.equal(map.mapping,T.EquirectangularReflectionMapping)
  end(scene)
  assert.equal(a.material,source)
  assert.equal(b.material,source)
  const newer=a.clone()
  newer.material=new T.MeshStandardMaterial({color:'red'})
  root.add(newer)
  source.color.set(0x11ff11)
  sun.intensity=2.25
  f.update()
  begin(scene)
  assert.equal(converted(a),p)
  assert.equal(p.uniforms.uBase.value.y,1)
  assert.equal(p.uniforms.uSunLight.value.r,2.25)
  assert.equal(converted(newer).uniforms.uBase.value.x,1)
  assert.notEqual(converted(newer),p)
  end(scene)
  let released=0
  p.addEventListener('dispose',()=>released++)
  source.dispose()
  assert.equal(released,1)
  begin(scene)
  assert.notEqual(converted(a),p)
  f.dispose()
  assert.equal(a.material,source)
  begin(scene);end(scene)
  assert.equal(a.material,source)
  assert.deepEqual([before,after],[4,3])
})

test('local lighting hooks, transparency and instanced alpha-cutout shadows survive conversion',()=>{
  const scene=new T.Scene(),map=new T.Texture()
  const glass=nearby(new T.MeshStandardMaterial({transparent:true,opacity:.27,depthWrite:false}),'stock','glass')
  const steel=localReflections(new T.MeshStandardMaterial(),'steel')
  const foliage=new T.MeshLambertMaterial({map,alphaTest:.4,side:T.DoubleSide,fog:false})
  const leaves=new T.InstancedMesh(new T.BoxGeometry(),foliage,4)
  const a=new T.Mesh(leaves.geometry,glass),b=new T.Mesh(leaves.geometry,steel)
  scene.add(a,b,leaves)
  const f=fast(scene)
  begin(scene)
  const m=converted(leaves)
  assert.equal(m.defines.INSTANCES,1)
  assert.equal(m.defines.CUTOUT,1)
  assert.equal(m.alphaTest,.4)
  assert.equal(Reflect.get(m,'map'),map)
  assert.equal(m.side,T.DoubleSide)
  assert.equal(m.uniforms.uFog.value.w,0)
  assert.equal(converted(a).uniforms.uBase.value.w,.27)
  assert.equal(converted(a).depthWrite,false)
  for(const mesh of [a,b]){
    const proxy=converted(mesh)
    const shader={vertexShader:proxy.vertexShader,fragmentShader:proxy.fragmentShader,uniforms:proxy.uniforms}
    Reflect.apply(proxy.onBeforeCompile,proxy,[shader,{}])
    if(mesh===a){
      const {backTint,backFixture}=shader.uniforms
      assert.deepEqual([...backTint.value.toArray(),...backFixture.value.toArray()],glass.userData.fixture)
    }
    assert.doesNotMatch(shader.vertexShader,/#include <begin_vertex>/)
    assert.doesNotMatch(shader.fragmentShader,/#include/)
    assert.match(shader.fragmentShader,mesh===a?/backSource/:/shopLight/)
  }
  end(scene)
  assert.equal(a.material,glass)
  assert.equal(b.material,steel)
  f.dispose()
})

test('repeated wood scans share storage while retaining per-surface UV matrices',()=>{
  const scene=new T.Scene()
  function panel(repeat:number,srgb=true){
    const map=new T.Texture()
    map.name='oak-d'
    map.image={src:'https://example.org/mat/oak-d.webp'}
    if(srgb)map.colorSpace=T.SRGBColorSpace
    map.repeat.set(repeat,1)
    const mesh=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({map}))
    scene.add(mesh)
    return mesh
  }
  const wide=panel(3),narrow=panel(.5),relief=panel(3,false)
  const f=fast(scene)
  begin(scene)
  const a=converted(wide).uniforms,b=converted(narrow).uniforms,c=converted(relief).uniforms
  assert.equal(a.uMap.value,b.uMap.value)
  assert.notEqual(a.uMap.value,c.uMap.value)
  assert.equal(a.uMapTransform.value.elements[0],3)
  assert.equal(b.uMapTransform.value.elements[0],.5)
  end(scene)
  assert.notEqual(wide.material.map,narrow.material.map)
  f.dispose()
})

test('body and facial variants preserve bone, blink and smile inputs on a shared material',()=>{
  const scene=new T.Scene()
  const skin=new T.MeshStandardMaterial()
  const geo=new T.BoxGeometry()
  const faceGeo=geo.clone()
  faceGeo.morphAttributes.position=[geo.attributes.position.clone(),geo.attributes.position.clone()]
  faceGeo.morphAttributes.normal=[geo.attributes.normal.clone(),geo.attributes.normal.clone()]
  const body=new T.SkinnedMesh(geo,skin),face=new T.SkinnedMesh(faceGeo,skin)
  face.morphTargetInfluences![0]=.72
  scene.add(body,face)
  const f=fast(scene)
  begin(scene)
  const bodyDraw=converted(body),faceDraw=converted(face)
  assert.notEqual(bodyDraw,faceDraw)
  assert.equal(bodyDraw.defines.USE_SKINNING,1)
  assert.equal(bodyDraw.defines.USE_MORPHTARGETS,undefined)
  assert.equal(faceDraw.defines.USE_SKINNING,1)
  assert.equal(faceDraw.defines.MORPHTARGETS_COUNT,2)
  assert.equal(faceDraw.defines.MORPHTARGETS_TEXTURE_STRIDE,2)
  assert.equal(faceDraw.defines.USE_MORPHNORMALS,1)
  end(scene)
  assert.equal(face.morphTargetInfluences![0],.72)
  assert.equal(face.material,skin)
  f.dispose()
})

test('an unsupported cube stays on the native pipeline, including a mid-session probe replacement',()=>{
  const scene=new T.Scene(),material=new T.MeshStandardMaterial()
  const mesh=new T.Mesh(new T.BoxGeometry(),material)
  const cube=new T.CubeTexture()
  cube.isPMREMTexture=true
  cube.clone=()=>{throw Error('A prefiltered cube cannot be cloned')}
  scene.environment=cube
  scene.add(mesh)
  const f=fast(scene)
  begin(scene)
  assert.equal(mesh.material,material)
  end(scene)
  scene.environment=hdr()
  f.update()
  begin(scene)
  assert.equal(converted(mesh).uniforms.uEnv.value.mapping,T.UVMapping)
  end(scene)
  scene.environment=cube
  f.update()
  begin(scene)
  assert.equal(mesh.material,material)
  end(scene)
  f.dispose()
})

test('a bright one-texel window contributes equally on odd and even panorama columns',()=>{
  const light=(col:number)=>{
    const data=new Float32Array(1024*8*4)
    data[4*(1024*3+col)]=100
    return environmentProbe(new T.DataTexture(data,1024,8,T.RGBAFormat,T.FloatType))[0].x
  }
  assert.ok(light(25)>0)
  assert.equal(light(25),light(26))
})

test('the prefiltered café cube shares its native upload, handedness and roughness levels with the software shader',()=>{
  const faces=Array.from({length:6},()=>({
    width:2,height:2,
    mipmaps:[{width:2,height:2,data:new Uint16Array(16)},{width:1,height:1,data:new Uint16Array(4)}],
  }))
  const cube=new T.CompressedCubeTexture(faces,undefined,T.HalfFloatType)
  cube.isPMREMTexture=true
  let released=0
  cube.addEventListener('dispose',()=>released++)
  const scene=new T.Scene(),mesh=new T.Mesh(new T.SphereGeometry(),new T.MeshStandardMaterial())
  scene.add(mesh)
  scene.environment=cube
  const f=fast(scene)
  begin(scene)
  const material=converted(mesh)
  assert.equal(material.defines.FILTERED_CUBE,1)
  const u=material.uniforms
  assert.equal(u.uCube.value,cube)
  assert.equal(u.uCubeLod.value,1)
  assert.equal(u.uEnv.value,null)
  assert.equal(u.uOrientation.value.elements[0],-1)
  end(scene)
  scene.environment=hdr()
  f.update()
  begin(scene)
  assert.equal(converted(mesh).defines.FILTERED_CUBE,undefined)
  assert.notEqual(converted(mesh),material)
  end(scene)
  f.dispose()
  assert.equal(released,0)
})
