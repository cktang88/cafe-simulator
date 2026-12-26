import * as T from 'three'
import {ball,batch,box,cyl,glass,group,lathe,line,mat,model,pbr,place,plane,random,rod,shade,shape,vec,canvasTex,type Point} from './build'
import {grid,type Palette} from './interior'
import type {Game} from '../sim'
export type Seat={x:number,z:number,yaw:number}

export function smallVase(parent:T.Group,m:Palette,x:number,y:number,z:number,seed:number){
 const vase=group(parent,x,y,z),r=random(seed)
 const glaze=mat([0x966345,0x7f8d67,0xa48555,0xf1e6d0][seed%4],.28)
 lathe(vase,glaze,[[0,0],[.031,0],[.038,.006],[.044,.06],[.043,.081],[.031,.099],[.022,.106],[.021,.13],[.023,.132],[.017,.133],[.016,.11]],18)
 const petals=mat(seed%3?0xf4bc54:0xfff3d1,.83)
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
   cyl(f,m.brass,l[0],.022,l[2],.018,.037,.018,10)
   shade(f,l[0],0,l[2],.116,.11,.72)
 }
 const hoop=shape(f,new T.TorusGeometry(.208,.011,7,32),stool?m.brass:timber,0,.192,0)
 hoop.rotation.x=Math.PI/2
 cyl(f,timber,0,height-.013,0,r,.045,r+.006,32)
 const cushion=group(f,0,height,0)
 lathe(cushion,m.seat,[[0,0],[r*.91,0],[r,.01],[r,.03],[r-.017,.04],[r-.045,.042],[0,.045]],32)
 if(!stool){
   line(f,timber,[[-.13,.33,-.13],[-.189,.58,-.14],[-.181,.826,-.153],[-.129,.876,-.212],[0,.88,-.24],[.129,.876,-.212],[.181,.826,-.153],[.189,.58,-.14],[.13,.33,-.13]],.022,10,32)
   line(f,timber,[[-.182,.66,-.141],[-.128,.771,-.186],[0,.806,-.203],[.128,.771,-.186],[.182,.66,-.141]],.015,8,18)
   for(const j of [-1,0,1])rod(f,timber,[j*.071,.398,-.163],[j*.079,.79,-.198],.009)
 }
 shade(f,0,.0002,0,.86,.82,.34)
}
function table(g:T.Group,m:Palette,size:number,shared:boolean,i:number){
 const top=group(g,0,.72,0)
 if(shared){
  box(top,m.wood,0,.007,0,1.42,.048,.72,.018)
  for(const s of [-1,1])for(const t of [-1,1])box(g,m.trim,s*.6,.359,t*.28,.066,.71,.066,.009)
 }else{
  const disk=group(top)
  lathe(disk,m.wood,[[0,-.019],[size-.012,-.019],[size,-.011],[size,.022],[size-.007,.03],[0,.03]],44)
  cyl(top,m.brass,0,-.02,0,size-.003,.009,size-.003,44)
  cyl(top,m.wood,0,.031,0,size-.007,.003,size-.007,44)
  lathe(g,m.iron,[[0,.002],[.232,.002],[.24,.017],[.227,.033],[.136,.046],[.077,.063],[.045,.143],[.042,.615],[.063,.65],[.166,.692],[.166,.709]],24)
  for(const y of [.105,.636])cyl(g,m.brass,0,y,0,.064,.028)
  shade(g,0,0,0,.73,.73,.74)
 }
 shade(g,0,0,0,1.33,1.33,.21)
 smallVase(g,m,.018,.754,.03,i+1)
 if(i%2===0){
  const menu=group(g,-.11,.753,-.078,.45)
  box(menu,m.trim,0,.02,0,.089,.039,.043,.006)
  box(menu,m.white,0,.08,0,.079,.11,.004)
  for(let j=0;j<6;j++)box(menu,m.trim,0,.119-.011*j,.0024,.057,.002,.001)
 }
}
function couch(g:T.Group,m:Palette,bench:boolean){
 const w=bench?1.57:1.42,leather=m.seat
 box(g,m.trim,0,.182,0,w,.28,.6,.03)
 box(g,leather,0,.58,-.272,w,.655,.175,.082).rotation.x=-.096
 box(g,leather,0,.387,.018,w,.158,.542,.06)
 for(let j=-6;j<=6;j++){
   box(g,leather,j*w/13,.674,-.17,w/13-.002,.438,.123,.048).rotation.x=-.096
   ball(g,m.brass,j*w/13,.78,-.123,.009,8)
 }
 for(const s of [-1,1]){
   if(!bench){
     box(g,leather,s*(w*.5-.036),.422,0,.145,.396,.664,.064)
     const pillow=box(g,s===1?m.wood:m.white,s*.433,.599,-.052,.354,.347,.186,.091)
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
export async function furnish(layout:Game['decor']['layout'],m:Palette){
 const root=new T.Group()
 const seats:Seat[]=[],boxes:T.Box3[]=[]
 const foliage=layout.includes('plant')?await model('potted_plant_04'):null
 const shared=new T.Group()
 root.add(shared)
 for(const [i,item] of layout.entries()){
   if(!item)continue
   const x=[-3.63,-1.537,1.537,3.63][i%4],z=[-6.63,-4.486,-2.32][Math.floor(i/4)]
   const f=group(shared,x,0,z)
   const face=i%4===3?-Math.PI*.5:i%4===0?Math.PI*.5:0
   function seat(dx:number,dz:number,yaw:number){
     const p=vec(dx,0,dz).applyAxisAngle(vec(0,1,0),f.rotation.y)
     seats.push({x:x+p.x,z:z+p.z,yaw:f.rotation.y+yaw})
   }
   if(item==='bistro'||item==='communal'){
     const big=item==='communal'
     table(f,m,.369,big,i)
     f.rotation.y=i%2?.18:-.24
     for(const side of [-1,1])for(const k of big?[-.355,.355]:[0]){
       const d=side*.603,yaw=side===1?Math.PI:0
       chairs(f,m,k,d,yaw)
       seat(k,d,yaw)
     }
   }else if(item==='plant'&&foliage){
     const plant=place(root,foliage.clone(),x,.004,z,i)
     plant.scale.setScalar(2.33)
     shade(f,0,.002,0,.88,.88,.6)
   }else if(item==='lamp'){
     lathe(f,m.iron,[[0,0],[.227,0],[.207,.032],[.043,.055],[.024,.1],[.022,1.5],[0,1.52]],30)
     cyl(f,m.brass,0,1.477,0,.07,.17)
     ball(f,m.lamp,0,1.667,0,.228)
     cyl(f,m.brass,0,1.784,0,.279,.19,.119)
     shade(f,0,0,0,.68,.68)
   }else if(item==='shelf'){
     f.rotation.y=face
     bookshelf(f,m)
   }else if(item==='stool'){
     f.rotation.y=-Math.PI/2
     chairs(f,m,0,-.335,0,true)
     box(f,m.wood,0,.974,.062,1.2,.052,.44,.018)
     for(const sign of [-1,1])box(f,m.iron,sign*.5,.47,.064,.076,.94,.22)
     smallVase(f,m,.388,1,.068,i)
   }else if(item==='sofa'||item==='bench'){
     f.rotation.y=face
     couch(group(f,0,0,-.396),m,item==='bench')
     const pos=group(f,0,0,.328)
     table(pos,m,.322,false,i)
     for(const dx of item==='bench'?[-.5,0,.5]:[-.34,.34])seat(dx,-.37,0)
   }
   const half=item==='lamp'||item==='plant'?.319:.823
   boxes.push(new T.Box3(vec(x-half,0,z-half),vec(x+half,1.2,z+half)))
 }
 batch(shared)
 return {root,seats,boxes}
}
