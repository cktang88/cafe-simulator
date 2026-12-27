// FAST=1 OUT=frames/register node tools/check-counter.mjs well idle sale
// Isolated register and espresso bar. Use light-study.mjs for the entire café.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {createServer} from 'vite'
import {chromium} from 'playwright'

const {OUT='frames/register',FAST,W=936,H=540,THEME='oak',SHADE,BAKERY}=process.env
const server=await createServer({cacheDir:'node_modules/.vite-counter',logLevel:'warn',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
  await server.listen()
  await mkdir(OUT,{recursive:true})
  const page=await browser.newPage({viewport:{width:+W,height:+H}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||m.text().includes('INVALID_OPERATION'))errors.push(m.text().slice(0,700))})
  const url=server.resolvedUrls.local[0]
  await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><link rel="icon" href="/bean.svg"/><canvas></canvas>'}))
  await page.goto(url)
  const pictures=await page.evaluate(async({theme,fast,only,shade,bakery})=>{
    const {Lens}=await import('/src/world/lens.ts')
    const {light}=await import('/src/world/light.ts')
    const {hangLamps}=await import('/src/world/pendantLight.ts')
    const {relight}=await import('/src/world/daylight.ts')
    const {surfaces}=await import('/src/world/interior.ts')
    const {fixtures,barX,barY}=await import('/src/world/shop.ts')
    const {makeBar}=await import('/src/world/bar.ts')
    const {enamel}=await import('/src/world/enamel.ts')
    const {createGame,openDay}=await import('/src/sim/index.ts')
    const {ready}=await import('/src/world/readiness.ts')
    const {dispose,place,plane}=await import('/src/world/build.ts')
    await Promise.all(['dm-sans','cormorant-garamond','caveat'].map(async id=>{
      const name={'dm-sans':'DM Sans','cormorant-garamond':'Cormorant Garamond',caveat:'Caveat'}[id]
      const file='/node_modules/@fontsource-variable/'+id+'/files/'+id+'-latin-wght-normal.woff2'
      document.fonts.add(await new FontFace(name+' Variable','url('+file+')',{weight:'100 900'}).load())
    }))
    const l=new Lens(document.querySelector('canvas'))
    const lamps=await light(l.scene,false,fast)
    const m=surfaces(theme)
    const fill=await import('/node_modules/three/build/three.module.js').then(({PointLight})=>new PointLight(0xfff2e8,.86,3,1.65))
    fill.position.set(.68,1.87,.257)
    l.scene.add(fill)
    const shop=createGame()
    hangLamps(l,lamps.bounce,m.design)
    lamps.sun.shadow.mapSize.set(768,768)
    Object.assign(lamps.sun.shadow.camera,{left:-2.8,right:2.8,top:2,bottom:-.5})
    lamps.sun.shadow.camera.updateProjectionMatrix()
    l.staticRoot.add(fixtures(m,shop,undefined,l.actors))
    if(bakery){
      const {retail}=await import('/src/world/retail.ts')
      const {root}=await retail(m,shop)
      l.staticRoot.add(root)
    }
    if(bakery||!only.length||only.some(v=>['well','floor','milk','bar'].includes(v))){
      place(l.staticRoot,enamel(makeBar(),m.design),barX,barY,0)
    }
    plane(l.staticRoot,m.floor,0,0,-1.85,10,12.3,-Math.PI/2)
    plane(l.staticRoot,m.plaster,0,1.92,-7.97,10,3.88)
    await ready()
    relight(l,lamps,7,'Sunny')
    if(shade)lamps.sun.intensity*=.23
    const quick=fast?(await import('/src/world/fast.ts')).fast(l.scene):null
    const frames={}
    const photograph=(name,eye,target,fov,redraw=true)=>{
      if(only.length&&!only.includes(name))return
      l.camera.position.set(...eye)
      l.camera.fov=fov
      l.camera.lookAt(...target)
      l.camera.updateProjectionMatrix()
      l.config.aperture.value=.8
      l.config.focus.value=Math.hypot(...eye.map((v,i)=>v-target[i]))
      l.render(redraw||!Object.keys(frames).length,!Object.keys(frames).length)
      frames[name]=l.renderer.domElement.toDataURL('image/jpeg',.96)
    }
    photograph('floor',[-.103,1.624,1.38],[.238,1.35,-4.25],54)
    if(bakery){
      photograph('cloche',[-.434,1.428,.473],[-.545,1.227,-.309],33)
      photograph('cloche-guest',[-.33,1.545,-1.31],[-.52,1.235,-.236],33)
      photograph('till',[.406,1.471,.595],[.859,1.216,-.183],38)
      photograph('case',[1.591,1.51,-1.126],[1.714,1.344,-.022],39)
      photograph('sweets',[.519,1.601,-1.799],[1.149,1.448,-.087],48)
    }
    photograph('well',[-.085,1.507,1.205],[.112,1.077,-.022],46)
    photograph('milk',[-.35,1.585,.922],[-.654,1.035,.157],42)
    photograph('wash',[-.083,1.46,.385],[-.165,1.036,.13],33)
    photograph('bar',[barX,1.471,1.03],[barX,1.28,0],51)
    photograph('print',[.576,1.296,.37],[.774,1.129,.044],37)
    photograph('bell',[1.073,1.355,.578],[.839,1.088,.136],47)
    photograph('guest',[.626,1.543,-.924],[.755,1.114,-.049],46)
    photograph('desk',[.43,1.559,.889],[.815,1.132,.057],42)
    const screen=(name,refresh)=>photograph(name,[.673,1.476,.59],[.98,1.24,.025],29,refresh)
    screen('idle',true)
    openDay(shop)
    screen('sale',!frames.idle)
    if(!only.length||only.some(v=>v.startsWith('pass'))){
      const {pickupStand}=await import('/src/world/pickup.ts')
      const stand=pickupStand(l.actors,shop)
      const show=(id,productId,name,qty=1,takeaway=true)=>({...shop.orders[0],id,customer:id,status:'ready',takeaway,
        items:[{productId,name,price:5,qty}],total:5*qty})
      shop.orders=[show('Maya','matcha-iced','Iced matcha'),show('Wes','mug','Mug')]
      stand.sync()
      photograph('pass',[.304,1.455,.465],[.322,1.141,-.298],37)
      photograph('pass-reverse',[.276,1.53,-1.14],[.321,1.121,-.32],36)
      shop.orders=[show('Jade','latte-hot','Latte',3),show('Nora','espresso-hot','Espresso',2,false)]
      stand.sync()
      photograph('pass-tray',[.261,1.61,.44],[.264,1.126,-.256],36)
      photograph('pass-carrier',[.033,1.427,-.007],[.014,1.092,-.306],40)
      shop.orders[1]=show('Nora','latte-hot','Latte',2,false)
      stand.sync()
      photograph('pass-latte',[.401,1.419,-.017],[.448,1.107,-.292],32)
      shop.orders.push(show('Sam','matcha-iced','Iced matcha',2))
      stand.sync()
      photograph('pass-three',[-.03,1.658,.91],[.17,1.147,-.172],43)
      photograph('pass-iced',[.187,1.299,.529],[.21,1.13,.107],39)
      stand.dispose()
    }
    quick?.dispose()
    dispose(l.scene)
    l.dispose()
    return frames
  },{theme:THEME,fast:!!FAST,shade:!!SHADE,bakery:!!BAKERY,only:process.argv.slice(2)})
  assert.deepEqual(errors,[])
  assert(Object.keys(pictures).length,'unknown counter view')
  if(pictures.sale&&pictures.idle)assert(pictures.sale!==pictures.idle,'stale register')
  for(const [name,data] of Object.entries(pictures)){
    const path=OUT+'/'+THEME+'-'+name+'.jpg'
    await writeFile(path,Buffer.from(data.split(',')[1],'base64'))
    console.log(path)
  }
}finally{
  await browser.close()
  await server.close()
}
