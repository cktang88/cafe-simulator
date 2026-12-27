// Capture incoming linear radiance at the counter and inside the group.
// No dynamic geometry, operator or drink is present in either capture.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import sharp from 'sharp'
import {compactMaps} from './steelMaps.mjs'
import {packProbe} from '../src/world/probePack.ts'

const level=+(process.env.LEVEL??1)
assert([0,1,2].includes(level))
const file='steel'+(level===1?'':String(level+1))
const folder=process.env.FRAMES||'frames/'+file
await mkdir(folder,{recursive:true})
const server=await createServer({cacheDir:'node_modules/.vite-steel',logLevel:'warn',
  server:{port:0,host:'127.0.0.1',watch:null,hmr:false}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
  const page=await browser.newPage({viewport:{width:368,height:216}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,860))})
  await page.route('**/steel',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><link rel="icon" href="/bean.svg"><canvas></canvas>'}))
  // Seed analytic lighting from the existing pair while bootstrapping
  // a new width. counterMix is set to zero before the actual captures.
  if(level!==1)await page.route('**/bar/'+file+'.bin',r=>r.fulfill({path:'public/bar/steel.bin'}))
  await page.goto(server.resolvedUrls.local[0]+'steel')
  await page.evaluate(async level=>{
    const T=await import('/node_modules/three/build/three.module.js')
    const {Lens}=await import('/src/world/lens.ts')
    const {room}=await import('/src/world/room.ts')
    const {ready}=await import('/src/world/readiness.ts')
    const {fresh}=await import('/src/state.ts')
    const {barX,barY}=await import('/src/world/shop.ts')
    const g=fresh(2026).game
    g.equipment.espresso.level=level
    g.weather='Overcast'
    g.time=660
    const l=new Lens(document.querySelector('canvas'))
    const {scene,renderer}=l
    const shop=await room(l,g,'floor',false)
    await ready()
    // The base capture must remain reproducible after installing the maps.
    if(shop.steel)shop.steel.strength.value=0
    const station=scene.getObjectByName('Espresso bar')
    if(!station)throw Error('Missing coffee machine')
    l.actors.visible=false
    const gl=renderer.getContext()
    const pm=new T.PMREMGenerator(renderer)
    window.capture=inside=>{
      station.visible=inside
      scene.updateMatrixWorld(true)
      renderer.shadowMap.needsUpdate=true
      const at=new T.Vector3(barX,barY+(inside?.191:.276),inside?.115:.278)
      const target=pm.fromScene(scene,0,.003,60,{position:at,size:256})
      const buffer=new Uint8Array(523776)
      // One texel covers less than a degree. Discard the mirror mip.
      // Custom samplers use native render-target face ordering and UVs.
      let cursor=0
      for(let face=0;face<6;face++)for(let lod=1;lod<=5;lod++){
        const side=target.width>>lod
        const pixels=new Float32Array(side*side*4)
        renderer.setRenderTarget(target,face,lod)
        gl.readPixels(0,0,side,side,gl.RGBA,gl.FLOAT,pixels)
        const code=gl.getError()
        if(code!==gl.NO_ERROR)throw Error('Probe readback '+code)
        let peak=0
        for(let i=0;i<pixels.length;i+=4){
          const v=Math.max(.00012,pixels[i],pixels[i+1],pixels[i+2])
          peak=Math.max(peak,v)
          const power=Math.ceil(Math.log2(v)),scale=255/2**power
          for(let j=0;j<3;j++)buffer[cursor++]=Math.max(0,Math.round(pixels[i+j]*scale))
          buffer[cursor++]=127+power
        }
        if(!(peak>.004&&peak<10000))throw Error('Invalid light on face '+face+' at mip '+lod+' peak '+peak)
      }
      if(cursor!==buffer.length)throw Error('Incorrect cubemap size '+cursor)
      renderer.setRenderTarget(null)
      target.dispose()
      let encoded=''
      for(let i=0;i<cursor;i+=32768)encoded+=String.fromCharCode(...buffer.subarray(i,i+32768))
      return btoa(encoded)
    }
    window.quit=()=>{pm.dispose();shop.dispose();l.dispose()}
  },level)
  const packed=[]
  for(const id of ['room','group']){
    const data=Buffer.from(await page.evaluate(inside=>window.capture(inside),id==='group'),'base64')
    assert.deepEqual(errors,[])
    assert.equal(data.length,523776)
    const faces=[]
    for(let face=0;face<6;face++){
      const pixels=Buffer.alloc(128*128*3)
      let i=face*87296
      for(let j=0;j<pixels.length;j+=3,i+=4){
        const scale=2**(data[i+3]-127)/255
        for(let c=0;c<3;c++){
          const l=data[i+c]*scale
          pixels[j+c]=Math.round(255*Math.pow(l/(l+.45),1/2.2))
        }
      }
      faces.push({input:pixels,left:face%3*128,top:Math.floor(face/3)*128,raw:{width:128,height:128,channels:3}})
    }
    await sharp({create:{width:384,height:256,channels:3,background:'black'}}).composite(faces).png().toFile(folder+'/'+id+'.png')
    console.log(id,data.length)
    packed.push(data)
  }
  await page.evaluate(()=>window.quit())
  assert.deepEqual(errors,[])
  const bytes=gzipSync(packProbe(compactMaps(Buffer.concat(packed))),{level:9})
  console.log('Filtered station maps',bytes.length,'bytes')
  await writeFile(process.env.OUT||'public/bar/'+file+'.bin',bytes)
}finally{
  await browser.close()
  await server.close()
}
