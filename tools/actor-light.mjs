// Reuse one tiny test scene instead of loading all the café assets. It
// catches frozen, doubled or detached shadows on cached service views.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'

const server=await createServer({cacheDir:'node_modules/.vite-sun',logLevel:'warn',server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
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
  const results=await page.evaluate(async()=>{
    const {Lens}=await import('/src/world/lens.ts')
    const {Mesh,BoxGeometry,MeshStandardMaterial,DirectionalLight,AmbientLight,Vector3,Group}=await import('/node_modules/three/build/three.module.js')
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
    const pick=(x,z)=>{
      const v=new Vector3(x,0,z).project(camera)
      gl.readPixels(Math.floor(272*(v.x+1)),Math.floor(163*(v.y+1)),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
      return pixel[0]
    }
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
    l.dispose()
    return samples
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
}finally{
  await browser.close()
  await server.close()
}
