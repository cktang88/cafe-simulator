import {asset} from '../paint'
import * as T from 'three'
import {cpuMask} from './clip/frame'

// The optional module is shared across rooms. A blocked wasm fetch leaves
// ordinary clipping available, and never delays the first scene render.
let shared:Promise<ArrayBuffer>|undefined
function rasterBytes(){
  if(!shared)shared=fetch(asset('engine/raster.wasm'))
    .then(res=>{if(!res.ok)throw Error('Missing visibility module');return res.arrayBuffer()})
    .catch(err=>{shared=undefined;throw err})
  return shared
}

// The software driver still sets up every triangle of any draw touching
// the frustum. The view and the sun have independent camera matrices.
// Each keeps only triangles able to cover one of its own samples.
type ArrayIndex=Uint16Array|Uint32Array

function filter(index:ArrayIndex|undefined,pos:Float32Array,n:number,matrix:T.Matrix4,
                side:T.Side,camera:T.Vector3,bits:Uint8Array,out:ArrayIndex){
  const m=matrix.elements
  // Use homogeneous half spaces. A triangle crossing the near plane must
  // stay intact. Dividing by a negative w before clipping would flip it.
  for(let i=0,k=0;i<bits.length;i++,k+=3){
    const x=pos[k],y=pos[k+1],z=pos[k+2]
    const a=m[0]*x+m[4]*y+m[8]*z+m[12],b=m[1]*x+m[5]*y+m[9]*z+m[13]
    const w=m[3]*x+m[7]*y+m[11]*z+m[15]+.00001
    bits[i]=(a< -w?1:0)|(a>w?2:0)|(b< -w?4:0)|(b>w?8:0)|(w<0?16:0)
  }
  let cursor=0
  const sign=side===T.BackSide?-1:1
  const ex=camera.x,ey=camera.y,ez=camera.z
  for(let i=0;i<n;i+=3){
    const a=index?index[i]:i,b=index?index[i+1]:i+1,c=index?index[i+2]:i+2
    if(bits[a]&bits[b]&bits[c])continue
    if(side!==T.DoubleSide){
      const ka=a*3,kb=b*3,kc=c*3
      const ax=pos[ka],ay=pos[ka+1],az=pos[ka+2]
      const ux=pos[kb]-ax,uy=pos[kb+1]-ay,uz=pos[kb+2]-az
      const vx=pos[kc]-ax,vy=pos[kc+1]-ay,vz=pos[kc+2]-az
      const facing=(uy*vz-vy*uz)*(ex-ax)+(uz*vx-vz*ux)*(ey-ay)+(ux*vy-vx*uy)*(ez-az)
      if(sign*facing<0)continue
    }
    out[cursor++]=a;out[cursor++]=b;out[cursor++]=c
  }
  return cursor
}

export function trimmedGeometry(src:T.BufferGeometry){
  const p=src.attributes.position
  const indices=src.index?.array as ArrayIndex|undefined
  const n=indices?.length??p.count
  if(n<600||n%3||p.itemSize!==3||!(p.array instanceof Float32Array)||
     !(p instanceof T.BufferAttribute)||p.normalized||src.drawRange.start!==0||src.drawRange.count<n)return
  const geo=new T.BufferGeometry()
  geo.attributes=src.attributes
  geo.boundingSphere=src.boundingSphere
  const out=p.count>=65535?new Uint32Array(n):new Uint16Array(n)
  const staging=new T.BufferAttribute(out,1).setUsage(T.DynamicDrawUsage)
  const flags=new Uint8Array(p.count)
  geo.setIndex(staging)
  return {
    geo,
    update(matrix:T.Matrix4,side:T.Side,camera:T.Vector3){
      const count=filter(indices,p.array as Float32Array,n,matrix,side,camera,flags,out)
      geo.setDrawRange(0,count)
      staging.clearUpdateRanges()
      if(count)staging.addUpdateRange(0,count)
      staging.needsUpdate=true
      return count
    },
    dispose(){
      // The driver uploads the source positions, normals, UVs and bake
      // once. Only the compacted index buffer belongs to this geometry.
      geo.attributes={}
      geo.dispose()
    },
  }
}

