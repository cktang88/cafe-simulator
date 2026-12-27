// Verify that an actual customer (including a slow GLB) gets their turn.
// npm run build && node --import tsx tools/first-customer.mjs
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {chromium} from 'playwright'
import {preview} from 'vite'
import {fresh,key} from '../src/state.ts'
import {hire,validateGame} from '../src/sim/index.ts'
import {startShift} from '../src/sim/featured.ts'

const {FRAMES,DIST,MODE,CHROME}=process.env
const out=resolve(FRAMES||'frames/entry')
await mkdir(out,{recursive:true})
let delay
const server=await preview({configFile:false,plugins:[{
 name:'slow-first-visitor',
 configurePreviewServer(server){
   server.middlewares.use((req,res,next)=>{
     if(delay?.pattern.test(req.url))delay.accept().then(()=>next())
     else next()
   })
 },
}],build:{outDir:DIST||'dist'},preview:{host:'127.0.0.1',port:0,open:false}})
const b=await chromium.launch({executablePath:CHROME||'/usr/bin/chromium',args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
 for(const mode of MODE?[MODE]:['worker','local']){
   const save=fresh(42)
   save.stage='play'
   for(const id of ['jo','mei'])assert.equal(hire(save.game,id),null)
   const preview=structuredClone(save.game)
   assert.equal(startShift(preview),null)
   const [o]=preview.orders
   const page=await b.newPage({viewport:{width:1000,height:620}})
   const stamp=Date.now()
   const log=(...args)=>console.log(mode,((Date.now()-stamp)/1000).toFixed(1),...args)
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   page.on('console',m=>{if(/INVALID_OPERATION|INVALID_VALUE|GL:.*error|shader error/i.test(m.text()))errors.push(m.text().slice(0,240))})
   page.setDefaultTimeout(120000)
   await page.addInitScript(({key,save})=>{
     localStorage.setItem('cd.sound','off')
     localStorage.setItem(key,JSON.stringify(save))
   },{key,save})
   const read=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
   const button=name=>page.getByRole('button',{name,exact:true})
   const shot=name=>page.screenshot({path:out+'/'+mode+'-'+name+'.jpg',quality:94})
   let admit,loaded,requested=false
   const hint=new Promise(r=>{loaded=r})
   const ok=new Promise(r=>{admit=r})
   // Deliberately delay just the first rig, allowing all room assets through.
   delay={pattern:new RegExp('/people/guest'+o.portrait+'\\.glb'),accept:async()=>{
     requested=true
     log('visitor requested');loaded()
     await ok
   }}
   await page.goto(server.resolvedUrls.local[0]+'?renderer='+mode,{waitUntil:'domcontentloaded'})
   await page.locator('.viewport canvas.shown').waitFor()
   log('room ready')
   const impatient=new Promise((_,reject)=>{
     const timer=setTimeout(()=>reject(new Error('first guest was never prefetched')),20000)
     hint.then(()=>clearTimeout(timer))
   })
   await Promise.race([hint,impatient])
   assert.equal((await read()).phase,'planning')
   // Pause on the first caption inside the render turn. A frame readback
   // on CPU-only Chromium can take longer than a whole order.
   await page.evaluate(()=>{
     const watch=new MutationObserver(()=>{
       const talk=document.querySelector('.dialogue')
       if(!talk)return
       watch.disconnect()
       document.querySelector('.clock button[aria-label="Pause"]')?.click()
     })
     watch.observe(document.body,{childList:true,subtree:true})
   })
   await button('Open café').click()
   const slip=page.locator('.ticket')
   await slip.waitFor()
   await page.waitForTimeout(720)
   const first=await read()
   assert.equal(first.time,preview.time)
   assert.equal(first.orders[0].customer,o.customer)
   assert.equal(await page.locator('.dialogue').count(),0)
   log('waiting for visitor',requested)
   const start=Date.now()
   admit()
   await page.locator('.dialogue').waitFor()
   const elapsed=Date.now()-start
   await page.locator('.unpause').waitFor()
   log('time to appear',elapsed)
   const met=await read()
   log('greeting',met.time,met.orders[0]?.status,elapsed)
   assert.equal(met.orders[0]?.customer,o.customer)
   assert.equal(met.orders[0]?.paid,undefined)
   assert(met.time<preview.time+2)
   assert(validateGame(met))
   assert.equal(await page.locator('.viewport canvas.shown').getAttribute('data-renderer')||'local',mode)
   await shot('greeting')
   assert(elapsed<23000,'greeting was released by a timeout')
   assert(requested)
   await page.locator('.unpause').click()
   await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).game.orders[0]?.paid!==undefined,key)
   const paid=await read()
   assert.equal(paid.orders[0]?.paid,o.total)
   assert(validateGame(paid))
   assert.deepEqual(errors,[])
   log('paid',paid.orders[0]?.paidAt)
   await page.close()
 }
}finally{
 await b.close()
 await server.close()
}

