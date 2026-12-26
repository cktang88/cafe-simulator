// Use the actual room, shaders, depth targets and walking lens. The
// readback forces all GPU work to complete before timing the next view.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const {W=960,H=570,OUT='frames/motion',REPEAT=2,MODES,VIEW='floor',DENSITY=.53,CHROME,ANGLES}=process.env
const viewport={width:+W,height:+H}
const app=await createServer({cacheDir:'node_modules/.vite-motion',logLevel:'error',server:{host:'127.0.0.1',watch:null,hmr:false,port:0}})
await app.listen()
await mkdir(OUT,{recursive:true})
const browser=await chromium.launch({executablePath:CHROME||'/usr/bin/chromium',args:[
  '--disable-dev-shm-usage','--enable-unsafe-swiftshader','--no-sandbox','--use-angle=swiftshader',
]})
try{
 const session=await browser.newBrowserCDPSession()
 const page=await browser.newPage({viewport})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error'||/INVALID_/.test(m.text()))errors.push(m.text().slice(0,800))})
 await page.route('**/motion-check',r=>r.fulfill({contentType:'text/html',body:'<link rel="icon" href="/bean.svg"><canvas></canvas>'}))
 await page.goto(app.resolvedUrls.local[0]+'motion-check')
 const gpu=async()=>{
   const {processInfo}=await session.send('SystemInfo.getProcessInfo')
   return Math.round(processInfo.reduce((sum,p)=>sum+(p.type==='GPU'?p.cpuTime:0),0)*1000)
 }
 const sample=await page.evaluate(async({view,density,angles})=>{
   const start=performance.now()
   const T=await import('/node_modules/three/build/three.module.js')
   const {venue}=await import('/src/world/venue.ts')
   const {aim}=await import('/src/world/room.ts')
   const {createGame}=await import('/src/sim/index.ts')
   const g=createGame(46235)
   const store=venue(document.querySelector('canvas'),true,g)
   const {stage,room,simpler}=await store.visit(view,'first')
   const l=store.lens
   l.select(stage)
   const {renderer:r,camera:c,staticRoot:shop}=l
   const trim=stage.visibility
   const {cpuMask}=await import('/src/world/clip/frame.ts')
   const mask=await cpuMask(shop,await fetch('/engine/raster.wasm').then(r=>r.arrayBuffer()))
   const gl=r.getContext()
   const pix=new Uint8Array(4)
   l.resize(innerWidth,innerHeight,density)
   l.config.quality.value=0
   aim(l,view)
   c.fov=65;c.updateProjectionMatrix()
   c.position.y=1.615
   const pos=c.position.clone(),dir=c.quaternion.clone()
   r.info.autoReset=false
   const structure={},geometry=[]
   const sum=(o,parents)=>{
     const s={calls:0,verts:0,tris:0}
     if(o.isMesh&&o.visible){
       const n=o.geometry.attributes.position.count
       const faces=(o.geometry.index?.count??n)/3*(o.count??1)
       geometry.push([Math.round(faces),n,parents,o.name,o.material.map?.name??o.material.name])
       s.calls++;s.verts+=n;s.tris+=Math.round(faces)
     }
     for(const [i,child] of o.children.entries()){
       const path=parents+'/'+(child.name||i)
       const sub=sum(child,path)
       if(parents===''||path.split('/').length<=3&&sub.tris>30000)structure[path]=sub
       for(const k of Object.keys(s))s[k]+=sub[k]
     }
     return s
   }
   const plain=new T.MeshBasicMaterial({color:0x986a4a})
   const build=Math.round(performance.now()-start)
   const near=(a,b)=>a.groupOrder-b.groupOrder||a.renderOrder-b.renderOrder||a.z-b.z||a.id-b.id
   const draw=(refresh=true,shadow=false,travel=false)=>{
     r.info.reset()
     const start=performance.now()
     l.render(refresh,shadow,travel)
     const submit=performance.now()
     gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pix)
     return [Math.round(submit-start),Math.round(performance.now()-start),r.info.render.calls,r.info.render.triangles]
   }
   const cold=draw(true,true)
   const total=sum(shop,'')
   window.record=(mode,number)=>{
     c.position.copy(pos)
     c.quaternion.copy(dir)
     c.rotation.y+=.057*number
     c.position.x+=.082*number
     if(angles?.[number]){
       const [x,y,z,a,b,d]=angles[number]
       c.position.set(x,y,z)
       c.lookAt(a,b,d)
     }
     l.scene.overrideMaterial=mode==='flat'?plain:null
     l.config.quality.value=mode==='full'?1:0
     r.setOpaqueSort(mode==='near'?near:null)
     stage.visibility=mode==='travel'||mode==='mask'?undefined:trim
     let data
     const before=performance.now()
     if(mode==='mask'){
       for(const update of l.detail)update(c,true)
       data=mask.render(c,gl.drawingBufferWidth,gl.drawingBufferHeight)
     }
     const submit=Math.round(performance.now()-before)
     const frame=draw(mode!=='cached',false,mode==='travel'||mode==='trim'||mode==='mask')
     if(data){
       frame.push(submit,data.keep,data.memory)
       mask.restore()
     }
     return {frame,image:number===0||angles?r.domElement.toDataURL('image/png'):null}
   }
   return {build,cold,total,structure,geometry:geometry.sort((a,b)=>b[0]-a[0]).slice(0,30)}
 },{view:VIEW,density:+DENSITY,angles:ANGLES&&JSON.parse(ANGLES)})
 console.log('Build',sample.build,'cold',sample.cold,'geometry',sample.total)
 await writeFile(OUT+'/scene.json',JSON.stringify(sample,null,2))
 const stages={}
 for(const mode of (MODES??'standard,travel,trim,full,cached').split(',')){
   const frames=[]
   let cpu
   for(let i=0;i<=+REPEAT;i++){
     if(i===1)cpu=await gpu()
     const {frame,image}=await page.evaluate(args=>window.record(...args),[mode,i])
     frames.push(frame)
     if(image)await writeFile(OUT+'/'+mode+(i?'-'+i:'')+'.png',Buffer.from(image.split(',')[1],'base64'))
   }
   cpu=Math.round(((await gpu())-cpu)/REPEAT)
   console.log(mode,JSON.stringify(frames),cpu)
   stages[mode]={frames,cpu}
   await writeFile(OUT+'/motion.json',JSON.stringify(stages,null,2))
 }
 assert.deepEqual(errors,[])
}finally{await browser.close();await app.close()}
