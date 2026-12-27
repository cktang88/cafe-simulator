// Software-only substitution during WebGLRenderer.render. Source materials
// stay on their meshes between frames so editing, shared models and resource
// disposal keep working exactly as they do in the full renderer.
import * as T from 'three'
import {finishIndex,sharedFinish} from './roomFinish'
import {fastLight,type FastLight} from './fastLight'
import {fastVertex,fastFragment} from './fastShader'
import {fastTextures,type FastTextures} from './fastTextures'

type Surface=T.MeshStandardMaterial|T.MeshBasicMaterial|T.MeshLambertMaterial
type Draw=T.Material|T.Material[]
const identity=new T.Matrix3()
const matrix=(tex?:T.Texture|null)=>{
  if(!tex)return identity
  if(tex.matrixAutoUpdate)tex.updateMatrix()
  return tex.matrix
}
const precision='precision highp float;\nprecision highp int;\n'
const slots=/#include <(?:begin_vertex|map_fragment|roughnessmap_fragment|emissivemap_fragment|aomap_fragment|opaque_fragment)>/g

function variant(mesh:T.Mesh){
  const mode=mesh instanceof T.InstancedMesh?(mesh.instanceColor?'tinted':'instances')
    :mesh instanceof T.SkinnedMesh?'skeleton':'still'
  const count=mesh.morphTargetInfluences?.length
  if(!count)return mode
  const morph=mesh.geometry.morphAttributes
  return [mode,count,morph.color?3:morph.normal?2:1].join('/')
}

function surface(source:Surface,key:string,light:FastLight,{sampler}:FastTextures){
  const [mode,count,stride]=key.split('/')
  const m=source as T.MeshStandardMaterial
  const finish=key==='still'?finishIndex(source):undefined
  const uniforms={
    ...light.uniforms,
    uFog:m.fog===false?{value:new T.Vector4(0,0,0,0)}:light.uniforms.uFog,
    uMap:{value:m.map},uNormal:{value:m.normalMap},uMetal:{value:m.metalnessMap},
    uSurface:{value:m.roughnessMap},bumpMap:{value:m.bumpMap},
    uMapTransform:{value:identity},uNormalTransform:{value:identity},uSurfaceTransform:{value:identity},
    uUV:{value:new T.Vector4()},uReceive:{value:0},
    uBase:{value:new T.Vector4()},uFlags:{value:new T.Vector4()},uParams:{value:new T.Vector4()},
    uExtra:{value:new T.Vector4()},uGlow:{value:new T.Color()},uFinish:{value:finish??0},
  }
  const defines:Record<string,number>={}
  if(mode==='instances'||mode==='tinted')defines.INSTANCES=1
  if(mode==='tinted')defines.INSTANCE_TINT=1
  if(mode==='skeleton')defines.USE_SKINNING=1
  if(count){
    defines.USE_MORPHTARGETS=1
    defines.MORPHTARGETS_COUNT=Number(count)
    defines.MORPHTARGETS_TEXTURE_STRIDE=Number(stride)
    if(Number(stride)>1)defines.USE_MORPHNORMALS=1
  }
  if(m.alphaTest>0)defines.CUTOUT=1
  if(uniforms.uCube.value)defines.FILTERED_CUBE=1
  const proxy=new T.RawShaderMaterial({
    name:'Café surface',glslVersion:T.GLSL3,uniforms,defines,
    vertexShader:fastVertex,fragmentShader:fastFragment,
    side:m.side,shadowSide:m.shadowSide,depthTest:m.depthTest,depthWrite:m.depthWrite,
    colorWrite:m.colorWrite,blending:m.blending,transparent:m.transparent,
    premultipliedAlpha:m.premultipliedAlpha,forceSinglePass:m.forceSinglePass,
    polygonOffset:m.polygonOffset,polygonOffsetFactor:m.polygonOffsetFactor,
    polygonOffsetUnits:m.polygonOffsetUnits,alphaTest:m.alphaTest,
  })
  // WebGLShadowMap obtains its cutout mask from the surface material.
  if(m.alphaTest>0)Object.assign(proxy,{map:m.map})
  proxy.customProgramCacheKey=()=>finish===undefined?source.customProgramCacheKey():'room finishes'
  proxy.onBeforeCompile=(shader,renderer)=>{
    if(finish===undefined)source.onBeforeCompile(shader,renderer)
    else sharedFinish(shader)
    const brush=m.roughnessMap?'#define USE_ROUGHNESSMAP 1\n':''
    shader.vertexShader=precision+'#define varying out\n'+shader.vertexShader.replace(slots,'')
    shader.fragmentShader=precision+'#define varying in\n#define texture2D texture\n'+brush+shader.fragmentShader.replace(slots,'')
  }
  proxy.onBeforeRender=(renderer,_scene,_camera,_geometry,object)=>{
    light.prepare(renderer)
    const receive=object.receiveShadow&&uniforms.uShadowTex.value?1:0
    if(uniforms.uReceive.value!==receive){
      uniforms.uReceive.value=receive
      proxy.uniformsNeedUpdate=true
    }
  }
  let last=-1
  function refresh(frame:number){
    if(last===frame)return proxy
    last=frame
    const {map,color,normalMap,roughnessMap,metalnessMap,normalScale,bumpMap}=m
    const surface=roughnessMap??metalnessMap
    uniforms.uMap.value=sampler(map)
    uniforms.uNormal.value=sampler(normalMap??bumpMap)
    uniforms.uSurface.value=sampler(roughnessMap)
    uniforms.uMetal.value=sampler(metalnessMap)
    uniforms.bumpMap.value=bumpMap??null
    uniforms.uMapTransform.value=matrix(map)
    uniforms.uNormalTransform.value=matrix(normalMap??bumpMap)
    uniforms.uSurfaceTransform.value=matrix(surface)
    uniforms.uUV.value.set(map?.channel??0,normalMap?.channel??bumpMap?.channel??0,surface?.channel??0,m.side===T.BackSide?-1:1)
    uniforms.uBase.value.set(color.r,color.g,color.b,m.transparent?m.opacity:1)
    uniforms.uFlags.value.set(+!!map,+!!roughnessMap,normalMap?1:bumpMap?-1:0,+(m.vertexColors||mode==='tinted'))
    uniforms.uParams.value.set(m.roughness??1,m.metalness??0,m.alphaTest,+(source instanceof T.MeshBasicMaterial))
    uniforms.uExtra.value.set(+!!metalnessMap,normalMap?normalScale.x:m.bumpScale??0,normalScale?.y??1,+!!m.emissiveMap)
    if(m.emissive)uniforms.uGlow.value.copy(m.emissive).multiplyScalar(m.emissiveIntensity)
    else uniforms.uGlow.value.set(0)
    proxy.visible=m.visible
    return proxy
  }
  return {refresh,dispose:()=>proxy.dispose()}
}

