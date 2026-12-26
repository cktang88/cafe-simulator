// FAST=1 node tools/people/party-study.mjs bistro:2:0:5 bench:2:4:9 communal:4:8:13
// Each group uses the regular seated actors and real furniture, without the shop.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {strict as assert} from 'node:assert'
import {mkdir,writeFile} from 'node:fs/promises'
import sharp from 'sharp'
const dir=process.env.OUT||'frames/party'
const ids=process.argv.slice(2)
if(!ids.length)ids.push('bistro:2:0:5','bench:2:4:9','communal:4:8:13','sofa:2:3:14')
await mkdir(dir,{recursive:true})
const {FAST,SHADOWS,SUN='.18',W='604',H='369'}=process.env
const width=+W,height=+H
const server=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-party',server:{host:'127.0.0.1',port:0,hmr:false,watch:null}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader']})
  const page=await browser.newPage({viewport:{width,height}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))})
  await page.route('**/__party',r=>r.fulfill({contentType:'text/html',body:'<title>Table conversation</title><link rel="icon" href="data:,"><canvas></canvas>'}))
  await page.goto(server.resolvedUrls.local[0]+'__party')
  await page.evaluate(async({fast,shadows,sun,width,height})=>{
    const {Lens}=await import('/src/world/lens.ts')
    const {createGame}=await import('/src/sim/index.ts')
    const {createCast}=await import('/src/world/cast.ts')
    const {makePerson}=await import('/src/world/people.ts')
    const {furnish}=await import('/src/world/furnish.ts')
    const {surfaces}=await import('/src/world/interior.ts')
    const {light}=await import('/src/world/light.ts')
    const {relight}=await import('/src/world/daylight.ts')
    const {lampColor}=await import('/src/world/finishes.ts')
    const {dispose,plane,box,group,batch}=await import('/src/world/build.ts')
    const {ready}=await import('/src/world/readiness.ts')
    const {PointLight}=await import('/node_modules/three/build/three.module.js')
    const l=new Lens(document.querySelector('canvas'))
    const {scene,camera}=l
    const lamps=await light(scene,false,fast)
    lamps.bounce.color.copy(lampColor(2800))
    lamps.bounce.intensity=.69
    relight(l,lamps,8,'Sunny')
    lamps.sun.castShadow=shadows
    lamps.sun.target.position.set(-1.537,1,-4.486)
    Object.assign(lamps.sun.shadow.camera,{left:-1.75,right:1.75,top:1.79,bottom:-1.75})
    lamps.sun.shadow.camera.updateProjectionMatrix()
    lamps.sun.shadow.mapSize.set(768,768)
    lamps.sun.intensity*=sun
    const fill=new PointLight(0xfff2e8,.86,3,1.65)
    fill.position.set(-1.3,1.87,-4.22)
    scene.add(fill)
    scene.background.set(0x776658)
    const software=fast?(await import('/src/world/fast.ts')).fast(scene):null
    l.resize(width,height)
    camera.clearViewOffset()
    window.render=async([furniture,n='2',first='0',second='5',frames='68',view='front',name='Eli'])=>{
      const g=createGame()
      g.decor.layout=g.decor.layout.map((_,i)=>i===5?furniture:null)
      const bistro=furniture==='bistro',single=furniture==='communal'&&+n===2
      g.decor.pieces=g.decor.layout.map((_,i)=>i===5?{turns:bistro?1:0,angle:0}:null)
      const m=surfaces('oak',g.decor.design)
      const frame=group(l.staticRoot)
      plane(frame,m.floor,-1.537,0,-4.486,8,6,-Math.PI/2)
      plane(frame,m.plaster,-1.537,1.9,-6.54,8,3.8)
      box(frame,m.panels,-1.537,.443,-6.46,8,.91,.078)
      box(frame,m.trim,-1.537,.924,-6.443,8,.052,.112)
      batch(frame)
      const {root,seats}=await furnish(g.decor.layout,m,g.decor.pieces,false,g.brand)
      l.staticRoot.add(root)
      const ids=[+second,2,11]
      g.guests=[{customer:name,portrait:+first,party:+n,companions:ids.slice(0,+n-1),activity:'chat',chairs:seats.slice(0,+n).map(s=>s.id),until:550}]
      g.visits[name]={day:1,rating:5,favorite:'latte-hot'}
      const loads=[]
      const cast=createCast(l,g,seats,(...args)=>{
        const p=makePerson(...args)
        loads.push(p)
        return p
      })
      cast.sync()
      await Promise.all(loads)
      await ready()
      const x=-1.537,z=-4.486
      const side=view==='right'||view==='left'
      const offset=single?-.6:0
      camera.position.set(x+(side?(view==='right'?1.27:-1.27):.085),1.397,z+offset+(side?.867:+n===4?2.478:bistro?1.893:1.782))
      camera.lookAt(x,1.112,z+offset)
      camera.fov=side?27:+n===4?37:32
      camera.updateProjectionMatrix()
      l.config.focus.value=camera.position.distanceTo(root.position.clone().set(x,1.112,z+offset))
      l.config.aperture.value=1.27
      for(let i=0;i<+frames;i++)cast.animate(1/30)
      l.render(true,shadows)
      const image=l.renderer.domElement.toDataURL('image/png').split(',')[1]
      const people=l.actors.children.filter(r=>r.userData.customer===name)
      const marks=people.map(({userData:d})=>[d.member,d.turn?.member,d.partner?.toFixed(1)])
      cast.dispose()
      dispose(root)
      dispose(frame)
      return {image,marks}
    }
    window.done=()=>{software?.dispose();l.dispose()}
  },{fast:!!FAST,shadows:!!SHADOWS,sun:+SUN,width,height})
  const layers=[]
  for(const [i,id] of ids.entries()){
    const {image,marks}=await page.evaluate(args=>window.render(args),id.split(':'))
    assert.deepEqual(errors,[])
    const input=Buffer.from(image,'base64')
    await writeFile(dir+'/'+id.replaceAll(':','-')+'.png',input)
    console.log(id,marks.map(a=>a.join(' ')).join(' · '))
    layers.push({input,left:(i%2)*width,top:Math.floor(i/2)*height})
  }
  await sharp({create:{width:2*width,height:Math.ceil(ids.length/2)*height,channels:3,background:'#111'}})
    .composite(layers).png().toFile(dir+'/all.png')
  await page.evaluate(()=>window.done())
}finally{await browser?.close();await server.close()}
