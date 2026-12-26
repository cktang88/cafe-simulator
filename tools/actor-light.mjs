// Reuse one tiny test scene instead of loading all the café assets. It
// catches frozen, doubled or detached shadows on cached service views.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'

const server=await createServer({cacheDir:'node_modules/.vite-sun',logLevel:'warn',optimizeDeps:{exclude:['three']},server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
const screens='frames/moving-light'
mkdirSync(screens,{recursive:true})
try{
  const page=await browser.newPage({viewport:{width:544,height:326}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,512))})
  await page.route('**/laboratory',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><head><link rel="icon" href="/bean.svg"></head><body><canvas id="canvas"></canvas></body>'}))
  await page.goto(server.resolvedUrls.local[0]+'laboratory')
  const {results,probes}=await page.evaluate(async()=>{
    const {Lens}=await import('/src/world/lens.ts')
    const {Mesh,BoxGeometry,MeshStandardMaterial,MeshBasicMaterial,DirectionalLight,AmbientLight,Vector3,Group}=await import('/node_modules/three/build/three.module.js')
    const l=new Lens(window.canvas)
    const {renderer,scene,camera}=l
    const gl=renderer.getContext(),pixel=new Uint8Array(4)
    const board=new Mesh(new BoxGeometry(8,.16,6),new MeshStandardMaterial({color:0xaaaaaa}))
    board.position.y=-.08
    board.receiveShadow=true
    const sun=new DirectionalLight(0xffffff,9)
    sun.castShadow=true
    sun.position.set(4,4,0)
    sun.shadow.camera.far=17
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.mapSize.set(512,512)
    sun.shadow.bias=-.001
    scene.add(sun,sun.target,new AmbientLight(0xffffff,.38))
    l.staticRoot.add(board)
    const guest=new Group()
    guest.userData.customer='Silhouette'
    const figure=new Mesh(new BoxGeometry(.32,.9,.3),new MeshStandardMaterial({color:0x03704a}))
    figure.castShadow=true
    figure.position.y=.45
    guest.add(figure)
    camera.position.set(0,3.35,2)
    camera.lookAt(0,0,0)
    camera.fov=41
    camera.setViewOffset(544,326,13,16,544,326)
    camera.updateProjectionMatrix()
    const sample=(x,y,z)=>{
      const v=new Vector3(x,y,z).project(camera)
      if(Math.max(Math.abs(v.x),Math.abs(v.y))>=1)throw Error('Offscreen probe '+[x,y,z])
      gl.readPixels(Math.floor(272*(v.x+1)),Math.floor(163*(v.y+1)),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
      return [...pixel.slice(0,3)]
    }
    const pick=(x,z)=>sample(x,0,z)[0]
    const samples=[]
    let drawCount=0
    board.onBeforeRender=()=>{drawCount++}
    function record(name,refresh){
      const t=performance.now()
      l.render(refresh,refresh)
      const left=pick(-.46,0),right=pick(.45,0),ref=pick(1.5,0),ms=Math.round(performance.now()-t)
      samples.push({name,left,right,ref,ms,drawCount,error:gl.getError(),image:window.canvas.toDataURL('image/jpeg',.93).split(',')[1]})
    }
    record('blank',true)
    l.actors.add(guest)
    record('left',false)
    guest.position.x=.91
    record('right',false)
    for(let i=0;i<3;i++)record('still'+i,false)
    l.actors.remove(guest)
    record('clear',false)
    // Darken the shop and keep the camera crop. A matte receiver isolates
    // local spill on a moving shoulder from the overall room fill.
    const {oak}=await import('/src/sim/design.ts')
    const {hangLamps}=await import('/src/world/pendantLight.ts')
    const bounce=new DirectionalLight()
    sun.intensity=0
    l.config.night.value=1
    l.config.aperture.value=0
    camera.position.set(0,4.35,2)
    camera.lookAt(-.61,1.2,-.5)
    figure.position.y=1.
    figure.material=new MeshBasicMaterial({color:0x69594b})
    l.actors.add(guest)
    l.render(true,true)
    let expectedDraws=2
    const probes={}
    function measure(id,{x=-.61,z=.35,bulb=2200,brightness=100,shade='globe',night=1,cloud=0,taskLight=62}={}){
      guest.position.set(x,0,z)
      hangLamps(l,bounce,{...oak,bulb,brightness,shade,taskLight})
      l.config.night.value=night
      l.config.cloud.value=cloud
      l.render(false,false)
      probes[id]={top:sample(x,1.45,z),side:sample(x,1.13,z+.15)}
      if(gl.getError())throw Error('GL error at '+id)
      if(drawCount!==expectedDraws)throw Error('Moving figure invalidated the cached room')
    }
    measure('off',{brightness:0})
    measure('warm')
    measure('cool',{bulb:5000})
    measure('dim',{brightness:15})
    measure('sun',{night:0})
    measure('rain',{night:0,cloud:1})
    measure('pay',{x:0,z:-.88})
    measure('cone',{x:0,z:-.88,shade:'cone'})
    measure('edgeL',{x:.326})
    measure('edgeR',{x:.354})
    measure('line',{x:0,z:-.88,taskLight:0})
    camera.position.set(0,3.35,5.02)
    camera.lookAt(-.61,1.22,2.93)
    l.render(true,true)
    expectedDraws++
    measure('behind',{z:2.93,taskLight:0})
    measure('apron',{z:2.93,taskLight:100})
    const {seating}=await import('/src/world/seating.ts')
    const [inner,outer]=seating(Array(12).fill('bistro')).slice(6,8)
    camera.position.set(2.66,4.7,-1.93)
    camera.lookAt(2.66,1.2,-4.2)
    l.render(true,true)
    expectedDraws++
    const seat=inner.seats[1]
    measure('tableOff',{...seat,brightness:0})
    measure('table',{...seat})
    measure('tableCone',{...seat,shade:'cone'})
    measure('banquette',outer.seats[1])
    measure('rowL',{x:2.22,z:-3.23})
    measure('rowR',{x:2.22,z:-3.2})
    l.dispose()
    return {results:samples,probes}
  })
  for(const {image,...s} of results){
    console.log(s)
    writeFileSync(screens+'/'+s.name+'.jpg',Buffer.from(image,'base64'))
    assert.equal(s.drawCount,1)
    assert.equal(s.error,0)
  }
  assert.deepEqual(errors,[])
  const [a,b,c]=results,d=results.at(-1)
  assert.ok(b.left<a.left-32&&Math.abs(b.right-a.right)<=3)
  assert.ok(c.right<a.right-32&&Math.abs(c.left-a.left)<=3)
  assert.equal(d.left,a.left)
  assert.equal(d.right,a.right)
  assert.equal(d.ref,a.ref)
  console.table(probes)
  const {warm,cool,dim,off,sun,rain,pay,cone,edgeL,edgeR}=probes
  assert.ok(warm.top[0]>dim.top[0]+16&&dim.top[0]>off.top[0]+3)
  assert.ok(cool.top[2]>warm.top[2]+12)
  assert.ok(Math.abs(warm.side[0]-off.side[0])<=3)
  assert.deepEqual(sun,off)
  assert.ok(sun.top[0]<rain.top[0]&&rain.top[0]<warm.top[0])
  assert.ok(pay.top[0]>cone.top[0]+2)
  assert.ok(Math.abs(edgeL.top[0]-edgeR.top[0])<=3)
  assert.ok(probes.apron.side[0]>probes.behind.side[0]+10)
  assert.deepEqual(probes.line,pay)
  const {table,tableOff,tableCone,banquette,rowL,rowR}=probes
  assert.ok(table.top[0]>tableOff.top[0]+9)
  assert.ok(banquette.top[0]>tableOff.top[0]+9)
  assert.ok(table.top[0]>tableCone.top[0]+6)
  assert.ok(Math.abs(rowL.top[0]-rowR.top[0])<=3)
}finally{
  await browser.close()
  await server.close()
}
