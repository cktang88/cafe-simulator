import * as T from 'three'
import type {InteriorDesign} from '../sim/design'
import {mat,pbr,random,vec,type Point} from './build'
import {translucentLeaves} from './plantDetails'
import {StreetMesh} from './streetMesh'

const {PI,sin,cos}=Math
const golden=2.39996

// Fold each elliptical leaf around its midrib. Wave the margins and
// let the tips of older leaves hang down below the woody stem.
function laurel(mesh:StreetMesh,c:T.Color,start:Point,angle:number,length:number,rise:number,detailed:boolean) {
  const [x,y,z]=start
  const point=(t:number,side:number):Point=>{
    const curl=sin(t*PI)
    const width=side*length*(.005+.208*Math.pow(curl,.712))
    return [
      x+length*t*sin(angle)+width*cos(angle),
      y+rise*t+length*(.19*curl-.079*Math.abs(side)*curl+side*.128*sin(7*t)*curl),
      // Limit growth into the wall behind the topiary. Flex the newest
      // tips at the clearance of the projecting moulding.
      Math.max(-.278,z+length*t*cos(angle)-width*sin(angle)),
    ]
  }
  const ticks=detailed?[0,.23,.56,.828,1]:[0,.294,.66,1]
  mesh.loft(c,ticks.map(t=>[-1,0,1].map(s=>point(t,s))),[.72,1.116,.86])
}

// Pelargonium leaves have a darker horseshoe band near the scalloped
// edge. Radiating veins converge where the leaf meets its petiole.
function geranium(mesh:StreetMesh,color:T.Color,p:Point,angle:number,size:number,tilt:number) {
  const ribs:Point[][]=[]
  for(let j=0;j<=12;j++){
    const t=(.5-j/12)*5.62
    const lobe=(j%2?.92:1.05)*(.765+.235*cos(.75*t))
    const a=t+angle
    ribs.push([.012,.48,.745,1].map((s):Point=>{
      const reach=lobe*size*s
      const slope=.38+cos(t)*tilt+.092*cos(j*PI)-s*.32
      return [p[0]+reach*sin(a),p[1]+reach*slope,p[2]+.85*reach*cos(a)]
    }))
  }
  mesh.loft(color,ribs,[.87,1.05,.51,1.19])
}

function flowers(mesh:StreetMesh,stems:StreetMesh,p:Point,dye:T.Color,r:()=>number){
  // Individual five-petalled florets grow on separate stalks that
  // spring from the same node. Turn outer florets away from the centre.
  const base=vec(...p)
  for(let j=0;j<9;j++){
    const a=golden*j,dx=sin(a),dz=cos(a)
    const n=vec(dx,.22+1.95*j/8,dz).normalize()
    const u=vec(dz,0,-dx),v=n.clone().cross(u)
    const center=base.clone().addScaledVector(n,.036+.007*r())
    stems.rod(0x657330,p,center.toArray(),.0016,.001,3)
    for(let k=0;k<5;k++){
      const b=k*1.2566+.184*r()+a
      const out=u.clone().multiplyScalar(cos(b)).addScaledVector(v,sin(b))
      const side=u.clone().multiplyScalar(-sin(b)).addScaledVector(v,cos(b))
      const lip=center.clone().addScaledVector(out,.013+.009*r()).addScaledVector(n,.005+.004*r())
      const point=(s:number)=>lip.clone().addScaledVector(side,.01*s).toArray()
      const c=dye.clone().multiplyScalar(.82+.47*r())
      mesh.quad(c,center.toArray(),point(-1),lip.clone().addScaledVector(out,.005).toArray(),point(1),.639,1.27)
    }
  }
}

