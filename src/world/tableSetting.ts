import * as T from 'three'
import {readable} from '../design/contrast'
import type {Brand} from '../sim'
import {readingDiameter} from '../sim/design'
import {slotLabel} from '../sim/tables'
import {stamp} from './brand'
import {box,canvasTex,cyl,group,lathe,plane,shade,shape} from './build'
import type {Palette} from './interior'
import {smallVase} from './posy'
import {lettering} from './retailCards'

// The cards use the same floor coordinates as the dining room plan and
// guest book. Print all twelve numbers on one sheet, including empty slots.
export function tableCards(m:Palette,brand?:Brand){
  const d=m.design,ink=readable(d.paper,d.ink)
  const sheet=canvasTex(1024,960,c=>{
    c.fillStyle=d.paper
    c.fillRect(0,0,1024,960)
    for(let slot=0;slot<12;slot++){
      c.save()
      c.translate(slot%4*256,Math.floor(slot/4)*320)
      c.strokeStyle=d.accent
      c.lineWidth=4
      c.strokeRect(10,10,236,300)
      if(brand&&typeof Path2D!=='undefined')
        stamp(c,{...brand,color:readable(d.paper,brand.color)},128,66,43)
      c.textAlign='center'
      c.fillStyle=ink
      c.font='bold 144px '+lettering(d)
      c.fillText(slotLabel(slot),128,217,206)
      c.font='bold 24px "DM Sans Variable", sans-serif'
      c.fillText(brand?.name??'Coffee House',128,262,202)
      c.restore()
    }
  })
  const card=new T.MeshStandardMaterial({map:sheet,roughness:.82})
  return function place(root:T.Group,m:Palette,slot:number){
    root.name='table card '+slotLabel(slot)
    root.rotation.y=.165
    box(root,m.trim,0,.012,0,.082,.024,.035,.004)
    box(root,m.brass,0,.017,0,.083,.005,.0355)
    box(root,m.white,0,.076,0,.078,.106,.002)
    for(const sign of [-1,1]){
      const print=plane(root,card,0,.077,.0011*sign,.078,.104,0,sign===-1?Math.PI:0)
      print.castShadow=false
      const uv=print.geometry.getAttribute('uv')
      for(let i=0;i<uv.count;i++){
        uv.setXY(i,(slot%4+.01+.98*uv.getX(i))/4,(2-Math.floor(slot/4)+.01+.98*uv.getY(i))/3)
      }
    }
    shade(root,0,.0001,0,.136,.093,.68)
  }
}

// A soft, short pool lands only on the table. It costs one translucent
// polygon and follows the shade, bulb colour and dimmer without a point light.
function pool(g:T.Group,m:Palette,depth:number,intensity:number,width=depth){
  const warm=m.lamp.emissive.clone().multiplyScalar(intensity*m.lamp.emissiveIntensity)
  const wash=new T.ShaderMaterial({
    uniforms:{warm:{value:warm}},transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,
    vertexShader:`varying vec2 v;
      void main(){v=2.*uv-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform vec3 warm;
      varying vec2 v;
      void main(){
        float fall=1.-smoothstep(.025,1.,length(v));
        gl_FragColor=vec4(warm,fall*fall);
      }`,
  })
  const glow=plane(g,wash,0,.00061,0,width,depth,-Math.PI/2)
  glow.name='pool of light'
  glow.renderOrder=1
  glow.castShadow=glow.receiveShadow=false
}

