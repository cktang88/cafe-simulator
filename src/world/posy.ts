import * as T from 'three'
import {group,lathe,random,shade,shape,vec} from './build'
import type {Palette} from './interior'

const {sin,cos,PI}=Math
const tau=2*PI

// Fold the cuttings along their veins. All leaves, discs, petals and stems
// share one vertex-coloured mesh, including the reverse side of each petal.
class Cuttings {
  private positions:number[]=[]
  private colors:number[]=[]
  private indices:number[]=[]
  private point(p:T.Vector3,c:T.Color,k:number){
    this.positions.push(p.x,p.y,p.z)
    this.colors.push(k*c.r,k*c.g,k*c.b)
  }
  blade(p:T.Vector3,d:T.Vector3,side:T.Vector3,n:T.Vector3,c:T.Color,cup:number,fold:number,leaf=false){
    const start=this.positions.length/3
    this.point(p,c,.5)
    for(const t of [.36,.75]){
      const width=leaf?sin(PI*t):t===.36?.584:1
      for(const s of [-1,0,1]){
        const q=p.clone().addScaledVector(d,t).addScaledVector(side,s*width)
        q.addScaledVector(n,cup*t*t+Math.abs(s)*fold)
        this.point(q,c,(.49+.66*t)*(s===0?(leaf?1.31:.911):s<0?1:.94))
      }
    }
    if(leaf){
      this.point(p.clone().add(d).addScaledVector(n,cup),c,1.13)
    }else{
      // A shallow, asymmetric notch and rolled edges on the ray florets.
      const irregularity=.05*sin(2.83*start)
      for(const edge of [-1,0,1]){
        const point=p.clone().addScaledVector(d,(edge?.994:.935)+edge*irregularity)
        point.addScaledVector(side,edge*.615)
        point.addScaledVector(n,cup+Math.abs(edge)*fold*.5)
        this.point(point,c,edge?1.19:1.054)
      }
    }
    this.indices.push(start,start+1,start+2,start,start+2,start+3,
      start+1,start+4,start+2,start+2,start+4,start+5,start+2,start+5,start+3,
      start+3,start+5,start+6)
    if(leaf)this.indices.push(start+4,start+7,start+5,start+5,start+7,start+6)
    else this.indices.push(start+4,start+7,start+5,start+5,start+7,start+8,
      start+5,start+8,start+6,start+6,start+8,start+9)
  }
  stem(c:T.Color,nodes:T.Vector3[],radii:number[],steps=4){
    const n=nodes[nodes.length-1].clone().sub(nodes[0]).normalize()
    const u=vec(1,0,0).cross(n).normalize(),v=u.clone().cross(n)
    const base=this.positions.length/3
    for(const [k,p] of nodes.entries()){
      for(let i=0;i<steps;i++){
        const a=tau*i/steps,r=radii[k]
        this.point(p.clone().addScaledVector(u,r*cos(a)).addScaledVector(v,r*sin(a)),c,.7+k*.15)
        if(!k)continue
        const j=base+k*steps+i,next=base+k*steps+(i+1)%steps
        this.indices.push(j-steps,j,next,next,next-steps,j-steps)
      }
    }
  }
  draw(vase:T.Group){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    geo.setIndex(this.indices)
    geo.computeVertexNormals()
    const m=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.731})
    const mesh=shape(vase,geo,m)
    mesh.name='cut flowers'
  }
}

function bloom(b:Cuttings,p:T.Vector3,n:T.Vector3,c:T.Color,scale:number,r:()=>number,full:boolean){
  const u=vec(1,0,0).cross(n).normalize(),v=u.clone().cross(n)
  const petals=full?10:6
  const radius=(full?.021:.016)*scale
  const tilt=full?.29:.57
  for(let k=0;k<petals;k++){
    const a=(k+.23*r())*tau/petals
    const radial=u.clone().multiplyScalar(cos(a)).addScaledVector(v,sin(a))
    const side=u.clone().multiplyScalar(-sin(a)).addScaledVector(v,cos(a))
    const color=c.clone().multiplyScalar(.79+.39*r())
    const len=radius*(.91+.22*r())
    b.blade(p,radial.multiplyScalar(len),side.multiplyScalar(len*(full?.251:.466)),n,color,
      (tilt-.24+.58*r())*len,.133*len)
  }
  const pollen=new T.Color(full?0xe79827:0xfab34d)
  b.stem(pollen,[p.clone().addScaledVector(n,-.002),p.clone().addScaledVector(n,.0034),
    p.clone().addScaledVector(n,.004)],[.002*scale,.0051*scale,.0001],8)
  const center=new T.Color(full?0x653719:0x9c481e)
  b.stem(center,[p.clone().addScaledVector(n,.003),p.clone().addScaledVector(n,.0041),
    p.clone().addScaledVector(n,.0052)],[.003*scale,.00365*scale,.0001],6)
}