export function plantings(g:T.Group,d:InteriorDesign) {
  if(d.foliage==='none')return
  const pots=new StreetMesh(1.51),growth=new StreetMesh(),stems=new StreetMesh()
  const r=random(20286)
  const ceramic=new T.Color(d.ceramic)
  const terracotta=new T.Color(0xad633d).lerp(new T.Color(d.accent),.23)
  const shades=[0x243e24,0x41562a,0x385e2c,0x647838,0x86a447].map(c=>new T.Color(c))
  const flower=new T.Color(d.accent).lerp(new T.Color(0xe34339),.54)
  const blush=flower.clone().lerp(new T.Color(d.paper),.38)
  function plant(x:number,y:number,z:number,h:number,radius:number,clay:T.Color) {
    for(const b of [pots,growth,stems])b.frame(x,z,PI)
    const profile=[[0,.667],[.017,.729],[.052,.743],[.066,.684],[.087,.727],
      [.662,.893],[.804,.927],[.819,.901],[.834,.951],[.942,.986],[.956,1],
      [.993,.986],[1,.922],[.988,.881],[.959,.876],[.895,.837]]
    pots.revolve(clay,profile.map(([a,b])=>[radius*b,y+h*a]),h<.3?18:24)
    stems.revolve(0x36251b,[[radius*.88,y+h*.904],[radius*.41,y+h*.93],[.001,y+h*.934]],14)
    if(h<.3){
      // A shallow, darker clay saucer catches drips on the timber sill.
      stems.revolve(clay.clone().multiplyScalar(.51),[[radius*.795,y-.0005],[radius*.872,y+.001],
        [radius*.935,y+.013],[radius*.87,y+.015],[radius*.704,y+.004]],16)
    }
    return y+h*.907
  }
  function bay(root:number,scale:number) {
    const top=root+.877*scale
    const bend:Point=[.026,root+.385*scale,-.009]
    const peak:Point=[-.016,top,0]
    stems.tube(0x664630,[[0,root-.012,0],bend,peak],[.025,.019,.008],8)
    // A skirt of shorter shoots around the rim, and a clipped crown
    // on a central trunk. Keep the widest growth inside the door pier.
    for(let i=0;i<21;i++){
      const lower=i<7
      const a=i*golden+r()*.32,f=lower?i/7:(i-7)/13
      const height=lower?.139+.196*f:.579+.418*f
      const spread=(lower?.172:.221)*(.831+.191*r())*(lower?1:Math.sqrt(1-(2*f-1)**2))
      // Stagger the branch collars on the upper trunk. The oldest pair
      // bends back towards the pot while new tips reach into the light.
      const fork=.213+.396*f+.088*sin(a*7)
      const start:Point=lower?[0,root,0]:vec(...bend).lerp(vec(...peak),fork).toArray()
      const midY=lower?.103:.55+.192*f+.028*cos(a*3)
      const mid:Point=[spread*.698*sin(a),root+midY*scale,spread*.698*cos(a)]
      const end:Point=[spread*sin(a+.16),root+height*scale,spread*cos(a+.16)]
      stems.tube(lower?0x6c7b3d:0x725532,[start,mid,end],[.007,.004,.002],4)
      const count=lower?6:10
      for(let j=0;j<count;j++){
        const t=j/(count-1)
        const at=vec(...mid).lerp(vec(...end),t).toArray()
        const len=(.109+.048*r())*scale
        const rise=(t*.65-.46+.48*r())*len
        const dir=a+j*golden+r()*.519
        laurel(growth,shades[Math.floor(r()*shades.length)],at,dir,len,rise,j>=count-5)
      }
    }
  }
  function bedding(root:number,size:number,heads:number){
    const base:Point=[0,root-.009,0]
    for(let i=0;i<18;i++){
      const a=golden*i+r()*.698,age=i/17
      const length=size*(.052+.097*age)
      const tip:Point=[sin(a)*length,root+size*(.183-.166*age+.048*r()),cos(a)*length*.449]
      stems.rod(0x677e3d,base,tip,.004,.0025,4)
      const tint=shades[Math.floor(r()*shades.length)].clone().lerp(new T.Color(0x59983e),.456)
      geranium(growth,tint,tip,a,size*(.058+.036*r()),.367-age*.874)
    }
    for(let i=0;i<heads;i++){
      const a=i*golden+r()*.26,t=i/(heads-1)
      const tip:Point=[.114*sin(a)*size,root+size*(.316-.112*t),.049*cos(a)]
      const mid:Point=[tip[0]*.43,root+.14*size,tip[2]*.56]
      stems.tube(0x537239,[base,mid,tip],[.004,.003,.002],4)
      flowers(growth,stems,tip,i===2?blush:flower,r)
    }
  }
  for(const side of [-1,1]){
    bay(plant(side*1.378,-.015,-8.676,.445,.206,ceramic),d.foliage==='spare'?.77:1)
    if(d.foliage==='garden'){
      // The outer sill is 26 cm deep. Set the foot rings on its centre
      // line and stagger the pots to avoid a mirrored pair in each bay.
      const east=side>0
      bedding(plant(side*(east?3.637:3.528),.739,-8.393,east?.182:.205,.109,terracotta),east?.852:1,east?3:4)
      bedding(plant(side*(east?3.336:3.866),.739,-8.397,.141,.085,east?ceramic:terracotta),.608,2)
    }
  }
  const glaze=pbr('wall',0xffffff,1,1,.25,.68)
  glaze.color.setRGB(3.21,4.953,8.444)
  pots.draw(g,'entry pots',glaze,true)
  stems.draw(g,'plant stems',mat(0xffffff,.76))
  growth.draw(g,'bay and geraniums',translucentLeaves(mat(0xffffff,.573)),true)
}
