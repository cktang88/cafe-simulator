import * as T from 'three'

type Raster=WebAssembly.Exports&{
  memory:WebAssembly.Memory
  __heap_base:WebAssembly.Global<'i32'>
  silhouette:(screen:number,items:number,count:number,vertices:number)=>void
  raster:(screen:number,items:number,count:number,vertices:number)=>void
  select:(items:number,size:number)=>number
}

class Heap{
  top:number
  constructor(readonly api:Raster){
    this.top=api.__heap_base.value
  }
  alloc(size:number){
    if(this.top+size>64*1024*1024)throw Error('Room visibility budget')
    const address=this.top
    this.top=(address+size+15)&~15
    const memory=this.api.memory
    if(this.top>memory.buffer.byteLength)memory.grow(Math.ceil((this.top-memory.buffer.byteLength)/65536))
    return address
  }
  uint(address:number,count:number){return new Uint32Array(this.api.memory.buffer,address,count)}
  float(address:number,count:number){return new Float32Array(this.api.memory.buffer,address,count)}
}

function entry(mesh:T.Mesh,heap:Heap){
  const material=mesh.material as T.Material
  const g=mesh.geometry as T.BufferGeometry
  const p=g.attributes.position,n=p.count,count=g.index?.count??n
  if(!n||!count||n>200000||count>1048575||count%3||g.drawRange.start||g.drawRange.count<count)return
  const vertices=heap.alloc(n*12),indices=heap.alloc(count*4),visible=heap.alloc((count+1)*4)+4
  const idx=heap.uint(indices,count)
  const vertex=new T.Vector3(),previous=new T.Matrix4()
  let uploaded=-1
  const position=p instanceof T.BufferAttribute?p:p.data
  if(g.index)idx.set(g.index.array)
  else for(let i=0;i<count;i++)idx[i]=i
  const data=[vertices,indices,n,count,0,0,visible,0]
  function update(shadow:boolean){
    const mirrored=mesh.matrixWorld.determinant()<0
    // Three draws the opposite side in a PCF pass unless explicitly
    // overridden. Mirroring a placement reverses the winding once more.
    const side=shadow?material.shadowSide??(material.side===T.DoubleSide?2:material.side^1):material.side
    data[4]=side===T.DoubleSide?2:side^Number(mirrored)
    // Foliage, decals and glass can be hidden by a solid surface. Their
    // own silhouettes never occlude geometry in this conservative pass.
    data[5]=+(material.transparent||!!material.alphaTest||material.polygonOffset||!material.depthWrite)
    if(uploaded===position.version&&previous.equals(mesh.matrixWorld))return
    const v=heap.float(vertices,n*3)
    for(let i=0;i<n;i++){
      vertex.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld)
      v[i*3]=vertex.x;v[i*3+1]=vertex.y;v[i*3+2]=vertex.z
    }
    uploaded=position.version
    previous.copy(mesh.matrixWorld)
  }
  const geo=new T.BufferGeometry()
  geo.attributes=g.attributes
  geo.boundingSphere=g.boundingSphere
  const out=p.count<65535?new Uint16Array(count):new Uint32Array(count)
  const staging=new T.BufferAttribute(out,1).setUsage(T.DynamicDrawUsage)
  geo.setIndex(staging)
  const index=g.index,indexVersion=index?.version
  let visibleLayers:T.Layers|undefined
  const hidden=new T.Layers()
  hidden.disableAll()
  return {mesh,src:g,geo,n,data,update,
    valid:()=>mesh.geometry===g&&mesh.material===material&&g.attributes.position===p&&
      index===g.index&&indexVersion===g.index?.version&&g.drawRange.start===0&&g.drawRange.count>=count,
    expose(){
      const size=heap.uint(visible-4,1)[0]
      if(size){
        out.set(heap.uint(visible+(count-size)*4,size))
        staging.clearUpdateRanges()
        staging.addUpdateRange(0,size)
        staging.needsUpdate=true
      }else{
        // Three uploads textures and compiles shaders even for a draw
        // range of zero. Hide this mesh alone, preserving any children.
        visibleLayers=mesh.layers
        mesh.layers=hidden
      }
      geo.setDrawRange(0,size)
      mesh.geometry=geo
    },
    restore(){
      mesh.geometry=g
      if(visibleLayers){
        mesh.layers=visibleLayers
        visibleLayers=undefined
      }
    },
    dispose(){geo.attributes={};geo.dispose()},
  }
}
type Item=NonNullable<ReturnType<typeof entry>>
export async function cpuMask(root:T.Group,bytes:ArrayBuffer){
  const module=await WebAssembly.instantiate(bytes)
  const api=module.instance.exports as Raster
  const heap=new Heap(api)
  const vp=new T.Matrix4(),frustum=new T.Frustum()
  const mtx=heap.alloc(16*4),target=heap.alloc(16),objects=heap.alloc(4096*32)
  const list:Item[]=[],seen=new Map<T.Mesh,Item>()
  const on=new Set<Item>(),cameraLayers=new T.Layers()
  let capacity=0,cached=0,pixels=0,samples=0
  let shadow=false
  function prepare(o:T.Object3D){
    if(!(o instanceof T.Mesh)||o instanceof T.SkinnedMesh||o instanceof T.InstancedMesh||
      o instanceof T.BatchedMesh||Array.isArray(o.material)||o.morphTargetInfluences||!o.frustumCulled||
      (shadow&&(!o.castShadow||o.customDepthMaterial))||
      !o.material.visible||!o.material.depthTest||o.material.isShaderMaterial||
      !cameraLayers.test(o.layers)||o.material.wireframe||
      o.material.polygonOffset||o.material.clippingPlanes?.length||o.material.displacementMap||
      !o.geometry.attributes.position||!frustum.intersectsObject(o))return
    let item=seen.get(o)
    if(item&&!item.valid())return
    if(!item){
      item=entry(o,heap)
      if(!item)return
      seen.set(o,item)
      list.push(item)
    }
    item.update(shadow)
    on.add(item)
  }
  function render(camera:T.PerspectiveCamera|T.OrthographicCamera,w:number,h:number){
    shadow=camera instanceof T.OrthographicCamera
    if(on.size)restore()
    if(w<=0||h<=0||w*h>(shadow?4194304:2800000))throw Error('Unexpected visibility size')
    root.updateWorldMatrix(true,true)
    camera.updateMatrixWorld()
    cameraLayers.mask=camera.layers.mask
    vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(vp)
    on.clear()
    root.traverseVisible(prepare)
    if(list.length>4095)throw Error('Too many meshes')
    const maxVerts=list.reduce((x,item)=>Math.max(x,item.n),0)
    if(capacity<maxVerts){capacity=maxVerts;cached=heap.alloc(maxVerts*16)}
    if(!shadow&&pixels<w*h){pixels=Math.max(260000,pixels*2,w*h);samples=heap.alloc(pixels*4)}
    const draws=heap.uint(objects,list.length*8)
    for(const [i,item] of list.entries()){
      draws.set(item.data,i*8)
      draws[i*8+7]=+on.has(item)
    }
    heap.float(mtx,16).set(vp.elements)
    heap.uint(target,4).set([w,h,samples,mtx])
    if(shadow)api.silhouette(target,objects,list.length,cached)
    else api.raster(target,objects,list.length,cached)
    const keep=api.select(objects,list.length)
    for(const item of on)item.expose()
    return {keep:keep/3,memory:heap.top}
  }
  function restore(){for(const item of on)item.restore();on.clear()}
  // Older cached raster modules can still clip the player camera.
  return {render,restore,silhouette:!!api.silhouette,dispose(){restore();for(const item of list)item.dispose();seen.clear();on.clear()}}
}
