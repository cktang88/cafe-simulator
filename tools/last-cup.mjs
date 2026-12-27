// DIST=dist WEBGL=1 node --import tsx tools/last-cup.mjs
// LOCAL=1 exercises the same transition with the canvas in the page.
import {chromium} from 'playwright'
import {preview} from 'vite'
import {mkdir} from 'node:fs/promises'
import {strict as assert} from 'node:assert'
import {key} from '../src/state.ts'
import {closeDay,createGame,openDay,setHouse,startOrder,finishOrder,tick,serveOrder,validateGame} from '../src/sim/index.ts'
const live=!!process.env.WEBGL
const out=process.env.FRAMES||'frames/last-cup'
await mkdir(out,{recursive:true})
const g=createGame(702)
setHouse(g,{service:process.env.HERE?'here':'takeaway'})
assert.equal(openDay(g),null)
const [ticket]=g.orders
assert.equal(startOrder(g,ticket.id),null)
assert.equal(finishOrder(g,ticket.id,1),null)
assert.equal(closeDay(g),null)
assert(validateGame(g))
const server=await preview({build:{outDir:process.env.DIST||'dist'},preview:{host:'127.0.0.1',port:0,open:false}})
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--disable-dev-shm-usage',live?'--enable-unsafe-swiftshader':'--disable-webgl']})
try{
 const page=await browser.newPage({viewport:{width:+process.env.W||1024,height:+process.env.H||640},
   reducedMotion:process.env.REDUCED?'reduce':'no-preference'})
 const errors=[]
 if(process.env.TRACE)page.on('console',m=>console.log(m.text().slice(0,220)))
 page.on('pageerror',e=>errors.push(e.message))
 page.setDefaultTimeout(live?165000:15000)
 await page.addInitScript(({key,g})=>{
   localStorage.setItem('cd.sound','off')
   if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({stage:'play',game:g}))
 },{key,g})
 const save=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
 const button=name=>page.getByRole('button',{name,exact:true})
 const snap=label=>page.screenshot({path:out+'/'+label+'.jpg',quality:94})
 await page.goto(server.resolvedUrls.local[0]+(process.env.LOCAL?'?renderer=local':''))
 if(live)await page.locator('canvas.shown[data-view=floor]').waitFor()
 else await button('Dismiss 3D notice').click()
 const serve=button('Serve '+ticket.customer)
 await serve.waitFor()
 await snap('before')
 const expected=structuredClone(g)
 await page.evaluate(key=>{
   const start=performance.now()
   window.events=[]
   window.collected=false
   const check=()=>{
     const el=document.querySelector('.last-pickup,.report')
     if(!el)return
     if(el.matches('.last-pickup')&&!window.held){
       window.held=JSON.parse(localStorage.getItem(key)).game
       window.farewell=el.textContent
     }
     if(el.dataset.presented)window.collected=true
     if(window.events.at(-1)?.name!==el.className)window.events.push({name:el.className,ms:performance.now()-start})
   }
   new MutationObserver(check).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','data-presented']})
 },key)
 if(process.env.AUTO){
   await page.locator('.pace [aria-label="Resume"]').click()
   tick(expected,15)
 }else{
   await serve.click()
   assert.equal(serveOrder(expected,ticket.id),null)
   tick(expected,.1)
 }
 if(live&&!process.env.REDUCED){
   const during=page.locator('.last-pickup')
   await page.waitForFunction(()=>window.held||!!document.querySelector('.report'),null,{timeout:75000}).catch(async e=>{
     console.log((await save()).phase,(await save()).time,await page.evaluate(()=>window.events))
     await snap('stalled')
     throw e
   })
   const {held,farewell}=await page.evaluate(()=>({held:window.held,farewell:window.farewell}))
   assert.ok(held,JSON.stringify(await page.evaluate(()=>window.events)))
   assert.equal(held.today.served,1)
   assert.equal(held.phase,'closing')
   assert.equal(held.orders.length,0)
   assert(validateGame(held))
   assert.match(farewell,new RegExp(ticket.customer,'i'))
   if(process.env.RELOAD)await page.reload()
   else if(process.env.SKIP)await button('Closing report').click()
   else {
     if(await during.isVisible())await snap('hand')
     await page.waitForFunction(()=>window.collected||!!document.querySelector('.report'),null,{timeout:25000})
     if(await during.isVisible())await snap('collected')
   }
 }
 await page.locator('.report').waitFor({timeout:12000})
 await snap('closed')
 const saved=await save()
 assert(validateGame(saved))
 assert.equal(saved.phase,'report')
 assert.equal(saved.history.length,1)
 assert.deepEqual(saved,JSON.parse(JSON.stringify(expected)))
 assert.deepEqual(errors,[])
 const {events,collected}=await page.evaluate(()=>({events:window.events,collected:window.collected}))
 console.log(JSON.stringify({served:saved.today.served,cash:saved.money,time:saved.time,collected,events}))
 if(process.env.RELOAD)assert.equal(saved.history[0].served,1)
 else if(live&&!process.env.REDUCED){
   assert.equal(events.length,2)
   if(!process.env.SKIP)assert(collected,'pickup timed out instead of finishing on the rendered frame')
 }else assert(!events.some(e=>e.name.includes('last-pickup')))
}finally{
 await browser.close()
 await server.close()
}
