// Character look development at the register without loading the floor,
// streets or workrooms. Run node tools/people/face-study.mjs guest2 staff0
// then FAST=1 ... to exercise the software materials. Set WIDTH in metres
// to compare the counter (.7), conversation (.36) and detail (.24) views.
// SHADOWS=1 SUN=.4 includes the production dynamic shadow/AO pass.
// SOLAR=1 includes the shop window field and the time-dependent solar bounce.
// Force expression weights with LIDS=.55 GRIN=.45.
// Compare a turn in front of a bright window with ANGLE=-.5 TURN=8
// BACKDROP='#f2eedc' and repeat with EDGE=0 to disable edge filtering.
// For crown silhouettes, RISE=.046 centres the shot above eye level,
// and ANGLES='[-0.55,0,1.49]' captures specific views in radians.
import {strict as assert} from 'node:assert'
import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {chromium} from 'playwright'
import sharp from 'sharp'
import {createServer} from 'vite'

const fast=!!process.env.FAST,shadows=!!process.env.SHADOWS
const dir=process.env.OUT||('frames/faces-'+(fast?'fast':'native'))
const width=+(process.env.WIDTH||.36)
const size=+(process.env.SIZE||320)
const angles=process.env.ANGLES?JSON.parse(process.env.ANGLES):null
const rise=process.env.RISE==null?null:+process.env.RISE
const frames=+(process.env.TURN||angles?.length||1)
assert(angles===null||Array.isArray(angles)&&angles.length===frames&&angles.every(Number.isFinite),
  'ANGLES must contain one numeric yaw per frame')
assert(rise===null||Number.isFinite(rise),'RISE must be in metres')
assert(Number.isInteger(frames)&&frames>0)
const ids=process.argv.slice(2)
if(!ids.length)ids.push('guest2','guest0','guest5','staff1','guest7','staff2')
assert(ids.every(id=>/^(guest([0-9]|1[0-5])|staff[0-4])$/.test(id)))
await mkdir(dir,{recursive:true})
const app=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-heads',server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
let browser
try{
  await app.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
    args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
  const page=await browser.newPage({viewport:{width:size,height:size}})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
  await page.route('**/__heads',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Face study</title><link rel="icon" href="data:,"><canvas></canvas>'}))
  await page.goto(new URL('/__heads',app.resolvedUrls.local[0]).href)
  await page.evaluate(async options=>{
    const {headshot}=await import('/tools/people/headshot.mjs')
    await headshot(options)
  },{fast,width,size,shadows,angles,rise,field:!!process.env.FIELD,solar:!!process.env.SOLAR,sun:+(process.env.SUN||0),angle:+(process.env.ANGLE||0),hour:+(process.env.HOUR||7),
    weather:process.env.WEATHER||'Sunny',talk:!!process.env.TALK,frames,backdrop:process.env.BACKDROP,
    edge:process.env.EDGE==null?null:+process.env.EDGE,
    lids:process.env.LIDS==null?null:+process.env.LIDS,smile:process.env.GRIN==null?null:+process.env.GRIN})
  const layers=[]
  const cols=Math.min(ids.length*frames,+(process.env.COLS||(frames>1?frames:3)))
  for(const id of ids){
    const results=await page.evaluate(id=>window.person(id),id)
    assert.deepEqual(errors,[])
    for(const [frame,{data,lids}] of results.entries()){
      const i=layers.length
      const key=frames>1?id+'-'+frame:id
      const bytes=Buffer.from(data,'base64')
      await writeFile(join(dir,key+'.png'),bytes)
      console.log(key,'blink',lids.toFixed(3))
      layers.push({input:bytes,left:i%cols*size,top:Math.floor(i/cols)*size})
    }
  }
  await sharp({create:{width:cols*size,height:Math.ceil(layers.length/cols)*size,channels:3,background:'#111'}})
    .composite(layers).png().toFile(join(dir,'all.png'))
  await page.evaluate(()=>window.done())
}finally{
  await browser?.close()
  await app.close()
}
