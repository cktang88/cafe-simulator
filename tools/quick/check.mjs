// Real room, optional service cast and the same pose in WebGL and Wasm.
// CAST=1 WEBGL=1 ANGLE='[null,[-.18,1.58,0,-.06,1.56,-1.16]]' node tools/quick/check.mjs
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const {OUT='frames/foot',W=835,H=498,VIEW='floor',ANGLE,SCHEME='oak',CHROME,BENCH=3,WEATHER,WEBGL,CAST,HOUR=7}=process.env
const app=await createServer({cacheDir:'node_modules/.vite-quick',logLevel:'error',server:{host:'127.0.0.1',watch:null,hmr:false,port:0}})
await app.listen()
await mkdir(OUT,{recursive:true})
const browser=await chromium.launch({executablePath:CHROME||'/usr/bin/chromium',args:[
  '--disable-dev-shm-usage','--enable-unsafe-swiftshader','--no-sandbox','--use-angle=swiftshader',
]})
try{
 const page=await browser.newPage({viewport:{width:+W,height:+H}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{
   if(m.type()==='error'||/INVALID_|Walk renderer unavailable/.test(m.text())){
     errors.push(m.text().slice(0,800));console.log(errors.at(-1))
   }
 })
 await page.route('**/quick-check',r=>r.fulfill({contentType:'text/html',body:'<link rel="icon" href="/bean.svg"><canvas></canvas>'}))
 await page.goto(app.resolvedUrls.local[0]+'quick-check')
 const summary=await page.evaluate(async({view,weather,scheme,hour,cast})=>{
   const start=performance.now()
   const {venue}=await import('/src/world/venue.ts')
   const {aim}=await import('/src/world/room.ts')
   const {fresh}=await import('/src/state.ts')
   const {hire,openDay}=await import('/src/sim/index.ts')
   const {walkView}=await import('/src/world/walkRender/view.ts')
   const g=fresh(46235).game
   g.decor.theme=scheme
   if(cast){
     hire(g,g.staff[0].id);openDay(g)
     g.orders[0].portrait=+cast
     g.guests=[{customer:'Eli',portrait:4,party:2,until:1300,activity:'chat'},
       {customer:'Jo',portrait:10,party:1,until:1300,activity:'laptop'}]
   }
   g.time=hour*60
   if(weather)g.weather=weather
   const store=venue(document.querySelector('canvas'),true,g)
   const {stage,room}=await store.visit(view,'first')
   const l=store.lens
   l.select(stage)
   const {renderer:r,camera:c}=l
   const gl=r.getContext()
   const pix=new Uint8Array(4)
   l.resize(innerWidth,innerHeight,1)
   l.config.quality.value=0
   aim(l,view)
   c.fov=65;c.updateProjectionMatrix()
   c.position.y=1.615
   room.sync(g.orders[0])
   const actors=()=>l.actors.children.filter(q=>q.userData.customer).length
   if(cast)for(let i=0;i<200&&actors()<4;i++)await new Promise(ok=>setTimeout(ok,60))
   for(let i=0;i<20;i++)room.animate(.05,true)
   const pos=c.position.clone(),dir=c.quaternion.clone()
   window.setup=angle=>{
     c.position.copy(pos);c.quaternion.copy(dir)
     if(angle){const [x,y,z,a,b,d]=angle;c.position.set(x,y,z);c.lookAt(a,b,d)}
     c.updateMatrixWorld()
     for(const f of l.detail)f(c,false)
     l.scene.updateMatrixWorld()
   }
   window.setup()
   window.frame=()=>{
     const {width,height}=document.querySelector('.walk-film')
     l.resize(width,height,1)
     l.config.quality.value=0
     const start=performance.now()
     l.render(true,!window.cold,true)
     gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pix)
     window.cold=true
     return {ms:Math.round(performance.now()-start),image:r.domElement.toDataURL()}
   }
   window.before=performance.now()
   window.viewer=walkView(l,()=>{})
   window.request=()=>window.viewer.request(innerWidth,innerHeight)
   return {build:Math.round(before-start),actors:actors(),weather:g.weather}
 },{view:VIEW,scheme:SCHEME,hour:+HOUR,weather:WEATHER,cast:CAST})
 console.log('Build',summary)
 await page.waitForFunction(()=>viewer.ready||!viewer.active)
 const started=await page.evaluate(()=>({upload:Math.round(performance.now()-before),ready:viewer.ready,...viewer.stats}))
 console.log('Warm',started)
 assert.ok(started.ready)
 const wait=()=>page.waitForFunction(()=>!viewer.busy)
 let i=0
 for(const angle of ANGLE?JSON.parse(ANGLE):[null]){
   const next=i++?'v'+i:'front'
   const save=async(image,stem)=>writeFile(OUT+'/'+stem+'.png',Buffer.from(image.split(',')[1],'base64'))
   await page.evaluate(a=>window.setup(a),angle)
   const elapsed=[]
   for(let j=0;j<+BENCH;j++){
     const start=performance.now()
     assert.ok(await page.evaluate(()=>request()))
     await wait()
     elapsed.push(Math.round(performance.now()-start))
   }
   const {image,...stats}=await page.evaluate(()=>({image:document.querySelector('.walk-film').toDataURL(),...viewer.stats}))
   console.log('Draw',next,stats.heap,Math.round(stats.ms),elapsed)
   await save(image,next)
   if(WEBGL){
     const data=await page.evaluate(()=>window.frame())
     console.log('WebGL',next,data.ms)
     await save(data.image,next+'-gl')
   }
 }
 await page.evaluate(()=>{viewer.hide();request();viewer.hide()})
 await wait()
 assert.ok(await page.evaluate(()=>!viewer.showing&&!document.querySelector('.walk-film')&&viewer.active))
 await page.evaluate(()=>{request();viewer.stop()})
 assert.ok(await page.evaluate(()=>!viewer.showing&&!viewer.active))
 assert.deepEqual(errors,[])
}finally{await browser.close();await app.close()}
