// node --import tsx tools/rush.mjs
// FRAMES=frames/rush saves each stage of the counter on touch and desktop.
import {strict as assert} from 'node:assert'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {createGame,money,openDay,startBatch,takeOrders,tick,upgradeEquipment,validateGame,MINUTES_PER_SECOND} from '../src/sim/index.ts'
import {arrive,customerPortrait} from '../src/sim/customers.ts'
import {pouring} from '../src/sim/barFlow.ts'
import {heldPayments} from '../src/sim/checkout.ts'
import {key} from '../src/state.ts'

const {FRAMES}=process.env
if(FRAMES)await mkdir(FRAMES,{recursive:true})
const game=createGame(1)
game.money=3500
assert.equal(upgradeEquipment(game,'espresso'),null)
assert.equal(upgradeEquipment(game,'espresso'),null)
assert.equal(openDay(game),null)
for(let j=0;j<24&&game.orders.length<8;j++)arrive(game)
assert.equal(game.orders.length,8)
// Long names and initials must be legible on the rail, printed receipt
// and call control. Never rely on a duplicate first name for selection.
const names=['Jeanette P.','Charlie K.','Richard B.']
for(const [i,customer] of names.entries())Object.assign(game.orders[i],{customer,portrait:customerPortrait(customer)})
assert(validateGame(game))
const expected=structuredClone(game)
assert.equal(startBatch(expected,game.orders[0].id),null)
const app=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-rush',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
let browser
try{
 await app.listen()
 browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--disable-dev-shm-usage','--disable-webgl']})
 const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true,reducedMotion:'reduce'})
 page.setDefaultTimeout(30000)
 const problems=[]
 page.on('pageerror',e=>problems.push(e.message))
 await page.addInitScript(({key,game})=>{
   localStorage.setItem('cd.sound','off')
   if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({stage:'play',game}))
 },{key,game})
 const button=name=>page.getByRole('button',{name,exact:true})
 const read=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
 const selected=page.locator('.ticket .speaker span')
 async function load(game){
   assert(validateGame(game))
   await page.evaluate(({game,key})=>localStorage.setItem(key,JSON.stringify({stage:'play',game})),{game,key})
   await page.reload()
   await button('Dismiss 3D notice').tap()
 }
 const sizes=[[1440,900],[1024,660],[768,561],[390,844],[320,568],[568,320]]
 async function review(label){
   for(const [width,height] of sizes){
     await page.setViewportSize({width,height})
     await page.evaluate(async()=>{
       await document.fonts.ready
       await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
     })
     const errors=await page.evaluate(()=>{
       const issues=[]
       const checks='.handoff,.queue-item[aria-pressed=true],.ticket button,.unpause,.shift-status button,.hud button'
       for(const b of document.querySelectorAll(checks)){
         const {x,y,width,height}=b.getBoundingClientRect()
         if(!width)continue
         if(x<-.5||y<-.5||x+width>innerWidth+.5||y+height>innerHeight+.5)issues.push('outside '+b.className)
         if(!b.contains(document.elementFromPoint(x+width/2,y+height/2)))issues.push('blocked '+b.className)
         if(b.matches('.ticket-buttons button')&&(width<44||height<32))issues.push('small '+b.className)
       }
       // The handwritten font and generous invisible tap areas intentionally
       // extend above and below their lines. Only a clipping ancestor hides them.
       for(const el of document.querySelectorAll('.ticket,.ticket .total,.ticket button,.queue-roll,.ticket .batch small,.handoff b')){
         const clipped=getComputedStyle(el).overflowY!=='visible'&&!el.matches('.queue-roll')
         if(el.scrollWidth>el.clientWidth+1||(clipped&&el.scrollHeight>el.clientHeight+1))
           issues.push('clipped '+el.className+' '+(el.scrollWidth-el.clientWidth)+'×'+(el.scrollHeight-el.clientHeight))
       }
       return issues
     })
     if(errors.length)problems.push([label,width,...errors])
     if(FRAMES)await page.screenshot({path:FRAMES+'/'+label+'-'+width+'.jpg',quality:94})
   }
   console.log(label,'checked at',sizes.length,'sizes')
 }
 await page.goto(app.resolvedUrls.local[0])
 await button('Dismiss 3D notice').tap()
 const batch=button('Start 3 orders')
 assert.equal(await batch.getAttribute('aria-description'),names.join(', '))
 assert.equal(await page.locator('.queue-item[data-linked]').count(),2)
 await review('start')
 // Reviewing the last order should never cut the line or allow someone
 // from the doorway to pay before the person at the counter.
 await page.keyboard.press('ArrowUp')
 assert.equal(await selected.innerText(),game.orders[7].customer)
 assert.match(await page.locator('.ticket .remaining').innerText(),/8th in line/i)
 assert.equal(await button('Quick prep').count(),0)
 assert.equal(await button('Make by hand').count(),0)
 await review('last')
 await button('Take all 8').tap()
 const lineOrder=await read()
 assert.equal(lineOrder.orders[0].paid,game.orders[0].total)
 assert.equal(lineOrder.orders[7].paid,undefined)
 assert.equal(lineOrder.orders[7].checkoutAt,Math.max(...lineOrder.orders.map(o=>o.checkoutAt??0)))
 await load(game)
 await button('Decline order').tap()
 await page.keyboard.press('a')
 await page.keyboard.press('b')
 assert.equal(await button('Keep order').count(),1)
 await page.keyboard.press('Escape')
 await page.keyboard.press('h')
 await page.keyboard.press('a')
 await page.keyboard.press('b')
 await page.keyboard.press('Escape')
 assert.equal((await read()).inventory.beans.qty,game.inventory.beans.qty)
 await batch.tap()
 const started=await read()
 assert(validateGame(started))
 assert.deepEqual(started.orders,expected.orders)
 assert.deepEqual(started.inventory,expected.inventory)
 assert.equal(started.today.served,0)
 assert.equal(started.money,game.money)
 assert.equal(heldPayments(started),game.orders[0].total)
 assert.equal(started.orders.filter(o=>o.checkoutAt).length,2)
 await review('checkout')
 await page.keyboard.press('b')
 assert.deepEqual((await read()).inventory,started.inventory)
 tick(started,(started.orders[0].batchAt-started.time+.0001)/MINUTES_PER_SECOND)
 assert.equal(heldPayments(started),game.orders.slice(0,3).reduce((n,o)=>n+o.total,0))
 // Midway through simultaneous extractions, before an individual group
 // has finished. Restoring a saved shift also restores lane assignments.
 const groups=started.orders.slice(0,3).map(o=>o.bar.find(j=>j.tool==='group'))
 const time=(Math.max(...groups.map(j=>j.from))+Math.min(...groups.map(j=>j.to)))/2
 tick(started,(time-started.time)/MINUTES_PER_SECOND)
 assert.deepEqual(pouring(started).map(o=>o?.customer),names)
 await load(started)
 assert.equal(await selected.innerText(),game.orders[3].customer)
 assert.equal(await button('Quick prep').count(),0)
 assert.equal(await page.locator('.queue-item[aria-description*="Group "]').count(),3)
 assert.deepEqual(await page.locator('.live-group').allTextContents(),['1','2','3'])
 await review('busy')
 // No free shots or hands. The till must still take the other five checks.
 const full=structuredClone(started)
 assert.equal(takeOrders(full,full.orders[3].id),null)
 await button('Take orders · 5').tap()
 const taken=await read()
 assert(validateGame(taken))
 assert.deepEqual(taken.orders,full.orders)
 assert.deepEqual(taken.inventory,started.inventory)
 assert(taken.orders.every(o=>o.paid===o.total||o.checkoutAt>taken.time))
 assert.equal(taken.money,game.money)
 await page.keyboard.press('a')
 assert.deepEqual((await read()).orders,taken.orders)
 await page.locator('.queue-item').nth(3).tap()
 assert.equal(await button('Resume service').count(),1)
 assert.match(await button('Resume service').innerText(),taken.orders[3].paid?/prep/i:/checkout/i)
 assert.equal(await page.locator('.ticket .remaining[data-paid]').count(),Number(taken.orders[3].paid!==undefined))
 assert.equal(await button('Decline order').count(),0)
 await review('queued')
 await load(started)
 await page.locator('.in-progress').tap()
 assert.equal(await selected.innerText(),names[0])
 await review('pulling')
 // Take a new line without taking your eyes off the extraction or
 // interrupting the two other groups. Both mouse and keyboard work.
 const incoming=started.orders.slice(3)
 const due=money(incoming.reduce((n,o)=>n+o.total,0))
 const till=page.locator('.ticket .take-next')
 assert.equal(await till.locator('span').innerText(),'Take all 5')
 assert.equal(await till.locator('b').innerText(),due)
 for(const o of incoming)assert((await till.getAttribute('aria-description')).includes(o.customer))
 await till.tap()
 assert.deepEqual((await read()).orders,full.orders)
 assert.equal(await selected.innerText(),names[0])
 await load(started)
 await page.locator('.in-progress').tap()
 await page.keyboard.press('a')
 assert.deepEqual((await read()).orders,full.orders)
 assert.equal(await selected.innerText(),names[0])
 // A single new check while following another party on the bar. Its
 // amount must be visible before a touch payment, even without a hover.
 const single=structuredClone(started)
 single.orders.splice(4)
 const guest=single.orders[3]
 Object.assign(guest,{customer:'Jeanette C.',portrait:customerPortrait('Jeanette C.')})
 await load(single)
 await page.locator('.in-progress').tap()
 assert.equal(await selected.innerText(),names[0])
 assert.equal(await till.locator('span').innerText(),'Take '+guest.customer)
 assert.equal(await till.locator('b').innerText(),money(guest.total))
 assert((await page.locator('.ticket .remaining').innerText()).includes(money(single.orders[0].total)))
 await review('next')
 await till.tap()
 assert.equal(takeOrders(single,guest.id),null)
 assert.deepEqual((await read()).orders,single.orders)
 assert.equal(await selected.innerText(),names[0])
 tick(started,(Math.max(...started.orders.slice(0,3).map(o=>o.readyAt))-started.time)/MINUTES_PER_SECOND+.005)
 await load(started)
 await review('pickup')
 assert.equal(await selected.innerText(),names[0])
 await page.keyboard.press('r')
 await page.getByRole('status').filter({hasText:names[0]}).waitFor()
 await button('Call '+names[0]+' again').tap()
 assert.deepEqual(await read(),started)
 const missed=structuredClone(started)
 missed.orders.splice(1)
 const drink=missed.orders[0]
 Object.assign(drink,{patience:30,missedCall:true,activity:'phone'})
 missed.time=drink.readyAt+3.2
 await load(missed)
 await page.getByText('Missed the call',{exact:true}).first().waitFor()
 assert.equal(await page.locator('.ticket .serve').count(),0)
 assert.equal(await button('Call '+drink.customer+' again').count(),1)
 await review('missed')
 await page.keyboard.press('r')
 assert.equal((await read()).orders[0].calledBackAt,missed.time)
 await page.locator('.ticket').getByText('On the way',{exact:true}).first().waitFor()
 assert.equal(await page.locator('.ticket .serve').count(),0)
 assert.equal((await read()).today.served,0)
 await review('recalled')
 const distracted=structuredClone(started)
 const other=distracted.orders[1]
 Object.assign(other,{missedCall:true,activity:'phone'})
 distracted.time=Math.max(...distracted.orders.slice(0,3).map(o=>o.readyAt))+3.2
 distracted.orders.splice(2)
 await load(distracted)
 const extra=page.locator('.handoff')
 assert.equal(await extra.getAttribute('aria-label'),'Call '+other.customer+' again')
 await page.keyboard.press('Shift+Enter')
 const called=await read()
 assert.equal(called.orders[1].calledBackAt,distracted.time)
 assert.equal(called.today.served,0)
 assert.equal(await extra.count(),0)
 assert(validateGame(called))
 await load(started)
 await page.keyboard.press('ArrowDown')
 assert.equal(await selected.innerText(),names[1])
 const pin=page.locator('.handoff')
 assert.match(await pin.innerText(),/Also ready/i)
 const pinned=await pin.getAttribute('aria-label')
 await page.keyboard.press('Shift+Enter')
 const paid=await read()
 assert.equal(await selected.innerText(),names[1])
 assert.equal(paid.today.served,1)
 assert.equal(paid.today.sales,started.orders.find(o=>'Serve '+o.customer===pinned).total)
 assert(!paid.orders.some(o=>'Serve '+o.customer===pinned))
 assert.deepEqual(paid.inventory,started.inventory)
 assert(validateGame(paid))
 await page.keyboard.press('Enter')
 const last=names.find(n=>n!==names[1]&&'Serve '+n!==pinned)
 await button('Serve '+last).tap()
 const finished=await read()
 assert(validateGame(finished))
 assert.equal(heldPayments(finished),0)
 assert.equal(finished.today.served,3)
 assert.deepEqual(finished.inventory,started.inventory)
 assert.equal(finished.today.sales,game.orders.slice(0,3).reduce((n,o)=>n+o.total,0))
 // The keyboard batch from the next ticket can safely mix a coffee, a
 // mug, and a lemonade. One drink must not spend the other ticket's cup.
 const remaining=structuredClone(finished)
 assert.equal(startBatch(remaining,remaining.orders[0].id),null)
 await page.keyboard.press('b')
 const mixed=await read()
 assert.deepEqual(mixed.orders,remaining.orders)
 assert.deepEqual(mixed.inventory,remaining.inventory)
 assert.equal(mixed.products.find(p=>p.id==='mug').stock,remaining.products.find(p=>p.id==='mug').stock)
 assert(validateGame(mixed))
 // One till, two owner tickets. Starting the second by hand must
 // wait for its payment, including if the clock was paused throughout.
 await load(game)
 await page.setViewportSize({width:1000,height:670})
 await button('Quick prep').tap()
 assert.equal(await selected.innerText(),names[1])
 await button('Make by hand').tap()
 const checking=await read()
 assert(validateGame(checking))
 assert.equal(checking.orders[0].paid,game.orders[0].total)
 assert(checking.orders[1].checkoutAt>checking.time)
 assert(checking.orders[1].ownerPrep)
 assert.equal(heldPayments(checking),game.orders[0].total)
 assert.equal(await button('Use quick prep').count(),0)
 // A slow test device can take longer to tap Pause than the drink takes
 // to finish. Advance through checkout and hold the first prep frame.
 await page.clock.install({time:new Date('2026-01-01T07:00:00Z')})
 await page.clock.pauseAt(new Date('2026-01-01T07:00:02Z'))
 await button('Resume service').dispatchEvent('click')
 await page.clock.runFor(Math.ceil(1000*(checking.orders[1].checkoutAt-checking.time)/MINUTES_PER_SECOND)+250)
 await button('Use quick prep').waitFor()
 assert((await page.locator('.prep-ticket').textContent()).includes(names[1]))
 await button('Use quick prep').dispatchEvent('click')
 await button('Pause').dispatchEvent('click')
 await page.clock.resume()
 await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')))
 const handmade=await read()
 assert(validateGame(handmade))
 assert.equal(handmade.orders[1].status,'making')
 assert.equal(handmade.orders[1].assigned,'player')
 assert.equal(heldPayments(handmade),game.orders[0].total+game.orders[1].total)
 assert(heldPayments(handmade)>0)
 // Take the whole line on an empty bar in one action. Preparation and
 // collection continue unattended, including after restoring the save.
 await load(game)
 await button('Take all 8').tap()
 const all=await read()
 assert.equal(all.orders.filter(q=>q.status==='making').length,1)
 assert.equal(all.orders.filter(q=>q.checkoutAt!==undefined&&q.status==='waiting').length,7)
 assert.equal(all.today.served,0)
 assert(validateGame(all))
 await load(game)
 await page.keyboard.press('a')
 assert.deepEqual((await read()).orders,all.orders)
 await load(all)
 assert.equal(await page.locator('.ticket .remaining[data-paid]').count(),1)
 await page.clock.pauseAt(new Date('2026-01-01T08:00:00Z'))
 await page.locator('.unpause').dispatchEvent('click')
 await page.clock.runFor(17000)
 const collected=await read()
 assert(validateGame(collected))
 assert.equal(collected.today.served,8)
 assert.equal(heldPayments(collected),0)
 assert.equal(collected.today.lost,all.today.lost)
 assert(!collected.orders.some(o=>all.orders.some(q=>q.id===o.id)))
 await page.clock.resume()
 assert.deepEqual(problems,[])
 console.log('Batch, simultaneous groups, recall, priority handoff, take-all and automatic collection passed')
}finally{
 await browser?.close()
 await app.close()
}
