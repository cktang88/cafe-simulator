import {environmentLight} from '../src/world/probe'
import * as T from 'three'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'

// Bake with the same Three release as production. Read linear HDR values
// from each face at every roughness level, preserving sharp window highlights.
async function capture(){
 const r=new T.WebGLRenderer({antialias:false})
 const hdr=await new HDRLoader().loadAsync('/mat/cafe.hdr')
 hdr.mapping=T.EquirectangularReflectionMapping
 const generator=new T.PMREMGenerator(r)
 const target=generator.fromEquirectangular(hdr)
 const gl=r.getContext() as WebGL2RenderingContext
 const mips=target.texture.mipmaps.length
 console.log('baking',target.width,mips)
 const bytes:number[]=[]
 for(let face=0;face<6;face++){
   // Imported cube faces and rendered cube faces use opposite x directions.
   const side=face===0?1:face===1?0:face
   for(let lod=0;lod<mips;lod++){
     const w=target.width>>lod
     const data=new Float32Array(w*w*4)
     r.setRenderTarget(target,side,lod)
     gl.readPixels(0,0,w,w,gl.RGBA,gl.FLOAT,data)
     const error=gl.getError()
     if(error!==gl.NO_ERROR)throw Error('readPixels '+error)
     let highest=0
     for(let y=0;y<w;y++)for(let x=0;x<w;x++){
       const i=4*(y*w+w-1-x)
       const v=Math.max(data[i],data[i+1],data[i+2])
       highest=Math.max(highest,v)
       const power=Math.max(-126,Math.ceil(Math.log2(v)))
       const scale=255/2**power
       bytes.push(Math.round(data[i]*scale),Math.round(data[i+1]*scale),Math.round(data[i+2]*scale),power+127)
     }
     if(!(highest>0 && Number.isFinite(highest)))throw Error('Dark or invalid level '+side+','+lod)
   }
 }
 r.setRenderTarget(null)
 target.dispose();generator.dispose();hdr.dispose();r.dispose()
 let encoded=''
 for(let i=0;i<bytes.length;i+=32768)encoded+=String.fromCharCode(...bytes.slice(i,i+32768))
 return btoa(encoded)
}


async function verify(){
 const r=new T.WebGLRenderer({antialias:false})
 r.setSize(512,208)
 const scene=new T.Scene()
 scene.background=new T.Color(0x221e19)
 const camera=new T.OrthographicCamera(-4,4,1.625,-1.625,.1,20)
 camera.position.z=6
 const geo=new T.SphereGeometry(.49,32,24)
 for(let row=0;row<3;row++)for(let slot=0;slot<8;slot++){
    const mat=new T.MeshStandardMaterial({color:[0xe9ded6,0xb68959,0x92969a][row],roughness:slot/7,metalness:row/2})
    const sphere=new T.Mesh(geo,mat)
    sphere.position.set(slot-3.5,row-1,0)
    scene.add(sphere)
 }
 scene.environmentIntensity=.72
 const gl=r.getContext()
 function draw(env:T.Texture){
    const t=performance.now()
    const bytes=new Uint8Array(512*208*4)
    scene.environment=env
    r.render(scene,camera)
    gl.readPixels(0,0,512,208,gl.RGBA,gl.UNSIGNED_BYTE,bytes)
    const color=r.domElement.toDataURL('image/png').split(',')[1]
    const elapsed=performance.now()-t
    return {bytes,elapsed,color}
 }
 const [probe,raw]=await Promise.all([environmentLight(),new HDRLoader().loadAsync('/mat/cafe.hdr')])
 raw.mapping=T.EquirectangularReflectionMapping
 const measure=(euler:number)=>{
    scene.environmentRotation.set(.3,euler,.4)
    const baked=draw(probe),original=draw(raw)
    const error=baked.bytes.reduce((sum,v,i)=>sum+Math.abs(v-original.bytes[i]),0)/baked.bytes.length*4/3
    return {error,baked:baked.elapsed,original:original.elapsed,base:original.color,out:baked.color}
 }
 const views=[measure(0),measure(1.84)]
 r.dispose()
 return views
}
;(window as any).probe=location.search?verify():capture()
