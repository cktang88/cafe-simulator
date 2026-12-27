// Inspect the actual 3D merchandise, independently of the room and people.
// Set INDIVIDUAL=1 to inspect each material at full size.
// RACK=1 FAST=1 node tools/check-merch.mjs isolates the actual retail wall.
// Add PROOFS=1 for a paid second edition and close views of hanging samples.
// VIEWS=shirt,tote limits isolated renders while refining individual materials.
// Add WALK=1 to compare the identical camera with the walk renderer.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import sharp from 'sharp'

const {OUT='frames/merch',SIZE='272'}=process.env
const size=Number(SIZE)
const server=await createServer({cacheDir:'node_modules/.vite-merch',logLevel:'warn',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
let browser
try{
  await mkdir(OUT,{recursive:true})
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
    args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage','--no-sandbox']})
  const page=await browser.newPage({viewport:{width:1110,height:730}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||m.text().includes('INVALID_OPERATION'))errors.push(m.text().slice(0,800))})
  await page.route('**/__merch',r=>r.fulfill({contentType:'text/html',body:
    '<!doctype html><title>Merch</title><link rel="icon" href="/bean.svg"><canvas></canvas>'}))
  await page.goto(server.resolvedUrls.local[0]+'__merch')
  const {items,styles}=await page.evaluate(async({size,rack})=>{
    const {studio}=await import('/src/world/studio.ts')
    const {createGame}=await import('/src/sim/index.ts')
    const {edition,printStyles}=await import('/src/sim/merchPrint.ts')
    const {collections}=await import('/src/sim/design.ts')
    for(const font of ['dm-sans','fraunces','caveat','cormorant-garamond']){
      const link=document.createElement('link')
      link.rel='stylesheet'
      link.href='/node_modules/@fontsource-variable/'+font+'/index.css'
      await new Promise((resolve,reject)=>{link.onload=resolve;link.onerror=reject;document.head.append(link)})
    }
    await Promise.all(['DM Sans','Fraunces','Caveat','Cormorant Garamond'].map(
      font=>document.fonts.load('700 32px "'+font+' Variable"')
    ))
    const g=createGame(2026)
    const items=['mug','cup','bottle','shirt','hat','tote']
    const swatches=['#f7e8cd','#85392a','#4b654b','#e5c8a6','#ddad56','#2a334b']
    const styles=printStyles
    const canvas=document.querySelector('canvas')
    const scene=rack?null:studio(canvas,size)
    const brand={name:'Honey & Oak',logo:'sun',color:'#1e4134'}
    window.paint=async(base,i)=>{
      const design={...collections.oak.design,lettering:['serif','script','sans'][items.indexOf(base)%3],motif:['grain','line','check','botanical'][items.indexOf(base)%4]}
      const ink=i===0?undefined:items.indexOf(base)%2?'#fff1cd':'#23412d'
      const item={...g.products.find(p=>p.id===base),edition:edition(styles[i],design,ink,['small',undefined,'large','large'][i]),color:swatches[items.indexOf(base)]}
      if(!await scene.display(item,brand))throw Error('Missing merchandise')
      return canvas.toDataURL('image/png').split(',')[1]
    }
    window.done=()=>scene?.dispose()
    window.inventory={g,items,swatches,styles,brand}
    return {items,styles:printStyles}
  },{size,rack:!!process.env.RACK})
  if(!process.env.RACK){
    const photos=[]
    for(const [y,style] of styles.entries())for(const [x,base] of items.entries()){
      const bytes=Buffer.from(await page.evaluate(args=>window.paint(...args),[base,y]),'base64')
      const {channels}=await sharp(bytes).stats()
      assert.ok(channels[3].mean>15&&channels[3].mean<224)
      assert.ok(!photos.some(({input})=>input.equals(bytes)),base+' repeats another print')
      photos.push({input:bytes,left:x*size,top:y*size})
      if(process.env.INDIVIDUAL)await writeFile(OUT+'/'+style+'-'+base+'.png',bytes)
    }
    await sharp({create:{width:size*items.length,height:size*styles.length,channels:3,background:'#f8eee0'}})
      .composite(photos).jpeg({quality:95}).toFile(OUT+'/goods.jpg')
    console.log(photos.length,'distinct merchandise renders')
  }else{
    const pictures=await page.evaluate(async({fast,theme,walk,proofs,views})=>{
      const {Lens}=await import('/src/world/lens.ts')
      const {light}=await import('/src/world/light.ts')
      const {relight}=await import('/src/world/daylight.ts')
      const {surfaces}=await import('/src/world/interior.ts')
      const {collections}=await import('/src/sim/design.ts')
      const {edition}=await import('/src/sim/merchPrint.ts')
      const {displayGoods,setSpotlight}=await import('/src/sim/merchandising.ts')
      const {retail}=await import('/src/world/retail.ts')
      const {ready}=await import('/src/world/readiness.ts')
      const {dispose,plane,box,group,batch}=await import('/src/world/build.ts')
      const {g,items,swatches,brand}=window.inventory
      const l=new Lens(document.querySelector('canvas'))
      const lamps=await light(l.scene,false,fast)
      lamps.sun.shadow.mapSize.set(1536,1536)
      lamps.sun.target.position.set(-4.85,1.7,-3.21)
      Object.assign(lamps.sun.shadow.camera,{left:-3,right:3,top:3,bottom:-3})
      lamps.sun.shadow.camera.updateProjectionMatrix()
      const simple=fast?(await import('/src/world/fast.ts')).fast(l.scene):null
      g.decor.design={...collections[theme].design}
      g.brand=brand
      const m=surfaces(theme,g.decor.design)
      const frame=group(l.staticRoot)
      plane(frame,m.floor,-2,0,-3.215,11,10,-Math.PI/2)
      plane(frame,m.plaster,-4.997,1.9,-3.215,11,3.8,0,Math.PI/2)
      box(frame,m.panels,-4.97,.5,-3.215,.062,1,8)
      for(const y of [.097,1.02])box(frame,m.trim,-4.93,y,-3.215,.066,.055,8)
      batch(frame)
      const goods=items.map(id=>g.products.find(p=>p.id===id))
      goods.forEach((p,i)=>{
        p.enabled=true
        p.stock=6
        p.color=swatches[i]
        p.edition=edition(['label','symbol','letters','label','letters','symbol'][i],m.design,i%2?'#fff1cd':'#23412d','large')
      })
      let current
      if(proofs){
        const {setBranding}=await import('/src/sim/merchRuns.ts')
        const {reprint,reprintQuote}=await import('/src/sim/reprint.ts')
        const p=goods[0]
        p.stock=3
        p.edition=edition('house',m.design)
        setBranding(g,{name:'Night Train',logo:'cat',color:'#9f2e46',layout:'arch'})
        const run=reprintQuote(g,p,3)
        const error=reprint(g,p.id,3,false,run.confirmation)
        if(error)throw Error(error)
        current=g.products.at(-1)
      }
      const {root,sync}=await retail(m,g)
      l.staticRoot.add(root)
      await ready()
      relight(l,lamps,9,'Sunny')
      lamps.sun.intensity*=.19
      const shots={}
      function shoot(name,eye,target,fov){
        if(views.length&&!views.includes(name))return
        sync()
        const rack=displayGoods(g)
        for(const piece of [...rack.shelves,rack.tote,rack.shirt]){
          if(!piece)continue
          const sample=root.getObjectByName('retail-item:'+piece.product.id)
          if(!sample?.visible||sample.children[0].count!==piece.count)throw Error('Missing stock for '+piece.product.name)
        }
        simple?.update()
        l.camera.position.set(...eye)
        l.camera.fov=fov
        l.camera.lookAt(...target)
        l.camera.updateProjectionMatrix()
        l.config.aperture.value=.52
        l.config.focus.value=Math.hypot(...eye.map((v,i)=>v-target[i]))
        l.render(true,true)
        shots[name]=l.renderer.domElement.toDataURL('image/jpeg',.97).split(',')[1]
      }
      const wide=[[-2.76,1.61,-3.215],[-4.889,1.915,-3.215],48]
      shoot('full',...wide)
      setSpotlight(g,'mug',true)
      sync()
      // A newly freed display bay can introduce a model built asynchronously.
      await new Promise(resolve=>requestAnimationFrame(resolve))
      shoot('spotlight',...wide)
      if(walk){
        const {walkView}=await import('/src/world/walkRender/view.ts')
        l.camera.updateMatrixWorld()
        l.scene.updateMatrixWorld()
        const view=walkView(l,()=>{})
        try{
          while(!view.ready&&view.active)await new Promise(resolve=>setTimeout(resolve,16))
          if(!view.request(innerWidth,innerHeight))throw Error('Could not render walk')
          while(view.busy)await new Promise(resolve=>setTimeout(resolve,16))
          shots.walk=document.querySelector('.walk-film').toDataURL('image/jpeg',.968).split(',')[1]
        }finally{view.stop()}
      }
      if(proofs){
        if(!root.getObjectByName('retail-item:'+current.id)?.visible||
           !root.getObjectByName('retail-item:mug')?.visible)throw Error('Missing print')
        shoot('editions',[-3.4,1.475,-2.949],[-4.85,1.365,-2.949],42)
        shoot('bags',[-4.08,2.323,-3.418],[-4.85,2.209,-3.29],35)
        shoot('shirt',[-3.975,2.024,-2.395],[-4.85,1.957,-2.51],54)
        shoot('tote',[-4.125,2.071,-4.055],[-4.85,2.025,-4.005],54)
      }
      shoot('close',[-4.04,1.62,-3.175],[-4.85,1.58,-3.3],32)
      goods[0].stock=1
      goods[5].stock=0
      shoot('last',[-3.07,1.642,-2.056],[-4.84,1.84,-3.35],54)
      if(proofs){
        for(const p of g.products)if(p.category==='merch')p.enabled=false
        shoot('packaging',...wide)
      }
      dispose(root)
      dispose(frame)
      simple?.dispose()
      l.dispose()
      return shots
    },{fast:!!(process.env.FAST||process.env.WALK),theme:process.env.THEME??'oak',walk:!!process.env.WALK,proofs:!!process.env.PROOFS,views:process.env.VIEWS?.split(',')??[]})
    assert(Object.keys(pictures).length,'No matching views')
    if(pictures.full&&pictures.spotlight)assert.notEqual(pictures.full,pictures.spotlight)
    for(const [name,bytes] of Object.entries(pictures)){
      await writeFile(OUT+'/'+name+'.jpg',Buffer.from(bytes,'base64'))
    }
    console.log(Object.keys(pictures).length,'retail wall renders')
  }
  await page.evaluate(()=>window.done())
  assert.deepEqual(errors,[])
}finally{
  await browser?.close()
  await server.close()
}
