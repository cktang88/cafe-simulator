import {liveAssets,asset} from '../paint'
import * as T from 'three'
import {environment} from './build'
import {unpackProbe} from './probePack'

// Browser views share one upload from the title screen through service and
// prep. Native and software material programs can both sample these mips.
// Headless tools and browsers without gzip streams keep the HDR fallback.
let shared:Promise<T.Texture>|undefined
export function ibl(_software=false):Promise<T.Texture>{
  if(!liveAssets()||!import.meta.env?.BASE_URL||typeof DecompressionStream==='undefined')return environment()
  return shared??=environmentLight().catch(()=>environment()).catch(e=>{shared=undefined;throw e})
}

// The offline baker runs Three's GGX convolution exactly once. Store every
// level with a shared RGB exponent, including the 8x8 diffuse irradiance mip.
let once:Promise<T.Texture>|undefined
export function environmentLight(){
  if(!once)once=loadProbe().catch(e=>{once=undefined;throw e})
  return once
}
async function loadProbe(){
  const res=await fetch(asset('mat/cafe.pmrem'))
  if(!res.ok||!res.body)throw Error('Missing reflection probe')
  const stream=res.body.pipeThrough(new DecompressionStream('gzip'))
  return decodeProbe(new Uint8Array(await new Response(stream).arrayBuffer()))
}
export function decodeProbe(bytes:Uint8Array){
  return decodeCube(unpackProbe(bytes,8*(256*256*4-64)),256)
}
export function decodeCube(bytes:Uint8Array,size:64|256){
  const levels=Math.log2(size)-2
  if(bytes.length!==8*(size*size*4-64))throw Error('Incomplete reflection probe')
  let i=0
  // A single exponent can recur across thousands of neighboring texels.
  // Convert each of its 256 mantissas once for all six faces.
  const colors:Uint16Array[]=[]
  function palette(e:number){
    const scale=2**(e-127)/255
    const values=new Uint16Array(256)
    for(let i=0;i<256;i++)values[i]=T.DataUtils.toHalfFloat(Math.min(i*scale,65504))
    return values
  }
  const faces=Array.from({length:6},()=>({
    width:size,height:size,
    mipmaps:Array.from({length:levels},(_,level)=>{
      const w=size>>level
      const data=new Uint16Array(w*w*4)
      for(let j=0;j<data.length;j+=4,i+=4){
        const exponent=bytes[i+3]
        const row=colors[exponent]??=palette(exponent)
        data[j]=row[bytes[i]]
        data[j+1]=row[bytes[i+1]]
        data[j+2]=row[bytes[i+2]]
        data[j+3]=0x3c00
      }
      return {width:w,height:w,data}
    }),
  }))
  // CompressedCubeTexture supports raw RGBA levels, including the base level.
  const map=new T.CompressedCubeTexture(faces,undefined,T.HalfFloatType)
  map.isPMREMTexture=true
  map.colorSpace=T.LinearSRGBColorSpace
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  map.name='Café · prefiltered'
  return map
}
