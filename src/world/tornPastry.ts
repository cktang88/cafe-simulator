import * as T from 'three'
import type {ProductDesign} from '../sim/types'
import {grain,pastryMaterial,swatches} from './pastryKit'
import {random,shape} from './build'

export const portions=5

export function crumbColor({base,flavor}:ProductDesign){
  const inside=new T.Color(base==='brownie'?0x66371f:base==='cookie'?0xe5ac6c:base==='tart'?0xffdb89:0xffdb97)
  if(flavor&&swatches[flavor])inside.lerp(new T.Color(swatches[flavor]),flavor==='matcha'||flavor==='chocolate'?.87:.36)
  return inside
}

type Crust={mesh:T.Mesh;source:T.BufferGeometry;positions:T.BufferAttribute;matrix:T.Matrix4}
type Cut=ReturnType<typeof tornEdge>

// Intersections with the top and bottom of the pastry. Use short columns
// along the cut instead of a convex cap, so the hole in a bagel stays open.
// The exposed crumb meets the original crust even for an open cake layer.
function tornEdge(bounds:T.Box3,stage:number,design:ProductDesign){
  const {min,max}=bounds
  const width=max.x-min.x,depth=max.z-min.z
  const count=Math.ceil(depth/.00175),step=depth/count
  const low=new Float32Array(count+1).fill(Infinity),high=new Float32Array(count+1).fill(-Infinity)
  const bottom=new Float32Array(count+1),top=new Float32Array(count+1)
  const dough=new Float32Array(count+1).fill(-Infinity)
  const fruit=new Float32Array(count+1).fill(Infinity)
  const juice=new T.Color()
  const colorAt:T.Color[]=[]
  const rand=random(681+stage*223)
  const turn=rand()*.24-.12
  const start=min.x+width*(stage/portions-.013)
  const center=(min.z+max.z)*.5+(rand()-.5)*depth*.48
  function distance(x:number,y:number,z:number){
    const arc=Math.max(0,1-((z-center)/.031)**2)
    const split=start+turn*z+.0102*arc+.0025*Math.sin(z*292+stage)+.0017*Math.cos(z*721-y*214)
    return x-split
  }
  function segment(a:T.Vector3,b:T.Vector3,fruitColor?:T.Color){
    if(a.z>b.z){const tmp=a;a=b;b=tmp}
    const last=Math.min(count,Math.floor((b.z-min.z)/step))
    for(let i=Math.max(0,Math.ceil((a.z-min.z)/step));i<=last;i++){
      const t=(min.z+i*step-a.z)/(b.z-a.z||1)
      const y=a.y+t*(b.y-a.y),x=a.x+t*(b.x-a.x)
      if(!fruitColor)dough[i]=Math.max(dough[i],y)
      else if(y<fruit[i]){
        fruit[i]=y
        colorAt[i]=fruitColor.clone()
      }
      if(y<low[i]){low[i]=y;bottom[i]=x}
      if(y>high[i]){high[i]=y;top[i]=x}
    }
  }
  function cap(){
    const points:number[]=[],color:number[]=[],uv:number[]=[],index:number[]=[]
    const {base}=design
    const inside=crumbColor(design)
    const cream=base==='cake'&&design.flavor==='chocolate'?new T.Color(0xaa6447):new T.Color(0xfff2d6)
    const rows=base==='cake'?24:12
    let last=-1
    for(let i=0;i<=count;i++){
      if(high[i]<low[i]){last=-1;continue}
      const z=min.z+step*i,col=points.length/3
      for(let j=0;j<=rows;j++){
        const t=j/rows
        const y=T.MathUtils.lerp(low[i]-.00035,high[i]+.00035,t)
        const ragged=(rand()-.52)*.0026*Math.sin(t*Math.PI)
        const x=T.MathUtils.lerp(bottom[i],top[i],t)+ragged
        points.push(x,y,z)
        // Each layer of the house cake has 16.7 mm of sponge and
        // 4.9 mm of filling. Keep that rhythm through the torn edge.
        const layer=y%.0216
        const filling=base==='cake'&&layer>.0157
        const custard=base==='tart'&&y>.008&&t<.98
        // Fresh fruit is frequently taller than the entire pastry. Keep
        // the cut berries red or purple all the way down to the custard.
        const berry=y>=Math.min(fruit[i],dough[i])&&high[i]>dough[i]+.0006&&colorAt[i]
        const crumb=berry?juice.copy(berry).lerp(cream,.073):filling?cream:inside
        const flakes=base==='croissant'?.179*Math.sin(Math.hypot(y-.024,z)*1359+Math.cos(220*z)):0
        const tone=berry?1.7:filling?1.86:custard?1.36:((base==='cake'?.672:1.04)+.19*grain(y*301,z*402,stage)+.2*(rand()-.47)+.09*t+flakes)
        color.push(crumb.r*tone,crumb.g*tone,crumb.b*tone)
        uv.push(z*17,y*17)
        if(last>=0&&j>0){
          const a=last+j-1,b=col+j-1
          index.push(a,b,b+1,a,b+1,a+1)
        }
      }
      last=col
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(color,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setIndex(index)
    geo.computeVertexNormals()
    return geo
  }
  return {distance,segment,cap}
}

// Clip indexed crust, liner, glaze and toppings with the same cut. Only the
// intersected edges need new vertices. Interpolate the original texture UVs,
// normals and baked colors in the mesh frame and report the cut in plate space.
function clip({source,positions,mesh}:Crust,cut:Cut){
  const distances=new Float32Array(positions.count)
  const indices=source.index
  const n=indices?.count??positions.count
  for(let i=0;i<positions.count;i++)distances[i]=cut.distance(positions.getX(i),positions.getY(i),positions.getZ(i))
  const from:number[]=[],to:number[]=[],amount:number[]=[],index:number[]=[]
  const kept=new Int32Array(positions.count).fill(-1)
  const added=new Map<number,number>()
  const point=(i:number,j=i,t=0)=>{
    const id=from.length
    from.push(i)
    to.push(j)
    amount.push(t)
    return id
  }
  const intersections=[new T.Vector3(),new T.Vector3()],end=new T.Vector3()
  const poly=new Int32Array(4)
  const fruit=mesh.name==='fruit'&&source.attributes.color?new T.Color():undefined
  for(let k=0;k<n;k+=3){
    let count=0,hits=0
    let a=indices?indices.getX(k+2):k+2
    for(let j=k;j<k+3;j++){
      const b=indices?indices.getX(j):j
      const da=distances[a],db=distances[b]
      if((da>=0)!==(db>=0)){
        const t=da/(da-db)
        const hash=Math.min(a,b)*positions.count+Math.max(a,b)
        let shared=added.get(hash)
        if(shared===undefined){shared=point(a,b,t);added.set(hash,shared)}
        poly[count++]=shared
        intersections[hits++].fromBufferAttribute(positions,a).lerp(end.fromBufferAttribute(positions,b),t)
      }
      if(db>=0)poly[count++]=kept[b]>=0?kept[b]:(kept[b]=point(b))
      a=b
    }
    if(hits===2)cut.segment(intersections[0],intersections[1],fruit?.fromBufferAttribute(source.attributes.color as T.BufferAttribute,a))
    if(count>2)index.push(poly[0],poly[1],poly[2])
    if(count===4)index.push(poly[0],poly[2],poly[3])
  }
  const geo=new T.BufferGeometry()
  if(!index.length)return geo
  for(const [name,attribute] of Object.entries(source.attributes)){
    const size=attribute.itemSize
    const buffer=new Float32Array(from.length*size)
    // Source bake and scan attributes are contiguous floats. Keep
    // a component path for interleaved or normalized asset imports.
    const raw=attribute instanceof T.BufferAttribute&&!attribute.normalized?attribute.array:null
    for(let j=0;j<from.length;j++){
      const t=amount[j],a=from[j],b=to[j]
      for(let c=0;c<size;c++){
        const x=raw?raw[a*size+c]:attribute.getComponent(a,c)
        buffer[j*size+c]=t?x+t*((raw?raw[b*size+c]:attribute.getComponent(b,c))-x):x
      }
    }
    geo.setAttribute(name,new T.BufferAttribute(buffer,size))
  }
  geo.setIndex(index)
  if(geo.attributes.normal)geo.normalizeNormals()
  return geo
}

export function tornPastry(model:T.Group,design:ProductDesign){
  const source:Crust[]=[]
  const bounds=new T.Box3()
  const baseY=model.position.y
  let stage=0
  const face=shape(model,new T.BufferGeometry(),pastryMaterial('sponge',false))
  face.name='torn crumb'
  face.visible=false
  // Work in unscaled pastry coordinates. Scans share textures and geometry
  // with the display case. Never dispose or mutate those original buffers.
  function measure(){
    model.updateWorldMatrix(true,true)
    const inverse=model.matrixWorld.clone().invert()
    model.traverse(object=>{
      if(!(object instanceof T.Mesh)||object===face)return
      const mesh=object,geo=mesh.geometry
      const coordinates=new T.Matrix4().multiplyMatrices(inverse,mesh.matrixWorld)
      const positions=geo.getAttribute('position').clone().applyMatrix4(coordinates)
      source.push({mesh,source:geo,positions,matrix:coordinates})
      bounds.union(new T.Box3().setFromBufferAttribute(positions))
    })
  }
  return (level:number)=>{
    if(level<=stage)return false
    stage=level
    if(level>=portions){
      model.visible=false
      return true
    }
    if(!source.length)measure()
    const cut=tornEdge(bounds,level,design)
    let floor=Infinity
    for(const part of source){
      const {mesh}=part
      if(!mesh.userData.shared||mesh.geometry!==part.source)mesh.geometry.dispose()
      mesh.geometry=clip(part,cut)
      mesh.visible=!!mesh.geometry.index?.count
      if(mesh.visible){
        mesh.geometry.computeBoundingBox()
        const box=mesh.geometry.boundingBox!
        floor=Math.min(floor,box.clone().applyMatrix4(part.matrix).min.y)
      }
      if(mesh.userData.shared)mesh.userData.localGeometry=true
    }
    if(Number.isFinite(floor))model.position.y=baseY-(floor-bounds.min.y)*model.scale.y
    face.geometry.dispose()
    face.geometry=cut.cap()
    face.visible=!!face.geometry.index?.count
    return true
  }
}
