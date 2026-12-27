import {liveAssets,asset} from '../paint'
import * as T from 'three'
import {axes,fieldBytes,roomGrid} from './roomGrid'
import type {Stage} from './lens'
import {solarResponse} from './sunBounce'

const {width,height,depth,from,step}=roomGrid
// Lay out the six directional grids side by side. RGB8 is linear light,
// sampled at texel centres so the hardware can interpolate all three axes
// without leaking across adjacent grids. A fourth channel keeps rows aligned.
export function windowTexture(bytes:Uint8Array){
  if(bytes.byteLength!==fieldBytes)throw Error('Incomplete window field')
  const data=new Uint8Array(width*height*depth*axes.length*4)
  for(let i=0,p=0;i<height*depth;i++)for(let x=0;x<width;x++)for(let k=0;k<6;k++){
    const q=((6*i+k)*width+x)*4
    data[q]=bytes[p++]
    data[q+1]=bytes[p++]
    data[q+2]=bytes[p++]
    data[q+3]=255
  }
  const t=new T.Data3DTexture(data,width*6,height,depth)
  t.minFilter=t.magFilter=T.LinearFilter
  t.needsUpdate=true
  t.name='Window irradiance'
  return t
}

let source:Promise<Uint8Array>|undefined
export async function readWindows(){
  if(!liveAssets()||!import.meta.env?.BASE_URL)return null
  try{
    source??=fetch(asset('mat/daylight.bin')).then(async r=>{
      if(!r.ok)throw Error('Missing window field')
      return new Uint8Array(await r.arrayBuffer())
    })
    return windowTexture(await source)
  }catch{
    source=undefined
    return null
  }
}

const response=/* glsl */`
uniform highp sampler3D windowVolume;
uniform float windowCloud;
uniform float windowNight;
uniform float windowMix;
vec3 windowDiffuse(vec3 indirect,vec3 pigment,vec3 n,vec3 world) {
  float day=windowMix*(1.-windowNight)*smoothstep(-8.37,-7.74,world.z);
  if(day<.001)return indirect;
  vec3 at=(world-vec3(${from.join(',')}))/vec3(${step.join(',')});
  const vec3 size=vec3(${width}.,${height}.,${depth}.);
  vec3 p=(clamp(at,vec3(0.),size-1.)+.5)/size;
  // Select three faces from the ambient cube. The squared components sum
  // to one, and a face has zero weight as its normal changes sign.
  vec3 face=(vec3(.0,2.,4.)+step(n,vec3(.0))+p.x)/6.;
  vec3 weight=n*n;
  vec3 energy=texture(windowVolume,vec3(face.x,p.yz)).rgb*weight.x
             +texture(windowVolume,vec3(face.y,p.yz)).rgb*weight.y
             +texture(windowVolume,vec3(face.z,p.yz)).rgb*weight.z;
  vec3 air=mix(vec3(.97,1.,1.064),vec3(.758,.902,1.13),windowCloud);
  // Light through broad, sky-facing panes cools upright faces and
  // fabric. The floor-facing lobe keeps the timber's reflected hue.
  // Preserve the strengths of the individual directions, so the guest
  // still turns from open sky into the deep shade of the service aisle.
  float skyFacing=1.-smoothstep(.05,.92,-n.y);
  float broad=dot(energy,vec3(.72,.24,.04));
  vec3 skylight=mix(energy,vec3(broad),.69)*vec3(.99,1.18,1.315);
  energy=mix(energy,skylight,skyFacing);
  vec3 transmitted=energy*(255./128.)*air;
  // Replace part of the uniform ambient contribution. The direct sun,
  // moving shadows, specular lobes and lamps are treated separately.
  #ifdef CAFE_BOUNCE
    transmitted+=sunlightBounce(world,n);
  #endif
  return indirect*(1.-day*.452)+pigment*transmitted*(day*.79);
}
`

export function roomDaylight(map:T.Data3DTexture,config:Pick<Stage['config'],'night'|'cloud'>&Partial<Pick<Stage['config'],'solarTint'|'solarMap'>>){
  const mix={value:1}
  const volume=config.solarMap?.value&&config.solarTint?{solarMap:config.solarMap,solarTint:config.solarTint}:null
  function layer(source:T.Material,local:boolean){
    if(!(source instanceof T.MeshStandardMaterial))return local?source:source.clone()
    const material=local?source:source.clone()
    const paint=source.onBeforeCompile,key=source.customProgramCacheKey()
    material.customProgramCacheKey=()=>key+(volume?'-window-sun':'-window')
    material.onBeforeCompile=(shader,renderer)=>{
      paint.call(material,shader,renderer)
      Object.assign(shader.uniforms,{windowVolume:{value:map},windowMix:mix,windowNight:config.night,windowCloud:config.cloud})
      const lean=shader.fragmentShader.includes('#define CAFE_SUN')
      if(lean){
        shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`
          ambientLight=windowDiffuse(ambientLight,vec3(1.),n,vWorld);
        `)
      }else{
        shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`
          vec3 fieldPosition=cameraPosition-vViewPosition*mat3(viewMatrix);
          reflectedLight.indirectDiffuse=windowDiffuse(reflectedLight.indirectDiffuse,
            material.diffuseContribution,normal*mat3(viewMatrix),fieldPosition);
          #include <aomap_fragment>
        `)
      }
      if(volume)Object.assign(shader.uniforms,volume)
      shader.fragmentShader=(volume?'#define CAFE_BOUNCE\n'+solarResponse:'')+response+shader.fragmentShader
    }
    return material
  }
  function apply(root:T.Object3D){
    root.traverse(mesh=>{
      if(!(mesh instanceof T.SkinnedMesh))return
      const local=!mesh.userData.shared||!!mesh.userData.localPaint
      const m=mesh.material
      mesh.material=Array.isArray(m)?m.map(mat=>layer(mat,local)):layer(m,local)
      if(mesh.userData.shared)mesh.userData.localPaint=true
    })
  }
  return {apply,mix,dispose:()=>map.dispose()}
}
export type RoomDaylight=ReturnType<typeof roomDaylight>
