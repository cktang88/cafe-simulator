import {roomFinish} from '../roomFinish'
import {printingSurface} from '../../paint'
import * as T from 'three'
import type {Packet} from './model'

// Downsample once during warm-up. The worker builds the rest of each
// pyramid. Avoid changing the texture itself, including Three's UV matrix.
export function surfaces(){
  let next=1
  const materials=new WeakMap<T.Material,number>(),maps=new WeakMap<T.Texture,number>()
  const originals=new WeakMap<object,number>(),shared=new Map<string,number>()
  const work=printingSurface()
  const ctx=work.getContext('2d',{willReadFrequently:true})!
  function image(source:unknown,into:Packet,limit:number){
    const bitmap=source as HTMLImageElement&{data?:Uint8Array}
    const url=bitmap.src?.includes('/mat/')?bitmap.src:''
    const existing=originals.get(bitmap)||(url&&shared.get(url))
    if(existing)return existing
    const scale=bitmap.data?1:Math.min(1,limit/Math.max(bitmap.width,bitmap.height))
    const w=Math.max(1,Math.round(bitmap.width*scale)),h=Math.max(1,Math.round(bitmap.height*scale))
    if(w*h>2048*2048||!w||!h)throw Error('Unexpected material size')
    let data:Uint8ClampedArray
    if(bitmap.data){
      // Own the copied view. Transferring a source ArrayBuffer would
      // detach pixels that WebGL still needs on context restoration.
      const input=bitmap.data,channels=input.length/(w*h)
      data=new Uint8ClampedArray(w*h*4)
      if(channels===4)data.set(input)
      else for(let i=0;i<w*h;i++){
        data[i*4]=input[i*channels]
        data[i*4+1]=channels>1?input[i*channels+1]:0
        data[i*4+2]=channels>2?input[i*channels+2]:0
        data[i*4+3]=255
      }
    }else{
      work.width=w;work.height=h
      ctx.drawImage(bitmap,0,0,w,h)
      data=ctx.getImageData(0,0,w,h).data
    }
    const id=next++
    originals.set(bitmap,id)
    if(url)shared.set(url,id)
    into.images.push({id,width:w,height:h,data})
    return id
  }
  function texture(t:T.Texture|null,into:Packet,limit:number){
    if(!t?.image)return 0
    const seen=maps.get(t)
    if(seen)return seen
    const id=next++
    maps.set(t,id)
    if(t.matrixAutoUpdate)t.updateMatrix()
    const m=t.matrix.elements,f=t.flipY?-1:1
    const flags=+(t.wrapS===T.RepeatWrapping)+2*+(t.wrapT===T.RepeatWrapping)+4*+(t.colorSpace===T.SRGBColorSpace)
    const matrix=[m[6],(t.flipY?1:0)+f*m[7],m[0],f*m[1],m[3],f*m[4]]
    into.maps.push({id,image:image(t.image,into,limit),flags,matrix})
    return id
  }
  function encode(source:T.Material,into:Packet,actor=false){
    const seen=materials.get(source)
    if(seen)return seen
    const m=source as T.MeshStandardMaterial
    const id=next++,key=m.customProgramCacheKey()
    const variant=key.includes('paneLamps')?8:m.onBeforeCompile===roomFinish.opal?16:key.includes('uWear')?32:
      key==='shop'||key==='lit shop'||key==='display pane'?64:m.onBeforeCompile===roomFinish.leaf?128:key.startsWith('bar-steel')?256:
      key==='bar-enamel'?512:key==='bar-glass'?1024:key==='bar-syrup'?2048:0
    const {clothTone,scarfDye,fixture,wax}=m.userData
    const back=fixture?(key.endsWith('.glass')?2:key.endsWith('.ceramic')?3:key.endsWith('.globe')?4:1)
      +(key.startsWith('back.kitchen')?8:0):0
    const surface=actor&&m.name==='head'?16384:actor&&m.name==='body'?32768:0
    const flags=+m.transparent+2*+(m instanceof T.MeshBasicMaterial)+4*+!!m.emissiveMap+variant
      +(clothTone?4096:scarfDye?8192:0)+surface+(key.includes('-woven')?65536:0)+(back<<17)+(wax?1<<21:0)
    const values=[
      ...m.color.toArray(),m.metalness??0,...m.emissive?.clone().multiplyScalar(m.emissiveIntensity).toArray()??[0,0,0],
      m.roughness??1,m.transparent?m.opacity:1,m.alphaTest??0,0,m.normalScale?.x??1,m.normalScale?.y??1,m.polygonOffset?1:0,
    ]
    const limit=actor?(m.name==='head'?384:192):384
    const slots=[m.map,m.normalMap,m.roughnessMap,m.metalnessMap]
    const textures=slots.map((t,i)=>texture(t,into,actor&&i?Math.min(144,limit):limit))
    into.materials.push({id,flags,values,maps:textures,pigment:fixture??clothTone??scarfDye??wax})
    materials.set(m,id)
    return id
  }
  return {encode}
}
export type Surfaces=ReturnType<typeof surfaces>

