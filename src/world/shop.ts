import * as T from 'three'
import {ball,batch,box,cyl,glass,group,lathe,line,mat,model,pbr,place,plane,random,rod,shade,shape,vec,canvasTex,type Point} from './build'
import {grid,type Palette} from './interior'
import {smallVase,bookshelf} from './furnish'
import {stamp} from './brand'
import {type Game} from '../sim'

const tau=2*Math.PI
export const barX=-1.57,barY=1.036,teaX=.14,teaY=.94,teaZ=3.85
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
 lathe(t,m,[[0,.001],[.043,.001],[.045,.004],[.059,.006],[.081,.016],[.084,.019],[.084,.021],[.082,.023],[.079,.022],[.059,.014],[.044,.01],[0,.008]],40)
}
export function mug(parent:T.Group,m:T.Material,x:number,y:number,z:number,angle=0){
 const t=group(parent,x,y,z,angle)
 lathe(t,m,[[0,.002],[.027,.002],[.03,.001],[.032,.002],[.035,.005],[.04,.013],[.044,.034],[.045,.073],[.044,.074],[.041,.074],[.04,.072],[.039,.03],[.036,.018],[.03,.011],[0,.009]],28)
 line(t,m,[[.043,.06,0],[.061,.062,0],[.071,.051,0],[.067,.034,0],[.042,.02,0]],.005,7,11)
 return t
}
function coffeeBag(parent:T.Group,m:Palette,label:T.Material,x:number,y:number,z:number,yaw:number){
 const g=group(parent,x,y,z,yaw)
 box(g,m.trim,0,.115,0,.153,.218,.091,.011)
 box(g,label,0,.126,.047,.123,.127,.002)
 box(g,m.trim,0,.226,0,.152,.042,.027,.005)
 box(g,m.brass,0,.231,.015,.091,.01,.007)
}
function labelFor(g:Game,bg:string){
 return new T.MeshStandardMaterial({map:canvasTex(384,400,c=>{
   c.fillStyle=bg;c.fillRect(0,0,384,400)
   stamp(c,g.brand,192,160,127)
   c.fillStyle=g.brand.color;c.font='bold 25px sans-serif';c.textAlign='center'
   c.fillText('HOUSE ROAST',192,342)
   c.font='14px sans-serif';c.fillText('F I L T E R    /    2 5 0 G',192,372)
 })})
}

