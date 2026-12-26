// Targeted WebGL review. Reuse one renderer, camera and light for each view.
// FAST=1 OUT=frames/bread node tools/pastry-study.mjs rack cookie croissant
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdir,writeFile} from 'node:fs/promises'

const {FAST,W=750,H=449,OUT='frames/pastry'}=process.env
const app=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-pastry',
 server:{watch:null,port:0,host:'127.0.0.1',hmr:false}})
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
 args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader']})
try{
 await app.listen()
 await mkdir(OUT,{recursive:true})
 const page=await browser.newPage({viewport:{width:+W,height:+H}})
 const errors=[]
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 page.on('pageerror',e=>errors.push(e.message))
 const url=app.resolvedUrls.local[0]
 await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><canvas></canvas>'}))
 await page.goto(url)
 const images=await page.evaluate(async({fast,only})=>{
  const {Lens}=await import('/src/world/lens.ts')
  const {light}=await import('/src/world/light.ts')
  const {relight}=await import('/src/world/daylight.ts')
  const {ready}=await import('/src/world/readiness.ts')
  const {createGame}=await import('/src/sim/index.ts')
  const {box,mat,group,dispose}=await import('/src/world/build.ts')
  const g=createGame(196)
  const l=new Lens(document.querySelector('canvas'))
  const lamps=await light(l.scene,true,fast)
  const quick=fast?(await import('/src/world/fast.ts')).fast(l.scene):null
  lamps.sun.shadow.mapSize.set(1024,1024)
  Object.assign(lamps.sun.shadow.camera,{left:-2.25,right:2.25,top:2.25,bottom:-2.25})
  lamps.sun.shadow.camera.updateProjectionMatrix()
  lamps.sun.shadow.normalBias=.003
  l.camera.near=.014
  l.config.clip.value.set(.014,70)
  l.config.aperture.value=.52
  const output={}
  const pick=name=>!only.length||only.includes(name)
  const draw=(name,eye,aim,angle,back=true)=>{
   if(!pick(name))return
   relight(l,lamps,7.5,'Sunny',back)
   l.camera.position.set(...eye)
   l.camera.lookAt(...aim)
   l.camera.fov=angle
   l.camera.updateProjectionMatrix()
   l.config.focus.value=Math.hypot(...aim.map((t,i)=>t-eye[i]))
   quick?.update()
   l.render()
   output[name]=l.renderer.domElement.toDataURL('image/jpeg',.975)
  }
  const products=g.products.filter(p=>p.category==='bakery')
  const pastry=base=>products.find(p=>p.base===base)
  if(['rack','tray','sheet','baked','stage','custom','proofed','bagels'].some(pick)){
   const {Shop}=await import('/src/world/backKit.ts')
   const {trayMotion}=await import('/src/world/backTrays.ts')
   const {bakeryRack}=await import('/src/world/backAppliances.ts')
   const {rackY}=await import('/src/world/backTrayPlan.ts')
   const b=new Shop('kitchen'),motion=trayMotion(b,g)
   bakeryRack(b,motion)
   const rack=b.finish()
   l.staticRoot.add(rack)
   const behind=group(rack,-1.876,0,-1.167,.208)
   box(behind,mat(0xb5a494),0,1.55,-.61,6,3.5,.05)
   await ready()
   const aim=(name,base,eye,fov)=>{
    rack.userData.backFocus={bay:'rack',item:base}
    rack.userData.syncBack()
    draw(name,eye,[-1.834,rackY(5)+.054,-.904],fov)
   }
   draw('rack',[-1.61,1.68,.333],[-1.86,1.441,-1.157],37)
   aim('tray','cookie',[-1.676,1.726,-.46],39)
   aim('sheet','croissant',[-1.652,1.707,-.412],38)
   if(pick('proofed')||pick('bagels')){
    for(const id of ['bread','bagel'])Object.assign(pastry(id),{stock:6,enabled:true})
    aim('proofed','bread',[-1.665,1.716,-.385],38)
    aim('bagels','bagel',[-1.665,1.716,-.385],38)
   }
   if(pick('custom')){
    pastry('bread').stock=pastry('bagel').stock=0
    for(const [i,base] of ['bun','cake','tart','scone','brownie','muffin'].entries()){
     Object.assign(pastry(base),{enabled:true,stock:6,
      flavor:['cinnamon','chocolate','','berry','chocolate','berry'][i],
      topping:['glaze','cream','berries','drizzle','chips','nuts'][i]})
    }
    pastry('cookie').stock=pastry('croissant').stock=0
    aim('custom','tart',[-1.65,1.656,.001],57)
   }
   if(pick('baked')||pick('stage')){
    const {ovenGoods}=await import('/src/world/backGoods.ts')
    const base=group(l.staticRoot)
    const goods=ovenGoods(base)
    box(base,mat(0x64584e,.51,.53),0,-.011,0,.638,.021,.528)
    const assorted=['cake','muffin','bun','scone','brownie','tart','cookie','croissant']
    for(const [i,id] of assorted.entries())Object.assign(pastry(id),{
      flavor:['chocolate','berry','cinnamon','citrus','','','',''][i],
      topping:['','nuts','glaze','drizzle','chips','berries','chips',''][i],
    })
    for(const rise of [0,1]){
     goods.update(()=>{
      goods.paper([0,.00011,0],0,6,rise,true)
      assorted.forEach((id,i)=>goods.place(pastry(id),
       [((i%4)-1.5)*.151,.00073,i<4?-.077:.083],-.34+Math.sin(i)*.6,rise,.856,!!rise,i))
     })
     await ready()
     draw(rise?'baked':'stage',[.051,.389,.556],[0,.036,.009],34)
    }
    dispose(base)
   }
   dispose(rack)
  }
  for(const display of ['display','loaves'])if(pick(display)){
    const {surfaces}=await import('/src/world/interior.ts')
    const {retail}=await import('/src/world/retail.ts')
    const {resolveDesign}=await import('/src/sim/design.ts')
    const m=surfaces('oak',{...resolveDesign('oak'),retail:'none'})
    const game=createGame(197)
    if(display==='loaves'){
      for(const p of game.products.filter(p=>p.category==='bakery')){
        p.enabled=['bagel','bread'].includes(p.id)
        p.stock=p.enabled?8:0
      }
    }
    const {root}=await retail(m,game)
    l.staticRoot.add(root)
    for(let i=0;i<2;i++)box(root,m.ceramic,1.755,1.194+i*.241,-.022,1.068,.024,.468)
    await ready()
    draw(display,[1.405,1.804,-.782],[1.748,1.475,-.041],33,false)
    dispose(root)
  }
  if(['cookie','croissant','bagel','bread','goods','flour'].some(pick)){
   const {makePastry}=await import('/src/world/pastry.ts')
   const base=group(l.staticRoot)
   box(base,mat(0xc9b6a3),0,-.018,0,3,.036,3)
   for(const name of ['cookie','croissant','bagel','bread','goods']){
    if(!pick(name))continue
    const hero=group(base)
    for(const [i,p] of products.entries()){
      if(name!=='goods'&&name!==p.base)continue
      if(name==='goods'&&i>=8)continue
      const item=await makePastry(p,true,g.brand)
      if(name==='goods')item.position.set((i%4-1.5)*.152,0,i<4?-.076:.078)
      hero.add(item)
    }
    await ready()
    if(name==='goods')draw(name,[.052,.389,.556],[0,.036,.009],34)
    else if(name==='bagel'||name==='bread')draw(name,[.017,.156,.181],[0,.028,0],31)
    else draw(name,[.011,.095,.165],[0,name==='cookie'?.012:.022,0],name==='cookie'?24:31)
    dispose(hero)
   }
   if(pick('flour')){
    const set=group(base)
    for(const [i,logo] of ['wheat','leaf','monogram'].entries()){
      const brand={...g.brand,initials:'CO',logo}
      const item=await makePastry(pastry('bread'),true,brand)
      item.position.x=(i-1)*.149
      set.add(item)
    }
    draw('flour',[.023,.462,.192],[0,.041,0],34)
    dispose(set)
   }
   dispose(base)
  }
  quick?.dispose()
  l.dispose()
  return output
 },{fast:!!FAST,only:process.argv.slice(2)})
 assert.deepEqual(errors,[])
 for(const [name,image] of Object.entries(images)){
   const path=OUT+'/'+name+'.jpg'
   await writeFile(path,Buffer.from(image.split(',')[1],'base64'))
   console.log(path)
 }
}finally{
 await browser.close()
 await app.close()
}
