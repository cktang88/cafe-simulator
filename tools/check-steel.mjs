// Isolate the bar for material and reflection tests, including the cup in
// the mirrored splash panel. FAST=1 uses the software material substitute.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const folder=process.env.OUT||'frames/steel-check'
await mkdir(folder,{recursive:true})
const server=await createServer({cacheDir:'node_modules/.vite-check-steel',logLevel:'warn',
  server:{port:0,host:'127.0.0.1',watch:null,hmr:false}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
  const page=await browser.newPage({viewport:{width:+process.env.W||695,height:+process.env.H||416}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||m.text().includes('INVALID_OPERATION'))errors.push(m.text().slice(0,850))})
  await page.route('**/steel',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><link rel="icon" href="/bean.svg"><canvas></canvas>'}))
  await page.goto(server.resolvedUrls.local[0]+'steel')
  await page.evaluate(async({fast,fill,flow,time,lift,level,condition})=>{
    const T=await import('/node_modules/three/build/three.module.js')
    const {Lens}=await import('/src/world/lens.ts')
    const {light}=await import('/src/world/light.ts')
    const {ready}=await import('/src/world/readiness.ts')
    const {makeBar}=await import('/src/world/bar.ts')
    const {polish}=await import('/src/world/steel.ts')
    const {enamel}=await import('/src/world/enamel.ts')
    const {extract}=await import('/src/world/prepEspresso.ts')
    const {lightVessels,clearShot}=await import('/src/world/prepStage.ts')
    const {liveBar}=await import('/src/world/liveBar.ts')
    const {createGame,openDay,defaultHouse,startBatch,tick,MINUTES_PER_SECOND}=await import('/src/sim/index.ts')
    const {arrive}=await import('/src/sim/customers.ts')
    const g=createGame(1)
    g.equipment.espresso.level=level
    openDay(g)
    g.orders=[]
    g.house={...defaultHouse,service:'takeaway'}
    delete g.approaching
    for(const p of g.products){p.enabled=p.id==='latte-hot';p.special=false}
    for(let i=0;i<20&&g.orders.length<3;i++)arrive(g)
    startBatch(g,g.orders[0].id)
    tick(g,(g.orders[0].batchAt-g.time+1e-7)/MINUTES_PER_SECOND)
    const opening=g.time
    g.orders[1].takeaway=false
    const l=new Lens(document.querySelector('canvas'))
    const {scene,camera,renderer}=l
    const {sun}=await light(scene,false,fast)
    sun.position.set(-1.14,1.84,.55)
    Object.assign(sun.shadow.camera,{left:-.84,right:.84,bottom:-.84,top:.84,near:.1,far:4})
    sun.shadow.camera.updateProjectionMatrix()
    sun.intensity=2.37
    sun.shadow.mapSize.setScalar(768)
    sun.shadow.normalBias=.0018
    l.config.exposure.value=.685
    scene.background.set(0x352b26)
    const {resolveDesign}=await import('/src/sim/design.ts')
    const service=liveBar(l.actors,g,0,0)
    const bar=enamel(makeBar(level),resolveDesign(g.decor.theme,g.decor.design))
    l.staticRoot.add(bar)
    const mirrors=await polish(bar,l.config)
    if(!mirrors)throw Error('Missing steel finish')
    const {barWear}=await import('/src/world/barWear.ts')
    barWear(bar,condition)
    await ready()
    const optimized=fast?(await import('/src/world/fast.ts')).fast(scene):null
    const gl=renderer.getContext()
    let prev='',shadow=true,shot
    window.shot=(name,mix,reflect)=>{
      if(prev!==name){
        if(shot){clearShot(shot);shot=null}
        shadow=true
        prev=name
        const active=['pulls','dose','milk'].includes(name)
        g.time=opening+({pulls:.653,dose:.32,milk:1.122}[name]??5)
        service.sync()
        camera.fov=47
        l.config.aperture.value=1.25
        l.config.focus.value=.944
        camera.position.set(.104,.448,1.03)
        camera.lookAt(.0,.245,.015)
        if(name==='side'){
          camera.position.set(.473,.34,.748)
          camera.lookAt(-.032,.21,.122)
          camera.fov=31
          l.config.focus.value=.781
        }else if(active){
          camera.position.set(0,.426,1.039)
          camera.lookAt(0,.259,0)
          camera.fov=43
        }else if(name!=='full'){
          const product=g.products.find(p=>p.id===(name==='small'?'espresso-hot':'latte-hot'))
          if(!product)throw Error('Missing espresso recipe')
          shot=extract({product,equipment:g.equipment,brand:g.brand,order:{takeaway:name==='paper'},detail:true})
          lightVessels(shot)
          l.staticRoot.add(shot.still)
          l.actors.add(shot.live)
          shot.pose({time,finish:0,fill,flow})
          const at=new T.Vector3(...shot.center),eye=new T.Vector3(...shot.eye)
          if(lift)eye.y=lift
          if(name==='splash')eye.set(.227,.032,.254)
          camera.position.copy(at).add(eye)
          camera.lookAt(at)
          camera.fov=2*Math.atan(.103/eye.length())*180/Math.PI
          l.config.focus.value=eye.length()
          l.config.aperture.value=6.8
        }
        camera.updateProjectionMatrix()
      }
      mirrors.strength.value=mix
      mirrors.pour(reflect?shot:undefined)
      l.render(true,shadow)
      shadow=false
      if(gl.getError()!==gl.NO_ERROR)throw Error('Station WebGL error')
      return renderer.domElement.toDataURL('image/png').split(',')[1]
    }
    window.quit=()=>{service.dispose();optimized?.dispose();l.dispose()}
  },{condition:+(process.env.CONDITION??100),level:+(process.env.LEVEL??1),fast:!!process.env.FAST,fill:+(process.env.FILL??.82),flow:+(process.env.FLOW??.96),
     time:+(process.env.SEC??1.09),lift:+process.env.LIFT||0})
  const names=process.argv.slice(2)
  for(const name of names.length?names:['full','side','latte','small','paper','splash']){
    const cases=[['base',0,false],['steel',1,true]]
    const seeCup=!['full','side','pulls','dose','milk'].includes(name)
    if(seeCup)cases.push(['absent',1,false])
    const images={}
    for(const [key,mix,reflect] of cases){
      const result=await page.evaluate(args=>window.shot(...args),[name,mix,reflect])
      assert.deepEqual(errors,[])
      const bytes=Buffer.from(result,'base64')
      images[key]=await sharp(bytes).removeAlpha().raw().toBuffer()
      await writeFile(folder+'/'+name+'-'+key+'.png',bytes)
    }
    const changed=(a,b)=>images[a].reduce((n,v,i)=>n+Number(Math.abs(v-images[b][i])>5),0)
    const steel=changed('base','steel'),cup=seeCup?changed('absent','steel'):0
    console.log(name,'material',steel,'cup',cup)
    assert.ok(steel>300)
    if(seeCup)assert.ok(cup>30)
  }
  await page.evaluate(()=>window.quit())
}finally{
  await browser.close()
  await server.close()
}
