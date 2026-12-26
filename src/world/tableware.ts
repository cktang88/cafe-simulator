import {canPaint} from '../paint'
import * as T from 'three'
import type {Activity,Game,Product} from '../sim'
import {designForPiece,resolveDesign} from '../sim/design'
import {batch,box,cyl,glass,group,lathe,line,mat,shade} from './build'
import {drinkBlend,hex} from './drinkLiquid'
import {surfaceMap} from './drinkFoam'
import {local,type Seat} from './seating'

export function tablePlace(item:string,seat:Seat,activity?:Activity) {
  const member=Number(seat.id.split('-')[1])
  let side=.048, reach=.418
  if(item==='stool')reach=.38
  // Keep the saucer outside the laptop lid and the page-turning hand.
  if(activity==='laptop'||activity==='read'){
    side=.226
    reach=item==='stool'?.395:.432
  }
  if(item==='bench'||item==='sofa') {
    const middle=item==='bench'&&member===1
    const sign=member===0?-1:1
    side=middle?0:sign*(.172-(item==='bench'?.51:.307))
    reach=middle?.46:.734
  }
  return {...local(seat,side,reach),y:item==='stool'?1:.753}
}

// The counter gets the full animated drink. Across the room, a single
// ceramic batch or an iced tumbler preserves the recipe colors and glaze.
export function tableDrink(decor:Game['decor'],seat:Seat,product:Product,activity?:Activity,modifier='') {
  const root=new T.Group()
  const {x,y,z}=tablePlace(decor.layout[seat.slot]!,seat,activity)
  root.position.set(x,y,z)
  root.rotation.y=seat.yaw+.26
  root.name='table-'+product.id
  const cup=new T.Group()
  cup.name='vessel'
  cup.userData.iced=product.temp==='iced'
  root.add(cup)
  const blend=drinkBlend(product,false,modifier)
  const liquid=mat(hex(blend.top),.29)
  if(product.temp==='iced'){
    const wall=glass(.26)
    lathe(cup,wall,[[0,0],[.031,0],[.034,.006],[.042,.149],[.039,.149],[.03,.01],[0,.01]],19)
    cyl(cup,mat(hex(blend.middle),.36),0,.068,0,.03,.118,.038,19).name='cold-fill'
    const surface=group(cup,0,.129,0)
    surface.name='drink-surface'
    cyl(surface,liquid,0,0,0,.038,.006,.038,19)
    if(blend.ice){
      const frost=mat(0xdad6bf,.18)
      for(const i of modifier==='Light ice'?[0]:[-1,0,1])box(surface,frost,i*.019,.001,i?.009:-.015,.018,.016,.018).rotation.set(i*.33,.6*i,.24)
      batch(surface)
    }
  }else{
    const style=designForPiece(resolveDesign(decor.theme,decor.design),decor.pieces?.[seat.slot])
    const porcelain=mat(style.ceramic,.21)
    lathe(root,porcelain,[[0,0],[.038,0],[.077,.013],[.075,.016],[.038,.006],[0,.006]],21)
    // Give the glazed bowl a recessed floor and an inner wall that is
    // still visible when the foam recedes below the original drink line.
    lathe(cup,porcelain,[[0,.005],[.025,.005],[.03,.009],[.039,.017],[.045,.04],[.047,.075],
      [.046,.076],[.044,.076],[.043,.075],[.042,.044],[.035,.022],[.028,.016],[0,.016]],22)
    line(cup,porcelain,[[-.045,.063,0],[-.064,.066,0],[-.072,.047,0],[-.062,.032,0],[-.04,.031,0]],.005,6,9)
    batch(cup)
    const pool=cyl(cup,liquid,0,.063,0,.042,.005,.043,22)
    pool.name='drink-surface'
    if(blend.milk){
      // Keep the same pour as the counter. Cap UVs in CylinderGeometry
      // rotate the image a quarter turn, so face the guest explicitly.
      liquid.roughness=.54
      liquid.map=surfaceMap(product,blend,false,true)
      if(liquid.map)liquid.color.setHex(0xffffff)
      pool.rotation.y=-Math.PI/2
    }
    if(product.base==='espresso')root.scale.setScalar(.73)
  }
  if(canPaint())shade(root,0,.0003,0,.19,.185,.68).name='glass-shadow'
  contents.set(root,{
    surface:cup.getObjectByName('drink-surface')!,
    body:cup.getObjectByName('cold-fill'),
    remaining:1,
  })
  return root
}

type Liquid={surface:T.Object3D;body?:T.Object3D;remaining:number}
const contents=new WeakMap<T.Group,Liquid>()

// The coffee surface follows the inside profile of the bowl. The glass
// keeps its heavy foot, and the ice floats with the meniscus at the top.
// Just adjust the existing object matrices, including on the walk worker.
export function contentsLeft(dish:T.Group,portion:number){
  const fill=contents.get(dish)
  if(!fill)return false
  const amount=T.MathUtils.clamp(portion,0,1)
  if(Math.abs(amount-fill.remaining)<.002)return false
  const {body,surface}=fill
  fill.remaining=amount
  if(body){
    const height=.013+.105*amount
    body.position.y=.009+height*.5
    body.scale.set(1-.14*(1-amount),height/.118,1-.14*(1-amount))
    surface.position.y=.011+height
    const r=.819+.181*amount
    surface.scale.set(r,1,r)
  }else{
    // Depth falls faster near the end of the tapered bowl.
    const depth=.0185+.0445*amount**.81
    const top=depth+.0025
    const radius=top<.022?.028+.007*(top-.016)/.006:
      top<.044?.035+.007*(top-.022)/.022:.042+.001*(top-.044)/.031
    surface.position.y=depth
    surface.scale.setScalar((radius+.00031)/.043)
    surface.scale.y=1
  }
  return true
}

export function amountLeft(dish:T.Group){
  return contents.get(dish)?.remaining??1
}

// Discrete visit milestones apply when the guest is outside the animation
// budget. Never refill a drink if a table limit changes partway through.
export function finishDrink(dish:T.Group,progress:number){
  const left=contents.get(dish)
  if(!left)return false
  const phase=Math.min(1,Math.floor(progress*6.4+.23)/6)
  return contentsLeft(dish,Math.min(left.remaining,1-.98*phase))
}
