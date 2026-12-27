import * as T from 'three'
import type {Brand, Product} from '../sim'
import {canvasTex, dispose, group, vec, type Point} from './build'
import {makeMerch} from './merch'
import {makePastry} from './pastry'
import type {Facing} from './retailPlan'

type Pose = {
  at:Point
  yaw:number
  scale:number
  footprint:[number,number]
  hanging?:boolean
}

function signature(p:Product,b:Brand) {
  return JSON.stringify([p.id,p.base,p.flavor,p.topping,p.color,p.edition,p.category==='merch'?p.printed??b:p.base==='bread'&&b])
}

// Each product is authored at real size. Retain its material layers (including
// screen prints and chocolate) and instance those layers across the display.
async function productInstances(product:Product,brand:Brand) {
  const source=product.category==='merch'
    ? await makeMerch(product,brand,false)
    : await makePastry(product,false,brand)
  const root=new T.Group()
  root.name='retail-item:'+product.id
  source.updateMatrixWorld()
  const edible=product.category==='bakery'
  const batches: {draw:T.InstancedMesh; transform:T.Matrix4}[]=[]
  source.traverse(o=>{
    if(!(o instanceof T.Mesh))return
    const draw=new T.InstancedMesh(o.geometry,o.material,edible?24:5)
    draw.castShadow=draw.receiveShadow=true
    draw.name=o.name
    if(edible && ['skin','crust','sponge','croissant','kettle'].includes(o.name))
      draw.setColorAt(0,new T.Color(0xffffff))
    if(o.userData.shared)draw.userData.shared=true
    draw.count=0
    root.add(draw)
    batches.push({draw, transform:o.matrixWorld.clone()})
  })
  function show(poses:Pose[]){
    root.visible=!!poses.length
    const matrix=new T.Matrix4(),combined=new T.Matrix4(),tint=new T.Color()
    const round=['cookie','muffin','bun','tart','bagel'].includes(product.base)
    for(const {draw,transform} of batches){
      draw.count=poses.length
      if(!draw.count)continue
      poses.forEach(({at,yaw,scale},i)=>{
        const seed=2.44*i+product.id.length
        const height=edible?1+.067*Math.cos(seed):1
        const depth=edible?1+.048*Math.sin(seed*3.3):1
        matrix.makeRotationY(round?yaw+seed:yaw).scale(vec(scale,scale*height,scale*depth)).setPosition(...at)
        // Rotate shell, chips, scalloped papers and sauce together. Only
        // the exposed dough gets a deeper toast on a darker piece.
        if(draw.instanceColor){
          const baked=.5+.5*Math.sin(seed*1.91)
          draw.setColorAt(i,tint.setRGB(1.015-.19*baked,1.04-.29*baked,1.05-.36*baked))
        }
        draw.setMatrixAt(i,combined.multiplyMatrices(matrix,transform))
      })
      draw.instanceMatrix.needsUpdate=true
      if(draw.instanceColor)draw.instanceColor.needsUpdate=true
      draw.computeBoundingSphere()
      draw.computeBoundingBox()
    }
  }
  function retire(){
    for(const {draw} of batches)draw.dispose()
    dispose(root)
  }
  return {product,root,show,retire}
}

function contactShadows(root:T.Group) {
  const map=canvasTex(128,128,c=>{
    const radial=c.createRadialGradient(64,64,0,64,64,64)
    radial.addColorStop(0,'#fff')
    radial.addColorStop(.31,'#ffffffe1')
    radial.addColorStop(.54,'#ffffff77')
    radial.addColorStop(.79,'#ffffff14')
    radial.addColorStop(1,'#ffffff00')
    c.fillStyle=radial
    c.fillRect(0,0,128,128)
  })
  const material=new T.MeshBasicMaterial({map,transparent:true,opacity:.79,depthWrite:false,color:0x1d0c04})
  const draw=new T.InstancedMesh(new T.PlaneGeometry(),material,56)
  draw.name='retail-contact'
  root.add(draw)
  return (poses:Pose[])=>{
    const matrix=new T.Matrix4()
    draw.count=poses.length
    poses.forEach(({at:[x,y,z],yaw,footprint:[width,depth],hanging},i)=>{
      matrix.makeRotationY(yaw)
      if(hanging)matrix.setPosition(x,y+depth*.27,z-.109)
      else matrix.multiply(new T.Matrix4().makeRotationX(-Math.PI/2)).setPosition(x,y+.00033,z)
      matrix.scale(vec(width,depth,1))
      draw.setMatrixAt(i,matrix)
    })
    draw.instanceMatrix.needsUpdate=true
    draw.computeBoundingSphere()
  }
}

type Pool=Awaited<ReturnType<typeof productInstances>>
type Line={product:Product; poses:Pose[]}
export function goods(parent:T.Group,brand:Brand) {
  const root=group(parent)
  const shadows=contactShadows(root)
  const models=new Map<string,Pool>()
  const pending=new Map<string,Promise<void>>()
  const lines=new Map<string,Line>()
  let changed=false
  function clear() { lines.clear() }
  function put({product}:Facing,pose:Pose){
    const key=signature(product,brand)
    let line=lines.get(key)
    if(!line)lines.set(key,line={product,poses:[]})
    line.poses.push(pose)
  }
  function draw(products:Product[]){
    for(const [key,model] of models){
      const current=lines.get(key)
      // Keep a sold-out sample warm. Retire superseded prints, maps and
      // instance buffers, including edits made while a design was hidden.
      if(!current&&(!products.includes(model.product)||signature(model.product,brand)!==key)){
        models.delete(key)
        model.retire()
      }else model.show(current?.poses??[])
    }
    for(const [key,line] of lines){
      if(models.has(key)||pending.has(key))continue
      pending.set(key,productInstances(line.product,brand).then(model=>{
        pending.delete(key)
        const latest=lines.get(key)
        if(!latest){model.retire();return}
        models.set(key,model)
        model.show(latest.poses)
        root.add(model.root)
        changed=true
      }))
    }
    shadows([...lines.values()].flatMap(line=>line.poses))
  }
  function loaded() {
    const result=changed
    changed=false
    return result
  }
  return {put,clear,draw,loaded,ready:()=>Promise.all(pending.values())}
}

export type Goods=ReturnType<typeof goods>
