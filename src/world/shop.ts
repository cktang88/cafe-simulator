import {fernBed,fernStand} from './ferns'
import {cornerTree} from './cornerTree'
import {planters} from './planting'
import type {OnPrint} from './liveSigns'
import {register} from './register'
import {counterKit} from './counterKit'
import {registerPosition} from './places'
import {barY} from './servicePoints'
import {washup} from './washup'
import {casework,menuTexture} from './casework'
import {unwrapWorktop,worktop} from './worktop'
import * as T from 'three'
import {ball,batch,batchContacts,box,cyl,glass,group,lathe,line,mat,model,pbr,place,plane,random,shade,shape,vec,type Point} from './build'
import {grid,type Palette} from './interior'
import {bookshelf} from './furnish'
import {smallVase} from './posy'
import {type Game} from '../sim'

const tau=2*Math.PI
export {barX,barY,teaX,teaY,teaZ} from './servicePoints'
function bell(parent:T.Group,m:Palette,x:number,z:number){
 const g=group(parent,x,barY,z)
 lathe(g,m.black,[[0,0],[.055,0],[.057,.006],[.056,.012],[.051,.017],[.049,.02],[0,.02]],44)
 lathe(g,m.brass,[[.048,.017],[.048,.022],[.047,.024],[.045,.025],[.043,.038],[.039,.045],[.03,.052],[.02,.056],[.01,.058],[0,.058]],48)
 cyl(g,m.brass,0,.064,0,.004,.017)
 ball(g,m.brass,0,.074,0,.011).scale.y=.53
 shade(g,0,.0001,0,.19,.19,.8)
}
export function saucer(parent:T.Group,m:T.Material,x:number,y:number,z:number,scale=1){
 const t=group(parent,x,y,z);t.scale.setScalar(scale)
 lathe(t,m,[[0,.003],[.037,0],[.041,0],[.046,.004],[.059,.006],[.081,.016],[.084,.019],[.084,.022],[.081,.023],[.059,.015],[.041,.012],[0,.012]],40)
}
export function mug(parent:T.Group,m:T.Material,x:number,y:number,z:number,angle=0){
 const t=group(parent,x,y,z,angle)
 lathe(t,m,[[0,.002],[.027,.002],[.03,0],[.032,.001],[.035,.005],[.04,.013],[.044,.034],[.045,.073],[.044,.074],[.041,.074],[.04,.072],[.039,.03],[.036,.018],[.03,.011],[0,.009]],28)
 line(t,m,[[.043,.06,0],[.061,.062,0],[.071,.051,0],[.067,.034,0],[.042,.02,0]],.005,7,11)
 return t
}
// Each foot seats on the 12 mm high flat well below it. Keep the
// cup's contact on the top plate and both bottom shadows on the counter.
export function barCupSet(g:T.Group,ceramic:T.Material){
 const count=6,well=.012
 for(let i=0;i<count;i++)saucer(g,ceramic,-.407,barY+well*i,.194)
 mug(g,ceramic,-.406,barY+count*well,.197,.53)
 mug(g,ceramic,-.509,barY,.067,-1.5)
 const contacts=group(g,0,barY,0)
 shade(contacts,-.407,0,.194,.18,.18,.91,.55)
 shade(contacts,-.509,0,.067,.128,.128,.91,.55)
 shade(contacts,-.406,well*count,.197,.103,.103,.91,.55)
 batchContacts(contacts)
}
function brassCase(g:T.Group,m:Palette){
 const frame=group(g,1.755,barY,-.022)
 box(frame,m.trim,0,.042,0,1.15,.084,.648,.014)
 for(const s of [-1,1]){
   for(const k of [-1,1])box(frame,m.brass,.55*s,.338,.29*k,.016,.556,.016)
   box(frame,m.glass,.552*s,.336,0,.01,.556,.582)
 }
 box(frame,m.glass,0,.319,-.288,1.088,.558,.006)
 for(let tier=0;tier<3;tier++){
   const y=tier*.241+.137
   box(frame,m.glass,0,y,0,1.108,.014,.586)
   for(const k of [-1,1])box(frame,m.brass,0,y+.002,.29*k,1.136,.015,.018)
   if(tier===2)continue
   for(let j=-1;j<=1;j++){
    box(frame,m.stone,.35*j,y+.022,0,.33,.022,.46,.008)
    box(frame,m.brass,.35*j,y+.029,-.228,.105,.042,.01)
   }
 }
}

