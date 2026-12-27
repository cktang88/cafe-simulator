import {BoxGeometry,BufferAttribute,BufferGeometry,Vector3} from 'three'

// A cabinet rail, bent seat and steel switch differ in size, but their
// fillets use the same angular samples. Compute the unit normals, arc
// fractions and face directions once per tessellation. Vertex order and
// UV seams match Three's RoundedBoxGeometry, including the baked light.
type Detail=1|2
const profiles=new Map<Detail,ReturnType<typeof profile>>()

function profile(detail:Detail){
 const steps=2*detail+1
 const base=new BoxGeometry(1,1,1,steps,steps,steps).toNonIndexed()
 const {position,normal}=base.attributes
 // U and V axes, then their reversals, in Three's +X -X +Y -Y +Z -Z order.
 const directions=[[2,1,0,1],[2,1,1,1],[0,2,1,0],[0,2,1,1],[0,1,1,1],[0,1,0,1]]
 const weights=new Float64Array(3*position.count)
 const signs=new Int8Array(weights.length)
 const edges:{axis:number;positive:boolean;angle:number;flip:number}[]=[]
 const v=new Vector3(),face=new Vector3(),flat=new Vector3()
 for(let i=0;i<position.count;i++){
   v.fromBufferAttribute(position,i)
   face.fromBufferAttribute(normal,i)
   for(let k=0;k<3;k++){
     const x=v.getComponent(k)
     const sign=signs[3*i+k]=Math.sign(x)
     v.setComponent(k,x-sign*(.5/steps))
   }
   v.normalize()
   // Retain doubles until after scaling for the final vertex buffer.
   v.toArray(weights,3*i)
   normal.setXYZ(i,v.x,v.y,v.z)
   const axes=directions[Math.floor(i/(6*steps*steps))]
   for(let k=0;k<2;k++){
     const axis=axes[k]
     flat.copy(v).setComponent(axes[1-k],0).normalize()
     edges.push({axis,positive:flat.getComponent(axis)>0,angle:1-flat.angleTo(face)/(Math.PI/4),flip:axes[k+2]})
   }
 }
 return {normal,groups:base.groups,weights,signs,edges}
}

export function rounded(w:number,h:number,d:number,r:number,detail:Detail=1){
 if(!profiles.has(detail))profiles.set(detail,profile(detail))
 const {normal,groups,weights,signs,edges}=profiles.get(detail)!
 r=Math.min(w*.5,h*.5,d*.5,r)
 const half=[w*.5-r,h*.5-r,d*.5-r]
 const arc=Math.PI*r/2,center=half.map(x=>Math.max(2*x,0))
 const fillet=center.map(c=>.5*arc/(arc+c))
 const span=center.map(c=>c/(arc+c))
 const xyz=new Float32Array(weights.length),uv=new Float32Array(edges.length)
 for(let i=0;i<xyz.length;i++)xyz[i]=half[i%3]*signs[i]+weights[i]*r
 for(let i=0;i<uv.length;i++){
   const {axis,angle,positive,flip}=edges[i]
   const t=positive?angle*fillet[axis]:span[axis]+fillet[axis]+fillet[axis]*(1-angle)
   uv[i]=flip?1-t:t
 }
 const out=new BufferGeometry()
 out.setAttribute('position',new BufferAttribute(xyz,3))
 out.setAttribute('normal',normal.clone())
 out.setAttribute('uv',new BufferAttribute(uv,2))
 for(const {start,count,materialIndex} of groups)out.addGroup(start,count,materialIndex)
 return out
}
