import * as T from 'three'
import {cyl,group,lathe,random,shade,vec,type Point} from './build'
import {compost,drawStems,parallelVeins} from './plantDetails'
import {Leaflets} from './leaflets'
import {StreetMesh} from './streetMesh'
import type {Palette} from './interior'

const {PI,sin,cos}=Math

const variants=new Map<number,T.Group>()
const shades=[0x335c31,0x457942,0x3b7250,0x497d41,0x2c5a41,0x698b3b].map(n=>new T.Color(n))
const up=vec(0,1,0)
function crown(variant:number){
  const old=variants.get(variant)
  if(old)return old.clone()
  const root=new T.Group()
  root.name='Parlor palm'
  const rnd=random(137+variant*854)
  const stems=new StreetMesh(),blades=new Leaflets()
  const soil=.341
  compost(stems,soil,variant,rnd)

  // Several plants share a nursery pot. Long upright new fronds emerge
  // above the older lateral ones, which arch well below their high point.
  function frond(base:T.Vector3,angle:number,reach:number,lift:number,bow:number,size:number){
    const outward=vec(sin(angle),0,cos(angle)),side=vec(cos(angle),0,-sin(angle))
    const skew=rnd()*.105-.052
    function axis(t:number){
      return base.clone().addScaledVector(outward,reach*(.29*t+.71*t*t))
        .addScaledVector(side,skew*t*t).addScaledVector(up,lift*t+bow*t*(1-t)*(2+2*t*(2-t)))
    }
    const count=9,points:Point[]=[],radius:number[]=[]
    for(let k=0;k<=count;k++){
      const t=k/count
      points.push(axis(t).toArray())
      radius.push(.001+.0054*(1-t)*size)
    }
    stems.tube(rnd()<.32?0x7b8e3f:0x537036,points,radius,5)
    const pairs=7+Math.floor(4*size*rnd())
    const tint=shades[Math.floor(rnd()*shades.length)]
    for(let k=0;k<=pairs;k++)for(const sign of [-1,1]){
      if(k===pairs&&sign<0)continue
      const f=k/pairs,t=Math.min(1,.226+f*.774+(sign===1?.012:-.007)+(rnd()-.5)*.026)
      const j=Math.min(Math.floor(t*count),count-1)
      const node=vec(...points[j]).lerp(vec(...points[j+1]),t*count-j)
      const tangent=axis(t+.001).sub(axis(t-.001)).normalize()
      const tilt=.82-.57*f+.18*rnd()
      const first=side.clone().multiplyScalar(sign)
      const arch=vec(0,0,0).crossVectors(tangent,side).normalize()
      const dir=tangent.clone().multiplyScalar(1-tilt*.52).addScaledVector(first,tilt)
        .addScaledVector(arch,.08+rnd()*.29).normalize()
      const widthAxis=vec(0,0,0).crossVectors(dir,arch).normalize()
      const normal=vec(0,0,0).crossVectors(widthAxis,dir).normalize()
      const length=(.162+.065*rnd())*size*(.81+.29*sin(PI*f)-.22*f*f)
      const width=(.012+.008*rnd())*size
      const roll=(rnd()-.5)*1.14,slump=.19+.356*rnd()
      const shade=tint.clone().lerp(shades[Math.floor(rnd()*shades.length)],.29).multiplyScalar(.93+.4*rnd())
      blades.add(shade,(p,s)=>{
        const envelope=sin(PI*p)**.68
        const w=width*(.02+.98*envelope)
        return node.clone().addScaledVector(dir,p*length)
          .addScaledVector(widthAxis,s*w+.013*envelope*p*sign)
          .addScaledVector(normal,(.18-.34*Math.abs(s)+roll*s*p)*w)
          .addScaledVector(up,length*(.075*envelope-slump*p*p))
      })
    }
  }

  for(let i=0;i<5;i++){
    const a=2.4*i+.85*rnd()
    const size=i===0?1.034:i<3?.986:.888
    const rise=[.742,.607,.447,.351,.214][i]*(.925+rnd()*.134)
    const r=i?.056+.028*rnd():.009,dx=sin(a),dz=cos(a)
    const base=vec(r*dx,soil-.011,r*dz),lean=i?.043+.042*rnd():.035
    const cane=(p:number)=>base.clone().add(vec(dx*lean*p,rise*p,dz*lean*p))
    const top=cane(1)
    stems.rod(0x69703b,base.toArray(),top.toArray(),.015*size,.009*size,8)
    const rings=Math.ceil(rise/.08)
    for(let j=1;j<=rings;j++){
      const k=j/rings
      stems.rod(j<rings/2?0x6c5631:0x859047,cane(k-.012).toArray(),cane(k).toArray(),(.017-k*.006)*size,(.016-k*.006)*size,7)
    }
    const offset=i===0?a:a+.41
    const span=i===0?.296:.21+rnd()*.049
    frond(top,offset,.16+.073*rnd(),i===0?.496:.442*size,.113,size)
    frond(cane(.926),a+1.34,span,.227*size,.294*size,size)
    frond(cane(.765),a-1.31,span*.98,.069*size,.248*size,size*.91)
  }
  drawStems(root,stems,'Palm canes and compost')
  blades.draw(root,'Palm leaflets',parallelVeins())
  for(const child of root.children)child.userData.shared=child.userData.noBake=true
  variants.set(variant,root)
  return root.clone()
}

export function palm(parent:T.Group,m:Palette,slot:number){
  const pot=group(parent)
  lathe(pot,m.ceramic,[[0,0],[.144,0],[.171,.006],[.19,.024],[.194,.041],[.194,.049],
    [.182,.054],[.175,.042],[.169,.03],[.164,.03],[.202,.274],[.208,.312],[.21,.358],
    [.209,.365],[.203,.369],[.192,.369],[.19,.354],[.186,.296]],36)
  cyl(pot,m.brass,0,.306,0,.209,.009,.209,36)
  const plant=crown(slot%3)
  plant.rotation.y=slot*2.398
  pot.add(plant)
  shade(pot,0,.001,0,.955,.955,.61)
}
