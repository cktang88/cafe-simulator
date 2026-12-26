import {canPaint} from '../paint'
import * as T from 'three'
import { oak, type InteriorDesign } from '../sim/design'
import { counterMaterial, flooring, lampColor, plaster, polish } from './finishes'
import { tilework } from './tile'
import type { Finish } from './backFinish'

type D=InteriorDesign

// Preserve the original lease finishes for the starter scheme. Every design
// change compares by value, so reopening a saved copy has the same result.
const changed=(d:D,...keys:(keyof D)[])=>keys.some(k=>d[k]!==oak[k])
const wash=(swatch:string,reference:string)=>{
  const c=new T.Color(swatch),base=new T.Color(reference)
  // Divide by the stock pigment, allowing for residual reflected light.
  for(const key of ['r','g','b'] as const)c[key]=(c[key]+.012)/(base[key]+.012)
  return c
}

// The starter lease includes a separate marble pastry slab. A custom
// worktop or counter swatch carries through to the bakehouse.
export const benchFinish=(d:D)=>changed(d,'worktop','counter','timber')?d.worktop:'marble'

export function houseMaterial(kind:Finish,d:D){
  // The workroom walls repeat every two metres. Scale maps to the same
  // physical millimetres as the dining area, preserving the tile joints.
  if(!canPaint())return
  if(kind==='concrete'&&changed(d,'floor','tile','contrast','grout','tileWidth','joint','tileAngle')){
    return flooring(d,5/1.6,5/1.6)
  }
  if(kind==='plaster'&&d.walls!=='plaster')return plaster(d,2,2)
  if(kind==='tile'&&changed(d,'backsplash','ceramic','panels','grout','tileWidth','joint')){
    if(d.backsplash==='plain')return plaster({...d,walls:'plaster'},2,2)
    const petal=d.backsplash==='petal'
    return tilework(d,d.backsplash,2,2,petal?d.panels:d.ceramic,petal?d.ceramic:d.panels,0,.42)
  }
  if(kind==='marble'){
    const pastry=benchFinish(d)==='marble'&&d.worktop!=='marble'
    const finish=pastry?{...d,worktop:'marble' as const,counter:'#fff0db'}:d
    return counterMaterial(finish,2.621/1.34,.641/.43)
  }
}

// Timber trim and fitted hardware follow the
// front room. Leave food colours, glass and commercial steel untouched.
export function housePigment(m:T.MeshStandardMaterial,kind:Finish,d:D){
  if(kind==='wood'||kind==='beech'){
    const role=kind==='wood'?'wood':'trim'
    m.color.multiply(wash(d[role],oak[role]))
    if(d.sheen!==oak.sheen)m.roughness=polish(d)*1.28
  }else if(kind==='plaster'){
    m.color.multiply(wash(d.wall,oak.wall))
  }else if(kind==='marble'){
    m.color.multiply(wash(d.counter,oak.counter))
    if(d.sheen!==oak.sheen)m.roughness=polish(d)
  }else if(kind==='iron'){
    if(d.iron!==oak.iron)m.color.set(d.iron)
  }else if(kind==='brass'){
    if(d.metal!==oak.metal)m.color.set(d.metal)
    if(d.fittings!==oak.fittings){
      const [roughness,metalness]={polished:[.15,.96],painted:[.41,.19],patinated:[.54,.77],brushed:[.28,.91]}[d.fittings]
      m.roughness=roughness
      m.metalness=metalness
    }
  }else if(kind==='glow'){
    if(changed(d,'bulb','brightness'))m.emissive.copy(lampColor(d.bulb)).multiplyScalar(d.brightness*.0236)
  }
}

// Eggs and butter share a material batch with the ceramics. Apply glazing
// per bowl or plate, before vertex merging and indirect lighting.
export function glazeColor(d:D,tint:number) {
  return d.ceramic===oak.ceramic?tint:new T.Color(tint).multiply(wash(d.ceramic,oak.ceramic)).getHex()
}
