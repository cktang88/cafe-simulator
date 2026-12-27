import {liveAssets,asset} from '../paint'
export const LOD_HEADER=0x31444f4c // LOD1
import * as T from 'three'
import type {Lens} from './lens'
import {loading} from './readiness'

import type {StationName as Station} from './barLayout'
type Geometry=T.BufferGeometry
const reduced=new WeakMap<Geometry,Geometry>()
const cached=new Map<string,Promise<ArrayBuffer>>()

function indices(id:string){
  let data=cached.get(id)
  if(!data){
    data=fetch(asset('bar/'+id+'.lod')).then(res=>{
      if(!res.ok||!res.body)throw Error('Missing station detail')
      return new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    })
    cached.set(id,data)
    data.catch(()=>cached.delete(id))
  }
  return data
}

// Change the index, not the vertex buffers. A late AO bake replaces the color
// attribute on the shared object and both detail levels see the same light.
export function stationLevels(group:T.Group,bytes:ArrayBuffer){
  const n=group.children.length
  const headerSize=(2+3*n)*4
  if(bytes.byteLength<headerSize || bytes.byteLength%2)return
  const header=new Uint32Array(bytes,0,2+3*n)
  if(header[0]!==LOD_HEADER||header[1]!==n)return
  let cursor=headerSize
  const pairs:{mesh:T.Mesh;near:Geometry;far:Geometry}[]=[]
  for(let i=0;i<n;i++){
    const mesh=group.children[i]
    if(!(mesh instanceof T.Mesh))return
    const near=mesh.geometry as Geometry
    const v=header[2+i*3],count=header[3+i*3],size=header[4+i*3]
    if(near.attributes.position.count!==v||near.index?.count!==count||
      size>count||size%3||cursor+size*2>bytes.byteLength)return
    if(!size)continue
    let far=reduced.get(near)
    if(!far){
      const array=new Uint16Array(bytes,cursor,size)
      if(array.some(j=>j>=v))return
      far=new T.BufferGeometry()
      far.attributes=near.attributes
      far.setIndex(new T.BufferAttribute(array,1))
      reduced.set(near,far)
    }
    pairs.push({mesh,near,far})
    cursor+=size*2
  }
  if(cursor!==bytes.byteLength)return
  let close=true,displayed=true
  return (camera:T.PerspectiveCamera,travel=false)=>{
    // Stations are rigid, centered on their worktops. Zooming the studio
    // camera or stepping up to either end should bring back the trim.
    const pos=group.position,eye=camera.position
    const dx=Math.max(0,Math.abs(eye.x-pos.x)-.74)
    const dy=pos.y+.245-eye.y,dz=pos.z-eye.z
    const threshold=(close?1.92:1.69)*camera.zoom*Math.max(1,50/camera.fov)
    // Keep measuring the true focus distance while moving. Using the
    // moving index must not reset the hysteresis at the station boundary.
    close=dx*dx+dy*dy+dz*dz<=threshold*threshold
    const next=close&&!travel
    if(next===displayed)return
    displayed=next
    for(const {mesh,near,far} of pairs)mesh.geometry=next?near:far
  }
}

export function stationLOD(lens:Pick<Lens,'detail'>,group:T.Group,id:Station){
  if(liveAssets()&&import.meta.env?.BASE_URL){
    // A missing or outdated optimization must never hide the real machine.
    loading(indices(group.userData.bake??id).then(data=>{
      const swap=stationLevels(group,data)
      if(swap)lens.detail.push(swap)
    }).catch(()=>{}))
  }
  return group
}
