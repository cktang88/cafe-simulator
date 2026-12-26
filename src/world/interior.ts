import * as T from 'three'
import {ball,batch,box,cyl,glass,group,lathe,line,lit,mat,model,pbr,place,plane,random,rod,shade,shape,vec,canvasTex,type Point} from './build'
import type {Game} from '../sim'

export const ceiling=3.92
export function surfaces(theme:string){
 const dark=theme==='walnut',green=theme==='fern'
 const wood=pbr(dark?'walnut':'oak',dark?0x643626:green?0xffedae:0xa25f32,1,1,.33,.84)
 const trim=pbr('walnut',dark?0x684333:green?0xfce4ac:0xa56648,.82,1,.28,.78)
 const plaster=pbr('wall',dark?0x685241:green?0xedf3cf:0xffefdd,2.6,1.2,.74)
 const lamp=lit(0xffdca9,1.26)
 lamp.roughness=.18
 lamp.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
    #include <emissivemap_fragment>
    float facing=pow(max(.0,dot(normal,normalize(vViewPosition))),.8);
    totalEmissiveRadiance*=mix(vec3(.60,.46,.37),vec3(1.33,1.21,1.12),facing);
  `)
 }
 plaster.color.multiplyScalar(dark?.95:2.75)
 return {wood,trim,plaster,dark,green,
 panels:mat(dark?0x203530:green?0x828a68:0x3c3025,.48),
 seat:pbr('hide',dark?0x307567:green?0xf6efb9:0xb5af6e,1,1,.48,.9),
 brass:mat(0xc69652,.285,.84),iron:mat(dark?0xb68849:0x231e19,.36,.67),silver:mat(0xbab3a6,.2,.89),
 ceramic:mat(0xf1dfbd,.24),black:mat(0x170f0b),
 white:mat(0xfff3da,.46),leaf:mat(0x48602a,.56),
 glass:glass(.065),lamp,cord:mat(0x1b1915),
 stone:pbr('marble',0xfff8e8,2,1,.13,.5),floor:pbr('floor',dark?0xbb9170:green?0xfff2d7:0xe6b684,2.8,3.5,.42,.82)
 }
}
export type Palette=ReturnType<typeof surfaces>
export function grid(g:T.Object3D,m:T.Material,x:number,y:number,z:number,w:number,h:number,rx=0,ry=0,step=.085){
 const o=shape(g,new T.PlaneGeometry(w,h,Math.ceil(w/step),Math.ceil(h/step)),m,x,y,z)
 o.rotation.set(rx,ry,0)
 return o
}

export function globe(g:T.Group,m:Palette,x:number,y:number,z:number,size:number){
 const brass=m.brass
 cyl(g,m.cord,x,(ceiling+y)/2,z,.006,ceiling-y,.006,8)
 cyl(g,brass,x,ceiling-.038,z,.083,.076,.098)
 cyl(g,brass,x,y+size+.046,z,.038,.128,.03)
 cyl(g,brass,x,y+size-.003,z,size*.42,.046,.05)
 cyl(g,m.iron,x,y+size-.026,z,size*.45,.011)
 ball(g,m.lamp,x,y,z,size,32)
}

function arch(g:T.Group,m:Palette,x:number,z:number,w:number,door=false){
 const a=group(g,x,0,z)
 const r=w/2-.04,top=3.64-r*.73,sill=door?.015:.71
 const sash=m.iron
 const curve=(k:number)=>Array.from({length:33},(_,i)=>{
  const angle=i/32*Math.PI
  return [Math.cos(angle)*(r+k),top+Math.sin(angle)*(r*.73+k),.022] as Point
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
 const bars=door?4:5
 for(let j=1;j<bars;j++){
   const u=2*j/bars-1,xx=u*r,head=top+r*.73*Math.sqrt(1-u*u)
   box(a,sash,xx,(head+top)/2,0,.027,head-top,.055)
   if(!door)box(a,sash,xx,(top+sill)/2,0,.035,top-sill,.066)
 }
 if(!door){
   for(const f of [.4,.765])box(a,sash,0,sill+(top-sill)*f,0,w,.036,.055)
   box(a,m.panels,0,sill/2,-.075,w,sill,.24)
   box(a,m.trim,0,sill,.012,w+.16,.098,.38,.012)
   box(a,m.wood,0,sill+.059,.021,w+.2,.032,.415,.008)
   for(let j=0;j<3;j++)box(a,m.trim,(j-1)*r*.6,.35,.064,r*.55,.51,.034)
   const glazing=plane(a,m.glass,0,(sill+top)/2,-.048,w-.15,top-sill-.02)
   glazing.castShadow=false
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
 const clear=m.glass.clone()
 clear.side=T.DoubleSide
 clear.forceSinglePass=true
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

function painting(g:T.Group,m:Palette,x:number,y:number,z:number,w:number,h:number,angle:number,seed:number){
 const frame=group(g,x,y,z,angle),r=random(seed)
 const print=canvasTex(512,680,c=>{
  c.fillStyle='#faecd1';c.fillRect(0,0,512,680)
  c.translate(256,338)
  const colors=['#d0aa76','#a34b2e','#364b3c','#685239','#daa16b']
  for(let i=0;i<8;i++){
   c.fillStyle=colors[(i+seed)%5];c.save();c.translate(r()*400-200,r()*460-230);c.rotate(r()*1.9-1)
   c.beginPath();c.arc(0,0,45+r()*130,0,Math.PI*2);c.fill()
   if(i%2)c.fillRect(-72,-90,144,345)
   c.restore()
  }
  c.strokeStyle='#ecd9b4';c.lineWidth=4
  for(let j=0;j<15;j++){c.beginPath();c.ellipse(55,97,70+j*9,184+j*9,.65,0,4.9);c.stroke()}
 })
 box(frame,m.trim,0,0,0,w,h,.045,.01)
 box(frame,m.white,0,0,.024,w-.045,h-.045,.009)
 plane(frame,new T.MeshStandardMaterial({map:print}),0,0,.03,w*.81,h*.81)
 for(const t of [-1,1]){
  box(frame,m.brass,t*(w*.5-.013),0,.028,.009,h-.021,.012)
  box(frame,m.brass,0,t*(h*.5-.013),.028,w-.021,.009,.012)
 }
}

export const pendants: [number,number,number,number][]=[
 ...[-1,1].flatMap(side=>[0,1,2].map(j=>[side*2.66,2.63+.06*(j%2),-2.12-j*2.19,.155] as [number,number,number,number])),
 [-2.52,2.32,-.18,.114],[-.61,2.32,-.18,.114],[1.29,2.32,-.18,.114],
]
export function architecture(m:Palette,dynamic?:T.Group){
 const g=new T.Group()
 grid(g,m.floor,0,0,-1.85,10,12.3,-Math.PI/2)
 const ceilingMat=pbr('board',m.green?0xfbf1ce:0xa2866c,4,6,.28)
 grid(g,ceilingMat,0,ceiling,-1.85,10,12.3,Math.PI/2)
 for(let j=0;j<8;j++){
  const z=-7.94+j*1.72
  box(g,m.trim,0,ceiling-.08,z,10,.18,.138)
  box(g,m.wood,0,ceiling-.18,z,10,.032,.162)
 }
 for(const sign of [-1,1]){
  box(g,m.trim,sign*2.66,ceiling-.193,-1.85,.196,.25,12.3)
  for(let i=0;i<16;i++)box(g,m.brass,sign*2.66,ceiling-.321,-7.6+i*.736,.126,.015,.068)
 }
 const front=group(g,0,0,-8)
 arch(front,m,0,0,2.1,true)
 for(const side of [-1,1]){
  arch(front,m,side*2.9,0,2.4)
  for(const [x,w] of [[1.38,.68],[4.55,.94]]){
    box(front,m.plaster,side*x,ceiling/2,-.12,w,ceiling,.24)
    for(const y of [.14,3.64])box(front,m.trim,side*x,y,.015,w+.04,.16,.094)
  }
  painting(front,m,side*4.56,1.97,.032,.66,.88,0,side+2)
 }
 const win=group(g,5,0,-8,-Math.PI/2)
 for(let i=0;i<4;i++){
  const x=i*3.08+1.51
  arch(win,m,x,0,2.54)
  box(win,m.plaster,x-1.52,ceiling/2,-.1,.53,ceiling,.21)
  box(win,m.trim,x-1.51,.39,.04,.53,.78,.1)
 }
 box(win,m.plaster,12.22,ceiling/2,-.09,.38,ceiling,.22)
 grid(g,m.plaster,-5,ceiling/2,-1.85,12.3,ceiling,0,Math.PI/2)
 grid(g,m.plaster,0,ceiling/2,4.3,10,ceiling,0,Math.PI)
 box(g,m.panels,-4.94,.52,-1.85,.12,1.04,12.3)
 for(const y of [.07,.16,.97,1.044])box(g,m.trim,-4.87,y,-1.85,.058,.06,12.3)
 for(let j=0;j<19;j++)box(g,m.trim,-4.87,.56,-8+.672*j,.032,.72,.042)
 for(let i=0;i<4;i++)painting(g,m,-4.962,2.15,-6.94+i*1.54,.92,1.236,Math.PI/2,6+i)
 for(const [x,y,z,r] of pendants)globe(g,m,x,y,z,r)
 box(g,m.trim,0,.098,4.235,10,.196,.12)
 box(g,m.trim,0,3.73,4.24,10,.198,.122)
 batch(g)
 g.traverse(o=>{
   if(o instanceof T.Mesh&&o.material===m.lamp){
     o.userData.noBake=true
     o.castShadow=false
   }
 })
 const doors=dynamic??g
 doors.add(doorway(m))
 return g
}

// Street geometry beyond the shop glazing. The windows and canopy also break
// up direct sunlight, casting real moving shadows onto the floor.
export function street(){
 const g=new T.Group(),r=random(111)
 const pavement=mat(0xb6aa99),asphalt=mat(0x5b5c60),limestone=mat(0xe5dbbd),
 brick=pbr('brick',0xe89c7b,4,3,.6),brick2=pbr('brick',0xffe7cb,3,3,.6),paint=mat(0x1b302c),brass=mat(0xab8156,.3,.66)
 const windows=new T.MeshStandardMaterial({color:0x344858,metalness:.42,roughness:.2,emissive:0x172932})
 const awnings=[mat(0x335245),mat(0x743629),mat(0xe0bb87)]
 box(g,asphalt,0,-.3,0,60,.3,58)
 box(g,pavement,0,-.09,-1.8,16,.135,18.6)
 for(let j=0;j<2;j++){
  const row=group(g,j?17:0,0,j?-4:-20,j?-Math.PI/2:0)
  box(row,pavement,0,-.086,0,55,.139,6)
  for(let i=0;i<7;i++){
   const home=group(row,(i-3)*6.12,0,-1-r()*.6)
   box(home,i%3?brick:brick2,0,6,0,6.1,12,5)
   for(const h of [.36,3.78,7.37,11.9])box(home,limestone,0,h,2.61,6.12,.185,.36)
   for(let k=0;k<3;k++){
    const x=k*1.88-1.88
    for(let l=0;l<3;l++){
     const y=1.61+l*3.63
     box(home,paint,x,y,2.53,1.5,2.71,.12)
     box(home,windows,x,y,2.61,1.33,2.52,.05)
     box(home,limestone,x,y-1.35,2.68,1.65,.158,.27)
     box(home,limestone,x,y+1.34,2.68,1.65,.118,.27)
     box(home,paint,x,y,2.68,.06,2.58,.065);box(home,paint,x,y+.19,2.68,1.33,.064,.065)
    }
   }
   box(home,awnings[i%3],0,3.15,3.15,5.62,.104,1.5).rotation.x=.29
   box(home,awnings[i%3],0,2.83,3.86,5.61,.26,.071)
   for(const pos of [-1,1])box(home,brass,pos*2.78,1.52,2.63,.09,3.04,.115)
  }
 }
 g.traverse(o=>o.castShadow=false);const bark=mat(0x544030),leaves=[0x6d812c,0xb5a02a,0xb45f12,0xe8ab2f,0x7b8d3e].map(c=>mat(c))
 const points:number[]=[],colors:number[]=[]
 const v=new T.Vector3()
 for(const [x,z] of [[-3.6,-10.75],[2.6,-10.8],[7.61,-6.58],[7.75,-1.55],[7.95,3.5]]){
   const main=group(g,x,0,z)
   rod(main,bark,[0,0,0],[.06,3.45,.18],.149,.078)
   for(let i=0;i<18;i++){
     const phi=i*2.4,d=.54+r()*1.71
     const q:Point=[d*Math.cos(phi),2.6+r()*2.1,d*Math.sin(phi)]
     const sub:Point=[q[0]*.52,q[1]-.74,q[2]*.52]
     rod(main,bark,[.04,1.46+i*.088,.05],sub,.054,.03,6)
     rod(main,bark,sub,q,.031,.008,6)
     for(let k=0;k<10;k++){
       const tip:Point=[q[0]+r()*1.7-.85,q[1]+r()*.94-.25,q[2]+r()*1.7-.85]
       rod(main,bark,q,tip,.014,.004,5)
       const color=leaves[Math.floor(r()*leaves.length)].color
       for(let l=0;l<33;l++){
        v.set(x+tip[0]+r()*.98-.49,tip[1]+r()*.58-.28,z+tip[2]+r()*.92-.46)
        const h=.022+r()*.064,angle=r()*6.28,a=Math.sin(angle)*h,b=Math.cos(angle)*h
        points.push(v.x-a,v.y-h*.6,v.z-b,v.x+a,v.y,v.z+b,v.x+b,v.y+h,v.z-a)
        for(let j=0;j<3;j++)colors.push(color.r,color.g,color.b)
       }
     }
   }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals()
 const canopy=shape(g,geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x362000}))
 canopy.name='autumn'
 g.traverse(o=>o.userData.noBake=true)
 return batch(g)
}
