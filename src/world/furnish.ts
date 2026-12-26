import {chairBack,frame,tabletop} from './joinery'
import {designForPiece} from '../sim/design'
import {furnitureMaterials} from './finishes'
import {luminaire} from './lamps'
import * as T from 'three'
import {ball,batch,box,cyl,glass,group,lathe,line,mat,model,pbr,place,plane,random,rod,shade,shape,vec,canvasTex,type Point} from './build'
import {grid,type Palette} from './interior'
import type {Game} from '../sim'
import {seating,type Seat} from './seating'
export type {Seat} from './seating'

export function smallVase(parent:T.Group,m:Palette,x:number,y:number,z:number,seed:number){
 const vase=group(parent,x,y,z),r=random(seed)
 const glaze=mat(seed%2?m.design.ceramic:m.design.accent,.28)
 lathe(vase,glaze,[[0,0],[.031,0],[.038,.006],[.044,.06],[.043,.081],[.031,.099],[.022,.106],[.021,.13],[.023,.132],[.017,.133],[.016,.11]],18)
 const petals=mat(seed%3?m.design.accent:m.design.paper,.83)
 for(let j=0;j<9;j++){
   const dx=.18*(r()-.5),dz=.15*(r()-.5),y=.19+.115*r()
   rod(vase,m.leaf,[0,.09,0],[dx,y,dz],.0017,.0012,5)
   ball(vase,petals,dx,y,dz,.009+r()*.009,6)
   ball(vase,m.leaf,dx*.6,y*.78,dz*.6,.012,6).scale.set(.42,2.6,1)
 }
 shade(parent,x,y,z,.15,.15,.62)
}
export function chairs(g:T.Group,m:Palette,x:number,z:number,yaw:number,stool=false){
 const f=group(g,x,0,z,yaw)
 const timber=m.trim
 const height=stool?.695:.435
 const r=.199
 for(const i of [-1,1])for(const j of [-1,1]){
   const l:Point=[i*.178,.012,j*.165],top:Point=[i*.122,height,j*.129]
   rod(f,timber,l,top,.017,.024,10)
   cyl(f,m.brass,l[0],.019,l[2],.018,.038,.018,10)
   shade(f,l[0],0,l[2],.086,.086,.69,.28)
 }
 const hoop=shape(f,new T.TorusGeometry(.208,.011,7,32),stool?m.brass:timber,0,.192,0)
 hoop.rotation.x=Math.PI/2
 cyl(f,timber,0,height-.013,0,r,.045,r+.006,32)
 const cushion=group(f,0,height,0)
 lathe(cushion,m.seat,[[0,0],[r*.91,0],[r,.01],[r,.03],[r-.017,.04],[r-.045,.042],[0,.045]],32)
 if(!stool)chairBack(f,m)
 shade(f,0,.0002,0,1.06,.93,.32)
}
function setting(g:T.Group,m:Palette,x:number,y:number,z:number,i:number){
 const kind=m.design.arrangement
 if(kind==='bare')return
 if(kind==='flowers')smallVase(g,m,x,y,z,i+1)
 if(kind==='candle'){
   const jar=group(g,x,y,z)
   lathe(jar,m.ceramic,[[0,0],[.044,0],[.049,.004],[.046,.072],[.044,.076],[.042,.076],[.04,.054],[0,.054]],26)
   cyl(jar,m.white,0,.056,0,.04,.009)
   cyl(jar,m.black,0,.065,0,.0015,.016)
   ball(jar,m.lamp,0,.084,0,.007,11).scale.y=2.38
   shade(jar,0,0,0,.18,.18,.62)
 }
 if(kind==='card'){
  const menu=group(g,x,y,z,.45)
  box(menu,m.trim,0,.02,0,.089,.039,.043,.006)
  box(menu,m.white,0,.08,0,.079,.11,.004)
  for(const face of [-1,1]){
    for(let j=0;j<5;j++)box(menu,m.trim,0,.099-.011*j,face*.0024,.057,.002,.001)
    box(menu,m.accent,0,.119,face*.0024,.045,.009,.001)
  }
 }
}
function table(g:T.Group,m:Palette,size:number,shared:boolean,i:number){
 const w=shared?1.42:size*2,depth=shared?.72:size*2
 const h=tabletop(g,m,.753,w,depth,shared)
 frame(g,m,w,depth,h,shared)
 shade(g,0,0,0,w*2.1,depth*2.3,.26)
 setting(g,m,.018,.754,.03,i)
}
function couch(g:T.Group,m:Palette,bench:boolean){
 const w=bench?1.57:1.42,leather=m.seat
 box(g,m.trim,0,.182,0,w,.28,.6,.03)
 box(g,leather,0,.58,-.272,w,.655,.175,.082).rotation.x=-.096
 box(g,leather,0,.387,.018,w,.158,.542,.06)
 if(m.design.quilting==='buttons'){
   for(let i=0;i<3;i++)for(let j=0;j<(i===1?8:7);j++){
     const x=(j-(i===1?3.5:3))*w/8
     ball(g,m.brass,x,.54+.13*i,-.181-.012*(i-1),.013,9).scale.z=.67
   }
 }else if(m.design.quilting==='channel')for(let j=-6;j<=6;j++){
   box(g,leather,j*w/13,.674,-.17,w/13-.002,.438,.123,.048).rotation.x=-.096
   ball(g,m.brass,j*w/13,.78,-.123,.009,8)
 }
 for(const s of [-1,1]){
   if(!bench){
     box(g,leather,s*(w*.5-.036),.422,0,.145,.396,.664,.064)
     const pillow=box(g,s===1?m.accent:m.white,s*.433,.599,-.052,.354,.347,.186,.091)
     pillow.rotation.set(-.33,.08,s*.22)
   }
   for(const t of [-1,1])cyl(g,m.brass,s*w*.41,.043,.214*t,.029,.086)
 }
 shade(g,0,0,0,w*1.6,1.2,.67)
}
const swatches=[0x943f23,0x263930,0x957044,0x633026,0xb5a275,0xae6234,0x243231,0x684634].map(n=>mat(n))
export function bookshelf(g:T.Group,m:Palette){
 const r=random(832)
 box(g,m.trim,0,.982,-.12,1.18,1.92,.085)
 for(const s of [-1,1])box(g,m.trim,.578*s,.986,0,.052,1.943,.33)
 for(let j=0;j<=5;j++){
   box(g,m.wood,0,.11+j*.36,0,1.13,.034,.35)
   if(j===5)break
   for(let x=-.539;x<.45;){
     const h=.185+r()*.116,w=.031+r()*.046
     box(g,swatches[Math.floor(r()*8)],x+w*.5,.127+j*.36+h/2,0,w-.003,h,.235)
     box(g,m.brass,x+w*.5,.17+j*.36,.12,w-.008,.007,.006)
     x+=w
   }
 }
}
export async function furnish(layout:Game['decor']['layout'],house:Palette,pieces?:Game['decor']['pieces'],separate=false){
 const root=new T.Group()
 const seats:Seat[]=[],boxes:T.Box3[]=[]
 const foliage=layout.includes('plant')?await model('potted_plant_04'):null
 const shared=new T.Group()
 root.add(shared)
 for(const {slot:i,item,x,z,yaw:face,seats:spots} of seating(layout,pieces)){
   const custom=pieces?.[i]
   const m=custom&&Object.keys(custom).length>1?
     {...house,...furnitureMaterials(designForPiece(house.design,custom))}:house
   const f=group(shared,x,0,z,face)
   f.name='slot-'+i
   f.userData.slot=i
   seats.push(...spots)
   if(item==='bistro'||item==='communal'){
     const big=item==='communal'
     table(f,m,.369,big,i)
     for(const side of [-1,1])for(const k of big?[-.355,.355]:[0]){
       const d=side*.603,yaw=side===1?Math.PI:0
       chairs(f,m,k,d,yaw)
     }
   }else if(item==='plant'&&foliage){
     const plant=place(f,foliage.clone(),0,.004,0,i)
     const flowerPot=group(f)
     lathe(flowerPot,m.ceramic,[[0,.001],[.133,.001],[.156,.024],[.177,.217],[.177,.236],[.166,.239],[.159,.227],[.156,.154]],28)
     cyl(flowerPot,m.brass,0,.203,0,.177,.009)
     plant.scale.setScalar(2.33)
     shade(f,0,.002,0,.88,.88,.6)
   }else if(item==='lamp'){
     lathe(f,m.iron,[[0,0],[.227,0],[.207,.032],[.043,.055],[.024,.1],[.022,1.5],[0,1.52]],30)
     cyl(f,m.brass,0,1.477,0,.07,.17)
     const head=group(f,0,1.667,0)
     head.rotation.z=Math.PI
     luminaire(head,m,0,0,0,m.design.diameter*.00067)
     shade(f,0,0,0,.68,.68)
   }else if(item==='shelf'){
     bookshelf(f,m)
   }else if(item==='stool'){
     chairs(f,m,0,-.335,0,true)
     tabletop(group(f,0,0,.062),m,1,1.2,.44,true)
     for(const sign of [-1,1])box(f,m.iron,sign*.5,.47,.064,.076,.94,.22)
     setting(f,m,.388,1,.068,i)
   }else if(item==='sofa'||item==='bench'){
     couch(group(f,0,0,-.396),m,item==='bench')
     const pos=group(f,0,0,.328)
     table(pos,m,.322,false,i)
   }
   if(separate)batch(f)
   const half=item==='lamp'||item==='plant'?.319:.823
   boxes.push(new T.Box3(vec(x-half,0,z-half),vec(x+half,1.2,z+half)))
 }
 if(!separate)batch(shared)
 return {root,seats,boxes}
}
