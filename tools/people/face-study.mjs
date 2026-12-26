// Character look development at the register without loading the floor,
// streets or workrooms. Run node tools/people/face-study.mjs guest2 staff0
// then FAST=1 ... to exercise the software materials. Set WIDTH in metres
// to compare the counter (.7), conversation (.36) and detail (.24) views.
// SHADOWS=1 SUN=.4 includes the production dynamic shadow/AO pass.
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
  },{fast,width,size,shadows,field:!!process.env.FIELD,sun:+(process.env.SUN||0),angle:+(process.env.ANGLE||0),hour:+(process.env.HOUR||7),
    weather:process.env.WEATHER||'Sunny',talk:!!process.env.TALK})
  const layers=[]
  const cols=Math.min(ids.length,+(process.env.COLS||3))
  for(const [i,id] of ids.entries()){
    const {data,lids}=await page.evaluate(id=>window.person(id),id)
    assert.deepEqual(errors,[])
    const bytes=Buffer.from(data,'base64')
    await writeFile(join(dir,id+'.png'),bytes)
    console.log(id,'blink',lids.toFixed(3))
    layers.push({input:bytes,left:i%cols*size,top:Math.floor(i/cols)*size})
  }
  await sharp({create:{width:cols*size,height:Math.ceil(ids.length/cols)*size,channels:3,background:'#111'}})
    .composite(layers).png().toFile(join(dir,'all.png'))
  await page.evaluate(()=>window.done())
}finally{
  await browser?.close()
  await app.close()
}
