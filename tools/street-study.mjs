// FAST=1 node tools/street-study.mjs flowers gallery evening side crossing
// Render the live outdoor materials, sun, weather and movement as seen
// through each window. Skip the café interior to iterate inexpensively.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {createServer} from 'vite'
const {FAST,OUT='frames/street',W=864,H=490,SHOTS}=process.env
const defaults={
  flowers:{from:[-1.6,1.61,-7.1],to:[-1.6,2.24,-18.78],fov:31,hour:7},
  gallery:{from:[-4.64,1.52,-7.47],to:[-6.77,2.25,-18.78],fov:29,hour:11},
  evening:{from:[-2.85,1.59,-7.65],to:[-2.66,1.9,-18.78],fov:37,hour:21},
  side:{from:[4.55,1.55,-5.5],to:[16.67,2.21,-5.5],fov:37,hour:15},
  yield:{from:[4.44,1.58,-6.63],to:[12.1,1.04,-7.8],fov:47,hour:7,seconds:9.6},
  clear:{from:[4.44,1.58,-6.63],to:[12.1,1.04,-7.8],fov:47,hour:7,seconds:19.61},
  crossing:{from:[4.22,1.56,-7.1],to:[6.6,1.38,-13.58],fov:52,hour:10,weather:'Rain',seconds:61.4},
}
const names=process.argv.slice(2)
const shots=SHOTS?JSON.parse(SHOTS):(names.length?names:Object.keys(defaults)).map(name=>({name,...defaults[name]}))
const server=await createServer({cacheDir:'node_modules/.vite-street',logLevel:'warn',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
  await server.listen()
  mkdirSync(OUT,{recursive:true})
  const page=await browser.newPage({viewport:{width:+W,height:+H}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const url=server.resolvedUrls.local[0]
  await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><canvas></canvas>'}))
  await page.goto(url)
  await page.evaluate(async fast=>{
    const {Lens}=await import('/src/world/lens.ts')
    const {light}=await import('/src/world/light.ts')
    const {street}=await import('/src/world/street.ts')
    const {relight}=await import('/src/world/daylight.ts')
    const {passers}=await import('/src/world/passers.ts')
    const {streetCar}=await import('/src/world/streetCar.ts')
    const {createGame}=await import('/src/sim/index.ts')
    const {ready}=await import('/src/world/readiness.ts')
    const l=new Lens(document.querySelector('canvas'))
    const lamps=await light(l.scene,false,fast)
    l.config.exterior.value=1
    const {streetSeason}=await import('/src/world/streetSeason.ts')
    const block=street()
    l.staticRoot.add(block)
    const g=createGame()
    const outside=passers(l,g)
    await ready()
    const quick=fast?(await import('/src/world/fast.ts')).fast(l.scene):null
    let elapsed=0,previous=''
    window.shoot=async({from,to,fov=43,hour=7,weather='Sunny',seconds,day=1,car})=>{
      streetSeason(block,day)
      relight(l,lamps,hour,weather,false,day)
      quick?.update()
      l.camera.position.set(...from)
      l.camera.lookAt(...to)
      l.camera.fov=fov
      l.camera.updateProjectionMatrix()
      l.config.aperture.value=1.1
      l.config.focus.value=2.4
      g.weather=weather
      if(g.day!==day)elapsed=0
      g.day=day
      if(seconds!=null){
        g.phase='open'
        if(seconds<elapsed)throw Error('Time must run forwards')
        while(elapsed+.3<seconds){outside.animate(.3);elapsed+=.3}
        outside.animate(seconds-elapsed,true,1,true)
        elapsed=seconds
        await new Promise(resolve=>setTimeout(resolve,120))
      }else g.phase='closed'
      outside.animate(0,false,1,true)
      const vehicle=car?streetCar(car.paint):null
      if(vehicle){
        vehicle.root.position.set(...car.at)
        vehicle.root.rotation.y=car.yaw||0
        vehicle.pose(car.distance||0,!!car.brake)
        l.actors.add(vehicle.root)
      }
      const key=[from,to,fov,hour,weather,day].join('/')
      l.render(key!==previous,true)
      previous=key
      const img=l.renderer.domElement.toDataURL('image/jpeg',.96)
      vehicle?.root.removeFromParent()
      return {img,actors:l.actors.children.filter(o=>o.visible).map(o=>o.name)}
    }
  },!!FAST)
  for(const shot of shots){
    const start=Date.now()
    const {img,actors}=await page.evaluate(shot=>window.shoot(shot),shot)
    const path=OUT+'/'+shot.name+'.jpg'
    writeFileSync(path,Buffer.from(img.split(',')[1],'base64'))
    console.log(path,Date.now()-start+'ms',actors)
  }
  assert.deepEqual(errors,[])
}finally{
  await browser.close()
  await server.close()
}
