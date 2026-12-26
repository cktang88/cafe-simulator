// Run the real walking clip with and without an umbrella at every sampled
// time. Use a compact single draw per character, no shop or stage loading.
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdir,writeFile} from 'node:fs/promises'

const out=process.env.OUT??'frames/pavement'
await mkdir(out,{recursive:true})
const server=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-walkers',server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
await server.listen()
const errors=[]
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
  const page=await browser.newPage({viewport:{width:1344,height:466}})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||/INVALID_|THREE.PropertyBinding/.test(m.text()))errors.push(m.text().slice(0,256))})
  await page.route('**/sidewalk-study',r=>r.fulfill({contentType:'text/html',body:'<link rel="icon" href="/bean.svg"><canvas></canvas>'}))
  await page.goto(server.resolvedUrls.local[0]+'sidewalk-study')
  const {stats,shots}=await page.evaluate(async fast=>{
    const {Lens}=await import('/src/world/lens.ts')
    const {pedestrian}=await import('/src/world/passers.ts')
    const {streetModels}=await import('/src/world/sidewalk.ts')
    const {light}=await import('/src/world/light.ts')
    const {relight}=await import('/src/world/daylight.ts')
    const {box,mat}=await import('/src/world/build.ts')
    const l=new Lens(document.querySelector('canvas'))
    const lamps=await light(l.scene,false,fast)
    lamps.sun.castShadow=false
    l.camera.position.set(0,1.33,11)
    l.camera.fov=12.3;l.camera.lookAt(0,1.12,0);l.camera.updateProjectionMatrix()
    l.config.aperture.value=.1
    box(l.staticRoot,mat(0x997a61),0,-.05,0,24,.1,24)
    box(l.staticRoot,mat(0x765538),0,2,-2,24,4,.1)
    const proxy=fast?(await import('/src/world/fast.ts')).fast(l.scene):null
    const stats=[],shots={}
    for(const rain of [false,true]){
      const walkers=await Promise.all(streetModels.map(id=>pedestrian(id,rain)))
      relight(l,lamps,7.8,'Overcast')
      proxy?.update()
      for(const [i,walker] of walkers.entries()){
        const {root,step}=walker
        const mesh=root.getObjectByName('Walker')
        const skel=mesh.skeleton
        const shoes=['LFoot','RFoot','LToe0','RToe0'].map(n=>root.getObjectByName(n))
        const head=root.getObjectByName('Head'),hand=root.getObjectByName('RHand')
        const pole=root.getObjectByName('umbrella')
        let below=1,above=-1,reach=0,hat=10,slide=[]
        const v=head.position.clone(),prev=new Map()
        for(let j=0;j<=60;j++){
          step(j/32)
          root.updateMatrixWorld(true)
          skel.update()
          let sole=1
          for(const shoe of shoes){
            const y=shoe.getWorldPosition(v).y
            if(y<.047&&prev.has(shoe))slide.push(Math.abs((v.z-prev.get(shoe))*32+1))
            prev.set(shoe,v.z)
            sole=Math.min(sole,y)
          }
          below=Math.min(below,sole);above=Math.max(above,sole)
          if(rain){
            v.set(.074,.036,.0);hand.localToWorld(v);pole.worldToLocal(v)
            reach=Math.max(reach,Math.hypot(v.x,v.z))
            head.getWorldPosition(v);v.y+=.192;pole.worldToLocal(v)
            hat=Math.min(hat,.85-.86*(v.x*v.x+v.z*v.z)-v.y)
          }
        }
        stats.push({i:streetModels[i],rain,below,above,reach,hat,slide:slide.sort((a,b)=>a-b)[Math.floor(slide.length*.5)]})
        root.position.set((i-2.5)*1.081,0,0)
        l.actors.add(root)
      }
      for(const [label,angle] of [['side',1.57],['front',-.33]]){
        for(const [i,w] of walkers.entries()){w.step(.09+i*.185);w.root.rotation.y=angle}
        l.render(true)
        shots[(rain?'umbrella':'walk')+'-'+label]=l.renderer.domElement.toDataURL('image/jpeg',.96)
      }
      walkers.forEach(w=>w.dispose())
    }
    proxy?.dispose();l.dispose()
    return {stats,shots}
  },!!process.env.FAST)
  for(const [name,jpg] of Object.entries(shots))await writeFile(out+'/'+name+'.jpg',Buffer.from(jpg.split(',')[1],'base64'))
  assert.deepEqual([...new Set(errors)],[])
  for(const {i,rain,below,above,reach,hat,slide} of stats){
    console.log(i,rain?'rain':'dry',...[below,above,reach,hat,slide].map(n=>n?.toFixed(3)))
    assert.ok(below>-.02&&above<.06,'foot contact')
    assert.ok(slide<.17,'sliding during stance')
    if(rain){
      assert.ok(reach<.02,'hand on handle')
      assert.ok(hat>.05,'head below ribs')
    }
  }
}finally{await browser.close();await server.close()}
