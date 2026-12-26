import {chairBank,seatShading} from './seatShade'
import {floorGlaze} from './floorGlaze'
import {dressTable,tableCards} from './tableSetting'
import {banquette,sofa} from './banquette'
import {palm} from './palm'
import {chairBack,frame,tabletop,turnedLeg} from './joinery'
import {designForPiece,hasFinish} from '../sim/design'
import {furnitureMaterials,topMaterial} from './finishes'
import {luminaire} from './lamps'
import * as T from 'three'
import {batch,batchContacts,box,cyl,group,lathe,mat,random,shade,shape,vec} from './build'
import type {Palette} from './interior'
import type {Brand,Game} from '../sim'
import {benchSpan,local,seating,type Seat} from './seating'
export type {Seat} from './seating'

export function chairs(g:T.Group,m:Palette,x:number,z:number,yaw:number,stool=false){
 const f=group(g,x,0,z,yaw)
 const timber=m.trim
 const height=stool?.695:.435
 const r=.199
 for(const i of [-1,1])for(const j of [-1,1]){
   turnedLeg(f,m,[i*.178,j*.165],[i*.122,height,j*.129],.017,.024,.038)
 }
 const hoop=shape(f,new T.TorusGeometry(.208,.011,7,32),stool?m.brass:timber,0,.192,0)
 hoop.rotation.x=Math.PI/2
 const seat=group(f,0,height,0)
 lathe(seat,timber,[[0,-.038],[r-.005,-.038],[r+.002,-.034],[r+.005,-.003],
   [r+.003,.006],[r,.009],[r-.017,.009],[0,.009]],32)
 const pad=lathe(seat,m.seat,[[0,.006],[r-.013,.006],[r-.005,.01],[r-.003,.019],
   [r-.004,.025],[r-.008,.032],[r-.018,.038],[r-.047,.043],[r-.092,.045],[0,.045]],32)
 pad.name='Round seat'
 // Leather grain crosses a single cut of the cover. Polar UVs would pull
 // the hide to a point at its centre and stretch it into a ring at the edge.
 const {position,uv}=pad.geometry.attributes
 for(let i=0;i<uv.count;i++)uv.setXY(i,.5+position.getX(i)*1.21,.5-position.getZ(i)*1.21)
 const welt=shape(seat,new T.TorusGeometry(r-.003,.0028,6,32),m.seat,0,.0185,0)
 welt.rotation.x=Math.PI/2
 if(!stool)chairBack(f,m)
 shade(f,0,.0002,0,1.06,.93,.32)
 return f
}
function table(g:T.Group,m:Palette,finish:T.Material,size:number,shared:boolean,i:number,print?:ReturnType<typeof tableCards>){
 const w=shared?1.42:size*2,depth=shared?.72:size*2
 const h=tabletop(g,m,.753,w,depth,shared,finish,i)
 frame(g,m,w,depth,h,shared)
 shade(g,0,0,0,w*2.1,depth*2.3,.26)
 dressTable(g,m,.018,.7531,.03,i,print)
}
const swatches=[0x943f23,0x263930,0x957044,0x633026,0xb5a275,0xae6234,0x243231,0x684634].map(n=>mat(n))
export function bookshelf(g:T.Group,m:Palette){
 const r=random(832)
 box(g,m.trim,0,.982,-.12,1.18,1.92,.085)
 for(const s of [-1,1])box(g,m.trim,.578*s,.979,0,.052,1.958,.33)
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
export async function furnish(layout:Game['decor']['layout'],house:Palette,pieces?:Game['decor']['pieces'],separate=false,brand?:Brand){
 const root=new T.Group()
 root.name='furnishings'
 const seats:Seat[]=[],boxes:T.Box3[]=[]
 const shared=new T.Group()
 let print:ReturnType<typeof tableCards>|undefined
 root.add(shared)
 const fixtures=seating(layout,pieces)
 const lightSeat=seatShading(await chairBank())
 // Finishes that repeat through a room should batch like the house finish.
 // Scope this to one room so the renderer can release everything on exit.
 const palettes=new Map<string,Palette>()
 // The ceiling lights belong to the whole room. An individual table's
 // lamp temperature and diameter apply only to its own reading light.
 const tops=new Map<Palette,T.Material>()
 function wax(m:Palette){
   const top=tops.get(m)
   if(top)return top
   const finish=floorGlaze(topMaterial(m.design,m.wood),house.design,m.design)
   tops.set(m,finish)
   return finish
 }
 function palette(i:number){
   const custom=pieces?.[i]
   if(!hasFinish(custom))return house
   const d=designForPiece(house.design,custom)
   const key=JSON.stringify(d)
   const cached=palettes.get(key)
   if(cached)return cached
   const next={...house,...furnitureMaterials(d)}
   palettes.set(key,next)
   return next
 }
 for(const fixture of fixtures){
   const {slot:i,item,x,z,yaw:face,seats:spots}=fixture
   const m=palette(i)
   if(m.design.arrangement==='card')print??=tableCards(house,brand)
   const f=group(shared,x,0,z,face)
   f.name='slot-'+i
   f.userData.slot=i
   seats.push(...spots)
   if(item==='bistro'||item==='communal'){
     const big=item==='communal'
     table(f,m,wax(m),.369,big,i,print)
     for(const side of [-1,1])for(const k of big?[-.355,.355]:[0]){
       const d=side*.603,yaw=side===1?Math.PI:0
       lightSeat(chairs(f,m,k,d,yaw),m.design)
     }
   }else if(item==='plant'){
     palm(f,m,i)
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
     lightSeat(chairs(f,m,0,-.335,0,true),m.design,true)
     const underside=tabletop(group(f,0,0,.062),m,1,1.2,.44,true,wax(m),i)
     for(const sign of [-1,1]){
       box(f,m.iron,sign*.5,underside*.5,.064,.076,underside,.22)
       shade(f,sign*.5,0,.064,.174,.327,.51)
     }
     dressTable(f,m,.388,1.0001,.068,i,print)
   }else if(item==='sofa'||item==='bench'){
     const couch=group(f,0,0,-.396)
     if(item==='sofa')sofa(couch,m)
     else{
       const span=benchSpan(fixture,fixtures)
       banquette(couch,m,span)
       // Fill just the rear of the gap in a linked run. The space between
       // adjacent café tables stays accessible to the player.
       if(span.right>.785){
         const a=local(fixture,.785,-.815),b=local(fixture,2*span.right-.785,-.107)
         boxes.push(new T.Box3().setFromPoints([vec(a.x,0,a.z),vec(b.x,.93,b.z)]))
       }
     }
     const pos=group(f,0,0,.328)
     table(pos,m,wax(m),.322,false,i,print)
   }
   if(separate)batchContacts(batch(f,true))
   const half=item==='lamp'||item==='plant'?.319:.823
   boxes.push(new T.Box3(vec(x-half,0,z-half),vec(x+half,1.2,z+half)))
 }
 if(!separate)batchContacts(batch(shared,true))
 return {root,seats,boxes}
}
