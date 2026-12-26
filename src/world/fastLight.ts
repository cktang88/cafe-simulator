// Use a shared, prefiltered café cube directly, with an equirectangular
// fallback for devices that cannot decompress the offline probe.
import * as T from 'three'

const probes=new WeakMap<T.Texture,T.Vector3[]>()
const scale=1/Math.PI
const importedCube=new T.Matrix3().set(-1,0,0,0,1,0,0,0,1)
function cubeLod(t:T.CompressedCubeTexture){
  const face=t.image[0]
  const levels=face&&'mipmaps' in face?face.mipmaps:null
  return Array.isArray(levels)?levels.length-1:-1
}
const filtered=(t:T.Texture|null):t is T.CompressedCubeTexture=>
  t instanceof T.CompressedCubeTexture&&t.isPMREMTexture&&cubeLod(t)>=0
export function environmentProbe(texture:T.Texture){
  const existing=probes.get(texture)
  if(existing)return existing
  const sh=Array.from({length:10},()=>new T.Vector3())
  const {data,width,height}=(texture.image??{}) as {data?:Uint16Array|Float32Array; width:number;height:number}
  if(!data || !width || !height)return sh
  const half=texture.type===T.HalfFloatType
  // Single-pixel HDR light sources can have hundreds of times the radiance
  // of the room. Include every texel of the 1K panorama in the integral.
  const stride=Math.max(1,Math.floor(width/1024)),channels=data.length/(width*height)
  const axis=new Float64Array(width*2)
  for(let col=0;col<width;col+=stride){
    const heading=((col+.5*stride)/width-.5)*Math.PI*2
    axis[col*2]=Math.cos(heading)
    axis[col*2+1]=Math.sin(heading)
  }
  const terms=new Float64Array(10)
  let weight=0
  for(let row=0;row<height;row+=stride){
    const angle=((row+.5*stride)/height-.5)*Math.PI*(texture.flipY?-1:1)
    const y=Math.sin(angle),ring=Math.cos(angle)
    for(let col=0;col<width;col+=stride){
      const x=axis[col*2]*ring,z=axis[col*2+1]*ring
      const base=(row*width+col)*channels
      const r=half?T.DataUtils.fromHalfFloat(data[base]):data[base]
      const g=half?T.DataUtils.fromHalfFloat(data[base+1]):data[base+1]
      const b=half?T.DataUtils.fromHalfFloat(data[base+2]):data[base+2]
      // Lambert's clamped cosine kernel leaves factors 1, 2/3, 1/4
      // in the first three harmonic bands. Retain all three diagonal
      // quadratics so the shader can evaluate a direct vector polynomial.
      terms[0]=1
      terms[1]=2*x;terms[2]=2*y;terms[3]=2*z
      terms[4]=.625*(3*x*x-1);terms[5]=.625*(3*y*y-1);terms[6]=.625*(3*z*z-1)
      terms[7]=3.75*x*y;terms[8]=3.75*x*z;terms[9]=3.75*y*z
      for(let k=0;k<10;k++){
        const c=sh[k],f=terms[k]*ring
        c.x+=r*f;c.y+=g*f;c.z+=b*f
      }
      weight+=ring
    }
  }
  sh.forEach(v=>v.multiplyScalar(1/weight))
  probes.set(texture,sh)
  return sh
}

function unit(direction:T.DirectionalLight,target:T.Vector3){
  return direction.getWorldPosition(target).sub(direction.target.getWorldPosition(new T.Vector3())).normalize()
}

