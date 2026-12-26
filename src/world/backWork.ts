import {canPaint} from '../paint'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Brand, Game, Product } from '../sim/types'
import type { Shop } from './backKit'
import { benchRecipe } from './backBench'
import { dispose, texture } from './build'
import { liner } from './pastryLiners'
import { Dough, pastryMaterial, smooth } from './pastryKit'
import { finish } from './pastryFinish'
import { benchContact } from './backPaper'
import { lamination } from './backLamination'
import { portion, cutRound } from './backPortion'
import { rawBagel, rawCookie, rawLoaf } from './backRaw'
import { cutTime, shapingTool, wedge } from './backTools'
import { dispenser, fillAmount } from './backDispenser'

type Pose=(index:number,progress:number)=>T.Matrix4

/** Six pieces use one copy of the dough, one of the mould and at most
 * one of the toppings. Positions are measured in mm above the bench. */
export function workSheet(recipe:Product,brand:Brand){
  const group=new T.Group()
  group.name='Prep bench · '+recipe.id
  group.position.set(-.04,1.006,.67)
  group.scale.setScalar(.001)
  const paper=new T.Mesh(liner().scale(589,1000,431),pastryMaterial('paper',false))
  const contact=benchContact()
  paper.material.map=contact.map
  paper.material.side=T.DoubleSide
  paper.name='Bench parchment'
  paper.userData.noBake=true
  paper.receiveShadow=true
  group.add(paper)

  const updates:((fraction:number)=>void)[]=[]
  const {base}=recipe
  const spiral=base==='bun', rolled=spiral||base==='croissant'
  const scone=base==='scone', bread=base==='bread', bagel=base==='bagel', cookie=base==='cookie'
  const filled=!rolled&&!scone&&!bread&&!bagel&&!cookie
  const round=bagel||cookie||base==='tart'||base==='muffin'||base==='cake'
  const k=new Dough(recipe,false,false,brand)
  const mould=new Dough(recipe,false,true)
  const extras=new Dough(recipe,false,true)
  const fill=filled?portion(mould,k):undefined
  const curl=rolled?lamination(k,spiral):undefined
  if(bread)rawLoaf(k)
  else if(bagel)rawBagel(k)
  else if(cookie)rawCookie(k)
  else if(scone)cutRound(k)
  // Chips, nuts and fruit land on the finished roll before it is baked.
  // Cold garnishes still wait until the tray reaches the cooling rack.
  if(!rolled || recipe.flavor==='berry'||['chips','nuts','sesame'].includes(recipe.topping)){
    curl?.roll(1)
    finish(extras,k.survey(),true)
    curl?.roll(0)
  }

  function layer(source:Dough,label:string,pose:Pose,material:T.MeshStandardMaterial){
    const pieces=source.piecesForTray()
    if(!pieces.length)return
    const geo=mergeGeometries(pieces)
    material.side=T.DoubleSide
    const draw=new T.InstancedMesh(geo,material,6)
    draw.name=label
    draw.userData.noBake=true
    draw.castShadow=draw.receiveShadow=true
    draw.instanceMatrix.setUsage(T.DynamicDrawUsage)
    group.add(draw)
    updates.push(progress=>{
      for(let i=0;i<6;i++)draw.setMatrixAt(i,pose(i,progress))
      draw.instanceMatrix.needsUpdate=true
      draw.computeBoundingSphere()
    })
    return draw
  }

  const scale=new T.Vector3()
  const matrix=new T.Matrix4()
  const pose=(i:number,progress:number,shell=false)=>{
    const row=Number(i>=3),col=i%3
    let x=(col-1)*183+4*Math.sin(i*2.3),z=(row-.5)*191+4*Math.sin(i)
    let y=1
    let theta=round?i*2.39996:(rolled?.049:.135)*Math.sin(5*i+2)
    if(spiral)theta+=smooth(progress,.9,1)*1.22*Math.cos(i*5)
    let sx=1,sy=1,sz=1
    if(scone){
      theta=(i-.5)*Math.PI/3
      const gap=wedge(theta,progress)
      x=gap.x
      z=gap.z
    }else if(cookie) {
      sx=sz=.683+.317*progress
      sy=1/(sx*sx)
    }else if(fill&&!shell){
      const amount=fillAmount(progress,col)
      y+=fill.bottom
      sy=.012+amount*.988
      sz=sx=.032+.968*smooth(amount,0,.44)
    }
    return matrix.makeRotationY(theta).scale(scale.set(sx,sy,sz)).setPosition(x,y,z)
  }
  const cups=filled?layer(mould,'Moulds',(i,t)=>pose(i,t,true),pastryMaterial(
    base==='tart'?'crust':base==='muffin'?'paper':'skin',false
  )):undefined
  const flour=pastryMaterial(filled?'cream':'skin',false)
  if(!filled)flour.roughness=.76
  const dough=layer(k,'Dough',pose,flour)!
  const chips=extras.piecesForTray().length?layer(extras,'Inclusions',pose,pastryMaterial('chocolate',false)):undefined

  if(curl){
    updates.unshift(progress=>{
      curl.roll(progress)
      if(chips)chips.visible=progress===1
      const geometry=dough.geometry
      let offset=0
      for(const {geometry:g} of curl.tracks){
        for(const key of ['position','normal']){
          const target=geometry.attributes[key] as T.BufferAttribute
          target.array.set(g.attributes[key].array,offset)
          target.needsUpdate=true
        }
        offset+=g.attributes.position.count*3
      }
      geometry.computeBoundingSphere()
      dough.computeBoundingSphere()
    })
  }

  if(bagel||bread)for(const mesh of [dough,chips]) {
    if(!mesh)continue
    const {geometry}=mesh
    const p=geometry.attributes.position
    const initial=Float32Array.from(p.array)
    const color=geometry.attributes.color
    const flour=bread&&mesh===dough?Float32Array.from(color.array):undefined
    updates.unshift(progress=>{
      for(let i=0;i<p.count;i++){
        const x=initial[i*3],y=initial[i*3+1],z=initial[i*3+2]
        if(bagel){
          const r=Math.hypot(x,z)
          const shift=(1-progress)*(13.5-6*smooth(r,14,57))
          const stretch=Math.max(.083,1-shift/Math.max(1,r))
          p.setXYZ(i,x*stretch,y*(1.24-.24*progress),z*stretch)
        }else{
          const slit=Math.abs(x+.21*z)-28-z*z*.012
          // The leading edge of the blade moves across each loaf. As it
          // reaches a cut, reveal the interior below the flour and raised lip.
          const cutAt=cutTime(x,z)
          const score=smooth(progress,cutAt-.033,cutAt+.035)
          const crust=smooth(y,30,52)*(1-smooth(Math.abs(z),17,36))
          const lip=1-smooth(Math.abs(slit+4.9),.61,4.72)
          const cut=1-smooth(Math.abs(slit),1.72,5.31)
          p.setY(i,y+crust*((1-score)*(4.71*cut-2.92*lip)-score*1.58*cut))
          if(flour){
            const groove=score*crust*cut
            color.setXYZ(i,flour[3*i]*(1-.57*groove),flour[3*i+1]*(1-.77*groove),flour[3*i+2]*(1-.83*groove))
          }
        }
      }
      p.needsUpdate=true
      if(flour)color.needsUpdate=true
      geometry.computeVertexNormals()
      geometry.computeBoundingSphere()
    })
  }
  const tool=shapingTool(group,dough,k)
  if(tool)updates.push(tool)
  if(fill&&cups)updates.push(dispenser(group,cups,k,fill))
  if(!cups)updates.push(()=>contact.shade(dough))
  function shape(fraction:number) {
    const progress=Math.max(0,Math.min(1,fraction))
    for(const update of updates)update(progress)
  }
  function clear(){
    for(const mesh of group.children)if(mesh instanceof T.InstancedMesh)mesh.dispose()
    dispose(group)
  }
  shape(0)
  if(cups)contact.shade(cups)
  return {group,shape,clear}
}

