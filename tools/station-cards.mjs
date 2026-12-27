// Offline Gear illustrations. Two maintenance states of each real 3D
// fixture in situ, including the top chamber of the stacked bakery ovens.
// node tools/station-cards.mjs [bar tea oven] [1 2 3]
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const folder=process.env.OUT||'public/art/gear'
const only=process.argv.slice(2)
const stations=['bar','tea','oven'].filter(s=>!only.some(t=>isNaN(+t))||only.includes(s))
const levels=[1,2,3].filter(i=>!only.some(t=>+t>0)||only.includes(String(i)))
await mkdir(folder,{recursive:true})
const server=await createServer({cacheDir:'node_modules/.vite-gear',logLevel:'warn',
  server:{port:0,host:'127.0.0.1',watch:null,hmr:false}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
  for(const back of [true,false])for(const level of levels){
    const selected=stations.filter(s=>(s==='oven')===back)
    if(!selected.length)continue
    const page=await browser.newPage({viewport:{width:944,height:512}})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message.slice(0,500)))
    page.on('console',m=>{if(m.type()==='error'||m.text().includes('INVALID_OPERATION'))errors.push(m.text().slice(0,600))})
    await page.route('**/gear',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><link rel="icon" href="/bean.svg"><canvas></canvas>'}))
    await page.goto(server.resolvedUrls.local[0]+'gear')
    await page.evaluate(async({level,back})=>{
      const {Lens}=await import('/src/world/lens.ts')
      const {room,aim}=await import('/src/world/room.ts')
      const {barX,barY,teaX,teaY,teaZ}=await import('/src/world/shop.ts')
      const {ready}=await import('/src/world/readiness.ts')
      const {fresh}=await import('/src/state.ts')
      const g=fresh(2026).game
      for(const equipment of Object.values(g.equipment))equipment.level=level-1
      const lens=new Lens(document.querySelector('canvas'))
      const {renderer,camera,config}=lens
      const scene=await room(lens,g,back?'kitchen':'bar')
      await ready()
      const gl=renderer.getContext()
      window.draw=(station,maintenance)=>{
        const bar=station==='bar'
        const machine=g.equipment[back?'oven':bar?'espresso':'prep']
        machine.condition=maintenance?29:100
        const changed=scene.syncDisplays()
        if(maintenance&&!changed)throw Error('Maintenance did not change '+station)
        aim(lens,back?'kitchen':station)
        if(back){
          // Frame one chamber with its independent sets of runners.
          camera.position.set(.243,1.93,.155)
          camera.lookAt(1.86,1.797,-.15)
          camera.fov=39
          config.focus.value=1.46
        }else if(bar){
          camera.position.set(barX+.164,barY+.398,.943)
          camera.lookAt(barX,barY+.27,.027)
          camera.fov=39
          config.focus.value=.824
        }else{
          camera.position.set(teaX-.239,teaY+.535,teaZ-.693)
          camera.lookAt(teaX+.041,teaY+.145,teaZ+.095)
          camera.fov=44
          config.focus.value=.823
        }
        config.aperture.value=2.4
        camera.updateProjectionMatrix()
        lens.render(true,!maintenance)
        if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL station capture failed')
        return renderer.domElement.toDataURL('image/png').split(',')[1]
      }
      window.quit=()=>{scene.dispose();lens.dispose()}
    },{level,back})
    for(const station of selected){
      let before
      for(const maintenance of [false,true]){
        const pixels=Buffer.from(await page.evaluate(args=>window.draw(...args),[station,maintenance]),'base64')
        const name=station+'-'+level+(maintenance?'-service':'')+'.webp'
        const full=sharp(pixels)
        assert((await full.stats()).channels[0].stdev>8,name+' rendered blank')
        const raw=await full.raw().toBuffer()
        if(maintenance)assert(raw.some((value,i)=>Math.abs(before[i]-value)>18),name+' missing visible wear')
        before=raw
        await full.resize(664).webp({quality:89,effort:5}).toFile(folder+'/'+name)
        console.log(name)
      }
    }
    await page.evaluate(()=>window.quit())
    await page.close()
    assert.deepEqual(errors,[])
  }
}finally{
  await browser.close()
  await server.close()
}
