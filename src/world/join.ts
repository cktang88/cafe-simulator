import {BufferAttribute,BufferGeometry,Matrix3,type Matrix4} from 'three'
import {mergeAttributes} from 'three/addons/utils/BufferGeometryUtils.js'

// Static fixtures use a single material per draw. Pack their indices once
// and transform vertices in the destination. This keeps a second room's
// worth of temporary meshes and JS index arrays out of the loading path.
export function join(parts:BufferGeometry[],transforms?:Matrix4[]){
 if(!parts.length||parts.some(g=>Object.keys(g.morphAttributes).length))return
 const first=parts[0].attributes
 const names=['position','normal','uv','color']
 const out=new BufferGeometry()
 for(const name of names){
   if(parts.some(g=>!!g.attributes[name]!==!!first[name]))return
   if(!first[name])continue
   const attr=mergeAttributes(parts.map(g=>g.attributes[name] as BufferAttribute))
   if(!attr)return
   if((name==='position'||name==='normal')&&attr.itemSize!==3)return
   out.setAttribute(name,attr)
 }
 const {position,normal}=out.attributes
 const count=parts.reduce((n,g)=>n+(g.index??g.attributes.position).count,0)
 // 0xffff is reserved for primitive restart in a WebGL2 short index.
 const indices=position.count>65535?new Uint32Array(count):new Uint16Array(count)
 const rotation=new Matrix3()
 let vertex=0,index=0
 for(let j=0;j<parts.length;j++){
   const g=parts[j],n=g.attributes.position.count
   if(g.index){
     const source=g.index.array
     for(let i=0;i<source.length;i++)indices[index++]=vertex+source[i]
   }else{
     for(let i=0;i<n;i++)indices[index++]=vertex+i
   }
   if(transforms){
     const matrix=transforms[j]
     const start=3*vertex,end=start+3*n
     new BufferAttribute(position.array.subarray(start,end),3,position.normalized).applyMatrix4(matrix)
     if(normal)new BufferAttribute(normal.array.subarray(start,end),3,normal.normalized)
       .applyNormalMatrix(rotation.getNormalMatrix(matrix))
   }
   vertex+=n
 }
 out.setIndex(new BufferAttribute(indices,1))
 return out
}
