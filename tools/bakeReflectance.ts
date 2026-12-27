import * as T from 'three'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {existsSync} from 'node:fs'
import {staticMeshes} from '../src/world/backAO'

// Three decodes colour maps before multiplying by material.color. Several
// finishes intentionally divide by the scan's tint so a swatch has the
// expected colour. Assuming a neutral map here would invert that tint.
const linear=Array.from({length:256},(_,i)=>i<=10?i/3294.6:((i/255+.055)/1.055)**2.4)
export async function meanReflectance(path:string){
  const img=await loadImage(path)
  const {width,height}=img
  const ctx=createCanvas(width,height).getContext('2d')
  ctx.drawImage(img,0,0)
  const data=ctx.getImageData(0,0,width,height).data
  let r=0,g=0,b=0
  for(let i=0;i<data.length;i+=4){
    r+=linear[data[i]]
    g+=linear[data[i+1]]
    b+=linear[data[i+2]]
  }
  return new T.Color(r,g,b).multiplyScalar(1/(width*height))
}

type Albedo=(material:T.MeshStandardMaterial)=>T.Color
export async function scannedAlbedo(group:T.Object3D,fallback:Albedo):Promise<Albedo>{
  const means=new Map<string,T.Color>()
  for(const {material} of staticMeshes(group)){
    const name=material.map?.name
    if(!name || !/^[\w-]+-d$/.test(name) || means.has(name))continue
    const path='public/mat/'+name+'.webp'
    if(existsSync(path))means.set(name,await meanReflectance(path))
  }
  return material=>{
    const mean=material.map && means.get(material.map.name)
    return mean ? material.color.clone().multiply(mean).multiplyScalar(1-.72*material.metalness) : fallback(material)
  }
}
