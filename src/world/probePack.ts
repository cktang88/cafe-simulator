// The green channel predicts red and blue. Separate all four planes,
// then store only the byte change from each previous texel. Smooth
// reflections and the shared RGB exponent compress well with gzip.
const tag=[82,71,68,49] // RGD1

export function packProbe(raw:Uint8Array){
 const n=raw.length/4
 if(!Number.isInteger(n))throw Error('Incomplete RGBE pixels')
 const bytes=new Uint8Array(raw.length+tag.length)
 bytes.set(tag)
 const plane=bytes.subarray(tag.length)
 for(let i=0,j=0;i<n;i++,j+=4){
   const green=raw[j+1]
   plane[i]=raw[j]-green
   plane[n+i]=green
   plane[2*n+i]=raw[j+2]-green
   plane[3*n+i]=raw[j+3]
 }
 for(let start=0;start<plane.length;start+=n){
   for(let i=start+n-1;i>start;i--)plane[i]-=plane[i-1]
 }
 return bytes
}

export function unpackProbe(bytes:Uint8Array,length:number){
 // A browser may have the previous unfiltered cube cached at this URL.
 const packed=tag.every((v,i)=>bytes[i]===v)
 if(!packed&&bytes.length===length)return bytes
 if(!packed||bytes.length!==length+tag.length)throw Error('Incomplete reflection probe')
 const plane=bytes.subarray(tag.length)
 const n=length/4
 const raw=new Uint8Array(length)
 let red=0,green=0,blue=0,power=0
 // Store bytes modulo 256, including negative color differences.
 for(let i=0,j=0;i<n;i++,j+=4){
   red+=plane[i]
   green+=plane[n+i]
   blue+=plane[2*n+i]
   power+=plane[3*n+i]
   raw[j]=red+green
   raw[j+1]=green
   raw[j+2]=blue+green
   raw[j+3]=power
 }
 return raw
}
