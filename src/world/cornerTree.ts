import * as T from 'three'
import {place,random,vec,type Point} from './build'
import {Leaflets} from './leaflets'
import {branchingVeins,compost,drawStems,parallelVeins} from './plantDetails'
import {StreetMesh} from './streetMesh'

const {sin,cos,PI}=Math,up=vec(0,1,0)
const specimens=new Map<number,T.Group>()

// Four staggered heads on ringed canes. The newest leaves emerge almost
// vertically. Older straps curl below horizontal and twist under their weight.
function dragonTree(stems:StreetMesh,leaves:Leaflets){
  const r=random(17693)
  const shades=[0x4d6d32,0x618438,0x3e5824,0x67833b,0x3b6b34,0x445e25]
  const stemsAt=[
    [.024,-.047,.05,1.764,.052,49],[-.061,.017,-.117,1.36,.067,44],
    [.056,.054,.146,1.073,.084,39],[-.024,.072,-.083,.779,.097,30],
  ]
  for(const [bx,bz,x,height,z,count] of stemsAt){
    const bend=(r()-.5)*.14
    const point=(t:number)=>vec(bx+(x-bx)*t+bend*sin(t*PI*1.4),height*t,z*t+bz*(1-t))
    const radius=(t:number)=>(.018+.004*height)*(1-.36*t)
    const rings=Math.ceil(height/.088)
    const path:Point[]=[],widths:number[]=[]
    for(let j=0;j<=rings;j++){
      const t=j/rings
      path.push(point(t).toArray())
      widths.push(radius(t))
      if(j){
        const a=point(t-.005),b=point(t)
        stems.rod(j>rings-3?0x99964b:0x644a33,a.toArray(),b.toArray(),radius(t)+.0017,radius(t)+.0028,7)
      }
    }
    stems.tube(0x937456,path,widths,7)
    for(let i=0;i<count;i++){
      const age=(i/count)**.81
      const a=i*2.4+.37*r(),dir=vec(sin(a),0,cos(a)),side=vec(cos(a),0,-sin(a))
      const p=point(1-.077*age/height)
      const pitch=.056+age*.928+.305*r(),curl=.28+2.121*age+.321*r()
      const length=(.337+.064*age+.117*r())*(.537+.263*height-.53*dir.dot(p))
      const width=.013+.008*r(),roll=(r()-.5)*2.05,drift=(r()-.5)*.096
      const tint=age<.145?0x9ca553:shades[Math.floor(r()*shades.length)]
      const color=new T.Color(tint).multiplyScalar(1.24-.27*age)
      leaves.add(color,(t,s)=>{
        const d=pitch+t*curl
        const out=length*(cos(pitch)-cos(d))/curl
        const lift=length*(sin(d)-sin(pitch))/curl
        const w=width*(sin(t*PI)**.42)*(1.35-.865*t)
        const arch=w*(.438*Math.abs(s)+s*roll*t)
        return p.clone().addScaledVector(dir,out*(.754+.073*cos(a))-arch*cos(d))
          .addScaledVector(side,s*w+drift*t*t).addScaledVector(up,lift+arch*sin(d))
      })
    }
  }
}

// Rubbery oval blades unfurl from red stipules. Build each petiole from
// a real branch node so the broad leaves never float clear of the trunk.
function rubberTree(stems:StreetMesh,leaves:Leaflets){
  const r=random(496)
  const shades=[0x335543,0x3b6241,0x366047,0x456845,0x376042,0x426c4b]
  const stemsAt=[
    [.011,.011,-.019,1.713,.094,22],[-.036,-.051,-.125,1.508,.095,19],
    [.074,.002,.15,1.214,.084,15],[-.044,.068,-.077,.871,.111,12],
    [.012,.087,.045,.473,.092,8],
  ]
  for(const [bx,bz,x,height,z,count] of stemsAt){
    const base=vec(bx,0,bz)
    const points:Point[]=[base.toArray()],widths=[.013+height*.006]
    const start=r()*PI
    for(let i=0;i<count;i++){
      const age=1-i/(count-1),t=1-age*(height<.6?.65:.792)
      const node=base.clone().lerp(vec(x,height,z),t)
      node.x+=sin(5*t+start)*.021
      node.z+=sin(7*t-start)*.024
      points.push(node.toArray())
      widths.push(.004+age*.012)
      const a=start+i*2.39+.288*r(),dir=vec(sin(a),0,cos(a)),side=vec(cos(a),0,-sin(a))
      const p=node.clone().addScaledVector(dir,.033+.015*r()).addScaledVector(up,.018+.027*r())
      const size=(.245+.102*r())*(.639+.159*height-.736*dir.dot(p))
      const length=size*(.946+.151*cos(a))*(age<.06?.926:1)*(1-.636*Math.max(0,.938-p.y))
      const d=.31-.751*age+.528*r()+(age<.045?.296:0)
      stems.rod(age<.22?0x9c5434:0x617137,node.toArray(),p.toArray(),.0043,.0033,5)
      const w=.226+.102*r(),twist=(r()-.5)*2.242,slump=.146+.137*r()
      const tint=age<.06?0x769549:shades[Math.floor(r()*shades.length)]
      const color=new T.Color(tint).multiplyScalar(1.21-.23*age)
      leaves.add(color,(u,s)=>{
        const bend=sin(u*PI)
        const span=s*w*bend**.617
        const rise=.114*bend-slump*u*u+.131*Math.abs(span)+twist*u*span
        return p.clone().addScaledVector(dir,length*(u*cos(d)-rise*sin(d)))
          .addScaledVector(side,span*length).addScaledVector(up,length*(u*sin(d)+rise*cos(d)))
      })
    }
    stems.tube(0x716338,points,widths,7)
    const bud=vec(...points[count])
    stems.tube(0xaa402d,[bud.toArray(),bud.clone().add(vec(-.009,.061,.006)).toArray(),
      bud.clone().add(vec(-.029,.108,.015)).toArray()],[.004,.008,.0004],6)
  }
}

export function cornerTree(parent:T.Group,index:number,soil:number){
  let root=specimens.get(index)
  if(!root){
    root=new T.Group()
    const stems=new StreetMesh(),leaves=new Leaflets(index?10:6)
    compost(stems,.011,index,random(701+index),index?.189:.211)
    if(index)rubberTree(stems,leaves)
    else dragonTree(stems,leaves)
    drawStems(root,stems,'Corner canes and compost')
    leaves.draw(root,index?'Rubber tree':'Dragon tree',index?branchingVeins():parallelVeins(),index?.355:.509)
    for(const child of root.children)child.userData.shared=child.userData.noBake=true
    specimens.set(index,root)
  }
  return place(parent,root.clone(),0,soil,0)
}