export function fastLight(scene:T.Scene){
  const directions:T.DirectionalLight[]=[],points:T.PointLight[]=[],sky:T.HemisphereLight[]=[]
  const ambient:T.AmbientLight[]=[]
  scene.traverseVisible(o=>{
    if(o instanceof T.DirectionalLight)directions.push(o)
    if(o instanceof T.PointLight)points.push(o)
    if(o instanceof T.HemisphereLight)sky.push(o)
    if(o instanceof T.AmbientLight)ambient.push(o)
  })
  directions.sort((a,b)=>Number(b.castShadow)-Number(a.castShadow))
  const [sun,bounce]=directions
  let source:T.Texture|null=null
  const uniforms={
    uEnv:{value:null as T.Texture|null},
    uCube:{value:null as T.CompressedCubeTexture|null},uCubeLod:{value:0},
    uOrientation:{value:new T.Matrix3()},
    uProbe:{value:Array.from({length:10},()=>new T.Vector3())},
    uEnvPower:{value:0},
    uSun:{value:new T.Vector3(0,1,0)},uSunLight:{value:new T.Color(0)},
    uFill:{value:new T.Vector3(0,1,0)},uFillLight:{value:new T.Color(0)},
    uSky:{value:new T.Color(0)},uBounce:{value:new T.Color(0)},
    uLightPoints:{value:Array.from({length:3},()=>new T.Vector4())},
    uLightColors:{value:Array.from({length:3},()=>new T.Vector4())},
    uPointCount:{value:0},
    uShadowTex:{value:null as T.DepthTexture|null},
    uShadowMatrix:{value:sun?.shadow.matrix??new T.Matrix4()},
    uShadowSettings:{value:new T.Vector4()},
    uFog:{value:new T.Vector4()},
    uOutput:{value:new T.Vector2()},
  }
  // The prefiltered hardware probe is already GPU-ready. Its six compressed
  // faces cannot be cloned or sampled as a 2D radiance map.
  const enabled=()=>filtered(scene.environment)
    ||(!scene.environment?.isPMREMTexture&&!Array.isArray(scene.environment?.image))
  function update(){
    const next=enabled()?scene.environment:null
    if(source!==next){
      source=next
      uniforms.uEnv.value?.dispose()
      uniforms.uEnv.value=null
      uniforms.uCube.value=null
      if(filtered(source)){
        uniforms.uCube.value=source
        uniforms.uCubeLod.value=cubeLod(source)
      }else if(source){
        const map=source.clone()
        map.mapping=T.UVMapping
        map.generateMipmaps=true
        map.minFilter=T.LinearMipmapLinearFilter
        map.magFilter=T.LinearFilter
        map.wrapS=T.RepeatWrapping
        map.needsUpdate=true
        uniforms.uEnv.value=map
        uniforms.uProbe.value=environmentProbe(source)
      }
    }
    uniforms.uEnvPower.value=source?scene.environmentIntensity:0
    uniforms.uOrientation.value.setFromMatrix4(new T.Matrix4().makeRotationFromEuler(scene.environmentRotation)).transpose()
    // Imported cube textures use opposite X handedness to render targets.
    if(uniforms.uCube.value)uniforms.uOrientation.value.premultiply(importedCube)
    if(sun){
      unit(sun,uniforms.uSun.value)
      uniforms.uSunLight.value.copy(sun.color).multiplyScalar(sun.intensity)
      const {normalBias,bias,mapSize,radius}=sun.shadow
      uniforms.uShadowSettings.value.set(normalBias,bias,radius/mapSize.x,radius/mapSize.y)
    }
    if(bounce){
      unit(bounce,uniforms.uFill.value)
      uniforms.uFillLight.value.copy(bounce.color).multiplyScalar(bounce.intensity)
    }
    const up=uniforms.uSky.value.set(0),down=uniforms.uBounce.value.set(0)
    for(const l of sky){
      up.add(l.color.clone().multiplyScalar(l.intensity*scale))
      down.add(l.groundColor.clone().multiplyScalar(l.intensity*scale))
    }
    for(const l of ambient){
      up.add(l.color.clone().multiplyScalar(l.intensity*scale))
      down.add(l.color.clone().multiplyScalar(l.intensity*scale))
    }
    uniforms.uPointCount.value=Math.min(3,points.length)
    for(let i=0;i<uniforms.uPointCount.value;i++){
      const p=points[i],at=p.getWorldPosition(new T.Vector3()),c=p.color
      uniforms.uLightPoints.value[i].set(at.x,at.y,at.z,p.distance>0?1/(p.distance*p.distance):0)
      uniforms.uLightColors.value[i].set(c.r*p.intensity,c.g*p.intensity,c.b*p.intensity,p.decay)
    }
    const fog=scene.fog
    if(fog instanceof T.FogExp2)uniforms.uFog.value.set(fog.color.r,fog.color.g,fog.color.b,fog.density)
    else uniforms.uFog.value.set(0,0,0,0)
  }
  // A shadow target is allocated by WebGLRenderer during the shadow pass,
  // after scene setup but before material.onBeforeRender.
  function prepare(renderer:T.WebGLRenderer){
    const target=renderer.getRenderTarget()
    const depth=sun?.shadow.map?.depthTexture
    uniforms.uShadowTex.value=depth?.compareFunction!=null?depth:null
    uniforms.uOutput.value.set(
      !target&&renderer.outputColorSpace===T.SRGBColorSpace?1:0,
      !target&&renderer.toneMapping===T.ACESFilmicToneMapping?renderer.toneMappingExposure:0,
    )
  }
  update()
  return {uniforms,prepare,enabled,update,dispose:()=>uniforms.uEnv.value?.dispose()}
}

export type FastLight=ReturnType<typeof fastLight>