export function fast(scene:T.Scene,root:T.Object3D=scene){
  const light=fastLight(scene)
  const textures=fastTextures()
  const cache=new Map<Surface,Map<string,ReturnType<typeof surface>>>()
  const release=(event:{target:T.Material})=>{
    const source=event.target as Surface
    source.removeEventListener('dispose',release)
    cache.get(source)?.forEach(entry=>entry.dispose())
    cache.delete(source)
  }
  let frame=0
  function convert(m:T.Material,mode:string){
    if(!(m instanceof T.MeshStandardMaterial||m instanceof T.MeshBasicMaterial||m instanceof T.MeshLambertMaterial))return m
    let variants=cache.get(m)
    if(!variants){
      m.addEventListener('dispose',release)
      cache.set(m,variants=new Map())
    }
    let entry=variants.get(mode)
    if(!entry)variants.set(mode,entry=surface(m,mode,light,textures))
    return entry.refresh(frame)
  }
  const meshes:T.Mesh[]=[],originals:Draw[]=[]
  function swap(o:T.Object3D){
    if(!(o instanceof T.Mesh)||o instanceof T.BatchedMesh)return
    const mode=variant(o)
    const m=o.material
    meshes.push(o)
    originals.push(m)
    o.material=Array.isArray(m)?m.map(source=>convert(source,mode)):convert(m,mode)
  }
  function restore(){
    for(let i=0;i<meshes.length;i++)meshes[i].material=originals[i]
    meshes.length=originals.length=0
  }
  const before=scene.onBeforeRender,after=scene.onAfterRender
  scene.onBeforeRender=function(...args){
    before.apply(this,args)
    frame++
    if(light.enabled())root.traverseVisible(swap)
  }
  scene.onAfterRender=function(...args){
    restore()
    after.apply(this,args)
  }
  return {
    update(){
      const wasCube=!!light.uniforms.uCube.value
      light.update()
      if(wasCube!==!!light.uniforms.uCube.value)for(const source of cache.keys())release({target:source})
    },
    dispose(){
      restore()
      scene.onBeforeRender=before
      scene.onAfterRender=after
      for(const source of cache.keys())release({target:source})
      textures.clear()
      light.dispose()
    },
  }
}
