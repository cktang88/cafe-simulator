// One dividing wall in a dark room. Its sun shadow crosses the camera rays.
// Foreground lettering should interrupt the scattered light at its own depth.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
const server=await createServer({cacheDir:'node_modules/.vite-sun-air',logLevel:'error',
  optimizeDeps:{exclude:['three']},server:{host:'127.0.0.1',watch:null,hmr:false,port:0}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
  const page=await browser.newPage({viewport:{width:484,height:304}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||m.text().includes('INVALID_'))errors.push(m.text().slice(0,550))})
  await page.route('**/check-air',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><link rel="icon" href="/bean.svg"><canvas></canvas>'}))
  await page.goto(server.resolvedUrls.local[0]+'check-air')
  const result=await page.evaluate(async()=>{
    const T=await import('/node_modules/three/build/three.module.js')
    const {Lens}=await import('/src/world/lens.ts')
    const lens=new Lens(document.querySelector('canvas'),true)
    const {camera,renderer,scene}=lens
    camera.position.set(0,1.5,1)
    camera.lookAt(0,1.5,-3)
    lens.config.exterior.value=1
    lens.config.aperture.value=.1
    const sun=new T.DirectionalLight(0xffecdd,12)
    sun.position.set(0,1.5,-15)
    sun.target.position.set(0,1.5,0)
    sun.castShadow=true
    scene.add(sun,sun.target)
    const paint=new T.MeshBasicMaterial({color:0x151515})
    const bounds=[]
    function panel(x,y,z,w,h,shadow=false){
      const mesh=new T.Mesh(new T.BoxGeometry(w,h,.021),paint)
      mesh.position.set(x,y,z)
      mesh.castShadow=shadow
      lens.staticRoot.add(mesh)
      bounds.push(mesh)
      return mesh
    }
    const wall=panel(-2.3,1.5,-6.98,4.6,5,true)
    panel(0,1.5,-5.95,12,8)
    panel(.255,1.37,.29,.14,.12)
    const gl=renderer.getContext()
    const sample=(x,y,z)=>{
      const c=new T.Vector3(x,y,z).project(camera)
      const buf=new Uint8Array(7*7*4)
      gl.readPixels(Math.round((c.x+1)*gl.drawingBufferWidth/2)-3,
        Math.round((c.y+1)*gl.drawingBufferHeight/2)-3,7,7,gl.RGBA,gl.UNSIGNED_BYTE,buf)
      return Array.from({length:3},(_,k)=>Math.round(buf.filter((_,i)=>i%4===k).reduce((a,b)=>a+b,0)/49))
    }
    const draw=()=>{
      lens.render(true,true)
      const left=sample(-1.7,1.5,-5.94),right=sample(1.7,1.5,-5.94)
      const card=sample(.255,1.37,.30)
      if(gl.getError())throw Error('GL error during atmospheric lighting')
      return {left,right,card}
    }
    const enabled=draw()
    lens.config.airDensity.value=0
    const reference=draw()
    lens.config.airDensity.value=1
    wall.position.x=2.3
    const reversed=draw()
    lens.resize(349,231)
    const small=draw()
    lens.config.quality.value=0
    const draft=draw()
    lens.config.quality.value=1
    sun.intensity=0
    const off=draw()
    for(const m of bounds)m.geometry.dispose()
    sun.shadow.dispose()
    paint.dispose()
    lens.dispose()
    return {enabled,reference,reversed,small,draft,off}
  })
  assert.deepEqual(errors,[])
  console.log(JSON.stringify(result))
  const {enabled,reference,reversed,small,draft,off}=result
  assert(enabled.right[0]-enabled.left[0]>26,'light must follow the opening')
  assert(enabled.right[0]>enabled.card[0]+24,'near card must mask distant air')
  assert(reversed.left[0]>reversed.right[0]+26,'shadow must follow the moved wall')
  assert(Math.abs(small.left[0]-reversed.left[0])<5,'lighting after a resize')
  for(const state of [reference,draft,off]){
    assert(Math.abs(state.left[0]-state.right[0])<3)
    assert(Math.abs(state.left[0]-reference.left[0])<4)
  }
}finally{await browser.close();await server.close()}
