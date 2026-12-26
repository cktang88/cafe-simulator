import * as T from 'three'
import type {Activity,Game,Product} from '../sim'
import {designForPiece,resolveDesign} from '../sim/design'
import {batch,box,cyl,glass,lathe,line,mat,shade} from './build'
import {drinkBlend,hex} from './drinkLiquid'
import {surfaceMap} from './drinkFoam'
import {local,type Seat} from './seating'

export function tablePlace(item:string,seat:Seat,activity?:Activity) {
  const member=Number(seat.id.split('-')[1])
  let side=.048, reach=.418
  if(item==='stool')reach=.38
  // Keep the saucer outside the laptop lid and the page-turning hand.
  if(activity==='laptop'||activity==='read'){
    side=.23
    reach=item==='stool'?.45:.493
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
export function tableDrink(decor:Game['decor'],seat:Seat,product:Product,activity?:Activity) {
  const root=new T.Group()
  const {x,y,z}=tablePlace(decor.layout[seat.slot]!,seat,activity)
  root.position.set(x,y,z)
  root.rotation.y=seat.yaw+.26
  root.name='table-'+product.id
  const cup=new T.Group()
  cup.name='vessel'
  cup.userData.iced=product.temp==='iced'
  root.add(cup)
  const blend=drinkBlend(product)
  const liquid=mat(hex(blend.top),.29)
  if(product.temp==='iced'){
    const wall=glass(.26)
    lathe(cup,wall,[[0,0],[.031,0],[.034,.006],[.042,.149],[.039,.149],[.03,.01],[0,.01]],19)
    cyl(cup,mat(hex(blend.middle),.36),0,.067,0,.031,.12,.038,19)
    cyl(cup,liquid,0,.129,0,.038,.006,.038,19)
    if(blend.ice){
      const frost=mat(0xdad6bf,.18)
      for(const i of [-1,0,1])box(cup,frost,i*.019,.13,i?.009:-.015,.018,.016,.018).rotation.set(i*.33,.6*i,.24)
    }
  }else{
    const style=designForPiece(resolveDesign(decor.theme,decor.design),decor.pieces?.[seat.slot])
    const porcelain=mat(style.ceramic,.21)
    lathe(root,porcelain,[[0,0],[.038,0],[.077,.013],[.075,.016],[.038,.006],[0,.006]],21)
    lathe(cup,porcelain,[[.025,.005],[.03,.009],[.039,.017],[.045,.04],[.047,.075],[.043,.075],[.042,.056]],22)
    line(cup,porcelain,[[-.045,.063,0],[-.064,.066,0],[-.072,.047,0],[-.062,.032,0],[-.04,.031,0]],.005,6,9)
    const pool=cyl(cup,liquid,0,.063,0,.042,.005,.043,22)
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
  if(typeof document!=='undefined')shade(root,0,.0003,0,.19,.185,.68).name='glass-shadow'
  batch(cup)
  return root
}
