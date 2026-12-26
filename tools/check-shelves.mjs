// Run on its own to inspect the bakery shelves with the room's baked light.
// FAST=1 THEME=archive node tools/check-shelves.mjs side counter card
// SERVICE=1 THEME=archive node tools/check-shelves.mjs service case sold
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {createServer} from 'vite'
import {chromium} from 'playwright'

const {OUT='frames/shelves',FAST,W=920,H=570,THEME='mill',BARE,SERVICE,LOGO,SHOP}=process.env
const server=await createServer({cacheDir:'node_modules/.vite-shelves',logLevel:'warn',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
  await server.listen()
  await mkdir(OUT,{recursive:true})
  const page=await browser.newPage({viewport:{width:+W,height:+H}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,400))})
  const url=server.resolvedUrls.local[0]
  await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><link rel="icon" href="/bean.svg"/><canvas></canvas>'}))
  await page.goto(url)
  const {shots,batches,vertices,triangles}=await page.evaluate(async({fast,only,theme,bare,service,logo,name})=>{
    const {Lens}=await import('/src/world/lens.ts')
    const {light}=await import('/src/world/light.ts')
    const {relight}=await import('/src/world/daylight.ts')
    const {surfaces}=await import('/src/world/interior.ts')
    const {dressedShelves,larder}=await import('/src/world/larder.ts')
    const {plane,box,dispose,place}=await import('/src/world/build.ts')
    const {counterMaterial,lampColor}=await import('/src/world/finishes.ts')
    const {createGame,bake,editProduct}=await import('/src/sim/index.ts')
    const {ready}=await import('/src/world/readiness.ts')
    await Promise.all(['DM Sans','Cormorant Garamond','Caveat','Fraunces'].map(async name=>{
      const id=name.toLowerCase().replace(' ','-')
      const file='/node_modules/@fontsource-variable/'+id+'/files/'+id+'-latin-wght-normal.woff2'
      const font=new FontFace(name+' Variable','url('+file+')',{weight:'100 900'})
      document.fonts.add(await font.load())
    }))
    const l=new Lens(document.querySelector('canvas'))
    const lamps=await light(l.scene,false,fast)
    const quick=fast?(await import('/src/world/fast.ts')).fast(l.scene):null
    const m=surfaces(theme)
    const shop=createGame()
    if(logo)shop.brand.logo=logo
    if(name)shop.brand.name=name
    lamps.bounce.color.copy(lampColor(m.design.bulb))
    lamps.bounce.intensity=.0069*m.design.brightness
    lamps.sun.shadow.mapSize.set(1024,1024)
    const root=l.staticRoot
    const display=(bare?larder:dressedShelves)(m,shop.brand)
    let batches=0,vertices=0,triangles=0
    display.traverse(o=>{
      if(!o.isMesh)return
      const geo=o.geometry
      batches++
      vertices+=geo.attributes.position.count
      triangles+=(geo.index?.count??geo.attributes.position.count)/3
    })
    root.add(display)
    plane(root,m.plaster,0,1.96,4.32,10,3.92,0,Math.PI)
    plane(root,m.plaster,-5,1.96,0,10,3.92,0,Math.PI/2)
    plane(root,m.floor,0,0,0,10,9,-Math.PI/2)
    let displayStock
    if(service){
      const {fixtures,barX,barY}=await import('/src/world/shop.ts')
      const {makeBar}=await import('/src/world/bar.ts')
      const {retail}=await import('/src/world/retail.ts')
      for(const id of ['bagel','bread']){
        const issue=editProduct(shop,id,{enabled:true})||bake(shop,id)
        if(issue)throw new Error(issue)
      }
      root.add(fixtures(m,shop))
      place(root,makeBar(),barX,barY,0)
      displayStock=await retail(m,shop)
      root.add(displayStock.root)
    }else{
      box(root,m.trim,0,.451,3.922,9.88,.90,.788)
      box(root,m.stone,0,.91,3.914,9.88,.06,.86)
      box(root,m.panels,-1.26,.475,0,7.2,.95,.809)
      box(root,counterMaterial(m.design),-1.26,.991,0,7.33,.09,.96,m.design.edge*.001)
    }
    await ready()
    relight(l,lamps,9,'Overcast')
    quick?.update()
    const shots={}
    function render(name,eye,target,fov,refresh=false){
      if(only.length&&!only.includes(name))return
      l.camera.position.set(...eye)
      l.camera.fov=fov
      l.camera.lookAt(...target)
      l.camera.updateProjectionMatrix()
      l.config.aperture.value=.82
      l.config.focus.value=Math.hypot(...eye.map((v,i)=>v-target[i]))
      l.render(true,refresh||!Object.keys(shots).length)
      shots[name]=l.renderer.domElement.toDataURL('image/jpeg',.96)
    }
    render('wall',[-2.46,1.59,-.26],[-4.66,1.85,.15],58)
    render('side',[-2.97,1.52,-1.75],[-4.66,1.637,-.301],51)
    render('shelf',[-3.58,1.63,-.724],[-4.68,1.55,-.64],42)
    render('back',[-2.41,1.667,1.976],[-2.928,2.12,4.13],48)
    render('loaves',[-2.394,2.47,3.02],[-2.208,2.692,4.11],34)
    render('counter',[-3.196,1.544,-1.19],[-3.76,1.225,.01],44)
    render('card',[-3.566,1.415,-.693],[-3.77,1.19,0],36)
    render('tasting',[-3.748,1.272,-1.005],[-3.747,1.183,-.163],41)
    render('flour',[-4.022,1.356,-.777],[-4.115,1.257,-.196],34)
    render('tongs',[-3.706,1.714,-.526],[-3.747,1.045,-.185],39)
    render('staff',[-3.233,1.611,.774],[-3.77,1.17,.01],46)
    render('pantry',[-3.902,1.615,.884],[-4.61,1.51,.62],42)
    if(displayStock){
      render('service',[-1.25,1.62,-4.073],[-1.25,1.316,.4],56)
      render('barista',[-2.29,1.612,1.217],[-3.18,1.22,-.1],57)
      const displayCase=(name,refresh=false)=>render(name,[1.623,1.431,-1.117],[1.757,1.379,0],39,refresh)
      displayCase('case')
      for(const p of shop.products)if(p.category==='bakery')p.stock=0
      if(!displayStock.sync())throw new Error('Case did not react to sold-out stock')
      quick?.update()
      displayCase('sold',true)
    }
    quick?.dispose()
    dispose(root)
    l.dispose()
    return {shots,batches,vertices,triangles}
  },{fast:!!FAST,only:process.argv.slice(2),theme:THEME,bare:!!BARE,service:!!SERVICE,logo:LOGO,name:SHOP})
  assert.deepEqual(errors,[])
  console.log(THEME,{batches,vertices,triangles})
  for(const [name,shot] of Object.entries(shots)){
    const path=OUT+'/'+THEME+'-'+name+'.jpg'
    await writeFile(path,Buffer.from(shot.split(',')[1],'base64'))
    console.log(path)
  }
  assert.ok(Object.keys(shots).length,'no matching camera')
}finally{
  await browser.close()
  await server.close()
}
