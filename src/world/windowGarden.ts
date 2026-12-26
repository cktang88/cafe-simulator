import * as T from 'three'
import {box,group,lathe,random,rod,vec,type Point} from './build'
import type {Palette} from './interior'
import {branchingVeins,translucentLeaves} from './plantDetails'
import {Leaflets} from './leaflets'
import {StreetMesh} from './streetMesh'
import {dressed} from './windowDressing'

const {PI,sin,cos}=Math
const side=-PI/2
const ivy=[0x385832,0x285731,0x355f3f,0x496d3a,0x66913e,0x415a2a,0x6c8941,0x345337]
const lime=[0x91a350,0x65813f,0x456930,0xb7be69,0x6b8f38]

type Place=(p:Point)=>T.Vector3

// The sides fold along the midrib and curl back into a heart-shaped base.
// A runner hangs, a new shoot opens toward the light. Angles are in the
// shelf frame, with +Z pointing away from the window.
export function pothos(mesh:Leaflets,r:()=>number,p:Point,len:number,dir:number,pitch:number,gold:boolean,place:Place) {
  const shades=gold?lime:ivy
  const color=new T.Color(shades[Math.floor(r()*shades.length)]).multiplyScalar(1.15+r()*.356)
  const w=.29+r()*.132,twist=(r()-.5)*1.23
  mesh.add(color,(t,sign)=>{
    const bend=sin(t*PI)
    const f=t+(t>0&&t<=.25?-.181*Math.abs(sign):0)
    const x=w*Math.pow(bend,.68)*(1.31-.828*t)*sign
    const height=.17*bend-.33*Math.abs(x)+x*twist*t
    const y=-f*cos(pitch)+height*sin(pitch)
    const z=f*sin(pitch)+height*cos(pitch)
    return place([p[0]+len*(z*sin(dir)+x*cos(dir)),p[1]+len*y,p[2]+len*(z*cos(dir)-x*sin(dir))])
  })
}

// Young blades stand up in the middle of the rosette. Older ones roll
// outwards, twisting around the cream stripe and bending under their weight.
function spiderPlant(mesh:Leaflets,place:Place,soil:number,r:()=>number){
  const green=new T.Color(0x316929),stripe=new T.Color(0xaabd68)
  for(let i=0;i<26;i++){
    const age=i/25,angle=i*2.39996+.49*r()
    const u=sin(angle),w=cos(angle)
    const reach=.063+.151*age+r()*.09
    const apex=.04+.069*age+.061*r(),rise=.182-.261*age+.057*r()
    const twist=(r()-.5)*3.82,width=.008+.008*r()
    const midrib=i%4?stripe:green.clone().lerp(stripe,.36)
    mesh.add(green,(t,s)=>{
      const spread=reach*(.115+.885*Math.pow(t,1.083))
      const turn=twist*(.76*t+.16)
      const margin=width*s*Math.pow(sin((.125+.875*t)*PI),.428)
      const cross=margin*cos(turn)
      const x=spread*u+cross*w
      const y=soil+apex*sin(PI*t)+rise*t+margin*sin(turn)+.206*Math.abs(margin)
      const z=(spread*w-cross*u)*(w<0?.145:.796)
      return place([x,y,z])
    },10,midrib)
  }
}

