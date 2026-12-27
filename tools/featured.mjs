// Opening preferences, live service, the hour break and closing receipts.
// FRAMES=frames/hour node --import tsx tools/featured.mjs
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {hire,schedule,campaigns,launchCampaign,serveOrder,createGame,chooseEvent,ingredients,margin,money,MINUTES_PER_SECOND,takeOrders,tick,validateGame} from '../src/sim/index.ts'
import {atRegister} from '../src/sim/checkout.ts'
import {atRisk,supplyList,supplyQuote,withSupplies} from '../src/sim/supplyRun.ts'
import {atBreak,projection,startShift,withDelivery} from '../src/sim/featured.ts'
import {key} from '../src/state.ts'

const {FRAMES}=process.env
if(FRAMES)await mkdir(FRAMES,{recursive:true})
const game=createGame(14)
const server=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-hour',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
let browser
try{
 await server.listen()
 browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
   args:['--disable-dev-shm-usage','--disable-webgl']})
 const page=await browser.newPage({viewport:{width:1300,height:900},hasTouch:true,reducedMotion:'reduce'})
 page.setDefaultTimeout(18000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(({game,key})=>{
   localStorage.setItem('cd.sound','off')
   if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({stage:'play',game}))
 },{game,key})
 const button=name=>page.getByRole('button',{name,exact:true})
 const read=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
 const load=async game=>{
   assert(validateGame(game))
   await page.evaluate(({game,key})=>localStorage.setItem(key,JSON.stringify({stage:'play',game})),{game,key})
   await page.reload()
 }
 async function review(label,selector){
   const sizes=[[1440,900],[1024,660],[768,561],[390,844],[360,740],[320,568],[667,375],[568,320]]
   if(label.startsWith('handover-'))sizes.push([320,480],[480,320],[768,501])
   for(const [width,height] of sizes){
     await page.setViewportSize({width,height})
     await page.evaluate(async()=>{
       await document.fonts.ready
       await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
     })
     const issues=await page.evaluate(selector=>{
       const problems=[]
       const items=[...document.querySelectorAll(selector)]
       const name=el=>el.className||el.innerText
       for(const el of items){
         const box=el.getBoundingClientRect()
         if(!box.width){
           if(!el.matches('button'))problems.push('hidden '+name(el))
           continue
         }
         if(box.top<-.5||box.left<-.5||box.right>innerWidth+.5||box.bottom>innerHeight+.5)
           problems.push('off-screen '+name(el))
         if(el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1)
           problems.push('clipped '+name(el))
         if(el.matches('button')){
           const top=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)
           if(!el.contains(top))problems.push('blocked '+name(el))
           if(el.closest('.play-length,.hour-break')&&(box.width<44||box.height<34))
             problems.push('too small '+name(el))
         }
         if(el.matches('.hour-progress,.play-length')){
           for(const other of document.querySelectorAll('.side-tools button,.unpause,.behind button,.ticket,.dialogue,.morning-link')){
             const b=other.getBoundingClientRect()
             if(b.width&&b.left<box.right&&b.right>box.left&&b.top<box.bottom&&b.bottom>box.top)
               problems.push(name(el)+' overlaps '+name(other))
           }
         }
       }
       if(!items.length)problems.push('missing '+selector)
       return problems
     },selector)
     if(issues.length)errors.push([label,width,height,...issues])
     const size=height===480||height===501?width+'x'+height:width
     if(FRAMES)await page.screenshot({path:FRAMES+'/'+label+'-'+size+'.jpg',quality:93})
   }
   console.log(label,'in',sizes.length,'sizes')
 }
 await page.goto(server.resolvedUrls.local[0])
 await button('Dismiss 3D notice').tap()
 assert.equal(await button('One hour').getAttribute('aria-pressed'),'true')
 assert.match(await page.locator('.play-length small').innerText(),/~\d+ orders?/)
 assert.equal(await page.locator('.play-length small b').innerText(),'2 min at 1×')
 await review('opening','.play-length,.prepare button,.behind button')
 await button('Full day').tap()
 assert.equal(await page.locator('.play-length small b').innerText(),'5m 20s at 1×')
 const full=await read()
 assert.equal(full.pace,'day')
 await page.reload()
 assert.equal(await button('Full day').getAttribute('aria-pressed'),'true')
 await button('Open café').tap()
 await button('Pause').tap()
 assert.equal(await page.locator('.hour-progress').count(),0)
 assert(!(await read()).today.featured)
 await load(full)
 await button('One hour').tap()
 assert.equal((await read()).pace,'hour')
 await button('Open café').tap()
 await button('Pause').tap()
 const shift=await read()
 assert(shift.today.featured)
 const {start,end}=shift.today.featured
 assert.equal(end-start,60)
 assert(shift.time>=start&&shift.time<end)
 assert(validateGame(shift))
 // Bring the game close to the break with actual orders and paid pickups.
 for(let i=0;i<120&&shift.time<end-1;i++){
   if(shift.event)assert.equal(chooseEvent(shift,0),null)
   const unpaid=shift.orders.find(atRegister)
   if(unpaid)assert.equal(takeOrders(shift,unpaid.id),null)
   tick(shift,Math.min(1,end-1-shift.time)/MINUTES_PER_SECOND)
 }
 assert.equal(shift.time,end-1)
 assert(shift.today.served>0)
 const edge=structuredClone(shift)
 tick(edge,1/MINUTES_PER_SECOND)
 assert(atBreak(edge))
 const forecast=projection(edge)
 assert(forecast.served>edge.today.served)
 await load(shift)
 await page.setViewportSize({width:390,height:844})
 await button('Dismiss 3D notice').tap()
 assert.match(await page.locator('.hour-progress').innerText(),/1m(?:in)? left|1 min left/)
 await review('paused','.ticket button,.shift-status button,.unpause')
 await page.setViewportSize({width:390,height:844})
 await page.locator('.unpause').tap()
 const dialog=page.getByRole('dialog',{name:'Your hour at the bar'})
 await dialog.waitFor()
 assert.deepEqual(await dialog.locator('.hour-compare strong').allTextContents(),[money(edge.today.sales),money(forecast.sales)])
 assert.equal((await read()).time,end)
 assert(await button('Keep playing').evaluate(b=>document.activeElement===b))
 await review('decision','.hour-break,.hour-compare,.hour-break button')
 // Preview a new quote, back out without spending, then actually order.
 assert(forecast.stock.length>0,'a low-stock morning exercises the supplier choice')
 const item=ingredients.find(i=>i.name===forecast.stock[0])
 const future=withDelivery(edge,item.id,2,'courier')
 assert(future&&!future.error)
 const before=await read()
 const supplier=page.getByRole('dialog',{name:'Stock for today'})
 const preview=async()=>{
   await button('Review stock').tap()
   await supplier.waitFor()
   if(await button('Single item').count())await button('Single item').tap()
   await button('One more pack').tap()
   await page.getByRole('button',{name:/^Courier/}).tap()
   await page.locator('.buy-pack:enabled').waitFor()
   assert.deepEqual(await page.locator('.pack-compare b').allTextContents(),[money(future.profit),money(future.cash)])
   assert.deepEqual(await read(),before)
 }
 await preview()
 await review('delivery','.hour-delivery,.hour-delivery button,.hour-delivery select')
 await page.keyboard.press('Escape')
 await dialog.waitFor()
 assert.deepEqual(await read(),before)
 await preview()
 await page.locator('.buy-pack').tap()
 await dialog.waitFor()
 assert((await dialog.getByRole('status').innerText()).includes(item.name))
 await review('ordered','.hour-break,.hour-compare,.hour-break button')
 const paid=await read()
 assert(paid.money<before.money)
 assert(validateGame(paid))
 await page.reload()
 await dialog.waitFor()
 assert.deepEqual(await read(),paid)
 assert.deepEqual(await dialog.locator('.hour-compare strong').allTextContents(),[money(edge.today.sales),money(future.sales)])
 await button('Simulate to close').tap()
 await page.getByRole('dialog',{name:'Closing time'}).waitFor()
 const supplied=await read()
 assert.equal(supplied.money,future.cash)
 assert.equal(supplied.today.served,future.served)
 assert.equal(margin(supplied.today),future.profit)
 assert(validateGame(supplied))
 // A busy advertised day needs milk, concentrate and beans on the same truck.
 const rush=createGame(1)
 for(const c of campaigns)assert(!launchCampaign(rush,c.id))
 assert(!startShift(rush))
 while(!atBreak(rush)){
   const waiting=rush.orders.find(o=>atRegister(o)&&rush.time>=o.arrivedAt+.25)
   if(waiting)assert(!takeOrders(rush,waiting.id))
   for(const o of [...rush.orders])if(o.status==='ready')assert(!serveOrder(rush,o.id))
   tick(rush,.5/MINUTES_PER_SECOND)
 }
 const base=projection(rush)
 const selection=supplyList(rush,base)
 const list=atRisk(base)
 assert(Object.keys(base.short).length>=2)
 await load(rush)
 await button('Review stock').tap()
 await button('Single item').tap()
 await button('All '+list.length+' items').tap()
 await page.locator('.buy-pack:enabled').waitFor()
 const whole=withSupplies(rush,selection,supplyQuote(rush,selection).key)
 assert.deepEqual(await page.locator('.pack-compare b').allTextContents(),[money(whole.profit),money(whole.cash)])
 await review('truck','.supply-run,.supply-run button,.pack-compare')
 const skip=list.at(-1)
 for(let n=selection[skip.id];n>0;n--)await button('One less pack of '+skip.name).tap()
 selection[skip.id]=0
 assert.equal(await button('One less pack of '+skip.name).isDisabled(),true)
 const extra=list[0]
 await button('One more pack of '+extra.name).tap()
 selection[extra.id]++
 await button('Single item').tap()
 await button('All '+list.length+' items').tap()
 const receipt=supplyQuote(rush,selection)
 const changed=withSupplies(rush,selection,receipt.key)
 const buy=button('Order for '+money(receipt.cost))
 await page.locator('.buy-pack:enabled').waitFor()
 assert.deepEqual(await page.locator('.pack-compare b').allTextContents(),[money(changed.profit),money(changed.cash)])
 assert.equal((await read()).money,rush.money)
 await buy.tap()
 await dialog.waitFor()
 const restocked=await read()
 assert.equal(restocked.money,+((rush.money-receipt.cost).toFixed(2)))
 assert.equal(restocked.deliveries.length,list.length-1)
 assert(restocked.deliveries.every(d=>d.due===receipt.due&&d.count===selection[d.id]))
 assert(validateGame(restocked))
 await page.reload()
 await dialog.waitFor()
 await button('Simulate to close').tap()
 await page.getByRole('dialog',{name:'Closing time'}).waitFor()
 const truck=await read()
 assert.equal(truck.today.served,changed.served)
 assert.equal(margin(truck.today),changed.profit)
 assert.equal(truck.money,changed.cash)
 assert(validateGame(truck))
 console.log('Edited truck order',selection,receipt.cost,'served',base.served,'→',changed.served)
 await load(edge)
 await page.reload()
 await dialog.waitFor()
 await button('Keep playing').tap()
 await dialog.waitFor({state:'hidden'})
 assert.equal(await page.locator('.hour-progress').count(),0)
 const continuing=await read()
 assert.equal(continuing.phase,'open')
 assert(continuing.time>=end)
 assert(validateGame(continuing))
 await load(edge)
 await button('Simulate to close').tap()
 await page.getByRole('dialog',{name:'Closing time'}).waitFor()
 const closed=await read()
 assert.equal(closed.phase,'report')
 assert.equal(closed.today.served,forecast.served)
 assert.equal(closed.today.sales,forecast.sales)
 assert.equal(closed.today.featured.served,edge.today.served)
 assert(closed.today.featured.simulated)
 assert(validateGame(closed))
 assert.deepEqual(await page.locator('.hour-split strong').allTextContents(),[money(edge.today.sales),money(forecast.sales-edge.today.sales)])
 await review('receipt','.hour-split')
 await button('Start day 2').tap()
 assert.equal(await button('One hour').getAttribute('aria-pressed'),'true')
 const next=await read()
 assert.equal(next.day,2)
 assert(validateGame(next))
 // A 7–9 team that handles all payments needs a real handover.
 const pair=createGame(1)
 for(const id of ['jo','mei']){
   assert.equal(hire(pair,id),null)
   assert.equal(schedule(pair,id,7,9,id==='jo'?'barista':'cashier'),null)
 }
 assert.equal(startShift(pair),null)
 tick(pair,120)
 assert(atBreak(pair))
 const unattended=projection(pair)
 assert.equal(unattended.empty,540)
 const cover=dialog.getByRole('checkbox',{name:/cover the till/i})
 const check=async value=>{
   assert.equal(await cover.isChecked(),value)
   assert.equal((await read()).today.featured.soloCover,value)
 }
 await load(pair)
 assert(!await cover.isChecked())
 assert.match(await cover.innerText(),/9 am–3 pm/)
 await review('handover-off','.hour-break,.hour-compare,.hour-break button,.to-close')
 await cover.tap()
 await check(true)
 const plan=await read()
 const service=projection(plan)
 assert(service.served>unattended.served+20)
 assert.deepEqual(await dialog.locator('.hour-compare strong').allTextContents(),[money(pair.today.sales),money(service.sales)])
 await review('handover-on','.hour-break,.hour-compare,.hour-break button,.to-close')
 await cover.press('Space')
 await check(false)
 await cover.press('Enter')
 await check(true)
 await page.reload()
 await check(true)
 await button('Review stock').tap()
 if(await button('Single item').count())await button('Single item').tap()
 await page.locator('.buy-pack:enabled').tap()
 await check(true)
 await review('handover-ordered','.hour-break,.hour-compare,.hour-break button,.to-close')
 const due=projection(await read())
 await page.reload()
 await check(true)
 await button('Simulate to close').tap()
 await page.getByRole('dialog',{name:'Closing time'}).waitFor()
 const handled=await read()
 assert(validateGame(handled))
 assert.equal(handled.today.served,due.served)
 assert.equal(handled.today.sales,due.sales)
 assert.equal(handled.money,due.cash)
 assert.equal(handled.today.lostByReason['Timed out'],undefined)
 console.log('Solo handover, reload, supply order and confirmation',unattended.served,'→',service.served,'→',handled.today.served)
 assert.deepEqual(errors,[])
 console.log('Play length, saved choices, live orders, break, forecast and closing totals passed')
}finally{
 await browser?.close()
 await server.close()
}
