import * as T from 'three'
import {cotton} from './textiles'

const {sin,cos,PI}=Math
type Vertex=[number,number,number,number]

// A newsboy cap with a dipped peak, or a knitted cap with a folded cuff.
// The anchors use the source head's bind coordinates, in meters.
export function headwear(body:T.SkinnedMesh,knit:boolean) {
  const points:number[]=[],uv:number[]=[],color:number[]=[],index:number[]=[]
  const bone:number[]=[],weight:number[]=[]
  const head=body.skeleton.bones.findIndex(b=>b.name==='Head')
  const dye=new T.Color(knit?0x98743b:0x635d49)
  function patch(n:number,m:number,at:(u:number,t:number)=>Vertex){
    const start=points.length/3
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      const [x,y,z,shade]=at(i/n,j/m)
      points.push(x,y,z)
      uv.push(8.2*(x+.77*z),8.2*(y-.6*z))
      color.push(shade*dye.r,shade*dye.g,shade*dye.b)
      bone.push(head,0,0,0)
      weight.push(1,0,0,0)
      if(i&&j){
        const k=start+j*(n+1)+i
        index.push(k-n-2,k-n-1,k,k-n-2,k,k-1)
      }
    }
  }
  if(knit){
    patch(48,13,(u,t)=>{
      const a=2*PI*u
      const size=Math.cos(1.565*t**1.92)
      const bunch=.0029*sin(7*a+t*2)+.002*sin(11*a+3*t)
      const inset=.0032*cos(6*a)
      return [size*(.104+bunch)*sin(a)-.009*t,
        1.675+.176*(1-(1-t)**1.32)+(.038*size+.004)*cos(a)*(1-t*t)+inset,
        .022+size*(.126+bunch)*cos(a)-.04*t*t,.91+19*bunch]
    })
    patch(88,5,(u,t)=>{
      const a=2*PI*u,rib=.002*cos(a*44)
      const fold=.003*sin(t*PI)
      return [(.109+rib+fold)*sin(a),1.677+.048*t+.038*cos(a)+.003*sin(3*a),
        .021+(.13+rib+fold)*cos(a),.94+.13*sin(PI*t)+rib*95]
    })
    // A small tan fold-over label above the temple.
    patch(5,4,(u,t)=>{
      const a=.62+.268*u
      return [.116*sin(a),1.68+.023*t+.038*cos(a),.021+.137*cos(a),1.63+.82*sin(t*PI)]
    })
  }else{
    const profile=[
      [.092,.113,1.685,.02],[.099,.121,1.689,.02],[.10,.123,1.709,.02],
      [.119,.144,1.726,.016],[.121,.139,1.747,.007],[.112,.124,1.774,.001],
      [.094,.102,1.804,-.004],[.068,.077,1.824,-.005],[.033,.042,1.836,-.005],
      [.001,.001,1.84,-.005],
    ]
    patch(48,profile.length-1,(u,t)=>{
      const [rx,rz,y,dz]=profile[Math.round(t*(profile.length-1))]
      const a=u*PI*2
      const seam=.5+.5*cos(8*a)
      const fold=1+.003*sin(13*a)-.039*seam**6
      const front=cos(a)*(.022-.036*T.MathUtils.smoothstep(t,.17,.91))*(1-t)
      return [rx*sin(a)*fold,y+front,.021+dz+rz*cos(a)*fold-.021*t-.031*Math.max(0,-cos(a))*(1-t)**2,
        (.89+.19*sin(t*PI)-.27*seam**6)*(t<.28?.62:1)]
    })
    for(const offset of [0,.004])patch(30,4,(u,t)=>{
      const a=(u-.5)*1.92
      const edge=(.075+.103*t)*cos(a)
      return [.106*sin(a),1.724-.016*t-.016*sin(a)**2-offset,.023+edge,.73-.37*t]
    })
    patch(32,1,(u,t)=>{
      const a=(u-.5)*1.92
      return [.106*sin(a),1.704+.004*t-.016*sin(a)**2,.023+.178*cos(a),.36]
    })
    patch(12,4,(u,t)=>[.009*sin(2*PI*u)*sin(PI*t),1.84+.004*cos(PI*t),-.005+.009*cos(2*PI*u)*sin(PI*t),.75])
  }
  const geo=new T.BufferGeometry()
  geo.setIndex(index)
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3))
  geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(bone,4))
  geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weight,4))
  // Rest the peak just above the brow. Raise it by about a centimetre
  // so the eyes are still readable when he turns at the pickup counter.
  if(!knit)geo.translate(0,-1.695,-.02).rotateX(-.061).translate(0,1.695,.02)
  geo.computeVertexNormals()
  const fabric=cotton()
  const m=new T.MeshStandardMaterial({vertexColors:true,map:fabric,bumpMap:fabric,bumpScale:.00041,roughness:.91,side:T.DoubleSide})
  m.name=knit?'rib knit':'tweed'
  const hat=new T.SkinnedMesh(geo,m)
  hat.name=knit?'wool cap':'newsboy cap'
  hat.bind(body.skeleton,body.bindMatrix)
  return hat
}
