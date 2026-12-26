import type {Packet,Pose,Sky} from './model'
import {type Raster,Store,tables} from './storage'

const maxDraws=4095,cap=260000,shadowSize=1536,maxVertices=160000
const first=(list:Map<number,number>,key:number)=>{
  if(!key)return 0
  const value=list.get(key)
  if(!value)throw Error('Unknown walking material')
  return value
}
type Handle={from:number;to:number;count:number;skin:number;slot:number}
type Bitmap={address:number;w:number;h:number;levels:number}

// Frustum test against the sphere supplied by the scene. Column-major
// projection and normalized clip distances match the camera in Three.
function planes(m:number[]){
  const tests:number[][]=[]
  for(const side of [1,-1])for(let i=0;i<3;i++){
    const x=m[3]+side*m[i],y=m[7]+side*m[i+4],z=m[11]+side*m[i+8]
    tests.push([x,y,z,m[15]+side*m[i+12],Math.sqrt(x*x+y*y+z*z)])
  }
  return tests
}

export function processor(api:Raster,sky:Sky){
  const heap=new Store(api)
  tables(heap)
  const cube=heap.alloc(6*87360*12),out=heap.f(cube,6*87360*3)
  const half=Float32Array.from({length:65536},(_,i)=>{
    const exponent=(i>>10)&31
    return (1-2*(i>>15))*2**(exponent?exponent-15:-14)*((exponent?1:0)+(i&1023)/1024)
  })
  let offset=0
  for(const data of sky.mips)for(let i=0;i<data.length;i+=4){
    out[offset++]=half[data[i]]
    out[offset++]=half[data[i+1]]
    out[offset++]=half[data[i+2]]
  }
  if(offset!==6*87360*3)throw Error('Unsupported illumination')
  const cache=heap.alloc(maxVertices*16),objects=heap.alloc(maxDraws*32)
  const mtx=heap.alloc(64),target=heap.alloc(32),lights=heap.alloc(384)
  const samples=heap.alloc(cap*16),pixels=heap.alloc(cap*4),shadow=heap.alloc(shadowSize*shadowSize*4)
  const hdr=heap.alloc(cap*12),joints=heap.alloc(512*64)
  heap.ui(target,7).set([1,1,samples,mtx,pixels,shadow,shadowSize])

  const images=new Map<number,Bitmap>(),textures=new Map<number,number>(),materials=new Map<number,number>()
  const still:{slot:number;bound:number[]}[]=[],actors=new Map<number,Handle>()
  let next=0
  function light(values:number[]){
    if(values.length!==94||sky.count<0||sky.count>3)throw Error('Invalid lighting')
    heap.f(lights,96).set(values)
    const refs=heap.ui(lights,96)
    refs[55]=cube
    refs[86]=sky.count
    api.sunlight(target,objects,next,cache,lights)
  }
  function add(data:Packet){
    for(const image of data.images){
      const {id,width:w,height:h,data}=image
      if(w*h*4!==data.length)throw Error('Incomplete surface')
      const address=heap.alloc(w*h*4),levels=heap.alloc(Math.ceil(w*h/3)*4)
      heap.rgba(address,w*h*4).set(data)
      images.set(id,{address,w,h,levels})
    }
    for(const map of data.maps){
      const {address,w,h,levels}=images.get(map.image)!
      const at=heap.alloc(40)
      heap.ui(at,4).set([address,w,h,map.flags])
      heap.f(at+16,6).set(map.matrix)
      api.minify(at,levels)
      textures.set(map.id,at)
    }
    for(const mat of data.materials){
      const p=heap.alloc(23*4)
      heap.f(p,18).set(mat.values)
      heap.ui(p,18)[10]=mat.flags
      heap.ui(p+56,4).set(mat.maps.map(v=>first(textures,v)))
      if(mat.pigment)heap.f(p+72,5).set(mat.pigment)
      materials.set(mat.id,p)
    }
    for(const e of data.meshes){
      const {index,vertex,skin}=e
      const n=vertex.length/11
      if(n%1||n>maxVertices||!index.length||index.length>1048575||index.length%3||next>=maxDraws||
        index.some(i=>i>=n)||skin&&skin.length!==n*8)throw Error('Invalid walking geometry')
      const from=heap.alloc(vertex.byteLength),idx=heap.alloc(index.length*4),rig=skin?heap.alloc(skin.byteLength):0
      heap.f(from,vertex.length).set(vertex)
      heap.ui(idx,index.length).set(index)
      if(skin)heap.f(rig,skin.length).set(skin)
      const slot=next++
      const moving=e.id>0,to=moving?heap.alloc(vertex.byteLength):from
      const addr=objects+32*slot
      // Moving draws receive the local cast lighting and never enter
      // the sun bake. Keep their original receive-shadow flag.
      const features=moving?(e.features&2)|4:e.features
      heap.ui(addr,8).set([to,idx,n,index.length,e.side,first(materials,e.material),features,0])
      if(moving)actors.set(e.id,{from,to,skin:rig,count:n,slot})
      else still.push({slot,bound:e.bound})
    }
  }
  function frame({width:w,height:h,vp,eye,palettes,moving}:Pose){
    const t0=performance.now()
    if(w*h>cap||w<=0||h<=0)throw Error('Invalid walking resolution')
    heap.ui(target,2).set([w,h])
    heap.f(mtx,16).set(vp)
    heap.f(lights+38*4,3).set(eye)
    const draws=heap.ui(objects,next*8),sides=planes(vp)
    for(const {slot,bound} of still){
      const [x,y,z,r]=bound
      draws[slot*8+7]=+sides.every(p=>p[0]*x+p[1]*y+p[2]*z+p[3]>=-p[4]*r)
    }
    for(const {slot} of actors.values())draws[slot*8+7]=0
    let palette=-1
    for(let j=0;j<moving.length;j+=2){
      const entry=actors.get(moving[j])
      if(!entry)throw Error('Missing pose')
      const {slot,from,to,count,skin}=entry,index=moving[j+1]
      const motion=palettes[index]
      if(palette!==index){
        heap.f(joints,512*16).set(motion)
        palette=index
      }
      api.align(to,from,count,skin,joints,motion.length/16)
      draws[slot*8+7]=1
    }
    api.paint(target,objects,next,cache,lights,hdr)
    const rgba=new Uint8ClampedArray(w*h*4)
    rgba.set(heap.rgba(pixels,w*h*4))
    return {rgba,ms:Math.round(performance.now()-t0)}
  }
  return {add,frame,light,memory:()=>heap.top}
}
