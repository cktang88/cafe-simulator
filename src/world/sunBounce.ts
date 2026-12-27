import * as T from 'three'
import {asset,liveAssets} from '../paint'
import {solarGrid as grid,solarKeys,solarPoints,solarStride} from './solarGrid'

// Nine directional bakes, one volume bound at a time. Interpolate it
// when the sun moves, keeping a frame down to three trilinear samples.
let data:Promise<Uint8Array>|undefined
export async function readSunlight(){
  if(!liveAssets()||!import.meta.env?.BASE_URL)return
  try{
    data??=fetch(asset('mat/sunlight.bin')).then(async r=>{
      if(!r.ok)throw Error('Missing sunlight')
      return new Uint8Array(await r.arrayBuffer())
    })
    return sunVolume(await data)
  }catch{data=undefined;return}
}

export function sunVolume(bytes:Uint8Array){
  if(bytes.byteLength!==solarStride*solarKeys.length)throw Error('Incomplete sunlight field')
  const pixels=new Uint8Array(solarPoints*24)
  const {width,height,depth}=grid
  const map=new T.Data3DTexture(pixels,width*6,height,depth)
  map.minFilter=map.magFilter=T.LinearFilter
  map.name='Sunlit surfaces'
  let current=NaN
  function set(hour:number){
    const h=T.MathUtils.clamp(hour,solarKeys[0],solarKeys[solarKeys.length-1])
    if(current===h)return
    current=h
    const b=Math.max(1,solarKeys.findIndex(at=>h<=at))
    const k=(h-solarKeys[b-1])/(solarKeys[b]-solarKeys[b-1])
    let i=solarStride*(b-1)
    for(let row=0;row<height*depth;row++)for(let x=0;x<width;x++)for(let axis=0;axis<6;axis++){
      const offset=((row*6+axis)*width+x)*4
      for(let channel=0;channel<3;channel++,i++)
        pixels[offset+channel]=Math.round(bytes[i]+k*(bytes[i+solarStride]-bytes[i]))
      pixels[offset+3]=255
    }
    map.needsUpdate=true
  }
  return {map,set,dispose:()=>map.dispose()}
}

export const solarResponse=/* glsl */`
uniform highp sampler3D solarMap;
uniform vec3 solarTint;
vec3 sunlightBounce(vec3 pos,vec3 n){
  if(solarTint.r<.0001)return vec3(0.);
  vec3 at=(pos-vec3(${grid.from.join(',')}))/vec3(${grid.step.join(',')});
  const vec3 dim=vec3(${grid.width}.,${grid.height}.,${grid.depth}.);
  vec3 p=(clamp(at,vec3(0.),dim-1.)+.5)/dim;
  vec3 face=(vec3(0.,2.,4.)+step(n,vec3(0.))+p.x)/6.;
  vec3 w=n*n;
  vec3 indirect=texture(solarMap,vec3(face.x,p.yz)).rgb*w.x
               +texture(solarMap,vec3(face.y,p.yz)).rgb*w.y
               +texture(solarMap,vec3(face.z,p.yz)).rgb*w.z;
  return indirect*solarTint;
}
`
