import * as T from 'three'
import {box,cyl,group,mat,shape,type Point} from './build'

const {abs,sin,cos,exp}=Math
const fold=(a:number)=>exp(-a*a)
const rows=[0,.019,.054,.079,.12,.19,.29,.39,.49,.575,.653,.738,.815,.88,.94,.983,1]
const columns=[-1,-.969,-.875,-.768,-.576,-.384,-.192,0,.192,.384,.576,.768,.875,.969,1]
const sides=[-1,-.54,-.1,0,.1,.54,1]

// Counter pouches have a flat bottom, two folded gussets and a wire
// tin tie around the upper lip. All positions are in meters. Use the same
// grid for the adhesive label as the paper underneath it.
export function counterRoast(label:T.Material,foil:T.Material,dark:T.Material,
  pale:T.MeshStandardMaterial,kraft:T.MeshStandardMaterial){
  const wrap=mat(0xffffff,.82)
  wrap.vertexColors=true
  return function pouch(parent:T.Group,x:number,y:number,z:number,yaw:number,height:number,light:boolean){
    const g=group(parent,x,y,z,yaw)
    g.scale.y=height/.246
    const seed=13.1*x
    const surface=light?pale:kraft
    const paper=surface.color.clone().multiplyScalar(.94+.055*sin(seed*4.13))
    const slant=.023*sin(seed+1.5)
    const body=(side:number,u:number,v:number):Point=>{
      const edge=abs(u)
      const base=fold((v-.066)*16)
      const peak=T.MathUtils.smoothstep(v,.659,.994)
      const end=v**4
      const w=.063+.004*peak-.0047*base+.0012*sin(12*v+seed)*sin(v*Math.PI)
      const crease=.00145*sin(21*u+9*v+seed)+.0011*cos(38*u-4*v+seed)
      const crinkle=.0019*sin(43*v+u*7+seed)*edge**3+.0011*cos(11*u-6*v)
      const dart=.0047*fold(19*(v-.225+.138*edge))+.0052*fold(22*(v-.662-.152*edge))
      const depth=.043-.004*edge**4-.005*edge**21
      const top=.003*(1-peak)+.0045*peak
      const bulge=(depth-.004*base+crease+crinkle-dart*edge)*(1-peak)
      return [w*u-.0025*end*sin(seed),.221*v+slant*u*w*end+.0028*(1-v)**17*edge**6,
        side*(top+bulge)+.0017*sin(v*15+seed)+.002*cos(seed+u*6)*end]
    }
    const part=(xs:number[],ys:number[],position:(a:number,b:number)=>Point,
      tint?:(a:number,b:number)=>number)=>{
      const mesh=new T.PlaneGeometry(1,1,xs.length-1,ys.length-1)
      const {position:p,uv}=mesh.attributes
      const colors:number[]=[]
      ys.forEach((v,j)=>xs.forEach((u,i)=>{
        const index=(ys.length-1-j)*xs.length+i
        p.setXYZ(index,...position(u,v))
        uv.setXY(index,(u-xs[0])/(xs.at(-1)!-xs[0]),(v-ys[0])/(ys.at(-1)!-ys[0]))
        if(tint){
          const amount=tint(u,v)
          colors[3*index]=amount*paper.r
          colors[3*index+1]=amount*paper.g
          colors[3*index+2]=amount*paper.b
        }
      }))
      if(tint)mesh.setAttribute('color',new T.Float32BufferAttribute(colors,3))
      mesh.computeVertexNormals()
      shape(g,mesh,tint?wrap:label)
    }
    for(const s of [-1,1]){
      part(columns,rows,(u,v)=>body(s,u*s,v),(u,v)=>
        1-.21*abs(u)**12-.21*fold((v-.05)*24)-.32*fold((v-.96)*32)-.54*fold(v*59)
          +.029*sin(13*u+19*v+seed)-.1*fold(29*(v-.225+.138*abs(u))))
      // The outer edges of each gusset meet the front and back. The
      // middle of the panel presses inward where the wire closes.
      part(sides,rows,(u,v)=>{
        const a=body(-1,s,v),b=body(1,s,v)
        const pinch=.006+.019*T.MathUtils.smoothstep(v,.6,.956)+.006*fold((v-.09)*12)
        return [a[0]-s*pinch*(1-abs(u)),a[1],T.MathUtils.lerp(a[2],b[2],.5-s*u*.5)]
      },(u,v)=>.97-(1-abs(u))*(.21+.44*v))
    }
    part(columns,sides,(u,v)=>{
      const a=body(-1,u,0),b=body(1,u,0)
      return [a[0]-.006*u**7*(1-abs(v)),a[1],T.MathUtils.lerp(a[2],b[2],.5+v*.5)]
    },()=>.53)
    part(columns.slice(3,-3),rows.slice(4,10),(u,v)=>{
      const p=body(1,u,v)
      p[2]+=.00054
      return p
    })
    const tie=group(g,-.0025*sin(seed),.227,.0017*sin(15+seed))
    tie.rotation.z=slant
    box(tie,surface,0,0,0,.136,.027,.014,.002)
    box(tie,foil,0,-.005,.008,.133,.0056,.002)
    for(const s of [-1,1]){
      box(tie,foil,s*.067,-.005,0,.002,.0056,.017)
      box(tie,foil,s*.058,-.005,-.008,.019,.0056,.002)
    }
    // Pressure-release valve just above the label. The welded flange
    // follows the slope of the bag at the shoulder.
    const hole=group(g,...body(1,0,.667))
    hole.rotation.x=-.071
    const ring=(m:T.Material,r:number,z:number,h:number)=>{
      cyl(hole,m,0,0,z,r,h,r,14).rotation.x=Math.PI/2
    }
    ring(surface,.009,.00062,.0024)
    ring(dark,.0067,.00192,.0007)
    ring(surface,.006,.00231,.00064)
    for(const s of [-1,0,1])cyl(hole,dark,s*.0021,0,.00278,.0006,.0004,.0006,6).rotation.x=Math.PI/2
  }
}