// Opposite, cupped leaves on a fleshy red stem. Keep the plant shallow
// against the glass. Its longest shoots lean into the room.
function peperomia(mesh:Leaflets,stems:StreetMesh,place:Place,soil:number,r:()=>number){
  const dark=new T.Color(0x18482f),newLeaf=new T.Color(0x83a838)
  for(let j=0;j<4;j++){
    const a=j*2.39996
    const tip:Point=[.072*sin(a),soil+.218-.034*j,.029*cos(a)]
    stems.rod(0x7d5633,[0,soil,0],tip,.0048,.0024,4)
    for(let i=0;i<6;i++){
      const t=(i+2)/7,angle=a+i*2.72
      const u=sin(angle),w=cos(angle)
      const size=.066+r()*.043,pitch=.64*t-.151+r()*.432
      const green=dark.clone().lerp(newLeaf,t*r()*.53)
      mesh.add(green,(tLeaf,s)=>{
        const f=.5-.5*cos(PI*tLeaf)
        const lip=sin(PI*f)
        const margin=s*.409*Math.pow(lip,.49)*(.516+.706*f)
        return place([
          t*tip[0]+size*(f*u+margin*w),
          soil+t*(tip[1]-soil)+size*(pitch*f+.061*lip-.568*sin(angle)*margin-.098*f*f+.296*Math.abs(margin)),
          t*tip[2]+size*(f*w-margin*u)*(w<0?.268:.732),
        ])
      },6)
    }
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
  const cloth=dressed(m.design)
  const key=(lush?'botanical':m.design.foliage)+(cloth?'-dressed':'')
  const old=vines.get(key)
  const stems=new StreetMesh(),leaves=new Leaflets(4),r=random(72)

  function plant(x:number,y:number,z:number,a:number,size:number,finish:T.Material){
    const pot=group(parent,x,y,z,a)
    pot.scale.setScalar(size)
    lathe(pot,finish,[[.079,0],[.094,.007],[.099,.023],[.125,.19],
      [.131,.199],[.13,.209],[.119,.209],[.116,.179]],y===sill?16:12)
    const soil=y+size*.193
    if(y===sill){
      lathe(pot,m.accent,[[.101,.004],[.12,.017],[.115,.021],[.096,.009]],14)
    }
    const place:Place=([u,v,w])=>vec(x+u*cos(a)+w*sin(a),v,z+w*cos(a)-u*sin(a))
    if(!old){
      stems.frame(x,z,a)
      stems.revolve(0x2b1b0d,[[size*.119,soil],[.001,soil+.004]],11)
      if(y===sill)stems.revolve(0x654226,[[size*.106,y],[size*.116,y+.009*size]],14)
    }
    return {place,soil}
  }
  function grow(x:number,y:number,z:number,a:number,size:number,finish:T.Material,reach:number,fan=false){
    const {place}=plant(x,y,z,a,size,finish)
    if(old)return
    const gold=finish===m.accent
    // Young leaves open above the rim. Older vines spill over the edge.
    const shoots=fan?(lush?12:11):7
    for(let j=0;j<shoots;j++){
      const phase=j*2.398,k=sin(phase),l=cos(phase)
      const tip:Point=[.146*k*size,y+(.257+r()*.175)*size,.072*l*size]
      stems.rod(0x54703a,[.064*k*size,y+.189*size,.043*l*size],tip,.003,.0019,3)
      pothos(leaves,r,tip,(.148+r()*.108)*size,k*1.58,1.36+r()*.99,gold,place)
    }
    const runs=fan?2:reach>.7?4:3
    for(let j=0;j<runs;j++){
      const bias=2*j/(runs-1)-1
      const path:Point[]=[]
      const length=reach*(j===1?1:.39+.46*r())
      const count=length>.72?13:length>.4?10:8
      const drape=(y===sill?.129:.243)+r()*.039
      for(let k=0;k<=count;k++){
        const t=k/count,hanging=Math.max(0,(t-.31)/.69)
        const wind=sin(9.64*t+2.31*j+x+z)
        const px=bias*(.065+.112*t+.085*hanging)+(.024+.046*hanging)*wind
        const py=.194+.166*sin(Math.min(1,t/.43)*PI)
        const p:Point=[px*size,y+py*size-hanging*length,
          (.017+.021*sin(t*7+j*1.48))*size+drape*Math.min(1,t/.33)]
        path.push(p)
        if(!k)continue
        const sign=(k+j)%2?1:-1
        const len=(.153+.064*r())*(1-.375*hanging)*size
        const tip:Point=[p[0]+sign*len*.161,p[1]+len*.073,p[2]+.018]
        stems.rod(0x49602a,p,tip,.0026*size,.0017*size,3)
        pothos(leaves,r,tip,len,sign*(.37+1.08*r())+wind*.14,.24+.76*r(),gold,place)
      }
      stems.tube(0x39472a,path,[.0037*size],3)
    }
  }
  if(garden){
    bracket(parent,m,4.804,2.624,-4.929,side,lush?1.064:.74)
    grow(4.804,2.624,-4.972,side,1.17,m.ceramic,.781)
    grow(4.804,2.624,-4.638,side,.87,m.accent,.468,true)
    if(lush){
      grow(4.804,2.624,-5.295,side,.79,m.panels,.715)
      bracket(parent,m,4.804,2.69,-1.842,side,.757)
      grow(4.804,2.69,-1.993,side,.917,m.ceramic,.671,true)
      grow(4.804,2.69,-1.652,side,1.115,m.panels,.836)
      bracket(parent,m,1.423,2.721,-7.805,0,.527)
      grow(1.467,2.721,-7.805,0,1.092,m.accent,.852)
    }
    bracket(parent,m,-1.425,2.662,-7.805,0,.521)
    grow(-1.474,2.662,-7.805,0,1.075,m.panels,.826)
  }
  const depth=cloth?.18:.145,size=cloth?.42:.587
  grow(5-depth,sill,-5.689,side,size,m.ceramic,.348)
  grow(2.754,sill,-8+depth,0,size,m.ceramic,.292)
  if(garden){
    const spider=plant(5-depth,sill,-4.257,side,size,m.ceramic)
    if(!old)spiderPlant(leaves,spider.place,spider.soil,r)
    const rubber=plant(5-depth,sill,-3.963,side,size*.891,m.panels)
    if(!old)peperomia(leaves,stems,rubber.place,rubber.soil,r)
  }
  const geometry=old??new T.Group()
  if(!old){
    stems.draw(geometry,'window vine stems',new T.MeshLambertMaterial())
    const ivy=leaves.draw(geometry,'window ivy',branchingVeins(),.594)
    translucentLeaves(ivy.material)
    for(const mesh of geometry.children)mesh.userData.shared=true
    vines.set(key,geometry)
  }
  parent.add(geometry.clone())
}
