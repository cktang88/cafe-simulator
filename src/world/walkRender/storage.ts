export type Raster=WebAssembly.Exports&{
  memory:WebAssembly.Memory
  __heap_base:WebAssembly.Global<'i32'>
  paint:(screen:number,items:number,n:number,cache:number,lights:number,hdr:number)=>void
  sunlight:(screen:number,items:number,n:number,cache:number,lights:number)=>void
  minify:(texture:number,levels:number)=>void
  align:(output:number,src:number,count:number,skin:number,matrices:number,bones:number)=>void
  tables:(linear:number,display:number)=>void
}
export class Store {
  top:number
  constructor(readonly api:Raster){
    this.top=api.__heap_base.value
  }
  alloc(size:number){
    const p=this.top
    this.top=(p+size+15)&~15
    if(this.top>216*1024*1024)throw Error('Travel memory')
    const m=this.api.memory
    if(this.top>m.buffer.byteLength)m.grow(Math.max(128,Math.ceil((this.top-m.buffer.byteLength)/65536)))
    return p
  }
  ui(p:number,n:number){return new Uint32Array(this.api.memory.buffer,p,n)}
  f(p:number,n:number){return new Float32Array(this.api.memory.buffer,p,n)}
  rgba(p:number,n:number){return new Uint8ClampedArray(this.api.memory.buffer,p,n)}
}
export function tables(heap:Store){
  const linear=heap.alloc(256*4),output=heap.alloc(49152)
  const f=heap.f(linear,256),c=heap.rgba(output,49152)
  for(let i=0;i<256;i++)f[i]=i<11?i/3294.6:((i/255+.055)/1.055)**2.4
  for(let k=0;k<3;k++)for(let i=0;i<16384;i++){
    const v=Math.pow(i/16383,[1.08,1.105,1.125][k])+(k?.003:.004)
    c[k*16384+i]=255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055)
  }
  heap.api.tables(linear,output)
}