function rearCounter(g:T.Group,m:Palette,state:Game,watch?:OnPrint){
 const rear=group(g,0,0,4.32,Math.PI)
 box(rear,m.panels,0,.364,.388,9.88,.728,.788)
 washup(rear,m)
 for(let j=0;j<15;j++){
  const x=(j-7)*.65
  box(rear,m.trim,x,.451,.79,.636,.82,.035,.009)
  box(rear,m.wood,x,.451,.81,.569,.723,.021,.009)
  box(rear,m.brass,x,.763,.838,.22,.017,.036,.006)
 }
 const board=menuTexture(m,state,watch)
 box(rear,m.trim,0,2.22,.096,2.65,1.53,.116)
 plane(rear,new T.MeshStandardMaterial({map:board}),0,2.22,.16,2.55,1.428)
}

export function fixtures(m:Palette,state:Game,watch?:OnPrint,live?:T.Group,selected?:()=>string|undefined){
 const g=new T.Group()
 rearCounter(g,m,state,watch)
 // Service well. Cabinet face is recessed behind the bullnose.
 box(g,m.panels,-1.26,.475,0,7.2,.95,.809)
 for(let j=0;j<10;j++){
   const x=-4.46+j*.709
   box(g,m.trim,x,.495,.418,.69,.857,.045)
   box(g,m.wood,x,.495,.445,.623,.783,.02)
   box(g,m.brass,x,.841,.48,.266,.014,.041)
 }
 const counter=worktop(m.design)
 const slab=box(g,counter,-1.26,.99,0,7.33,.089,.96,m.design.edge*.001)
 const span=2*m.design.edge*.001+.006
 unwrapWorktop(slab.geometry,7.33-span,.96-span)
 const surface=grid(g,counter,-1.26,barY,0,7.295,.925,-Math.PI/2,0,.036)
 surface.scale.set((7.33-span)/7.295,(.96-span)/.925,1)
 box(g,m.brass,-1.26,.957,.484,7.285,.012,.012)
 brassCase(g,m)
 bell(g,m,.942,.203)
 barCupSet(g,m.ceramic)
 const pos=group(g,...registerPosition,-.42)
 box(pos,m.iron,0,.016,0,.156,.028,.139,.008)
 box(pos,m.iron,0,.093,-.015,.06,.156,.038)
 box(pos,m.black,0,.207,0,.296,.195,.02,.009).rotation.x=-.32
 register(pos,state,m.design,live,selected)
 batch(g)
 g.add(casework(m,state),counterKit(m,state.brand))
 if(m.design.foliage!=='none'){
   const flowers=smallVase(g,m,1.044,barY,-.137,1,true)
   flowers.traverse(o=>{o.userData.noBake=true})
 }
 return g
}
export async function props(m:Palette){
 const g=new T.Group()
 if(m.design.foliage==='none')return g
 const [plant,fern]=await Promise.all([model('potted_plant_04'),m.design.foliage==='garden'?model('fern_02'):undefined])
 const soil=mat(0x302218,.94)
 for(const {x,z,scale:s,yaw,index:i} of planters(m.design.foliage)){
  const pot=group(g,x,0,z,yaw)
  pot.scale.setScalar(s)
  const base=i===2?.165:i===3?.263:0
  if(base)fernStand(pot,m,base)
  const p=group(pot,0,base,0)
  const glaze=i===1?m.accent:i===2?m.trim:m.ceramic
  const narrow=i%2===1
  lathe(p,glaze,narrow?[[0,.001],[.142,.001],[.164,.027],[.195,.26],[.22,.326],[.226,.376],
    [.216,.401],[.19,.403],[.184,.354]]:[[0,.001],[.177,.001],[.253,.411],[.242,.432],[.214,.427],[.2,.352]],32)
  const y=narrow?.368:.385
  cyl(p,soil,0,y,0,narrow?.187:.216,.018)
  if(!narrow)cyl(p,m.brass,0,.354,0,.245,.012,.242,32)
  if(i<2)cornerTree(p,i,y)
  else if(fern)fernBed(p,fern,y,i)
  shade(g,x,.001,z,.88*s,.96*s,.68)
 }
 // Keep the tallest table accessories behind the working area. A small
 // bronze cachepot echoes the window catches and espresso machine trim.
 for(const [i,[x,y,z,s]] of [[4.825,.792,-.407,1.26],[2.2,.94,3.846,1.51],[-2.28,.94,3.933,1.12]].entries()){
  if(m.design.foliage==='spare'&&i!==1)continue
  const o=place(g,plant.clone(),x,y,z,i*2.25-.61)
  o.scale.setScalar(s)
  const pot=o.getObjectByName('potted_plant_04_pot')
  if(pot instanceof T.Mesh){
    pot.material=[m.accent,m.brass,m.ceramic][i]
    pot.userData={...pot.userData,localPaint:true}
  }
  shade(g,x,y,z,.29*s,.29*s,.62)
 }
 return batch(g)
}