// No additional geometry is built on an ordinary visit to the kitchen.
// Loading ingredients is a preview until the shared oven transaction runs.
export function shapeBatch(b:Shop,g:Game,now=()=>performance.now()) {
  // Ask for the small shared walnut scan alongside the room. Waiting until
  // the stroke starts can show an untextured handle for the first frame.
  if(canPaint())texture('walnut-d')
  let current:ReturnType<typeof workSheet>|undefined
  let drawn=0,start:number|undefined,from=0
  const target=()=>b.focus?.bay==='bench'?(b.focus.shaped?1:b.focus.drag??0):0
  // A tap, keyboard shortcut or fast swipe also demonstrates the technique.
  // Finish only the missing part of an actual stroke. The player can switch
  // recipes or carry the dough to the oven immediately during the motion.
  function progress(){
    const t=target()
    if(!current||!b.focus?.shaped||!b.root.userData.animateBack||drawn===1){
      start=undefined
      return t
    }
    const ms=now()
    if(start===undefined){start=ms;from=drawn}
    return Math.min(1,from+Math.floor(24*(ms-start)/790)/24)
  }
  b.watch(()=>b.focus?.bay==='bench'?benchRecipe(g.products,b.focus.item).recipe:undefined,recipe=>{
    current?.clear()
    current=recipe?workSheet(recipe,g.brand):undefined
    start=undefined
    drawn=target()
    if(current){
      b.root.add(current.group)
      if(drawn)current.shape(drawn)
    }
  })
  b.watch(progress,fraction=>{
    if(fraction!==drawn)current?.shape(fraction)
    drawn=fraction
  })
}
