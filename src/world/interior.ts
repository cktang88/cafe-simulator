import {floorGlaze} from './floorGlaze'
import {aisle} from './aisle'
import {windowDressing} from './windowDressing'
import {serviceDoor} from './serviceDoor'
import {pendants} from './pendantPlan'
import {luminaire} from './lamps'
import type {Brand} from '../sim'
import {outlets} from '../sim/tables'
import {sconces} from './sconces'
import {wallArt} from './wallArt'
import {latch,paneGlass,windows} from './windowGlass'
import {dressSills} from './windowSills'
import * as T from 'three'
import {batch,box,cyl,glass,group,line,mat,pbr,place,plane,rod,shape,type Point} from './build'
import {resolveDesign, type InteriorDesign} from '../sim/design'

import {flooring,plaster,furnitureMaterials,overhead} from './finishes'

export const ceiling=3.92
export function surfaces(theme:string, custom?:InteriorDesign){
 const d=resolveDesign(theme,custom)
 return {...furnitureMaterials(d),
   plaster:plaster(d),floor:floorGlaze(flooring(d),d),silver:mat(0xbab3a6,.2,.89),
   stone:pbr('marble',d.ceramic,2,1,.13,.5),black:mat(0x170f0b),white:mat(d.paper,.46),leaf:mat(0x48602a,.56),glass:glass(.065),cord:mat(0x1b1915),
 }
}
export type Palette=ReturnType<typeof surfaces>
export function grid(g:T.Object3D,m:T.Material,x:number,y:number,z:number,w:number,h:number,rx=0,ry=0,step=.085){
 const o=shape(g,new T.PlaneGeometry(w,h,Math.ceil(w/step),Math.ceil(h/step)),m,x,y,z)
 o.rotation.set(rx,ry,0)
 return o
}

export function globe(g:T.Group,m:Palette,x:number,y:number,z:number,size:number){
 const h=y+(1080-m.design.drop)*.001
 const r=size*m.design.diameter/310
 cyl(g,m.cord,x,(ceiling+h)/2,z,.006,ceiling-h,.006,8)
 cyl(g,m.brass,x,ceiling-.038,z,.083,.076,.098)
 luminaire(g,m,x,h,z,r)
}

// Duplex outlets on the raised trim. With two open slots on each wall
// plate, the outlet count on the seating plan matches what guests can use.
function wallPower(details:T.Group,m:Palette){
 for(const {x,z} of outlets){
   const p=group(details,x,.363,z,x>0?-Math.PI/2:Math.PI/2)
   box(p,m.brass,0,0,.002,.077,.122,.005,.002)
   box(p,m.white,0,0,.0055,.073,.118,.007,.003)
   for(const y of [-.019,.019]){
     box(p,m.trim,0,y,.009,.036,.031,.002)
     box(p,m.white,0,y,.010,.034,.029,.002)
     for(const sign of [1,-1])box(p,m.black,.00635*sign,y+.002,.0112,.0024,sign>0?.0064:.008,.0008)
     cyl(p,m.black,0,y-.008,.0114,.0026,.0009,.0026,8).rotation.x=Math.PI/2
   }
   cyl(p,m.brass,0,0,.010,.0027,.002,.0027,8).rotation.x=Math.PI/2
 }
}