function bouquet(parent:T.Group,m:Palette,seed:number,lip:number){
  const r=random(2107+seed*1737),b=new Cuttings()
  const foliage=[0x344721,0x617531,0x435629,0x668246,0x506338]
  const paper=new T.Color(m.design.paper).lerp(new T.Color(0xffefd3),.45)
  const accent=new T.Color(m.design.accent)
  const red=accent.r>accent.g*1.04
  const petals=m.design.motif==='botanical'?new T.Color(0xfffdf1).lerp(paper,.17)
    :red?accent.clone().lerp(new T.Color(0xec793e),.41):paper.clone().lerp(accent,.23)
  const count=4+seed%3
  const phase=r()*tau
  for(let i=0;i<count+2;i++){
    const a=i*2.39996+phase
    const green=new T.Color(foliage[(i*2+seed)%foliage.length])
    const leafy=i>=count
    const span=i===0?.016:leafy?.049:.047+.017*r()
    const height=lip+(i===0?.136:leafy?.103:.064+.048*r())
    const dx=cos(a),dz=sin(a)
    const end=vec(dx*span,height,dz*span*.55)
    const root=vec(.0068*dx,lip-.014,.0068*dz)
    const stem=[root,root.clone().lerp(end,.37),root.clone().lerp(end,.74),end]
    stem[1].y+=.012;stem[2].y+=.011
    b.stem(green,stem,[.00153,.00137,.00118,.001])
    for(let j=0;j<(leafy?3:2);j++){
      const at=j===0?root.clone().lerp(stem[1],.8):j===1?stem[1]:stem[2]
      const angle=a+(j%2?-1:1)*(.51+r()*1.11)
      const d=vec(cos(angle)*.91,.14+r()*.87,sin(angle)*.68).normalize()
      const len=.029+.029*r()
      const side=vec(-sin(angle),.39*r()-.18,cos(angle))
      const n=side.clone().cross(d).normalize()
      b.blade(at,d.multiplyScalar(len),side.multiplyScalar(len*(.135+.116*r())),n,green,-.012,.003,true)
    }
    if(leafy)continue
    const n=vec(dx,.264+.98*r(),dz).normalize()
    const full=(i+seed)%3!==0
    const hue=(i+seed)%4===2?paper:petals
    bloom(b,end,n,hue,full?.89+r()*.24:.72+r()*.25,r,full)
  }
  b.draw(parent)
}

// Three thrown profiles, all with a foot ring, contrasting slip and a deep
// mouth. The widest base stays under 85 mm even on the smaller café tables.
export function smallVase(parent:T.Group,m:Palette,x:number,y:number,z:number,seed:number,low=false,sides=20){
  const vase=group(parent,x,y,z)
  vase.name='bud vase'
  const type=low?0:seed%3
  const lip=[.092,.119,.104][type]
  const shoulder=type===1?.032:.042
  const neck=type===2?.024:.017
  const profile=[[.021,.002],[.021,0],[.026,0],[.027,.004],
    [shoulder*.89,.013],
    [shoulder*.93,.016],[shoulder,.037],[shoulder*.99,lip*.55],[shoulder*.85,lip*.69],
    [neck+.004,lip*.78],[neck,lip*.82],[neck,lip-.006],[neck+.002,lip-.003],[neck+.001,lip],
    [neck-.003,lip],[neck-.004,lip-.004],[neck-.004,lip-.015],[0,lip-.016]]
  const glaze=m.ceramic.clone()
  const body=lathe(vase,glaze,profile,sides)
  const attr=body.geometry.attributes.position
  const colors=new T.Float32BufferAttribute(new Float32Array(attr.count*3),3)
  const clay=new T.Color(0x865831)
  const base=new T.Color(m.design.ceramic)
  const slip=new T.Color(m.design.accent)
  glaze.vertexColors=true
  glaze.color.set(0xffffff)
  for(let i=0;i<attr.count;i++){
    const step=i%profile.length
    const c=step<4?clay:step===11||step===12||type===0&&step===5?slip:base
    // Gentle throwing marks in the glaze, keeping the foot entirely flat.
    const angle=tau*Math.floor(i/profile.length)/sides
    if(step>5&&step<=12)attr.setY(i,attr.getY(i)+.00052*sin(3*angle+step*.65))
    const k=step>=15?.16:step===13?1.1:.976+.031*cos(5*angle+step*2.7)
    colors.setXYZ(i,c.r*k,c.g*k,c.b*k)
  }
  body.geometry.setAttribute('color',colors)
  bouquet(vase,m,seed,lip)
  if(low){
    vase.scale.setScalar(.81)
    vase.rotation.y=-.47
  }
  shade(vase,0,0,0,.161,.158,.74,.34)
  return vase
}
