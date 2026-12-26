// Real plated pastry meshes under a small diffuse light, without the room.
// Run node tools/people/check-snacks.mjs [cookie croissant …].
import {strict as assert} from 'node:assert'
import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {chromium} from 'playwright'
import sharp from 'sharp'
import {createServer} from 'vite'

const dir=process.env.OUT||'frames/bites'
const size=+(process.env.SIZE||288)
const wanted=process.argv.slice(2)
await mkdir(dir,{recursive:true})
const app=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-bites',server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
let browser
try{
  await app.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
    args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
  const page=await browser.newPage({viewport:{width:size,height:size}})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('console',msg=>{if(msg.type()==='error'||msg.text().includes('NaN'))errors.push(msg.text())})
  await page.route('**/__bites',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Crumb</title><link rel="icon" href="data:,"><canvas></canvas>'}))
  await page.goto(new URL('/__bites',app.resolvedUrls.local[0]).href)
  const rows=await page.evaluate(async ({wanted,size})=>{
    const {makePastry}=await import('/src/world/pastry.ts')
    const {tornPastry,portions}=await import('/src/world/tornPastry.ts')
    const {bases}=await import('/src/sim/catalog.ts')
    const {dispose,lathe,mat,shade,box}=await import('/src/world/build.ts')
    const T=await import('/node_modules/three/build/three.module.js')
    const renderer=new T.WebGLRenderer({canvas:document.querySelector('canvas'),antialias:true})
    const scene=new T.Scene()
    renderer.setSize(size,size)
    renderer.shadowMap.enabled=true
    const camera=new T.PerspectiveCamera(28,1,.018,2)
    camera.position.set(-.277,.241,-.182)
    camera.lookAt(0,.025,0)
    const sun=new T.DirectionalLight(0xffe4c3,2.24)
    sun.position.set(.14,.46,-.315)
    sun.castShadow=true
    Object.assign(sun.shadow.camera,{left:-.15,right:.15,top:.15,bottom:-.15,near:.07,far:1.2})
    sun.shadow.normalBias=.00031
    scene.add(sun,new T.HemisphereLight(0xfffbf4,0xbe835f,1.657))
    box(scene,mat(0x966644),0,-.013,0,1,.026,1)
    lathe(scene,mat(0xf8ecdc,.24),[[0,0],[.049,0],[.077,.009],[.077,.013],[.061,.009],[.048,.006],[0,.006]],32)
    shade(scene,0,.0066,0,.126,.121,.51)
    const rows=[]
    for(const b of bases.filter(v=>v.category==='bakery'&&(!wanted.length||wanted.includes(v.id)))){
      const design={name:b.name,base:b.id,topping:b.id==='bun'?'glaze':b.id==='cookie'?'chips':b.id==='tart'?'berries':b.id==='bagel'?'sesame':'',flavor:b.id==='brownie'?'chocolate':''}
      const model=await makePastry(design,false)
      const extent=new T.Box3().setFromObject(model,true).getSize(new T.Vector3())
      model.scale.setScalar(Math.min(1.1,.136/Math.max(extent.x,extent.z)))
      model.position.y=.007
      scene.add(model)
      if(b.id==='croissant'&&!model.getObjectByName('croissant'))throw Error('No croissant scan')
      const advance=tornPastry(model,design)
      const samples=[]
      for(let n=0;n<portions;n++){
        const before=performance.now()
        advance(n)
        const dt=performance.now()-before
        if(n&&!model.getObjectByName('torn crumb').visible)throw Error(b.id+' has no cut face')
        renderer.render(scene,camera)
        samples.push({image:renderer.domElement.toDataURL(),ms:dt})
      }
      advance(portions)
      if(model.visible)throw Error('Leftover '+b.id)
      dispose(model)
      rows.push({base:b.id,samples})
    }
    renderer.dispose()
    return rows
  },{wanted,size})
  assert.deepEqual(errors,[])
  assert.ok(rows.length)
  const composite=[]
  const cols=rows[0].samples.length
  for(const [i,{base,samples}] of rows.entries()){
    console.log(base,samples.map(d=>d.ms.toFixed(2)).join(' '))
    for(const [j,{image}] of samples.entries()){
      const input=Buffer.from(image.split(',')[1],'base64')
      composite.push({input,left:size*j,top:size*i})
      if(process.env.SAVE)await writeFile(join(dir,base+'-'+j+'.png'),input)
    }
  }
  await sharp({create:{width:cols*size,height:rows.length*size,channels:3,background:'#453421'}})
    .composite(composite).jpeg({quality:94}).toFile(join(dir,'cuts.jpg'))
  console.log('Rendered',rows.length*cols,'snack portions.')
}finally{
  await browser?.close()
  await app.close()
}
