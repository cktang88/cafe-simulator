import * as T from 'three'
import {plane} from './build'
import {prepReading} from '../prepActions'

// The physical face belongs to the counter. The segmented readout is
// projected onto it in the compositor, so it stays in exact sync with
// input even when the renderer is busy, or the scene is held still.
export function dial(parent:T.Group,kind:'grinder'|'scale',x:number,y:number,z:number) {
  const scale=kind==='scale'
  const backing=new T.MeshBasicMaterial({color:scale?0x101617:0x191817})
  const face=plane(parent,backing,x,y,z,scale?.085:.043,scale?.019:.023,scale?-Math.PI/2:0,scale?0:.04)
  face.castShadow=false
  return {face,kind,w:scale?336:168,h:scale?76:90}
}
type Dial=ReturnType<typeof dial>

export function dialProjection(d:Dial,camera:T.Camera,width:number,height:number){
  const {face,w,h}=d
  face.updateWorldMatrix(true,false)
  camera.updateMatrixWorld()
  const {width:a,height:b}=(face.geometry as T.PlaneGeometry).parameters
  // Local pixel coordinates to the face, then to clip space. Leave w
  // intact so the two sides foreshorten by exactly the right amount.
  return new T.Matrix4().set(
    width/2,0,0,width/2,
    0,-height/2,0,height/2,
    0,0,1,0,
    0,0,0,1,
  ).multiply(camera.projectionMatrix)
   .multiply(camera.matrixWorldInverse)
   .multiply(face.matrixWorld)
   .multiply(new T.Matrix4().set(
     a/w,0,0,-a/2,
     0,-b/h,0,b/2,
     0,0,1,0,
     0,0,0,1,
   ))
}

export function mountDial(host:HTMLElement,d:Dial,projection:T.Matrix4,unit:string){
  const face=document.createElement('span')
  face.className='prep-readout '+d.kind
  face.style.width=d.w+'px'
  face.style.height=d.h+'px'
  face.style.transform='matrix3d('+projection.elements.join(',')+')'
  const timer=document.createElement('span'),value=document.createElement('span')
  const showTimer=d.kind==='scale'&&unit!=='s'
  if(showTimer)face.append(timer)
  face.append(value)
  host.append(face)
  let last='',second=-1
  return {
    read(n:number,time:number){
      const current=prepReading(n,unit)
      if(current!==last){value.textContent=current;last=current}
      if(showTimer&&Math.floor(time)!==second){
        second=Math.floor(time)
        timer.textContent=String(Math.floor(second/60)%100).padStart(2,'0')+':'+String(second%60).padStart(2,'0')
      }
    },
    remove:()=>face.remove(),
  }
}
