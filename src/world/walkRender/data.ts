import * as T from 'three'
import {fastLight} from '../fastLight'
import type {Lens} from '../lens'
import {packet,type Packet,type Piece,type Pose,type Sky} from './model'
import type {Surfaces} from './surfaces'

export function sunState(l:Lens){
  const {scene,config,camera}=l
  const light=fastLight(scene)
  try{
    const u=light.uniforms
    const sun=scene.children.find(o=>o instanceof T.DirectionalLight&&o.castShadow) as T.DirectionalLight
    sun.shadow.updateMatrices(sun)
    const orientation=u.uOrientation.value.clone().transpose()
    const points=Array.from({length:3},(_,i)=>[...u.uLightPoints.value[i].toArray(),...u.uLightColors.value[i].toArray()]).flat()
    const values=[
      ...sun.shadow.matrix.elements,
      ...u.uSun.value.toArray(),...u.uSunLight.value.toArray(),...u.uFill.value.toArray(),...u.uFillLight.value.toArray(),
      ...u.uSky.value.toArray(),...u.uBounce.value.toArray(),...u.uFog.value.toArray(),
      ...camera.position.toArray(),config.exposure.value,...(scene.background as T.Color).toArray(),u.uEnvPower.value,
      ...orientation.elements,0,sun.shadow.normalBias,sun.shadow.bias,config.night.value,config.cloud.value,
      config.rain.value,config.exterior.value,...points,0,...config.lampTint.value.toArray(),...config.lampSettings.value.toArray(),
      config.taskLight.value,
    ]
    return {values,count:u.uPointCount.value}
  }finally{light.dispose()}
}

export function skyState(l:Lens):Sky{
  const sides=l.scene.environment?.image as {mipmaps?:{data:Uint16Array}[]}[]|undefined
  if(!Array.isArray(sides)||sides.length!==6)throw Error('Missing reflections')
  return {...sunState(l),mips:sides.flatMap(face=>(face.mipmaps||[]).map(level=>level.data))}
}

type Position={transform:T.Matrix4;tint?:T.Color;first:number;length:number;material:T.Material}
function placements(o:T.Mesh,live=false){
  const g=o.geometry as T.BufferGeometry
  const result:Position[]=[]
  if(!g.attributes.position)return result
  const total=g.index?.count??g.attributes.position.count
  const segments=Array.isArray(o.material)?g.groups:[{materialIndex:0,start:0,count:total}]
  for(const {start,count,materialIndex} of segments){
    const material=Array.isArray(o.material)?o.material[materialIndex??0]:o.material
    if(!material?.visible||!('color' in material)||material instanceof T.ShaderMaterial||!material.colorWrite)continue
    const first=Math.max(start,g.drawRange.start)
    const length=Math.min(start+count,g.drawRange.count+g.drawRange.start,total)-first
    if(length<=0||length%3)continue
    for(let i=0;i<(o instanceof T.InstancedMesh?o.count:1);i++){
      const transform=live?new T.Matrix4():o.matrixWorld.clone()
      if(o instanceof T.InstancedMesh){
        const local=new T.Matrix4()
        o.getMatrixAt(i,local)
        transform.multiply(local)
      }
      const tint=o instanceof T.InstancedMesh&&o.instanceColor?new T.Color():undefined
      if(tint&&o instanceof T.InstancedMesh)o.getColorAt(i,tint)
      result.push({transform,tint,first,length,material})
    }
  }
  return result
}
function build(o:T.Mesh,part:Position,id:number,bank:Surfaces,into:Packet){
  const g=o.geometry as T.BufferGeometry
  const {position:p,normal,uv,color,skinIndex,skinWeight,clothPanel}=g.attributes
  const {first,length,transform,material:m}=part
  // A reduced station index, or one layer of a grouped mesh, may
  // reference only a fraction of the original vertices. Compact them
  // in order of use. Keep the source buffers intact for the full lens.
  const short=length<p.count*1.95||first>0||length<(g.index?.count??p.count)
  const take=short?new Uint32Array(Math.min(length,p.count)):undefined
  const index=p.count<65535?new Uint16Array(length):new Uint32Array(length)
  let n=take?0:p.count
  if(take){
    const seen=new Uint32Array(p.count)
    for(let k=0;k<length;k++){
      const i=g.index?g.index.getX(k+first):k+first
      if(!seen[i]){take[n]=i;seen[i]=++n}
      index[k]=seen[i]-1
    }
  }else if(g.index)index.set(g.index.array.subarray(first,first+length))
  else for(let k=0;k<length;k++)index[k]=k+first
  const v=new Float32Array(n*11)
  const normalMatrix=new T.Matrix3().getNormalMatrix(transform)
  const x=new T.Vector3(),tint=part.tint
  const use=m.vertexColors&&color
  const skin=id&&skinIndex&&skinWeight?new Float32Array(n*8):undefined
  const keys=skin&&new Uint32Array(skin.buffer)
  for(let i=0;i<n;i++){
    const source=take?take[i]:i
    x.fromBufferAttribute(p,source).applyMatrix4(transform).toArray(v,i*11)
    if(normal)x.fromBufferAttribute(normal,source).applyNormalMatrix(normalMatrix).toArray(v,i*11+3)
    else v[i*11+4]=1
    if(use)x.fromBufferAttribute(color,source).toArray(v,i*11+6)
    else v[i*11+6]=v[i*11+7]=v[i*11+8]=1
    if(tint){v[i*11+6]*=tint.r;v[i*11+7]*=tint.g;v[i*11+8]*=tint.b}
    if(clothPanel)v[i*11+6]=clothPanel.getX(source)
    if(uv){v[i*11+9]=uv.getX(source);v[i*11+10]=uv.getY(source)}
    if(skin&&keys)for(let j=0;j<4;j++){
      keys[i*8+j]=skinIndex.getComponent(source,j)
      skin[i*8+j+4]=skinWeight.getComponent(source,j)
    }
  }
  if(transform.determinant()<0)for(let i=0;i<length;i+=3){
    const a=index[i];index[i]=index[i+1];index[i+1]=a
  }
  const features=+o.castShadow+2*+o.receiveShadow
  if(!g.boundingSphere)g.computeBoundingSphere()
  const {center,radius}=g.boundingSphere!.clone().applyMatrix4(transform)
  const piece:Piece={id,vertex:v,index,skin,side:m.side,material:bank.encode(m,into,id!==0),features,bound:[...center.toArray(),radius]}
  into.meshes.push(piece)
}
export function* building(root:T.Group,bank:Surfaces){
  const objects:T.Mesh[]=[]
  root.updateWorldMatrix(true,true)
  root.traverseVisible(o=>{if(o instanceof T.Mesh)objects.push(o)})
  let segment=packet(),count=0,start=performance.now()
  for(const mesh of objects)for(const location of placements(mesh)){
    build(mesh,location,0,bank,segment)
    count+=mesh.geometry.attributes.position.count
    if(count>=34000||performance.now()-start>5){
      yield segment
      start=performance.now()
      segment=packet();count=0
    }
  }
  if(segment.meshes.length)yield segment
}