export function visibleGeometry(root:T.Group,load?:()=>Promise<ArrayBuffer>){
  let active=true
  let optimizer:Awaited<ReturnType<typeof cpuMask>>|undefined
  const ready=load?.().then(bytes=>cpuMask(root,bytes)).then(pass=>{
    if(active)optimizer=pass
    else pass.dispose()
  }).catch(()=>{})
  const vp=new T.Matrix4(),mvp=new T.Matrix4(),frustum=new T.Frustum()
  const eye=new T.Vector3(),local=new T.Vector3()
  type Geometry=T.BufferGeometry
  const originals:Geometry[]=[],meshes:T.Mesh[]=[]
  // Multiple placements can reuse the same source buffers but do not
  // share a visible triangle list. Each instance has its own transform.
  const cache=new Map<T.Mesh,{source:Geometry;reduced:ReturnType<typeof trimmedGeometry>}>()
  function prepare(o:T.Object3D){
    if(!(o instanceof T.Mesh)||o instanceof T.SkinnedMesh||o instanceof T.InstancedMesh||
      o instanceof T.BatchedMesh||Array.isArray(o.material)||o.morphTargetInfluences||!o.frustumCulled)return
    const src=o.geometry as Geometry
    if((src.index?.count??src.attributes.position?.count??0)<600||!frustum.intersectsObject(o))return
    let entry=cache.get(o)
    if(!entry||entry.source!==src){
      entry?.reduced?.dispose()
      entry={source:src,reduced:trimmedGeometry(src)}
      cache.set(o,entry)
    }
    const reduced=entry.reduced
    if(!reduced)return
    const viewpoint=local.copy(eye).applyMatrix4(mvp.copy(o.matrixWorld).invert())
    mvp.multiplyMatrices(vp,o.matrixWorld)
    reduced.update(mvp,o.material.side,viewpoint)
    meshes.push(o);originals.push(src)
    o.geometry=reduced.geo
  }
  function restore(){
    optimizer?.restore()
    for(let i=0;i<meshes.length;i++)meshes[i].geometry=originals[i]
    meshes.length=originals.length=0
  }
  return {
    ready,
    sunlight(sun:T.DirectionalLight){
      if(!optimizer?.silhouette)return
      const {shadow}=sun
      const {x:w,y:h}=shadow.mapSize
      if(w>2048||h>2048||!Number.isInteger(w)||!Number.isInteger(h))return
      sun.updateWorldMatrix(true,false)
      sun.target.updateWorldMatrix(true,false)
      shadow.updateMatrices(sun)
      try{return optimizer.render(shadow.camera,w,h)}
      catch{optimizer.restore()}
    },
    trim(camera:T.PerspectiveCamera,w=0,h=0){
      restore()
      if(optimizer&&w*h>0&&camera.near===.014){
        try{return optimizer.render(camera,w,h)}
        catch{
          // Restore all object references even if a large renovation
          // exhausts the local memory budget midway through a frame.
          optimizer.dispose()
          optimizer=undefined
        }
      }
      root.updateWorldMatrix(true,true)
      camera.updateMatrixWorld()
      eye.setFromMatrixPosition(camera.matrixWorld)
      vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      frustum.setFromProjectionMatrix(vp)
      root.traverseVisible(prepare)
    },
    restore,
    dispose(){
      active=false
      restore()
      optimizer?.dispose()
      optimizer=undefined
      for(const e of cache.values())e.reduced?.dispose()
      cache.clear()
    },
  }
}


export function softwareVisibility(root:T.Group){
  return visibleGeometry(root,typeof WebAssembly!=='undefined'?rasterBytes:undefined)
}