function wallShelf(parent:T.Group,m:Palette,g:Game){
 const s=group(parent,-4.773,0,.19,Math.PI/2)
 const label=labelFor(g,'#edce93'),label2=labelFor(g,'#fff7dd'),r=random(78)
 box(s,m.panels,0,1.7,-.194,3.39,3.4,.08)
 for(let j=0;j<6;j++){
  const h=.704+j*.448
  box(s,m.wood,0,h,0,3.44,.059,.41,.008)
  box(s,m.brass,0,h-.01,.209,3.436,.013,.01)
  if(j===5)continue
  for(let k=0;k<14;k++){
   const x=(k-6.5)*.215
   if(j%2===0&&k!==6)coffeeBag(s,m,(k+j)%3?label:label2,x,h+.03,.02,.22*r()-.11)
   else if(j===1||k===6){
    mug(s,m.ceramic,x,h+.03,.064,r()*1.15)
    mug(s,m.ceramic,x,h+.104,.064,r()*1.15)
   }else{
    cyl(s,m.glass,x,h+.169,.036,.071,.268,.071,14)
    cyl(s,m.trim,x,h+.157,.036,.069,.245*r()+.035,.069,14)
    cyl(s,m.brass,x,h+.311,.036,.073,.02)
   }
  }
 }
 for(const x of [-1.64,0,1.64])box(s,m.trim,x,1.8,.16,.056,2.429,.077)
 box(s,m.trim,0,.37,0,3.41,.7,.44)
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

function rearCounter(g:T.Group,m:Palette,state:Game){
 const rear=group(g,0,0,4.32,Math.PI)
 box(rear,m.panels,0,.445,.388,9.88,.89,.788)
 box(rear,m.stone,0,.91,.416,9.95,.06,.858,.006)
 for(let j=0;j<15;j++){
  const x=(j-7)*.65
  box(rear,m.trim,x,.451,.79,.636,.82,.035,.009)
  box(rear,m.wood,x,.451,.81,.569,.723,.021,.009)
  box(rear,m.brass,x,.763,.838,.22,.017,.036,.006)
 }
 for(const x of [-2.9,2.9]){
   for(let j=0;j<3;j++){
    const h=1.59+j*.455
    box(rear,m.wood,x,h,.176,2.36,.042,.37,.009)
    for(let i=-4;i<5;i++){
      const px=x+.226*i
      if(j===0){
        mug(rear,m.white,px,h+.022,.19,i*.22)
        mug(rear,m.white,px,h+.096,.19,i*.22)
      }else{
        cyl(rear,m.ceramic,px,h+.136,.162,.084,.23)
        cyl(rear,m.wood,px,h+.262,.162,.086,.031)
        cyl(rear,m.brass,px,h+.292,.162,.019,.039)
      }
    }
   }
 }
 const board=canvasTex(1280,708,c=>{
  c.fillStyle='#203029';c.fillRect(0,0,1280,708)
  c.fillStyle='#ffefcf';c.font='48px Georgia';c.textAlign='center';c.fillText(state.brand.name,640,82)
  c.strokeStyle='#bf996a';c.lineWidth=3;c.strokeRect(18,18,1244,672)
  c.font='32px Georgia'
  state.products.filter(p=>p.enabled).sort((a,b)=>+b.special-+a.special).slice(0,18).forEach((p,i)=>{
   const x=72+610*(i%2),y=155+58*Math.floor(i/2)
   c.fillStyle=p.special?'#fac578':'#fff5db';c.textAlign='left'
   c.fillText((p.special?'★ ':'')+p.name,x,y,405);c.textAlign='right';c.fillText(p.price.toFixed(2),x+520,y)
  })
 })
 box(rear,m.trim,0,2.22,.096,2.65,1.53,.116)
 plane(rear,new T.MeshStandardMaterial({map:board}),0,2.22,.16,2.55,1.428)
}

export function fixtures(m:Palette,state:Game){
 const g=new T.Group()
 wallShelf(g,m,state)
 rearCounter(g,m,state)
 // Service well. Cabinet face is recessed behind the bullnose.
 box(g,m.panels,-1.26,.475,0,7.2,.95,.809)
 for(let j=0;j<79;j++)box(g,m.trim,-4.772+j*.09,.507,-.42,.058,.892,.068,.008)
 for(let j=0;j<10;j++){
   const x=-4.46+j*.709
   box(g,m.trim,x,.495,.418,.69,.857,.045)
   box(g,m.wood,x,.495,.445,.623,.783,.02)
   box(g,m.brass,x,.841,.48,.266,.014,.041)
 }
 const counter=pbr(m.green?'oak':'timber',m.dark?0x704334:m.green?0xffedcd:0xffdec4,2.06,.33,.6,.72)
 box(g,counter,-1.26,.99,0,7.33,.089,.96,.013)
 grid(g,counter,-1.26,barY,0,7.295,.925,-Math.PI/2,0,.036)
 box(g,m.brass,-1.26,.957,.484,7.285,.012,.012)
 brassCase(g,m)
 bell(g,m,.942,.203)
 for(let i=0;i<6;i++)saucer(g,m.ceramic,-.407,barY+.016*i,.194)
 mug(g,m.ceramic,-.406,barY+.088,.197,.53)
 mug(g,m.ceramic,-.509,barY+.002,.067,-1.5)
 shade(g,-.4,barY,.195,.277,.254,.73)
 smallVase(g,m,1.044,barY,-.135,1)
 const pos=group(g,.98,barY,.025,-.42)
 box(pos,m.iron,0,.016,0,.156,.028,.139,.008)
 box(pos,m.iron,0,.093,-.015,.06,.156,.038)
 box(pos,m.black,0,.207,0,.296,.195,.02,.009).rotation.x=-.32
 const screen=canvasTex(640,400,c=>{
   c.fillStyle='#ffffed';c.fillRect(0,0,640,400)
   stamp(c,state.brand,320,184,130)
   c.font='25px sans-serif';c.fillStyle='#594839';c.textAlign='center';c.fillText('Tap to pay',320,358)
 })
 plane(pos,new T.MeshBasicMaterial({map:screen}),0,.211,.011,.271,.169,-.32)
 const rug=canvasTex(1024,640,c=>{
  c.fillStyle='#944e2f';c.fillRect(0,0,1024,640)
  const colors=['#372d24','#e3bc7c','#802f17','#bf7851','#423328']
  for(let j=0;j<7;j++){c.strokeStyle=colors[j%5];c.lineWidth=10;c.strokeRect(9+11*j,9+11*j,1006-22*j,622-22*j)}
  for(let i=0;i<11;i++)for(let j=0;j<6;j++){
   c.save();c.translate(123+78*i,122+79*j);c.rotate(Math.PI/4)
   for(let l=0;l<4;l++){c.fillStyle=colors[(i+j+l)%5];c.fillRect(-25+l*6,-25+l*6,50-12*l,50-12*l)}
   c.restore()
  }
 })
 plane(g,new T.MeshStandardMaterial({map:rug,roughness:.94}),0,.003,-7.23,2.43,1.374,-Math.PI/2)
 return batch(g)
}
export async function props(m:Palette){
 const g=new T.Group()
 const [bread,cake,plant,fern]=await Promise.all(['croissant','strawberry_chocolate_cake','potted_plant_04','fern_02'].map(model))
 for(let k=-1;k<=1;k++){
  const x=1.755+k*.35
  place(g,cake.clone(),x,barY+.172,0,k*.24)
  for(let j=-1;j<=1;j++)place(g,bread.clone(),x,barY+.413,j*.135-.02,k*j*.23)
 }
 for(const [x,z,s] of [[-1.69,-7.35,1.31],[1.55,-7.36,1.42],[4.42,-.67,1.32],[-3.96,-1.65,1.17]]){
  const p=group(g,x,0,z)
  p.scale.setScalar(s)
  const pot=group(p)
  lathe(pot,m.ceramic,[[0,.001],[.177,.001],[.253,.411],[.242,.432],[.214,.427],[.2,.352]],32)
  cyl(p,m.trim,0,.385,0,.219,.018)
  const stem=rod(p,m.trim,[0,.39,0],[.03,1.14,.04],.024,.014,8)
  for(let k=0;k<3;k++){
    const c=fern.children[k].clone()
    place(p,c,0,.584+.225*k,0,2*k)
    c.scale.setScalar(1.13-.095*k)
  }
  shade(g,x,.001,z,.88,.96,.68)
 }
 for(const [x,y,z,s] of [[4.82,.79,-.6,1.45],[-4.72,2.98,-.22,1.75],[2.2,.946,3.86,1.65],[1.068,barY,.299,.93],[-2.28,.945,3.94,1.15]]){
  const o=place(g,plant.clone(),x,y,z)
  o.scale.setScalar(s)
  shade(g,x,y,z,.311,.311,.62)
 }
 return batch(g)
}
