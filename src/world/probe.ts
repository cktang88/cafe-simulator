import {liveAssets,asset} from '../paint'
import * as T from 'three'
import {environment} from './build'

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
  return decodeCube(bytes,256)
}
export function decodeCube(bytes:Uint8Array,size:64|256){
  const levels=Math.log2(size)-2
  if(bytes.length!==8*(size*size*4-64))throw Error('Incomplete reflection probe')
  let i=0
  const power=Array.from({length:256},(_,i)=>2**(i-127)/255)
  const faces=Array.from({length:6},()=>({
    width:size,height:size,
    mipmaps:Array.from({length:levels},(_,level)=>{
      const w=size>>level
      const data=new Uint16Array(w*w*4)
      for(let j=0;j<data.length;j+=4,i+=4){
        const scale=power[bytes[i+3]]
        for(let k=0;k<3;k++)data[j+k]=T.DataUtils.toHalfFloat(bytes[i+k]*scale)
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
