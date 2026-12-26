import * as T from 'three'
import type {Brand} from '../sim'
import type {InteriorDesign} from '../sim/design'
import {batch,box,cyl,group,lit,rod,shade} from './build'
import {shelfGoods,type Goods} from './shelfGoods'
import type {Palette} from './interior'
import {lampColor} from './finishes'
import {canopy,cupRail} from './shelfCanopy'
import {applyAO} from './backAO'

type Row=[Goods,Goods,Goods]
type Case=[Goods,Goods,Goods,Goods]
type Wares={rear:[Row,Row,Row,Row,Row,Row];wall:[Case,Case,Case,Case]}

// A counter has a clean return end, a pour-over end and an upper display.
// Keep everyday tools at arm height and low-turnover goods above the reach zone.
const sets:Record<InteriorDesign['shelving'],Wares>={
  coffee:{
    rear:[['mugs','plates','pitchers'],['tea','espresso','filter'],['books','pots','parcels'],
      ['pitchers','mugs','tea'],['filter','espresso','espresso'],['pots','empty','books']],
    wall:[['trays','paper','paper','trays'],['espresso','filter','filter','espresso'],
      ['parcels','books','bottles','tea'],['pots','empty','paper','pots']],
  },
  bakery:{
    rear:[['plates','mugs','pitchers'],['trays','sacks','tea'],['pots','willow','books'],
      ['mugs','trays','plates'],['filter','espresso','sleeves'],['willow','country','sacks']],
    wall:[['paper','paper','trays','parcels'],['sleeves','willow','country','bread'],
      ['filter','espresso','tea','bottles'],['books','sacks','bread','pots']],
  },
  bagels:{
    rear:[['pitchers','plates','mugs'],['tea','bottles','books'],['books','pots','pots'],
      ['mugs','trays','plates'],['espresso','bagels','books'],['books','sacks','paper']],
    wall:[['trays','paper','parcels','paper'],['bagels','sleeves','bagels','books'],
      ['books','filter','tea','bottles'],['bottles','pots','books','books']],
  },
  library:{
    rear:[['pitchers','plates','mugs'],['bottles','bottles','books'],['books','empty','pots'],
      ['mugs','tea','pitchers'],['espresso','filter','books'],['books','pots','books']],
    wall:[['trays','paper','parcels','paper'],['books','parcels','pots','books'],
      ['books','books','books','bottles'],['bottles','pots','books','books']],
  },
  pottery:{
    rear:[['mugs','plates','mugs'],['pitchers','pitchers','pots'],['pots','empty','pots'],
      ['plates','pitchers','plates'],['tea','mugs','tea'],['books','pots','pots']],
    wall:[['paper','trays','trays','paper'],['tea','espresso','filter','tea'],
      ['pitchers','plates','mugs','pots'],['pots','books','empty','pitchers']],
  },
  minimal:{
    rear:[['plates','empty','mugs'],['pitchers','empty','tea'],['pots','tea','empty'],
      ['mugs','empty','pitchers'],['empty','espresso','filter'],['empty','empty','pots']],
    wall:[['trays','paper','empty','paper'],['empty','tea','filter','empty'],
      ['pots','empty','empty','books'],['empty','pitchers','pots','empty']],
  },
}

// Shallow picture lights over the menu. Narrow returns keep the tube
// hidden from customers while the opening faces the board below.
function menuLights(parent:T.Group,m:Palette,led:T.Material){
  const lamps=group(parent,0,3.104,4.298)
  lamps.name='Menu lights'
  for(const x of [-.634,.634]){
    for(const sign of [-1,1]){
      const end=x+sign*.421
      cyl(lamps,m.brass,end,0,-.306,.032,.022,.032,12).rotation.z=Math.PI/2
      const arm=x+sign*.251
      cyl(lamps,m.brass,arm,0,-.004,.048,.014,.048,12).rotation.x=Math.PI/2
      rod(lamps,m.brass,[arm,0,-.011],[arm,0,-.296],.009,.009,7)
    }
    const hood=group(lamps,x,0,-.306)
    hood.rotation.x=-.44
    cyl(hood,m.brass,0,.003,0,.029,.84,.029,12).rotation.z=Math.PI/2
    box(hood,led,0,-.022,0,.799,.012,.034)
  }
  batch(lamps)
  lamps.traverse(o=>{
    o.userData.noBake=true
    if(o instanceof T.Mesh&&o.material===led)o.castShadow=false
  })
}

