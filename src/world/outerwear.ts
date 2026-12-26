import * as T from 'three'
import {cotton} from './textiles'

const {sin,cos,PI}=Math
const smooth=T.MathUtils.smoothstep
type Weights=[number,number,number]
type Cut=(u:number,v:number)=>[T.Vector3,Weights,number]

// Measurements in the female A-pose, with ease for an underlying top.
// Each row is height, half-width and the front and back of the garment.
const pattern=[
  [.976,.190,.129,-.169],[1.034,.181,.128,-.155],[1.116,.162,.122,-.151],
  [1.182,.155,.118,-.145],[1.251,.163,.123,-.155],[1.316,.174,.114,-.163],
  [1.371,.178,.084,-.166],[1.419,.171,.047,-.159],[1.45,.128,.023,-.146],
  [1.466,.078,-.002,-.139],
]

export function fieldJacket(body:T.SkinnedMesh) {
  // Omit the covered short sleeves and torso. This prevents the base
  // shirt from breaking through the shoulders when a visitor gestures.
  const src=body.geometry,coords=src.getAttribute('position'),tris=src.index
  if(tris){
    const keep:number[]=[]
    const covered=(i:number)=>{
      const x=Math.abs(coords.getX(i)),y=coords.getY(i)
      return x<.486 && y>1.015 && (x>.048 || y<1.399 || coords.getZ(i)<-.084)
    }
    for(let i=0;i<tris.count;i+=3){
      const a=tris.getX(i),b=tris.getX(i+1),c=tris.getX(i+2)
      if(!(covered(a)&&covered(b)&&covered(c)))keep.push(a,b,c)
    }
    src.setIndex(keep)
  }
  const points:number[]=[],uv:number[]=[],rgb:number[]=[],index:number[]=[]
  const bones:number[]=[],weights:number[]=[]
  const joint=(name:string)=>body.skeleton.bones.findIndex(b=>b.name===name)
  const pelvis=joint('Pelvis'),waist=joint('Spine'),mid=joint('Spine1'),chest=joint('Spine2')
  const base=new T.Color(0xa86234),shadow=new T.Color(0x63301e),thread=new T.Color(0xc7985d)
  const button=new T.Color(0x563525)
  const frame=(y:number):Weights=>y<1.083?[pelvis,waist,smooth(y,.924,1.068)]
    :y<1.22?[waist,mid,smooth(y,1.1,1.22)]:[mid,chest,smooth(y,1.236,1.37)]

  function cut(w:number,h:number,color:T.Color,fn:Cut) {
    const start=points.length/3
    for(let j=0;j<=h;j++)for(let i=0;i<=w;i++){
      const [p,[a,b,t],value]=fn(i/w,j/h)
      points.push(p.x,p.y,p.z)
      uv.push((p.x+.71*p.z)*5.3,(p.y-.42*p.z)*5.3)
      rgb.push(value*color.r,value*color.g,value*color.b)
      bones.push(a,b,0,0)
      weights.push(1-t,t,0,0)
      if(i&&j){
        const k=start+j*(w+1)+i
        index.push(k-w-2,k-w-1,k,k-w-2,k,k-1)
      }
    }
  }
  function torso(a:number,y:number,offset=0):ReturnType<Cut>{
    let k=1
    while(k<pattern.length-1 && pattern[k][0]<y)k++
    const l=pattern[k-1],r=pattern[k]
    const q=(y-l[0])/(r[0]-l[0])
    const w=l[1]+q*(r[1]-l[1])
    const f=l[2]+q*(r[2]-l[2]),b=l[3]+q*(r[3]-l[3])
    const wrinkle=.0032*sin(14*a+7*y)+.0026*cos(19*a-9*y)+.002*cos(y*48+a*3)
    const depth=offset+wrinkle
    const p=new T.Vector3((w+depth)*sin(a),y+.003*cos(7*a),.5*(f+b)+(.5*(f-b)+depth)*cos(a))
    p.y-=.069*Math.max(0,cos(a))**5*smooth(y,1.311,1.461)
    // Ease over the bust and keep the center placket straight.
    p.z+=Math.max(0,cos(a))*sin(a)**2*.049*smooth(y,1.154,1.25)
    return [p,frame(y),1.08+wrinkle*23]
  }

  cut(30,19,base,(u,v)=>torso(u*PI*2,.976+.49*v))
  cut(32,2,base,(u,v)=>torso(u*PI*2,.976+.027*v,.0038))
  cut(32,1,thread,(u,v)=>torso(u*PI*2,.982+.0018*v,.006))
  cut(3,19,base,(u,v)=>torso(-.128+.211*u,.976+.475*v,.0058))
  cut(1,17,shadow,(u,v)=>torso(.081+.016*u,.98+.448*v,.008))
  for(let row=0;row<6;row++){
    const y=1.019+.076*row
    const [p]=torso(-.022,y,.01)
    cut(8,4,button,(u,v)=>{
      const a=u*PI*2,q=v*PI
      const pin=new T.Vector3(.0078*cos(a)*sin(q),.0078*sin(a)*sin(q),.003*cos(q)).add(p)
      return [pin,frame(y),.86+.61*cos(q)]
    })
  }
  for(const sign of [-1,1]){
    // Double-stitched slanted side pockets.
    for(const [edge,height,d,color] of [[0,.022,.005,base],[.001,.002,.007,thread],[.021,.003,.006,shadow]] as const){
      cut(9,1,color,(u,v)=>torso(sign*(.39+.471*u),1.022+.112*u+edge+height*v,d))
    }
    const prefix=sign===1?'L':'R'
    const upper=joint(prefix+'UpperArm'),fore=joint(prefix+'Forearm')
    const anchor=(i:number)=>body.skeleton.bones[i].getWorldPosition(new T.Vector3())
    const shoulder=anchor(upper),elbow=anchor(fore),wrist=anchor(joint(prefix+'Hand'))
    const top=elbow.clone().sub(shoulder),bottom=wrist.clone().sub(elbow)
    const v1=new T.Vector3(),v2=new T.Vector3(),normal=new T.Vector3()
    const radius=(t:number)=>.077-.036*smooth(t,.064,.975)+.006*smooth(t,.38,.56)*(1-smooth(t,.56,.91))
    function sleeve(u:number,t:number,d:number):ReturnType<Cut>{
      const a=u*PI*2
      const p=t<.5?shoulder.clone().addScaledVector(top,t*2):elbow.clone().addScaledVector(bottom,2*t-1)
      normal.copy(top).lerp(bottom,smooth(t,.34,.67)).normalize()
      v1.set(normal.y,-normal.x,0).normalize()
      v2.crossVectors(v1,normal)
      const ridge=cos(38*t+3*sin(a))+.49*sin(7*a+14*t)
      const size=radius(t)*Math.sqrt(smooth(t,-.18,.026))+d+.0033*ridge
      p.addScaledVector(v1,size*cos(a)).addScaledVector(v2,size*sin(a))
      const skin:Weights=t<.22?[chest,upper,smooth(t,-.127,.14)]:[upper,fore,smooth(t,.413,.58)]
      return [p,skin,1.07+.107*ridge]
    }
    cut(14,17,base,(u,v)=>sleeve(u,-.164+v*1.128,0))
    cut(14,3,base,(u,v)=>sleeve(u,.887+.089*v,.0038))
    cut(14,1,thread,(u,v)=>sleeve(u,.951+.004*v,.0056))
    cut(14,1,shadow,(u,v)=>sleeve(u,.976,-.027*v+.0038))
  }
  const geometry=new T.BufferGeometry()
  geometry.setIndex(index)
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(bones,4))
  geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  geometry.computeVertexNormals()
  const fabric=cotton()
  const material=new T.MeshStandardMaterial({
    map:fabric,bumpMap:fabric,bumpScale:.00042,vertexColors:true,roughness:.864,side:T.DoubleSide,
  })
  material.name='waxed cotton'
  const mesh=new T.SkinnedMesh(geometry,material)
  mesh.name='field jacket'
  mesh.bind(body.skeleton,body.bindMatrix)
  return mesh
}
