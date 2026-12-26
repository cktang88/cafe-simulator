// Render nursery specimens in the game's own light without loading a shift.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {createServer} from 'vite'
import {chromium} from 'playwright'

const {OUT='frames/planting',FAST,W=890,H=659}=process.env
const server=await createServer({cacheDir:'node_modules/.vite-plants',logLevel:'warn',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
  await server.listen()
  await mkdir(OUT,{recursive:true})
  const page=await browser.newPage({viewport:{width:+W,height:+H}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const url=server.resolvedUrls.local[0]
  await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><canvas></canvas>'}))
  await page.goto(url)
  const frames=await page.evaluate(async({useFast,only})=>{
    const {Lens}=await import('/src/world/lens.ts')
    const {light}=await import('/src/world/light.ts')
    const {relight}=await import('/src/world/daylight.ts')
    const {surfaces}=await import('/src/world/interior.ts')
    const {palm}=await import('/src/world/palm.ts')
    const {dressSills}=await import('/src/world/windowSills.ts')
    const {box,plane,group,dispose}=await import('/src/world/build.ts')
    const {ready}=await import('/src/world/readiness.ts')
    const {lampColor}=await import('/src/world/finishes.ts')
    const l=new Lens(document.querySelector('canvas'))
    const lamps=await light(l.scene,false,useFast)
    const quick=useFast?(await import('/src/world/fast.ts')).fast(l.scene):null
    const m=surfaces('oak')
    lamps.bounce.color.copy(lampColor(m.design.bulb))
    lamps.bounce.intensity=.0069*m.design.brightness
    lamps.sun.shadow.mapSize.set(1024,1024)
    Object.assign(lamps.sun.shadow.camera,{left:-2,right:2,top:2,bottom:-2})
    lamps.sun.shadow.camera.updateProjectionMatrix()
    const root=group(l.staticRoot)
    plane(root,m.plaster,0,1.8,-.6,7,3.8)
    plane(root,m.floor,0,0,0,8,8,-Math.PI/2)
    box(root,m.trim,0,.067,-.568,7,.133,.053)
    for(let i=0;i<3;i++)palm(group(root,(i-1)*1.03,0,0),m,(i+2)%3)
    await ready()
    l.camera.near=.014
    l.config.clip.value.set(.014,70)
    const shots={}
    function render(name,eye,target,fov,time,weather='Sunny'){
      if(only.length&&!only.includes(name))return
      relight(l,lamps,time,weather)
      l.camera.position.set(...eye)
      l.camera.fov=fov
      l.camera.lookAt(...target)
      l.camera.updateProjectionMatrix()
      l.config.aperture.value=.89
      l.config.focus.value=Math.hypot(...eye.map((v,i)=>v-target[i]))
      quick?.update()
      l.render()
      shots[name]=l.renderer.domElement.toDataURL('image/jpeg',.965)
    }
    render('palms',[.33,1.3,2.74],[0,.91,0],49,14)
    render('palm',[.32,1.235,1.236],[0,1.205,.066],44,13.4,'Overcast')
    render('fan',[.41,1.68,.549],[0,1.338,.116],40,13.52)
    render('planter',[-.114,.664,.89],[0,.352,0],45,14)
    if(!only.length||only.includes('vines')||only.includes('ivy')){
      const garden=surfaces('canopy')
      const mount=group(root,4.935,-1.595,4.414,Math.PI/2)
      dressSills(mount,garden)
      for(const node of root.children)node.visible=node===mount||node.position.z<-.55
      box(root,m.iron,0,1,-.577,.17,4,.059)
      await ready()
      render('vines',[.12,.867,1.69],[0,1.06,-.31],49,14.13)
      render('ivy',[-.331,1.158,.62],[0,1.006,-.38],47,11.5,'Overcast')
    }
    quick?.dispose()
    dispose(root)
    l.dispose()
    return shots
  },{useFast:!!FAST,only:process.argv.slice(2)})
  assert.deepEqual(errors,[])
  for(const [name,image] of Object.entries(frames)){
    const path=OUT+'/'+name+'.jpg'
    await writeFile(path,Buffer.from(image.split(',')[1],'base64'))
    console.log(path)
  }
}finally{
  await browser.close()
  await server.close()
}