function arch(g:T.Group,detail:T.Group,m:Palette,x:number,z:number,w:number,door=false,guestSide=true){
 const a=group(g,x,0,z)
 const r=w/2-.04,sill=door?.015:.71
 const rise=(door?.734:r)*Math.max(.06,m.design.windowArc/100)
 const top=door?2.892:3.64-rise
 const sash=m.iron
 const curve=(k:number)=>Array.from({length:33},(_,i)=>{
  const angle=i/32*Math.PI
  return [Math.cos(angle)*(r+k),top+Math.sin(angle)*(rise+k),.022] as Point
 })
 const cut=new T.Shape()
 cut.moveTo(-w/2,top);cut.lineTo(-w/2,ceiling);cut.lineTo(w/2,ceiling);cut.lineTo(w/2,top)
 curve(0).forEach(([x,y])=>cut.lineTo(x,y))
 cut.closePath()
 place(a,new T.Mesh(new T.ExtrudeGeometry(cut,{depth:.24,bevelEnabled:false}),m.plaster),0,0,-.25).castShadow=true
 line(a,m.trim,curve(.042),.068,8,44)
 line(a,sash,curve(-.033),.026,8,44)
 for(const s of [-1,1]){
   box(a,m.trim,s*r,(sill+top)/2,0,.115,top-sill,.175)
   box(a,sash,s*(r-.065),(sill+top)/2,.018,.045,top-sill,.068)
 }
 box(a,sash,0,top,0,w,.078,.092)
 box(a,m.trim,0,top-.062,.038,w,.062,.145)
 const bars=door?4:m.design.mullions==='single'?2:m.design.mullions==='grid'?7:5
 const pane=group(detail,x,0,z)
 for(let j=1;j<bars;j++){
   const u=2*j/bars-1,xx=u*r,head=top+rise*Math.sqrt(1-u*u)
   box(pane,sash,xx,(head+top)/2,0,.027,head-top,.055)
   if(!door)box(pane,sash,xx,(top+sill)/2,0,.035,top-sill,.066)
 }
 if(!door){
   for(const f of m.design.mullions==='single'?[]:m.design.mullions==='grid'?[.25,.5,.75]:[.4,.765])box(pane,sash,0,sill+(top-sill)*f,0,w,.036,.055)
   // Run the panel below the flooring. When the sun is near grazing,
   // filtered back-face shadow samples can see under a flush wall.
   box(a,m.panels,0,(sill-.09)/2,-.075,w,sill+.09,.24)
   box(a,m.trim,0,sill,.012,w+.16,.098,.38,.012)
   box(a,m.wood,0,sill+.059,.021,w+.2,.032,.415,.008)
   for(let j=0;j<3;j++)box(a,m.trim,(j-1)*r*.6,.35,.064,r*.55,.51,.034)
   latch(pane,m,bars,r,sill,top,guestSide)
 }else{
   box(a,m.stone,0,.012,0,w,.025,.33)
 }
}

// Keep the arched frame in the building, with each glazed leaf attached to
// its own hinge. The glass, stile, mullions and both handles move together.
export function doorway(m:Palette){
 const entrance=new T.Group()
 entrance.name='entrance'
 entrance.position.z=-8
 const width=.906,low=.035,high=2.798
 const clear=paneGlass(true,m.design)
 for(const side of [-1,1]){
   const hinge=group(entrance,side*.914,0,0)
   hinge.name=side<0?'arrivals':'departures'
   const d=group(hinge,-side*width*.5,0,0)
   for(const s of [-1,1])box(d,m.trim,s*(width/2-.054),(low+high)/2,0,.108,high-low,.103,.006)
   for(const y of [low+.129,high-.129])box(d,m.trim,0,y,0,width-.207,.258,.111,.004)
   box(d,m.brass,0,.13,.059,width-.188,.142,.012)
   for(const y of [.321,high-.282,1.87])box(d,m.trim,0,y,.002,width-.21,.046,.092)
   const hx=-side*(width/2-.061)
   for(const face of [-1,1]){
     for(const y of [.93,1.32])rod(d,m.brass,[hx,y,.048*face],[hx,y,.133*face],.014)
     cyl(d,m.brass,hx,1.125,.133*face,.017,.432,.017,16)
   }
   const pane=plane(d,clear,0,(low+high)/2,0,width-.199,high-low-.49)
   pane.castShadow=false
   batch(hinge)
 }
 entrance.traverse(o=>{o.userData.noBake=true})
 return entrance
}

