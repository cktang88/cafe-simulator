// Adjacent triangles often revisit the same short run of vertices. Store
// the change in vertex number, then group low and high bytes separately.
// The gzip stream stays small without changing the simplified mesh.
export const LOD_HEADER=0x31444f4c // LOD1
const delta=0x32444f4c // LOD2

export function packIndices(header:number[],parts:Uint16Array[]){
 const start=header.length*4
 const n=parts.reduce((sum,p)=>sum+p.length,0)
 const bytes=new Uint8Array(start+2*n)
 const words=new Uint32Array(bytes.buffer,0,header.length)
 words.set(header)
 words[0]=delta
 let prev=0,i=start
 for(const part of parts){
   for(const value of part){
     const change=value-prev
     bytes[i]=change
     bytes[n+i]=change>>8
     prev=value
     i++
   }
 }
 return bytes
}

export function readIndices(bytes:ArrayBuffer,count:number){
 const start=(2+3*count)*4
 if(bytes.byteLength<start||bytes.byteLength%2)return
 const header=new Uint32Array(bytes,0,start/4)
 if(header[1]!==count)return
 // Check the full payload before installing any material. A partial
 // delta stream cannot decode even its first piece reliably.
 let n=0
 for(let i=0;i<count;i++){
   const size=header[4+i*3]
   if(size>header[3+i*3]||size%3)return
   n+=size
 }
 if(start+2*n!==bytes.byteLength)return
 if(header[0]===LOD_HEADER)return {header,indices:new Uint16Array(bytes,start)}
 if(header[0]!==delta)return
 const data=new Uint8Array(bytes,start)
 const indices=new Uint16Array(n)
 let value=0
 for(let i=0;i<n;i++){
   value+=data[i]|(data[n+i]<<8)
   indices[i]=value
 }
 return {header,indices}
}
