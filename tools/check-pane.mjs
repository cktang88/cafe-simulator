// Trace one reflected pendant through the real lens without building a room.
// A moving door must change the virtual position just as a moved camera does.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'

const server=await createServer({cacheDir:'node_modules/.vite-pane',logLevel:'warn',optimizeDeps:{exclude:['three']},
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try {
  const page=await browser.newPage({viewport:{width:502,height:320}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||m.text().includes('INVALID_'))errors.push(m.text().slice(0,480))})
  await page.route('**/test-pane',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><link rel="icon" href="/bean.svg"><canvas></canvas>'}))
  await page.goto(server.resolvedUrls.local[0]+'test-pane')
  const samples=await page.evaluate(async()=>{
    const T=await import('/node_modules/three/build/three.module.js')
    const {Lens}=await import('/src/world/lens.ts')
    const {paneGlass}=await import('/src/world/windowGlass.ts')
    const {luminousCenters}=await import('/src/world/pendantPlan.ts')
    const {fast}=await import('/src/world/fast.ts')
    const {oak}=await import('/src/sim/design.ts')
    const lens=new Lens(document.querySelector('canvas'))
    const {scene,renderer,camera}=lens
    const {width,height}=renderer.domElement
    const sun=new T.DirectionalLight(0xfff5ef,0)
    scene.add(sun)
    const gl=renderer.getContext(),rgb=new Uint8Array(4)
    const reports=[]
    for(const software of [false,true]){
      const quick=software?fast(scene):null
      for(const [caseName,yaw,eye,opt] of [
        ['left',0,-2.14,{}],['right',0,.44,{}],['swing',-.396,-.54,{}],
        ['drop',0,-2.14,{drop:1520}],['dim',0,-2.14,{brightness:15}],
        ['cool',0,-2.14,{bulb:5000}],['warm',0,-2.14,{bulb:2200}],
      ]){
        const design={...oak,...opt}
        const glass=new T.Mesh(new T.PlaneGeometry(16,6),paneGlass(true,design))
        glass.position.set(-2.66,1.8,-8)
        glass.rotation.y=yaw
        lens.staticRoot.add(glass)
        camera.position.set(eye,1.46,-2.11)
        camera.fov=38
        camera.setViewOffset(width,height,11,9,width,height)
        camera.lookAt(-2.5,2.03,-8)
        camera.updateProjectionMatrix()
        const {x,y,z}=luminousCenters(design)[2]
        const image=new T.Vector3(x,y,z)
        const normal=new T.Vector3(0,0,1).applyQuaternion(glass.quaternion)
        image.addScaledVector(normal,-2*normal.dot(image.clone().sub(glass.position)))
        lens.render()
        image.project(camera)
        const px=Math.floor((image.x+1)*width/2),py=Math.floor((image.y+1)*height/2)
        const sample=(i,j)=>{
          gl.readPixels(i,j,1,1,gl.RGBA,gl.UNSIGNED_BYTE,rgb)
          return [...rgb].slice(0,3)
        }
        reports.push({caseName,software,px,py,core:sample(px,py),away:sample(px+1,py-27),error:gl.getError()})
        lens.staticRoot.remove(glass)
        glass.material.dispose()
        glass.geometry.dispose()
      }
      quick?.dispose()
    }
    lens.dispose()
    return reports
  })
  assert.deepEqual(errors,[])
  for(const s of samples){
    console.log(s.software?'fast':'full',s.caseName,s.px,s.py,s.core,s.away)
    assert.equal(s.error,0)
    assert(s.core[0]>s.away[0]+33,'missing reflected image of '+s.caseName)
  }
  for(const software of [true,false]){
    const pick=name=>samples.find(s=>s.caseName===name&&s.software===software)
    assert(pick('left').py>pick('drop').py+13)
    assert(pick('left').px!==pick('right').px)
    assert(pick('left').core[0]>pick('dim').core[0]+38)
    assert(pick('cool').core[2]>pick('warm').core[2]+41)
  }
}finally{await browser.close();await server.close()}