export function architecture(m:Palette,dynamic?:T.Group,brand?:Brand){
 const g=new T.Group()
 // Thick masonry occludes from its outside face as well as the room
 // side. Shadow filtering at a return must not sample sun through a
 // solid wall onto the top edge of the skirting or sill.
 m.plaster.shadowSide=T.DoubleSide
 m.panels.shadowSide=T.DoubleSide
 grid(g,m.floor,0,0,-1.85,10,12.3,-Math.PI/2)
 const ceilingMat=overhead(m.design)
 // Keep separate, identically batched beam profiles across every collection.
 const timber=m.design.overhead==='timber'
 const beam=timber?m.trim.clone():mat(m.design.ceiling,.87)
 const soffit=timber?m.wood.clone():mat(m.design.ceiling,.73)
 if(!timber)beam.color.lerp(new T.Color(m.design.wall),.22)
 grid(g,ceilingMat,0,ceiling,-1.85,10,12.3,Math.PI/2)
 for(let j=0;j<8;j++){
  const z=-7.94+j*1.72
  box(g,beam,0,ceiling-.08,z,10,.18,.138)
  box(g,soffit,0,ceiling-.18,z,10,.032,.162)
 }
 for(const sign of [-1,1]){
  box(g,beam,sign*2.66,ceiling-.193,-1.85,.196,.25,12.3)
  for(let i=0;i<16;i++)box(g,m.brass,sign*2.66,ceiling-.321,-7.6+i*.736,.126,.015,.068)
 }
 const details=new T.Group()
 const front=group(g,0,0,-8),transoms=group(details,0,0,-8)
 arch(front,transoms,m,0,0,2.1,true)
 for(const side of [-1,1]){
  arch(front,transoms,m,side*2.9,0,2.4)
  for(const [x,w] of [[1.38,.68],[4.55,.94]]){
    box(front,m.plaster,side*x,(ceiling-.09)/2,-.12,w,ceiling+.09,.24)
    box(front,m.trim,side*x,.096,.015,w+.04,.248,.094)
    box(front,m.trim,side*x,3.64,.015,w+.04,.16,.094)
  }
 }
 const win=group(g,5,0,-8,-Math.PI/2),lights=group(details,5,0,-8,-Math.PI/2)
 for(let i=0;i<4;i++){
  const x=i*3.08+1.51
  arch(win,lights,m,x,0,2.54,false,i<2)
  box(win,m.plaster,x-1.52,(ceiling-.09)/2,-.1,.53,ceiling+.09,.21)
  box(win,m.trim,x-1.51,.376,.04,.53,.808,.1)
 }
 box(win,m.plaster,12.22,(ceiling-.09)/2,-.09,.38,ceiling+.09,.22)
 grid(g,m.plaster,-5,ceiling/2,-1.85,12.3,ceiling,0,Math.PI/2)
 grid(g,m.plaster,0,ceiling/2,4.3,10,ceiling,0,Math.PI)
 box(g,m.panels,-4.94,.52,-1.85,.12,1.04,12.3)
 for(const y of [.07,.16,.97,1.044])box(g,m.trim,-4.87,y,-1.85,.058,.06,12.3)
 for(let j=0;j<19;j++)box(g,m.trim,-4.87,.56,-8+.672*j,.032,.72,.042)
 windows(details,m)
 wallPower(details,m)
 serviceDoor(details,m)
 dressSills(details,m,brand)
 wallArt(details,m,brand)
 sconces(details,m)
 for(const [x,y,z,r] of pendants)globe(details,m,x,y,z,r)
 box(g,m.trim,0,.098,4.235,10,.196,.12)
 box(g,m.trim,0,3.73,4.24,10,.198,.122)
 batch(g)
 batch(details)
 details.traverse(o=>{
   o.userData.noBake=true
   if(o instanceof T.Mesh&&o.material===m.lamp){
     o.userData.noBake=true
     o.castShadow=false
   }
 })
 g.add(details,windowDressing(m,brand),aisle(m.design))
 const doors=dynamic??g
 doors.add(doorway(m))
 return g
}

export {pendants}
export {street} from './street'