export function rigMatrices(o:T.SkinnedMesh){
  const {skeleton:s}=o
  const floats=new Float32Array(s.bones.length*16)
  const pre=new T.Matrix4().multiplyMatrices(o.matrixWorld,o.bindMatrixInverse)
  const m=new T.Matrix4()
  for(let i=0;i<s.bones.length;i++)
    m.multiplyMatrices(pre,s.bones[i].matrixWorld).multiply(s.boneInverses[i]).multiply(o.bindMatrix).toArray(floats,i*16)
  return floats
}

// Animated rigs are uploaded once, just like stationary draws. Only their
// bone palettes, articulated props and the current list of visible meshes
// are transmitted again on a camera step.
export function movement(l:Lens,bank:Surfaces){
  type Upload={uuid:string;first:number;count:number;ids:number[]}
  const known=new WeakMap<T.Mesh,Upload>()
  const vp=new T.Matrix4()
  let next=0
  return (width:number,height:number)=>{
    const c=l.camera,actors=l.actors
    actors.updateMatrixWorld(true)
    c.updateMatrixWorld()
    const palettes:Float32Array[]=[],moving:number[]=[],data=packet()
    const rigs=new Map<T.Skeleton,number>()
    actors.traverseVisible(o=>{
      if(!(o instanceof T.Mesh))return
      let store=known.get(o)
      // Crumbs on a plate expand their draw range as a guest eats.
      // Zero triangles must also retire a previously visible range.
      const {start:first,count}=o.geometry.drawRange
      if(!store||store.uuid!==o.geometry.uuid||store.first!==first||store.count!==count){
        const ids:number[]=[]
        for(const part of placements(o,true)){
          ids.push(++next)
          build(o,part,next,bank,data)
        }
        store={uuid:o.geometry.uuid,first,count,ids}
        known.set(o,store)
      }
      if(!store.ids.length)return
      let matrix=palettes.length
      if(o instanceof T.SkinnedMesh){
        const found=rigs.get(o.skeleton)
        if(found!==undefined)matrix=found
        else{
          rigs.set(o.skeleton,matrix)
          palettes.push(rigMatrices(o))
        }
      }else palettes.push(Float32Array.from(o.matrixWorld.elements))
      for(const id of store.ids)moving.push(id,matrix)
    })
    const pose:Pose={width,height,palettes,moving,eye:c.position.toArray(),
      vp:vp.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse).toArray()}
    return {pose,data}
  }
}

export function transfers(data:Packet){
  const list:ArrayBuffer[]=[]
  for(const item of data.images)list.push(item.data.buffer as ArrayBuffer)
  for(const {vertex,index,skin} of data.meshes){
    list.push(vertex.buffer as ArrayBuffer,index.buffer as ArrayBuffer)
    if(skin)list.push(skin.buffer as ArrayBuffer)
  }
  return list
}
