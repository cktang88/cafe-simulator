import {canPaint} from '../paint'
import * as T from 'three'
import type { Brand, Product } from '../sim'
import { bases } from '../sim/catalog'
import { finish } from './backFinish'
import { half, type V } from './backKit'
import { model } from './build'
import { pastryMaterial } from './pastryKit'
import { crumbs, liner } from './pastryLiners'
import { trayPastry } from './pastryTray'
import { loading } from './readiness'

function contact(){
  const data=new Uint8Array(32*32*4)
  for(let y=0;y<32;y++)for(let x=0;x<32;x++){
    const edge=Math.min(1,Math.max(0,(Math.hypot(y-15.5,x-15.5)-6)/9.5))
    data.set([255,255,255,Math.round(185*(1-edge*edge*(3-2*edge)))],(y*32+x)*4)
  }
  const map=new T.DataTexture(data,32,32)
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,color:0x180800})
}

export function ovenGoods(root:T.Group,brand?:Brand){
  const bins=new Set<T.InstancedMesh>()
  const crust=pastryMaterial('crust',false)
  const garnish=new T.MeshStandardMaterial({vertexColors:true,roughness:.57,side:T.DoubleSide})
  const matrix=new T.Matrix4(),combined=new T.Matrix4(),color=new T.Color()
  const vector=new T.Vector3()
  function layer(id:string,geometry:T.BufferGeometry,material:T.Material|T.Material[]){
    const sheet=id==='liner'
    const draw=new T.InstancedMesh(geometry,material,sheet?15:8*6+7*9)
    draw.name='back · '+id
    draw.count=0
    draw.visible=false
    draw.userData.noBake=true
    if(id!=='contact') {
      draw.setColorAt(0,color)
      draw.castShadow=!sheet;draw.receiveShadow=true
    }
    draw.instanceMatrix.setUsage(T.DynamicDrawUsage)
    root.add(draw)
    bins.add(draw)
    return draw
  }
  const parchment=layer('liner',liner(),finish('paper','kitchen'))
  const flakes=layer('crumbs',crumbs(),crust)
  const shadow=layer('contact',new T.PlaneGeometry(1,1).rotateX(-half),contact())
  function remove(draw:T.InstancedMesh) {
    if(!draw.userData.shared)draw.geometry.dispose()
    draw.dispose()
    draw.removeFromParent()
    bins.delete(draw)
  }

  // Keep the default recipe handles stable for the oven, with extra batches
  // only when custom designs are actually on a rack. The hottest case is
  // eight occupied oven sheets and seven different cooling trays.
  const recipes=new Map<string,{
    base:T.InstancedMesh
    topping?:T.InstancedMesh
    transform?:T.Matrix4
    keep:boolean
  }>()
  let scan:T.Mesh|undefined
  let redraw:(()=>void)|undefined
  const standard=(base:string)=>base==='cookie'?'chips':base==='bagel'?'sesame':''
  function recipe(p:Pick<Product,'base'|'flavor'|'topping'>,cool:boolean) {
    const hot=!cool && (!!p.flavor || !!p.topping && !['chips','nuts','sesame'].includes(p.topping))
    const keep=!p.flavor && p.topping===standard(p.base)
    const key=[p.base,p.flavor,p.topping,hot].join('/')
    const existing=recipes.get(key)
    if(existing)return existing
    const result=trayPastry(p,hot,scan,brand)
    const base=layer(p.base,result.geometry,result.source?.material??crust)
    base.userData.shared=!!result.source
    const topping=result.garnish?layer(p.base+' toppings',result.garnish,garnish):undefined
    const batch={base,topping,transform:result.transform,keep}
    recipes.set(key,batch)
    return batch
  }
  for(const b of bases)if(b.category==='bakery')recipe({base:b.id,flavor:'',topping:standard(b.id)},false)
  // Use the same local scan and PBR textures as the pastry case. The rolled
  // procedural shape works immediately, offline and in headless checks.
  if(canPaint() && import.meta.env?.BASE_URL) {
    let active=true
    parchment.geometry.addEventListener('dispose',()=>{active=false})
    void loading(model('croissant').then(group=>{
      const mesh=group.getObjectByName('croissant')
      if(!active || !(mesh instanceof T.Mesh))return
      group.updateMatrixWorld()
      scan=mesh
      for(const [key,batch] of recipes)if(key.startsWith('croissant/')){
        remove(batch.base)
        if(batch.topping)remove(batch.topping)
        recipes.delete(key)
      }
      if(redraw)update(redraw)
    },()=>{}))
  }
  function add(draw:T.InstancedMesh,tint:T.Color,transform?:T.Matrix4) {
    draw.setMatrixAt(draw.count,transform?combined.multiplyMatrices(matrix,transform):matrix)
    if(draw.instanceColor) draw.setColorAt(draw.count,tint)
    draw.count++
  }
  function paper(position:V,angle:number,key:number,rise:number,cool:boolean){
    const [x,y,z]=position
    matrix.makeRotationY(angle+(key%2)*Math.PI+Math.sin(key*7)*.017)
      .scale(vector.set(cool?.619:.716,1,cool?.532:.566)).setPosition(x,y,z)
    const grease=.78+.14*Math.sin(key*5)
    color.setRGB(.81+.18*grease,.74+.29*grease,.67+.36*grease)
    color.lerp(white,1-rise)
    add(parchment,color)
  }
  const white=new T.Color(0xffffff)
  function place(p:Product,position:V,angle:number,rise:number,scale=1,cool=false,key=0) {
    const [x,y,z]=position
    const item=recipe(p,cool)
    // A stable slot seed keeps browning and crumb placement locked to the
    // pastry while a tray slides or a neighbouring sheet empties.
    const seed=key*17.13+3.74
    const turn=p.base==='bagel'||p.base==='cookie'||p.base==='muffin'||p.base==='tart'||p.base==='bun'
    angle+=turn ? seed%6.28 : .19*Math.sin(seed)
    const bread=p.base==='bread'
    const size=scale*(bread?1.01:p.base==='bagel'?1.054:p.base==='croissant'?1.1:1.24)*(.991+.039*Math.cos(seed*1.66))
    const yScale=(.62+.38*rise)*size*(1+.061*Math.sin(seed*3.7))
    const caramel=rise*(.5+.5*Math.cos(seed*6.1))
    // Dough rises and caramelizes. Finishing ingredients go on the rack,
    // outside the hot chamber.
    matrix.makeRotationY(angle).scale(vector.set(size,yScale,size*(1+.055*Math.sin(seed*1.1)))).setPosition(x,y,z)
    color.setRGB(1.29-rise*.29,2.63-rise*1.63,4.29-rise*3.29)
    color.multiplyScalar(.99-.18*caramel)
    color.g*=1-.18*caramel
    color.b*=1-.28*caramel
    add(item.base,color,item.transform)
    if(item.topping)add(item.topping,white)
    if(cool){
      matrix.makeRotationY(seed).scale(vector.set(size,1,size)).setPosition(x,y,z)
      add(flakes,color.setHex(p.base==='brownie'?0x683421:0xffffff))
    }
    matrix.makeRotationY(angle).scale(vector.set((bread?.183:p.base==='croissant'?.201:.147)*size,1,.125*size)).setPosition(x,y+.0006,z)
    add(shadow,color)
  }
  function update(draw:()=>void){
    redraw=draw
    for(const mesh of bins)mesh.count=0
    draw()
    for(const [key,batch] of recipes){
      if(batch.keep || batch.base.count)continue
      remove(batch.base)
      if(batch.topping)remove(batch.topping)
      recipes.delete(key)
    }
    for(const mesh of bins){
      mesh.visible=!!mesh.count
      if(!mesh.count)continue
      mesh.instanceMatrix.needsUpdate=true
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
      mesh.computeBoundingSphere()
      mesh.computeBoundingBox()
    }
  }
  return {update,place,paper}
}
