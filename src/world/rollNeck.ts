import * as T from 'three'
import {cotton} from './textiles'

// Section through the folded neck of a rib-knit sweater. Sample the
// underside, turned edge and outside in one continuous piece. Heights vary
// around the neck to follow the shoulder line and settle below the chin.
// Entries are half-width, centre-front and back depth, front and back height.
const rows=[
  [.118,.077,-.134,1.243,1.406],
  [.115,.107,-.138,1.283,1.423],
  [.104,.104,-.139,1.312,1.432],
  [.094,.083,-.141,1.337,1.444],
  [.086,.062,-.140,1.365,1.457],
  [.075,.044,-.136,1.402,1.48],
  [.064,.022,-.128,1.442,1.496],
  [.061,.016,-.121,1.462,1.511],
  [.065,.02,-.127,1.47,1.517],
  [.073,.03,-.135,1.468,1.518],
  [.077,.038,-.143,1.454,1.51],
  [.084,.046,-.146,1.43,1.498],
  [.091,.063,-.151,1.403,1.48],
  [.096,.070,-.153,1.385,1.465],
  [.093,.069,-.151,1.379,1.46],
  [.078,.045,-.134,1.382,1.454],
]

export function rollNeck(body:T.SkinnedMesh,coat:boolean){
  const points:number[]=[],uv:number[]=[],color:number[]=[],index:number[]=[]
  const bones:number[]=[],weights:number[]=[]
  const joint=(name:string)=>body.skeleton.bones.findIndex(b=>b.name===name)
  const mid=joint('Spine1'),chest=joint('Spine2'),neck=joint('Neck')
  const {sin,cos,PI}=Math
  const around=84
  for(const [j,[radius,front,back,low,high]] of rows.entries()){
    const bottom=1-T.MathUtils.smoothstep(low,1.324,1.46)
    const width=radius+(coat?.015:-.022)*bottom
    const rear=back+.021*bottom
    for(let i=0;i<=around;i++){
      const u=i/around,a=2*PI*u,f=.5+.5*cos(a)
      const rib=cos(42*a),wrinkle=.002*sin(7*a+j*.45)+.0018*sin(4*a-j*.2)
      const ease=.0006*rib+wrinkle
      const y=high+(low-high)*f*f+.004*sin(3*a+j*.3)+.003*sin(a)
      // The canvas coat buttons up high in front, while the lighter knit
      // has an open V. Tuck the hem below the neckline on both sides.
      const depth=front-(coat?.034:.003)*(1-T.MathUtils.smoothstep(y,1.335,1.385))
      points.push((width+ease)*sin(a),y,rear+(depth-rear)*f+ease*cos(a))
      uv.push(6*u,j*.09)
      const shade=(.95+.134*rib+14*wrinkle)*(j<5?.72:j>13?.73:1)
      color.push(shade,shade,shade)
      const upper=y>1.378
      const blend=upper?.38*T.MathUtils.smoothstep(y,1.378,1.5):T.MathUtils.smoothstep(y,1.23,1.378)
      bones.push(upper?chest:mid,upper?neck:chest,0,0)
      weights.push(1-blend,blend,0,0)
      if(i&&j){
        const k=points.length/3-1
        index.push(k-around-2,k-around-1,k,k-around-2,k,k-1)
      }
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(color,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(bones,4))
  geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  const material=new T.MeshStandardMaterial({color:0xd9cdb7,vertexColors:true,map:cotton(),roughness:.935,side:T.DoubleSide})
  const mesh=new T.SkinnedMesh(geometry,material)
  mesh.name='roll neck'
  mesh.visible=false
  mesh.bind(body.skeleton,body.bindMatrix)
  return mesh
}
