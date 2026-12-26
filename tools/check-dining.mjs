// FAST=1 node tools/check-dining.mjs oak mill walnut
// VIEWS=setting ARRANGEMENT=lamp FAST=1 node tools/check-dining.mjs oak oak:cone oak:bell
// Isolate the banquette, a bistro and their centerpieces at player height.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {createServer} from 'vite'
import {chromium} from 'playwright'

const {OUT='frames/dining',FAST,W=940,H=540,VIEWS,HOUR=8,ARRANGEMENT}=process.env
const themes=process.argv.slice(2)
if(!themes.length)themes.push('oak')
const server=await createServer({cacheDir:'node_modules/.vite-dining',logLevel:'error',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
  await mkdir(OUT,{recursive:true})
  const page=await browser.newPage({viewport:{width:Number(W),height:Number(H)}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||/INVALID_/.test(m.text()))errors.push(m.text().slice(0,900))})
  const url=server.resolvedUrls.local[0]
  await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<link rel="icon" href="/bean.svg"/><canvas></canvas>'}))
  await page.goto(url)
  const stats=await page.evaluate(async({fast,hour})=>{
    const T=await import('/node_modules/three/build/three.module.js')
    const {Lens}=await import('/src/world/lens.ts')
    const {light}=await import('/src/world/light.ts')
    const {relight}=await import('/src/world/daylight.ts')
    const {hangLamps}=await import('/src/world/pendantLight.ts')
    const {surfaces}=await import('/src/world/interior.ts')
    const {collections}=await import('/src/sim/design.ts')
    const {furnish}=await import('/src/world/furnish.ts')
    const {createGame}=await import('/src/sim/index.ts')
    const {tableDrink}=await import('/src/world/tableware.ts')
    const {ready}=await import('/src/world/readiness.ts')
    const {dispose,plane,box,group,batch}=await import('/src/world/build.ts')
    const l=new Lens(document.querySelector('canvas'))
    const lamps=await light(l.scene,false,fast)
    lamps.sun.shadow.mapSize.set(1536,1536)
    lamps.sun.target.position.set(3,0,-4.7)
    Object.assign(lamps.sun.shadow.camera,{left:-4.5,right:4.5,top:4,bottom:-4})
    lamps.sun.shadow.camera.updateProjectionMatrix()
    const simple=fast?(await import('/src/world/fast.ts')).fast(l.scene):null
    const g=createGame()
    g.decor.layout=[null,null,null,'bench',null,null,'bistro','bench',null,null,null,'bench']
    window.dining=async(scheme,arrangement,views,options)=>{
      const [theme,shade,top]=scheme.split(':')
      g.decor.design={...collections[theme].design,...options}
      if(top)g.decor.design.tabletop=top
      if(arrangement)g.decor.design.arrangement=arrangement
      if(shade)g.decor.design.shade=shade
      const m=surfaces(theme,g.decor.design)
      const frame=group(l.staticRoot)
      plane(frame,m.floor,3,0,-4.7,11,10,-Math.PI/2)
      plane(frame,m.plaster,3,1.9,-8,11,3.8)
      plane(frame,m.plaster,4.997,1.9,-4.7,11,3.8,0,-Math.PI/2)
      box(frame,m.panels,4.97,.4,-4.7,.066,.8,8)
      for(const y of [.097,.77])box(frame,m.trim,4.918,y,-4.7,.066,.078,8)
      batch(frame)
      const {root,seats}=await furnish(g.decor.layout,m,undefined,false,g.brand)
      l.staticRoot.add(root)
      const cup=tableDrink(g.decor,seats.find(s=>s.slot===6),g.products.find(p=>p.id==='latte-hot'))
      l.staticRoot.add(cup)
      const counts={triangles:0,draws:0}
      root.traverse(o=>{
        if(!o.isMesh)return
        counts.triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3
        counts.draws++
      })
      await ready()
      relight(l,lamps,hour,'Sunny')
      lamps.sun.intensity*=.22
      hangLamps(l,lamps.bounce,m.design)
      simple?.update()
      const shots={}
      function shoot(name,eye,target,fov){
        if(views&&!views.includes(name))return
        l.camera.position.set(...eye)
        l.camera.fov=fov
        l.camera.lookAt(...target)
        l.camera.updateProjectionMatrix()
        l.config.aperture.value=.89
        l.config.focus.value=Math.hypot(...eye.map((v,i)=>v-target[i]))
        l.render(true,!Object.keys(shots).length)
        shots[name]=l.renderer.domElement.toDataURL('image/jpeg',.965)
      }
      shoot('setting',[1.372,1.07,-4.057],[1.557,.899,-4.45],37)
      shoot('bistro',[.792,1.223,-3.48],[1.612,.744,-4.396],41)
      shoot('bench',[2.083,1.18,-3.635],[3.853,.614,-4.534],47)
      shoot('edge',[.997,.947,-4.05],[1.53,.675,-4.493],40)
      shoot('face',[1.467,1.613,-4.362],[1.51,.743,-4.47],53)
      shoot('run',[2.07,1.473,-.23],[3.856,.47,-4.559],48)
      dispose(root);dispose(frame);dispose(cup)
      return {shots,counts}
    }
    window.release=()=>{simple?.dispose();l.dispose()}
    return l.software
  },{fast:!!FAST,hour:Number(HOUR)})
  for(const theme of themes){
    const {shots,counts}=await page.evaluate(args=>window.dining(...args),[theme,ARRANGEMENT,VIEWS?.split(','),JSON.parse(process.env.DESIGN||'{}')])
    assert.deepEqual(errors,[])
    for(const [key,value] of Object.entries(shots)){
      const name=OUT+'/'+theme.replaceAll(':','-')+'-'+key+'.jpg'
      await writeFile(name,Buffer.from(value.split(',')[1],'base64'))
    }
    console.log(theme,stats?'software':'hardware',counts)
  }
  await page.evaluate(()=>window.release())
}finally{
  await browser.close()
  await server.close()
}
