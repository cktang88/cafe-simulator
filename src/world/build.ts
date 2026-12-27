import {printingSurface,asset,liveAssets} from '../paint'
import {scan} from './readiness'
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'

export type Point=[number,number,number]
export const vec=(...p:Point)=>new T.Vector3(...p)
export const url=(file:string)=>asset('mat/'+file)
export function random(seed=38){
 return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
}

const sources=new Map<string,T.Texture>()
const models=new Map<string,Promise<T.Group>>()
const loader=new T.TextureLoader()
let env:Promise<T.DataTexture>|undefined
export function environment(){
 return env??=new HDRLoader().loadAsync(url('cafe.hdr')).then(t=>{t.mapping=T.EquirectangularReflectionMapping;return t})
}
export function texture(name:string,x=1,y=1){
 const id=[name,x,y].join('-')
 if(!sources.has(id)){
  const map=scan(loader,url(name+'.webp'))
  map.name=name
  if(name.endsWith('-d'))map.colorSpace=T.SRGBColorSpace
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.repeat.set(x,y)
  map.anisotropy=4
  sources.set(id,map)
 }
 return sources.get(id)!
}
export function pbr(name:string,tint:T.ColorRepresentation=0xffffff,x=1,y=1,strength=.5,rough=1){
 return new T.MeshStandardMaterial({color:tint,map:texture(name+'-d',x,y),normalMap:texture(name+'-n',x,y),
 normalScale:new T.Vector2(strength,strength),roughnessMap:texture(name+'-r',x,y),roughness:rough})
}
export const mat=(color:T.ColorRepresentation,roughness=.58,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness})
export const lit=(color:T.ColorRepresentation,intensity:number)=>new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:intensity})
export function glass(opacity=.16){
 return new T.MeshPhysicalMaterial({transparent:true,opacity,color:0xdff9f4,depthWrite:false,roughness:.08,metalness:.08,clearcoat:1,specularIntensity:1.5})
}
export function place<B extends T.Object3D>(g:T.Object3D,o:B,x=0,y=0,z=0,ry=0){
 o.position.set(x,y,z);o.rotation.y=ry;g.add(o)
 return o
}
export const group=(g:T.Object3D,x=0,y=0,z=0,ry=0)=>place(g,new T.Group(),x,y,z,ry)
export function shape(g:T.Object3D,geom:T.BufferGeometry,m:T.Material,x=0,y=0,z=0){
 const obj=new T.Mesh(geom,m)
 obj.castShadow=!m.transparent
 obj.receiveShadow=true
 return place(g,obj,x,y,z)
}
export function box(g:T.Object3D,m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,r=0){
 return shape(g,r>0?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),m,x,y,z)
}
export function plane(g:T.Object3D,m:T.Material,x:number,y:number,z:number,w:number,h:number,rx=0,ry=0){
 const o=shape(g,new T.PlaneGeometry(w,h),m,x,y,z)
 o.rotation.set(rx,ry,0)
 return o
}
export function ball(g:T.Object3D,m:T.Material,x:number,y:number,z:number,r:number,segments=24){
 return shape(g,new T.SphereGeometry(r,segments,Math.floor(segments*.66)),m,x,y,z)
}
export function cyl(g:T.Object3D,m:T.Material,x:number,y:number,z:number,r:number,h:number,rt=r,segments=24){
 return shape(g,new T.CylinderGeometry(rt,r,h,segments),m,x,y,z)
}
export function lathe(g:T.Object3D,m:T.Material,pts:number[][],segments=48){
 return shape(g,new T.LatheGeometry(pts.map(([x,y])=>new T.Vector2(x,y)),segments),m)
}
export function line(g:T.Object3D,m:T.Material,pts:Point[],r:number,radial=8,steps=pts.length*3){
 const path=new T.CatmullRomCurve3(pts.map(p=>vec(...p)))
 return shape(g,new T.TubeGeometry(path,steps,r,radial,false),m)
}
export function rod(g:T.Object3D,m:T.Material,a:Point,b:Point,r:number,r2=r,segments=12){
 const v=vec(...b).sub(vec(...a)),o=cyl(g,m,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,v.length(),r2,segments)
 o.quaternion.setFromUnitVectors(vec(0,1,0),v.normalize())
 return o
}
export function canvasTex(w:number,h:number,draw:(c:CanvasRenderingContext2D)=>void){
 const canvas=printingSurface(w,h)
 // Draw once in CPU memory. Thousands of individual strokes queued on a
 // software GPU would block both the shadow pass and the first frame.
 draw(canvas.getContext('2d',{willReadFrequently:true})!)
 const tex=new T.CanvasTexture(canvas)
 tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
 return tex
}
function modelSource(name:string){
 if(!models.has(name)){
  models.set(name,new GLTFLoader().loadAsync(url(name+'.gltf')).then(({scene})=>{
   scene.traverse(o=>{if(o instanceof T.Mesh){
     o.castShadow=o.receiveShadow=true
     o.userData.shared=true
     if(o.material.alphaTest)o.material.side=T.DoubleSide
   }})
   return scene
  }))
  // Node geometry tools without fetchable URLs keep their offline
  // fallback. A browser can retry a failed model on its next visit.
  models.get(name)!.catch(()=>{if(liveAssets())models.delete(name)})
 }
 return models.get(name)!
}
export function warmModel(name:string){
 void modelSource(name)
}
export function model(name:string){
 return modelSource(name).then(s=>s.clone(true))
}

