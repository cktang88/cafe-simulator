import * as T from 'three'
import {asset,liveAssets} from '../paint'
import {shape} from './build'
import {spin} from './barGeometry'

export type Grip='whisk'|'handle'|'press'|'glass'|'bottle'|'slip'|'tray'|'point'|'clamp'
const templates=new Map<Grip,T.Group>()
let once:Promise<void>|undefined,service:Promise<void>|undefined

export const hasGrips=()=>templates.has('whisk')
export const hasServiceGrips=()=>hasGrips()&&templates.has('clamp')

// These wider and flatter grips are only needed in the operator's view.
// Keep them off the loading path of a normal visit or interactive pour.
export async function loadServiceGrips(){
  if(hasServiceGrips()||!liveAssets())return
  service??=fetch(asset('bar/service.mesh')).then(async res=>{
    if(!res.ok)throw Error('Could not fetch counter grips')
    decodeServiceGrips(await res.arrayBuffer())
  }).catch(()=>{service=undefined})
  await Promise.all([service,loadGrips()])
}

// A missing model should leave the tools operable at every workstation.
export async function loadGrips() {
  if(hasGrips()||!liveAssets())return
  once??=fetch(asset('bar/grip.mesh')).then(async res=>{
    if(!res.ok)throw Error('Could not fetch grips')
    decodeGrips(await res.arrayBuffer())
  }).catch(()=>{once=undefined})
  return once
}

// Three poses from tools/make-grip.ts, stored as compact indexed shells.
// Vertex records are xyz in 1/64 mm, signed normals and ambient occlusion.
export const decodeGrips=(data:ArrayBuffer)=>decode(data,['whisk','handle','press'])
export const decodeServiceGrips=(data:ArrayBuffer)=>decode(data,['glass','bottle','slip','tray','point','clamp'])
function decode(data:ArrayBuffer,keys:Grip[]) {
  const view=new DataView(data)
  let offset=0
  const read=()=>{
    const count=view.getUint16(offset,true),length=view.getUint16(offset+2,true)
    offset+=4
    if(!count||!length||length%3||offset+count*10+length*2>data.byteLength)throw Error('Incomplete grip')
    const geo=new T.BufferGeometry()
    const position=new Float32Array(count*3),normal=new Int8Array(count*3),color=new Uint8Array(count*3)
    for(let i=0;i<count;i++,offset+=10)for(let a=0;a<3;a++){
      position[3*i+a]=view.getInt16(offset+a*2,true)/64
      normal[3*i+a]=view.getInt8(offset+6+a)
      color[3*i+a]=view.getUint8(offset+9)
    }
    geo.setAttribute('position',new T.BufferAttribute(position,3))
    geo.setAttribute('normal',new T.BufferAttribute(normal,3,true))
    geo.setAttribute('color',new T.BufferAttribute(color,3,true))
    geo.setIndex(new T.BufferAttribute(new Uint16Array(data,offset,length),1))
    offset+=length*2
    return geo
  }
  const surfaces=keys.map(read)
  if(offset!==data.byteLength)throw Error('Incompatible grip')
  keys.forEach((name,i)=>templates.set(name,template(surfaces[i])))
}

function weave() {
  const width=64
  const data=new Uint8Array(width*width*4)
  for(let y=0;y<width;y++)for(let x=0;x<width;x++){
    const shift=(x+y)%8<4
    const f=shift?x:y
    const tone=178+22*Math.cos(f*Math.PI)+34*Math.cos(f*Math.PI/2)+14*Math.sin(y*11-x*57)
    data.set([tone,tone,tone,255],4*(x+y*width))
  }
  const map=new T.DataTexture(data,width,width)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.repeat.set(5,9)
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipMapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

function template(glove:T.BufferGeometry) {
  const group=new T.Group()
  group.name='barista-grip'
  const gloveMat=new T.MeshStandardMaterial({color:0x303137,roughness:.49,vertexColors:true})
  shape(group,glove,gloveMat)
  const {sin,cos}=Math
  const map=weave()
  const knit=new T.MeshStandardMaterial({color:0x83705b,roughness:.92,map})
  const cloth=new T.MeshStandardMaterial({color:0x706251,roughness:.84,map})
  const cuff=spin([[0,0],[29,0],[30,2],[30,4],[29,5],[30,24],[31,26],[30,28],[0,29]],80,
    (p,a)=>{p.x*=1+.024*cos(40*a);p.z*=1.24+.024*cos(40*a)})
  const sleeve=spin([[28,22],[33,27],[35,32],[33,36],[39,44],[41,56],[37,64],[43,73],[40,92],[48,128],[58,269],[73,520]],48,
    (p,a,i)=>{
      const d=1+.039*cos(a*9+.22*i)+.053*sin(5*a-.2*i)
      p.x*=d;p.z*=d*1.19;p.y+=2*sin(2*a)
    })
  const wrist=shape(group,cuff,knit,45,-3,125)
  const arm=shape(group,sleeve,cloth,45,-3,125)
  wrist.name='knit'
  arm.name='sleeve'
  wrist.rotation.x=arm.rotation.x=1.23
  group.scale.setScalar(.001)
  for(const o of group.children)o.userData.shared=true
  return group
}

// Attach at a measured point relative to the tool, retaining exact contact
// when a tip pivots, lifts off, or shakes through a different rhythm.
export function hold(parent:T.Object3D,name:Grip,x:number,y:number,z:number,yaw:number,roll=0,pitch=0) {
  const hand=templates.get(name)?.clone()
  if(!hand)return
  hand.position.set(x,y,z)
  hand.rotation.set(pitch,yaw,roll,'YXZ')
  parent.add(hand)
  return hand
}
