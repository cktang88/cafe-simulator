import * as T from 'three'
import {box,cyl,group,lathe,random,rod,type Point} from './build'
import type {Palette} from './interior'
import {StreetMesh} from './streetMesh'

const {PI,sin,cos}=Math
const side=-PI/2
const ivy=[0x385832,0x285731,0x355f3f,0x496d3a,0x66913e,0x415a2a,0x6c8941,0x345337]
const lime=[0x91a350,0x65813f,0x456930,0xb7be69,0x6b8f38]

// The sides fold along the midrib and curl back into a heart-shaped base.
// A runner hangs, a new shoot opens toward the light. Angles are in the
// shelf frame, with +Z pointing away from the window.
function pothos(mesh:StreetMesh,r:()=>number,p:Point,len:number,dir:number,pitch:number,gold:boolean) {
  const shades=gold?lime:ivy
  const color=shades[Math.floor(r()*shades.length)]
  const stripe=r()<.16?lime[Math.floor(r()*lime.length)]:color
  const w=.24+r()*.15,twist=(r()-.5)*.86
  const edge=[.013,1,.89,.46,.01]
  const shape=(j:number,sign:number):Point=>{
    const t=j/4,bend=sin(t*PI)
    const f=t+(j===1?-.285*Math.abs(sign):0)
    const x=w*edge[j]*sign
    const height=.183*bend-.37*Math.abs(x)+x*twist*t
    const y=-f*cos(pitch)+height*sin(pitch)
    const z=f*sin(pitch)+height*cos(pitch)
    return [p[0]+len*(z*sin(dir)+x*cos(dir)),p[1]+len*y,p[2]+len*(z*cos(dir)-x*sin(dir))]
  }
  for(const sign of [-1,1])for(let j=0;j<4;j++){
    const a=Math.min(0,sign),b=a+1
    mesh.quad(sign>0&&j!==3?stripe:color,shape(j,a),shape(j+1,a),shape(j+1,b),shape(j,b),
      (sign<0?.73:1.02)+j*.048,(sign<0?1.11:.88)+j*.034)
  }
}

function bracket(parent:T.Group,m:Palette,x:number,y:number,z:number,angle:number,width:number){
  const root=group(parent,x,y,z,angle)
  box(root,m.wood,0,-.017,0,width,.034,.384)
  for(const a of [-.159,.159]){
    rod(root,m.iron,[a,-.216,-.189],[a,-.033,.151],.009,.009,5)
    box(root,m.iron,a,-.139,-.185,.025,.241,.021)
    box(root,m.iron,a,-.042,-.01,.024,.016,.356)
  }
  box(root,m.brass,0,-.017,.193,width-.008,.006,.004)
}

// Pot finishes belong to the current room. Only the two batches of stems
// and leaves are cached and shared across material changes.
const vines=new Map<string,T.Group>()
export function trailingPlants(parent:T.Group,m:Palette,sill:number){
  const garden=m.design.foliage==='garden'
  const lush=garden&&m.design.motif==='botanical'
  const key=lush?'botanical':m.design.foliage
  const old=vines.get(key)
  const stems=new StreetMesh(),leaves=new StreetMesh(),r=random(72)
  function grow(x:number,y:number,z:number,a:number,size:number,finish:T.Material,reach:number,fan=false){
    const pot=group(parent,x,y,z,a)
    pot.scale.setScalar(size)
    lathe(pot,finish,[[.079,0],[.094,.007],[.099,.023],[.125,.19],
      [.131,.199],[.13,.209],[.119,.209],[.116,.179]],14)
    cyl(pot,m.panels,0,.192,0,.117,.008,.117,11)
    if(old)return
    stems.frame(x,z,a);leaves.frame(x,z,a)
    const gold=finish===m.accent
    // Young leaves open above the rim. Older vines spill over the edge.
    for(let j=0;j<(fan?11:7);j++){
      const phase=j*2.398,k=sin(phase),l=cos(phase)
      const tip:Point=[.146*k*size,y+(.257+r()*.175)*size,.084*l*size]
      stems.rod(0x54703a,[.064*k*size,y+.189*size,.043*l*size],tip,.003,.0019,4)
      pothos(leaves,r,tip,(.148+r()*.108)*size,k*1.69,1.36+r()*.99,gold)
    }
    const runs=fan?2:reach>.7?4:3
    for(let j=0;j<runs;j++){
      const bias=2*j/(runs-1)-1
      const path:Point[]=[]
      const length=reach*(j===1?1:.39+.46*r())
      const count=length>.72?13:length>.4?10:8
      const drape=.243+r()*.039
      for(let k=0;k<=count;k++){
        const t=k/count,hanging=Math.max(0,(t-.31)/.69)
        const px=bias*(.065+.134*t+.068*hanging)+.043*sin(8.22*t+2.31*j)
        const py=.194+.166*sin(Math.min(1,t/.43)*PI)
        const p:Point=[px*size,y+py*size-hanging*length,
          (.017+.021*sin(t*7+j*1.48))*size+drape*Math.min(1,t/.33)]
        path.push(p)
        if(!k)continue
        const sign=(k+j)%2?1:-1
        const len=(.153+.064*r())*(1-.375*hanging)*size
        const tip:Point=[p[0]+sign*len*.187,p[1]+len*.068,p[2]+.018]
        stems.rod(0x49602a,p,tip,.0026*size,.0017*size,3)
        pothos(leaves,r,tip,len,sign*(.37+1.09*r()),.27+.79*r(),gold)
      }
      stems.tube(0x39472a,path,[.0037*size],3)
    }
  }
  if(garden){
    bracket(parent,m,4.804,2.624,-4.929,side,lush?1.064:.74)
    grow(4.804,2.624,-4.972,side,1.17,m.ceramic,1.022)
    grow(4.804,2.624,-4.638,side,.87,m.accent,.468,true)
    if(lush){
      grow(4.804,2.624,-5.295,side,.79,m.panels,.715)
      bracket(parent,m,4.804,2.69,-1.842,side,.757)
      grow(4.804,2.69,-1.993,side,.917,m.ceramic,.671,true)
      grow(4.804,2.69,-1.652,side,1.115,m.panels,.978)
      bracket(parent,m,1.423,2.721,-7.805,0,.527)
      grow(1.467,2.721,-7.805,0,1.092,m.accent,.852)
    }
    bracket(parent,m,-1.425,2.662,-7.805,0,.521)
    grow(-1.474,2.662,-7.805,0,1.075,m.panels,.947)
  }
  grow(4.866,sill,-5.689,side,.562,m.ceramic,.348)
  grow(2.754,sill,-7.869,0,.55,m.ceramic,.292)
  const geometry=old??new T.Group()
  if(!old){
    const material=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.51})
    stems.draw(geometry,'window vine stems',new T.MeshLambertMaterial())
    leaves.draw(geometry,'window ivy',material,true)
    material.envMapIntensity=1.08
    material.fog=true
    for(const mesh of geometry.children)mesh.userData.shared=true
    vines.set(key,geometry)
  }
  parent.add(geometry.clone())
}