const ao=new Map<number,T.Texture>()
export function shade(g:T.Object3D,x:number,y:number,z:number,w:number,h:number,opacity=.7,power=.5){
 if(!ao.has(power))ao.set(power,canvasTex(128,128,c=>{
 const gr=c.createRadialGradient(64,64,0,64,64,64)
 gr.addColorStop(0,'#fff');gr.addColorStop(power,'#ffffffb8');gr.addColorStop(.86,'#ffffff15');gr.addColorStop(1,'#ffffff00')
 c.fillStyle=gr;c.fillRect(0,0,128,128)
 }))
 const m=new T.MeshBasicMaterial({color:0x1c0802,map:ao.get(power),transparent:true,opacity,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1})
 const p=plane(g,m,x,y+.00045,z,w,h,-Math.PI/2)
 p.receiveShadow=false
 p.userData.contact=true
 return p
}

// Coplanar contact patches share a pigment. Their alpha composites in
// either order, so every foot using a given falloff can share one draw.
// Keep the studio's groups separate for moving and selecting a whole set.
export function batchContacts(root:T.Group){
 root.updateWorldMatrix(true,true)
 const inverse=root.matrixWorld.clone().invert()
 const buckets=new Map<string,T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>[]>()
 root.traverseVisible(o=>{
   if(!(o instanceof T.Mesh)||!o.userData.contact||!(o.material instanceof T.MeshBasicMaterial))return
   const key=o.material.map!.uuid+'/'+o.material.opacity
   if(!buckets.has(key))buckets.set(key,[])
   buckets.get(key)!.push(o)
 })
 for(const list of buckets.values()){
   if(list.length<2)continue
   const pieces=list.map(mesh=>new T.BufferGeometry().copy(mesh.geometry).applyMatrix4(inverse.clone().multiply(mesh.matrixWorld)))
   const geometry=mergeGeometries(pieces)
   if(geometry){
     const patch=shape(root,geometry,list[0].material)
     patch.receiveShadow=false
     patch.userData.contact=true
     for(const mesh of list){
       mesh.removeFromParent()
       mesh.geometry.dispose()
       if(mesh.material!==patch.material)mesh.material.dispose()
     }
   }
   for(const piece of pieces)piece.dispose()
 }
}

// Collapse static meshes by material. Preserve independent transforms and
// lifetime for instanced models, lights, interactive parts and transparent glass.
export function batch(root:T.Group,withTint=false){
 root.updateWorldMatrix(true,true)
 const inv=root.matrixWorld.clone().invert()
 const buckets=new Map<T.Material,T.Mesh[]>()
 root.traverseVisible(o=>{
  if(!(o instanceof T.Mesh)||Array.isArray(o.material)||o.material.transparent||o.userData.shared||o instanceof T.SkinnedMesh||o instanceof T.InstancedMesh||o.geometry.attributes.color&&(!withTint||!o.material.vertexColors))return
  if(!buckets.has(o.material))buckets.set(o.material,[])
  buckets.get(o.material)!.push(o)
 })
 for(const [m,list] of buckets){
  if(list.length<2)continue
  const geos=list.map(mesh=>{
    // BufferGeometry.clone() constructs a fresh procedural primitive
    // before replacing every attribute. The batch only needs its buffers.
    const geo=new T.BufferGeometry().copy(mesh.geometry)
    // Preserve indexed spheres, gridded plaster, floors and counters. Only
    // non-indexed bevels need a sequential index to share the same draw.
    if(!geo.index){
      const n=geo.attributes.position.count
      const indices=n>65535?new Uint32Array(n):new Uint16Array(n)
      for(let i=0;i<n;i++)indices[i]=i
      geo.setIndex(new T.BufferAttribute(indices,1))
    }
    for(const attr of Object.keys(geo.attributes)){
      if(withTint&&attr==='color'&&m.vertexColors)continue
      if(!['position','normal','uv'].includes(attr))geo.deleteAttribute(attr)
    }
    return geo.applyMatrix4(inv.clone().multiply(mesh.matrixWorld))
  })
  const joined=mergeGeometries(geos)
  if(joined){
    const out=shape(root,joined,m);out.castShadow=list.some(o=>o.castShadow);out.receiveShadow=list.some(o=>o.receiveShadow)
    list.forEach(o=>{o.removeFromParent();o.geometry.dispose()})
  }
  geos.forEach(o=>o.dispose())
 }
 return root
}
export function dispose(obj:T.Object3D){
 const shared=new Set([...sources.values(),...ao.values()])
 const materials=new Set<T.Material>()
 obj.traverse(o=>{
 if(o instanceof T.Light)o.dispose()
 if(o instanceof T.Mesh&&o.userData.shared&&o.userData.localPaint){
   // Every material in a localized set belongs to the clone. Its maps
   // and the skinned geometry are still shared with other visitors.
   if(Array.isArray(o.material))for(const m of new Set(o.material))m.dispose()
   else o.material.dispose()
 }
 if(o instanceof T.Mesh&&o.userData.shared&&o.userData.localGeometry)o.geometry.dispose()
 if(o instanceof T.Mesh&&!o.userData.shared){
   o.geometry.dispose()
   for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m)
 }
 })
 materials.forEach(m=>{
  for(const tex of Object.values(m))if(tex instanceof T.Texture&&!shared.has(tex))tex.dispose()
  m.dispose()
 })
 obj.removeFromParent()
}
