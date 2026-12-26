// Inspect the actual 3D merchandise, independently of the room and people.
// Set INDIVIDUAL=1 to inspect each material at full size.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import sharp from 'sharp'

const {OUT='frames/merch',SIZE='272'}=process.env
const size=Number(SIZE)
const server=await createServer({cacheDir:'node_modules/.vite-merch',logLevel:'warn',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
let browser
try{
  await mkdir(OUT,{recursive:true})
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
    args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage','--no-sandbox']})
  const page=await browser.newPage({viewport:{width:1110,height:730}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||m.text().includes('INVALID_OPERATION'))errors.push(m.text().slice(0,800))})
  await page.route('**/__merch',r=>r.fulfill({contentType:'text/html',body:
    '<!doctype html><title>Merch</title><link rel="icon" href="/bean.svg"><canvas></canvas>'}))
  await page.goto(server.resolvedUrls.local[0]+'__merch')
  const {items,styles}=await page.evaluate(async size=>{
    const {studio}=await import('/src/world/studio.ts')
    const {createGame}=await import('/src/sim/index.ts')
    const {edition,printStyles}=await import('/src/sim/merchPrint.ts')
    const {collections}=await import('/src/sim/design.ts')
    for(const font of ['dm-sans','fraunces','caveat','cormorant-garamond']){
      const link=document.createElement('link')
      link.rel='stylesheet'
      link.href='/node_modules/@fontsource-variable/'+font+'/index.css'
      await new Promise((resolve,reject)=>{link.onload=resolve;link.onerror=reject;document.head.append(link)})
    }
    await Promise.all(['DM Sans','Fraunces','Caveat','Cormorant Garamond'].map(
      font=>document.fonts.load('700 32px "'+font+' Variable"')
    ))
    const g=createGame(2026)
    const items=['mug','cup','bottle','shirt','hat','tote']
    const swatches=['#f7e8cd','#85392a','#4b654b','#e5c8a6','#ddad56','#2a334b']
    const styles=printStyles
    const canvas=document.querySelector('canvas')
    const scene=studio(canvas,size)
    const brand={name:'Honey & Oak',logo:'sun',color:'#1e4134'}
    window.paint=async(base,i)=>{
      const design={...collections.oak.design,lettering:['serif','script','sans'][items.indexOf(base)%3],motif:['grain','line','check','botanical'][items.indexOf(base)%4]}
      const ink=i===0?undefined:items.indexOf(base)%2?'#fff1cd':'#23412d'
      const item={...g.products.find(p=>p.id===base),edition:edition(styles[i],design,ink,['small',undefined,'large','large'][i]),color:swatches[items.indexOf(base)]}
      if(!await scene.display(item,brand))throw Error('Missing merchandise')
      return canvas.toDataURL('image/png').split(',')[1]
    }
    window.done=()=>scene.dispose()
    window.inventory={g,items,swatches,styles,brand}
    return {items,styles:printStyles}
  },size)
  if(!process.env.RACK){
    const photos=[]
    for(const [y,style] of styles.entries())for(const [x,base] of items.entries()){
      const bytes=Buffer.from(await page.evaluate(args=>window.paint(...args),[base,y]),'base64')
      const {channels}=await sharp(bytes).stats()
      assert.ok(channels[3].mean>15&&channels[3].mean<224)
      assert.ok(!photos.some(({input})=>input.equals(bytes)),base+' repeats another print')
      photos.push({input:bytes,left:x*size,top:y*size})
      if(process.env.INDIVIDUAL)await writeFile(OUT+'/'+style+'-'+base+'.png',bytes)
    }
    await sharp({create:{width:size*items.length,height:size*styles.length,channels:3,background:'#f8eee0'}})
      .composite(photos).jpeg({quality:95}).toFile(OUT+'/goods.jpg')
    console.log(photos.length,'distinct merchandise renders')
  }
  await page.evaluate(()=>window.done())
  assert.deepEqual(errors,[])
}finally{
  await browser?.close()
  await server.close()
}
