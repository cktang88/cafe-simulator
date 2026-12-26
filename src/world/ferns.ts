import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {box,group,place} from './build'
import type {Palette} from './interior'

// A fern grows in a rosette just above the compost. Lifting the whole
// ceramic on a timber cradle keeps the fronds clear of the floor.
export function fernStand(p:T.Group,m:Palette,base:number){
  const wood=group(p,0,0,0,Math.PI/4)
  const span=base>.2?.194:.212
  for(let i=0;i<4;i++){
    const axis=group(wood,0,0,0,i*Math.PI/2)
    if(i===0)box(axis,m.trim,0,base-.014,0,span*2,.033,.038)
    if(i%2)box(axis,m.trim,(span+.019)/2,base-.014,0,span-.019,.033,.038)
    box(axis,m.trim,span,base*.5+.053,0,.034,base+.07,.034,.003)
    box(axis,m.brass,span,.014,0,.035,.028,.035)
  }
}

const cached=new Map<number,T.Mesh>()

// The scan contains four rosettes sharing a single alpha-tested finish.
// Combine them once for each arrangement and reuse across design changes.
export function fernBed(p:T.Group,fern:T.Group,y:number,index:number){
  const old=cached.get(index)
  if(old)return place(p,old.clone(),0,y,0)
  const parts:T.BufferGeometry[]=[]
  const transform=new T.Object3D()
  // Local +Z faces the aisle. Taller shoots rise at the back of the
  // rosette. The forward fronds hang from the lip of the cachepot.
  const right=index===2
  for(const [n,x,z,angle,sx,sy,sz] of [
    [0,-.019,.046,.114,.695,1.459,.476],
    [1,.035,.068,2.1,.764,1.458,.49],
    [2,-.034,.016,4.61,.739,1.723,.574],
    [3,.049,.051,1.64,.868,1.216,.798],
  ]){
    const frond=fern.children[n] as T.Mesh
    transform.position.set(x,.007,z+(right?.023:.017))
    transform.scale.set(sx,sy,right?sz:sz*1.131)
    transform.rotation.set(right?.21:.154,right?angle:angle+.938,0)
    transform.updateMatrix()
    parts.push(frond.geometry.clone().applyMatrix4(transform.matrix))
  }
  const material=(fern.children[0] as T.Mesh).material
  const mesh=new T.Mesh(mergeGeometries(parts),material)
  mesh.name='Boston fern'
  mesh.userData.shared=mesh.userData.noBake=true
  mesh.castShadow=mesh.receiveShadow=true
  cached.set(index,mesh)
  return place(p,mesh.clone(),0,y,0)
}