export function larder(m:Palette,brand:Brand){
  const g=new T.Group()
  const d=m.design
  const plan=sets[d.shelving]
  const placeTray=shelfGoods(m,brand)
  const led=lit(lampColor(d.bulb),d.taskLight*.021)
  led.color.multiplyScalar(.38)
  const back=group(g,0,0,4.32,Math.PI)
  for(const [bay,x] of [-2.94,2.94].entries()){
    if(d.shelving==='minimal')cupRail(back,m,x)
    for(let j=0;j<3;j++){
      const h=1.577+j*.49
      box(back,m.wood,x,h,.216,2.31,.046,.363,.006)
      box(back,m.brass,x,h-.007,.397,2.302,.009,.008)
      box(back,led,x,h-.024,.344,2.22,.007,.019)
      for(const side of [-1,1]){
        const a=x+side*1.054
        box(back,m.iron,a,h-.138,.054,.024,.224,.018)
        box(back,m.iron,a,h-.033,.177,.024,.019,.25)
        rod(back,m.iron,[a,h-.223,.06],[a,h-.039,.279],.008,.008,8)
      }
      for(const [k,id] of plan.rear[bay*3+j].entries())
        placeTray(back,id,x+(k-1)*.741,h+.023,.214,31+bay*9+j*3+k)
    }
  }

  if(d.shelving==='minimal')canopy(back,m)

  // Left wall. Adjustable shelves sit above a pair of inset cupboards.
  const side=group(g,-4.775,0,.19,Math.PI/2)
  box(side,m.panels,0,1.635,-.19,3.39,3.27,.07)
  for(const x of [-1.64,0,1.64])box(side,m.trim,x,1.95,.044,.044,2.57,.416)
  box(side,m.trim,0,.358,.027,3.41,.693,.48)
  for(const k of [-1,1])for(const j of [-1,1]){
    const x=k*.82+j*.387
    box(side,m.wood,x,.367,.267,.765,.574,.038,.007)
    box(side,m.panels,x,.367,.286,.684,.48,.012)
    box(side,m.brass,k*.82+j*.081,.54,.309,.019,.073,.032)
  }
  for(let j=0;j<5;j++){
    const y=.736+j*.536
    box(side,m.wood,0,y,.053,3.424,.048,.436,.008)
    box(side,m.brass,0,y-.003,.273,3.41,.01,.009)
    if(j>0)box(side,led,0,y-.024,.229,3.22,.006,.023)
    if(j===4)continue
    for(const [k,id] of plan.wall[j].entries())placeTray(side,id,(k-1.5)*.79,y+.024,.055,101+j*4+k)
  }
  if(d.shelving==='bakery'||d.shelving==='bagels'){
    // Last 1.35 m of the serving bar, facing customers. The employee
    // still has the back half of the worktop for filling and wrapping.
    const corner=group(g,-3.747,1.036,-.186,Math.PI)
    if(d.shelving==='bagels'){
      placeTray(corner,'tier',-.366,0,0,80)
      placeTray(corner,'tier',.366,0,0,82)
    }else{
      placeTray(corner,'willow',-.366,0,0,113)
      placeTray(corner,'country',.366,0,0,142)
    }
    placeTray.tasting(corner)
    for(const x of [-.366,.366])shade(corner,x,0,0,.794,.368,.86,.632)
    shade(corner,0,0,.208,.343,.106,.61,.625)
  }
  // A shallow cornice caps the display and supports the plant on top.
  box(side,m.trim,0,2.93,.049,3.445,.092,.46,.011)
  batch(g)
  menuLights(g,m,led)
  g.name='Service shelving'
  return g
}

export function dressedShelves(m:Palette,brand:Brand){
  const g=larder(m,brand)
  void applyAO(g,'mat/shelves-'+m.design.shelving+'.ao').then(ok=>{
    if(!ok)return
    // Modulate the local bounce around each strip. These meshes are rebuilt
    // on lamp changes and independent of the baked walls and seat modules.
    const strength=m.design.taskLight*.01-.5
    const tint=lampColor(m.design.bulb)
    const point=new T.Vector3()
    g.updateWorldMatrix(true,true)
    g.traverse(o=>{
      if(!(o instanceof T.Mesh))return
      const {position,color}=o.geometry.attributes
      if(!color)return
      for(let i=0;i<position.count;i++){
        point.fromBufferAttribute(position,i).applyMatrix4(o.matrixWorld)
        const side=point.x< -4.3
        const h=side?1.248:1.553
        const step=side?.536:.49
        const level=T.MathUtils.clamp(Math.ceil((point.y-h)/step),0,side?3:2)
        const dy=h+step*level-point.y
        if(dy<0||dy>.5)continue
        const weight=Math.max(0,1-dy*1.59)*strength
        color.setXYZ(i,color.getX(i)*(1+weight*tint.r),color.getY(i)*(1+weight*tint.g),color.getZ(i)*(1+weight*tint.b))
      }
      color.needsUpdate=true
    })
  }).catch(()=>false)
  return g
}