export function readingLight(g:T.Group,m:Palette,table=true){
  g.name='reading lamp'
  const f=m.design.shade
  const hat=f==='cone'||f==='bell'
  const height=table?.168:.221
  const width=readingDiameter(m.design.diameter,table)*.0005
  const shell=group(g,0,height,0)
  shell.scale.setScalar(width)
  lathe(g,m.brass,[[0,0],[.04,0],[.042,.004],[.042,.009],[.037,.013],
    [.013,.017],[.009,.024],[.006,.031],[.005,height-.024],[.016,height-.021],[.016,height-.011],[0,height-.011]],18)
  cyl(g,m.iron,0,.006,0,.0424,.003,.0424,18)
  if(f==='globe'||f==='schoolhouse'){
    const profile=f==='globe'?[[.23,-.68],[.59,-.617],[.846,-.435],[.995,-.179],
      [1,.225],[.921,.527],[.69,.788],[.36,.937],[0,.96]]:
      [[.2,-.62],[.58,-.55],[.73,-.37],[.98,-.18],[1,.04],[.93,.212],
        [.68,.26],[.544,.46],[.47,.577],[.434,.771],[.36,.868],[0,.87]]
    lathe(shell,m.lamp,profile,24)
    cyl(shell,m.brass,0,-.66,0,.37,.122,.31,20)
  }else{
    const lantern=f==='lantern'
    const profile=f==='cone'?[[.962,-.36],[.962,-.24],[.24,.62],[0,.62]]
      :f==='bell'?[[.962,-.36],[.962,-.26],[.91,-.19],[.718,-.067],[.57,.153],
        [.46,.423],[.391,.565],[.313,.62],[0,.62]]
      :lantern?[[.61,-.697],[.813,-.59],[.962,-.407],[1,-.177],[1,.174],
        [.962,.388],[.85,.52],[.637,.62],[0,.62]]
      :[[.962,-.48],[.962,-.42],[.91,.562],[.893,.62],[0,.62]]
    lathe(shell,hat?m.iron:m.lamp,profile,22)
    if(lantern)cyl(shell,m.brass,0,-.687,0,.596,.084,.662,20)
    else cyl(shell,m.lamp,0,hat?-.326:-.445,0,.93,.072,.94,20)
    cyl(shell,m.brass,0,.642,0,.23,.079,.172,16)
    for(const y of lantern?[-.407,.388]:[hat?-.323:-.45]){
      const ring=shape(shell,new T.TorusGeometry(.962,.038,4,24),m.brass,0,y,0)
      ring.rotation.x=Math.PI/2
    }
  }
  shade(g,0,0,0,.16,.16,.695,.433)
  if(table)pool(g,m,.335,.128)
  else pool(g,m,.204,.34,.418)
}

export function votive(g:T.Group,m:Palette,seed:number,poolSize=.264){
  g.name='votive'
  const rim=.065+seed%3*.006
  const wax=rim-.013-seed%4*.002
  lathe(g,m.ceramic,[[0,0],[.031,0],[.036,.004],[.038,.011],[.043,rim-.007],
    [.043,rim-.003],[.042,rim],[.039,rim],[.038,rim-.003],[.036,wax-.008],[0,wax-.008]],23)
  lathe(g,m.white,[[.037,wax-.009],[.038,wax+.002],[.018,wax-.001],[.01,wax-.004],[0,wax-.004]],19)
  cyl(g,m.brass,0,rim-.011,0,.043,.002,.043,20)
  cyl(g,m.black,0,wax+.003,0,.0014,.015,.0011,7)
  const flame=lathe(g,m.lamp,[[0,0],[.004,.003],[.0054,.008],[.0037,.015],[.002,.019],[0,.027]],10)
  flame.position.y=wax+.005
  flame.rotation.z=.063*Math.sin(seed*4.11)
  shade(g,0,0,0,.148,.148,.712)
  pool(g,m,poolSize,.099)
}

export function dressTable(parent:T.Group,m:Palette,x:number,y:number,z:number,slot:number,print?:ReturnType<typeof tableCards>){
  const kind=m.design.arrangement
  if(kind==='bare')return
  if(kind==='flowers')return smallVase(parent,m,x,y,z,slot+1)
  const root=group(parent,x,y,z)
  if(kind==='candle')votive(root,m,slot)
  if(kind==='lamp')readingLight(root,m)
  if(kind==='card')print?.(root,m,slot)
  return root
}
