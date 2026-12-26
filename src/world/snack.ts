import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import type {ProductDesign} from '../sim/types'
import {mat,random,shape} from './build'
import {crumbColor,portions,tornPastry} from './tornPastry'
import {grain,pastryMaterial} from './pastryKit'

function fragments(plate:T.Group,inside:T.Color){
  const rng=random(3879)
  const bits:T.BufferGeometry[]=[]
  const pigment=mat(0xffffff,.89)
  pigment.vertexColors=true
  for(let i=0;i<21;i++){
    const size=.0006+rng()**1.32*.0026
    const flake=new T.OctahedronGeometry(size)
    const rgb=new T.BufferAttribute(new Float32Array(flake.attributes.position.count*3),3)
    const c=inside.clone().multiplyScalar(.18+rng()*.62)
    for(let j=0;j<rgb.count;j++)rgb.setXYZ(j,c.r,c.g,c.b)
    const angle=rng()*Math.PI*2,r=.006+rng()*.051
    flake.scale(1.31,.61,.74).rotateY(rng()*Math.PI).rotateZ((rng()-.5)*.52)
    const x=Math.sin(angle)*r,z=Math.cos(angle)*r
    const depth=.006+Math.max(0,r-.048)*.276
    flake.translate(x,depth+size*.45,z)
    flake.setAttribute('color',rgb)
    bits.push(flake)
  }
  const scatter=shape(plate,mergeGeometries(bits),pigment)
  scatter.name='buttery flakes'
  scatter.visible=false
  return scatter
}

// A pinch-sized morsel follows the actor's fingers. Toasted yielding crust
// above and the pale open crumb underneath use the pastry's own flavor.
function morsel(plate:T.Group,design:ProductDesign,inside:T.Color){
  const dough=new T.IcosahedronGeometry(1,2)
  const v=dough.attributes.position,colors=new T.BufferAttribute(new Float32Array(v.count*3),3)
  const p=new T.Vector3()
  for(let i=0;i<v.count;i++){
    p.fromBufferAttribute(v,i)
    const noise=grain(p.x*1.94,p.y*2.41,p.z*3.41)
    const toasted=design.base==='brownie'?.225:.46
    const c=inside.clone().multiplyScalar(.84+.31*noise)
    const top=T.MathUtils.smoothstep(p.y+.18*noise,.28,.69)
    c.multiplyScalar(1-top*(1-toasted))
    colors.setXYZ(i,c.r,c.g*(1-top*.39),c.b*(1-top*.58))
    p.multiplyScalar(1+noise*.232)
    v.setXYZ(i,p.x*.014,p.y*(design.base==='cookie'?.008:.0115),p.z*.0163)
  }
  dough.setAttribute('color',colors)
  dough.computeVertexNormals()
  const piece=shape(plate,dough,pastryMaterial('sponge',false))
  piece.name='bite'
  piece.visible=false
  return piece
}

export function platedPastry(plate:T.Group,model:T.Group,design:ProductDesign,side:number,shadow?:T.Mesh) {
  const take=tornPastry(model,design)
  const tint=crumbColor(design)
  const flakes=fragments(plate,tint)
  const piece=morsel(plate,design,tint)
  const pickup=new T.Vector3()
  let level=0
  const bounds=new T.Box3()
  const inverse=new T.Matrix4(),matrix=new T.Matrix4(),box=new T.Box3()
  function measure(){
    bounds.makeEmpty()
    plate.updateWorldMatrix(true,true)
    inverse.copy(plate.matrixWorld).invert()
    model.traverseVisible(o=>{
      if(!(o instanceof T.Mesh))return
      if(!o.geometry.boundingBox)o.geometry.computeBoundingBox()
      matrix.multiplyMatrices(inverse,o.matrixWorld)
      bounds.union(box.copy(o.geometry.boundingBox!).applyMatrix4(matrix))
    })
    const {min,max}=bounds
    pickup.set(T.MathUtils.lerp(min.x,max.x,.32),Math.max(.025,max.y-.006),T.MathUtils.lerp(min.z,max.z,.394))
    if(shadow){
      shadow.position.x=(min.x+max.x)*.5
      shadow.position.z=(min.z+max.z)*.5
      shadow.scale.set(Math.min(1.1,(max.x-min.x+.022)/.15),Math.min(1.1,(max.z-min.z+.022)/.126),1)
    }
  }
  measure()
  const advance=(next:number)=>{
    next=Math.min(portions,Math.floor(next))
    if(next<=level)return false
    take(next)
    level=next
    flakes.visible=true
    flakes.geometry.setDrawRange(0,24*(level===portions?21:level*4))
    if(level<portions)measure()
    else if(shadow)shadow.visible=false
    return true
  }
  return {plate,side,piece,pickup,advance,get level(){return level}}
}

export type Snack=ReturnType<typeof platedPastry>

export const mealStage=(progress:number)=>Math.min(portions,Math.floor(progress*5.54+.34))
