// Reuse one fully loaded shop to compare camera angles and light paths.
// Examples: node tools/light-study.mjs 7 9 12 16 20 10:Rain 7:Sunny:entrance
// SHOTS allows controlled comparisons of sun positions and brightness.
// doors is [arrivals, departures] in the same 0..1 range as the walking cast.
// Example SHOTS='[{"name":"crossing","camera":[0,1.5,-4.8],"look":[0,1.4,-8],"doors":[1,0.5]}]'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdirSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'

const {SCHEME='oak',OUT='frames/daylight',SHOTS,FAST,DESIGN,LOSSLESS,WALLS}=process.env
const {W,H}=WALLS?{W:1056,H:660}:process.env
const shots=SHOTS?JSON.parse(SHOTS):process.argv.slice(2).map(s=>{
  const [hour,weather,angle]=s.split(':')
  return {name:s.replaceAll(':','-'),hour:+hour,weather,angle}
})
// WALLS=1 probes the masonry on either side of the doors. A single
// horizontal line of direct light from below the floor fails this study.
if(WALLS){
  const pier={camera:[-.1,1.505,-4.81],look:[-.17,1.167,-8.01],fov:54,sample:[800,510,76,63],maxPeak:.05}
  shots.push({...pier,name:'dawn'},{...pier,name:'reverse',camera:[.1,1.505,-4.81],
    look:[.17,1.167,-8.01],sample:[180,510,76,63]},
    {...pier,name:'rain',weather:'Rain'},{...pier,name:'late',hour:16},{...pier,name:'night',hour:21})
}
if(!shots.length)shots.push({name:'opening',hour:7},{name:'noon',hour:12},{name:'evening',hour:19})
const errors=[]
mkdirSync(OUT,{recursive:true})
const app=await createServer({cacheDir:'node_modules/.vite-light',server:{host:'127.0.0.1',watch:null,hmr:false,port:0},logLevel:'warn',plugins:[{
  name:'lighting-study',
  configureServer(server){server.middlewares.use((req,res,next)=>{
    if(req.url!=='/study')return next()
    res.setHeader('Content-Type','text/html')
    res.end('<!doctype html><html><head><link rel="icon" href="/bean.svg"></head><body><canvas></canvas></body></html>')
  })},
}]})
await app.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
 const page=await browser.newPage({viewport:{width:+W||864,height:+H||515}})
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error'||/INVALID_OPERATION/.test(m.text()))errors.push(m.text().slice(0,1000))})
 await page.goto(app.resolvedUrls.local[0]+'study')
 await page.evaluate(async({theme,fast,design,png})=>{
   const {Lens}=await import('/src/world/lens.ts')
   const {swingDoor}=await import('/src/world/doorMotion.ts')
   const {room,aim}=await import('/src/world/room.ts')
   const {ready}=await import('/src/world/readiness.ts')
   const {fresh}=await import('/src/state.ts')
   const {collections}=await import('/src/sim/design.ts')
   const {currentPlan}=await import('/src/sim/renovation.ts')
   const {designView}=await import('/src/world/designViews.ts')
   const g=fresh(2026).game
   const l=new Lens(document.querySelector('canvas'))
   g.decor.design={...collections[theme].design,...design}
   const r=await room(l,g,'floor',fast)
   await ready()
   const quick=fast?(await import('/src/world/fast.ts')).fast(l.scene):null
   const light=l.scene.children.find(o=>o.isDirectionalLight&&o.castShadow)
   const sky=l.scene.children.find(o=>o.isHemisphereLight)
   const bounce=l.scene.children.find(o=>o.isDirectionalLight&&!o.castShadow)
   const foliage=l.scene.getObjectByName('street canopy')
   let prev='',elapsed=0,density=1
   const defaultEdge=l.config.edgeMix.value
   const opening=currentPlan(g.decor)
   async function refit({layout=opening.layout,pieces={},legacy=false}){
     const {surfaces}=await import('/src/world/interior.ts')
     const {furnish}=await import('/src/world/furnish.ts')
     const {startingPiece}=await import('/src/sim/design.ts')
     g.decor.layout=layout
     g.decor.pieces=layout.map((id,i)=>Object.hasOwn(pieces,i)?pieces[i]:legacy?null:
       layout===opening.layout?opening.pieces[i]:startingPiece(id,i))
     const m=surfaces(g.decor.theme,g.decor.design)
     const next=await furnish(layout,m,g.decor.pieces,false,g.brand)
     const old=l.staticRoot.getObjectByName('furnishings')
     old.removeFromParent()
     l.staticRoot.add(next.root)
     await ready()
     prev=''
   }
   window.run=async({hour=7,day=1,weather='Sunny',angle,position,shadow=true,power,skyPower,fill,exposure=.82,env,hideLeaves=false,fog,tree=true,yaw,pitch,zoom,camera,look,fov,seconds=0,lamps,walk,clearing,plan,scale=1,edge=defaultEdge,reuse=false,steel,sunBounce=1,air=1,sample,doors,focus})=>{
     if(scale!==density){l.resize(innerWidth,innerHeight,scale,Infinity);density=scale}
     if(plan)await refit(plan)
     g.time=hour*60;g.weather=weather;g.day=day
     if(clearing){(g.house??={}).clearing=clearing;r.syncDisplays()}
     r.setSun()
     l.config.solarTint.value.multiplyScalar(sunBounce)
     l.config.airDensity.value=air
     if(lamps){
       const {hangLamps}=await import('/src/world/pendantLight.ts')
       hangLamps(l,bounce,{...g.decor.design,...lamps})
     }
     if(position)light.position.set(...position).multiplyScalar(3.8)
     if(power!=null)light.intensity=power
     if(skyPower!=null)sky.intensity=skyPower
     if(fill!=null)bounce.intensity=fill
     if(env!=null)l.scene.environmentIntensity=env
     if(fog!=null)l.scene.fog.density=fog
     if(foliage){
       foliage.castShadow=tree
       foliage.visible=!hideLeaves&&foliage.parent.userData.season!=='Winter'
     }
     quick?.update()
     aim(l,'floor')
     if(angle)l.config.focus.value=designView(l.camera,angle,currentPlan(g.decor),0,yaw,pitch,zoom)
     if(camera)l.camera.position.set(...camera)
     if(look)l.camera.lookAt(...look)
     if(fov){l.camera.fov=fov;l.camera.updateProjectionMatrix()}
     if(focus!=null)l.config.focus.value=focus
     l.config.weatherTime.value=seconds
     l.config.exposure.value=exposure
     if(walk!=null){
       g.phase='open'
       // Use the live stream, including the real camera culling and pose
       // updates. Load only the pedestrians at the instant of the shot.
       if(walk<elapsed)throw Error('walking times must be nondecreasing')
       while(elapsed+.3<walk){r.animate(.3,true,1);elapsed+=.3}
       r.animate(walk-elapsed,true,1,undefined,true)
       elapsed=walk
       for(let i=0;i<120;i++){
         r.animate(0,false,1,undefined,true)
         if(l.actors.children.some(o=>o.userData.street&&o.name.startsWith('pedestrian-')&&o.visible))break
         if(i===119)throw Error('No visible pedestrian at '+walk)
         await new Promise(resolve=>setTimeout(resolve,50))
       }
     }else if(g.phase==='open'){
       g.phase='closed'
       r.animate(0,false,1,undefined,true)
     }
     const leaves=['arrivals','departures'].map(name=>l.actors.getObjectByName(name))
     const before=leaves.map(o=>o.rotation.y)
     if(doors){
       if(doors.length!==2||doors.some(t=>!Number.isFinite(t)||t<0||t>1))throw Error('Invalid door fractions')
       leaves.forEach((leaf,i)=>swingDoor(leaf,i?1:-1,doors[i]))
     }
     const key=[day,...light.position.toArray(),tree,hideLeaves,shadow,...leaves.map(o=>o.rotation.y)].join(':')
     l.config.edgeMix.value=edge
     if(steel!=null){
       if(!r.steel)throw Error('Missing bar reflections')
       r.steel.strength.value=steel
     }
     const casters=[]
     if(!shadow)l.scene.traverse(o=>{
       if(o.isMesh&&o.castShadow){casters.push(o);o.castShadow=false}
     })
     if(reuse){
       l.pass(l.post,l.raw,l.cached)
       l.render(false,false)
     }else l.render(true,key!==prev)
     for(const mesh of casters)mesh.castShadow=true
     if(doors)leaves.forEach((leaf,i)=>leaf.rotation.y=before[i])
     prev=key
     let scan
     if(sample){
       const [x,top,width,height]=sample
       const {DataUtils,HalfFloatType,Raycaster,Vector2}=await import('/node_modules/three/build/three.module.js')
       const fp=l.raw.texture.type===HalfFloatType
       const probe=src=>{
         const pixels=new (fp?Uint16Array:Uint8Array)(width*height*4)
         l.renderer.readRenderTargetPixels(src,x,src.height-top-height,width,height,pixels)
         const values=Array.from(pixels,v=>fp?DataUtils.fromHalfFloat(v):v/255)
         return Array.from({length:height},(_,j)=>{
           const base=(height-j-1)*width*4
           return values.slice(base,base+width*4).filter((_,i)=>i%4!==3)
         })
       }
       const ray=new Raycaster()
       const mid=(x+Math.floor(width/2)+.5)/l.raw.width
       const hits=Array.from({length:height},(_,j)=>{
         ray.setFromCamera(new Vector2(mid*2-1,1-2*(top+j+.5)/l.raw.height),l.camera)
         return ray.intersectObject(l.staticRoot,true).slice(0,3).map(({object,point,distance})=>[
           object.material?.map?.name||object.material?.name||object.name||object.material?.color?.getHexString(),
           ...point.toArray().map(v=>+v.toFixed(5)),+distance.toFixed(5)
         ])
       })
       scan={sample,hits,raw:probe(l.raw),cached:probe(l.cached)}
     }
     return {scan,jpg:l.renderer.domElement.toDataURL(png?'image/png':'image/jpeg',.95),pos:light.position.toArray().map(v=>v.toFixed(2)),intensity:light.intensity}
   }
 },{theme:SCHEME,fast:!!FAST,png:!!LOSSLESS,design:DESIGN?JSON.parse(DESIGN):{}})
 for(const shot of shots){
   const start=Date.now()
   const {jpg,pos,intensity,scan}=await page.evaluate(shot=>window.run(shot),shot)
   assert.deepEqual(errors,[])
   const path=OUT+'/'+SCHEME+'-'+shot.name+(LOSSLESS?'.png':'.jpg')
   if(scan)writeFileSync(path+'.json',JSON.stringify(scan))
   writeFileSync(path,Buffer.from(jpg.split(',')[1],'base64'))
   console.log(path,pos,intensity,(Date.now()-start)+'ms')
   if(shot.maxPeak!=null){
     const values=scan.raw.map(row=>row.reduce((sum,v)=>sum+v,0)/row.length)
     const peak=Math.max(...values.slice(1,-1).map((v,i)=>v-Math.max(values[i],values[i+2])))
     assert.ok(Number.isFinite(peak)&&peak<=shot.maxPeak,path+' stray light, peak '+peak)
   }
 }
 assert.deepEqual(errors,[])
}finally{
 await browser.close()
 await app.close()
}
