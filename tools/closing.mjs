// Reconcile the actual next-day state with the receipt at desktop & phone sizes.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {createGame,openDay,closeDay,dismissOrder,setRefill,validateGame,hire,tick,chooseEvent,money,margin,cashChange,nextDay} from '../src/sim/index.ts'
import {repeatCandidates} from '../src/sim/products.ts'
import {key} from '../src/state.ts'
import {openingPlan} from '../src/sim/opening.ts'
import {timeLabel} from '../src/management/common.tsx'

const server=await createServer({cacheDir:'node_modules/.vite-closing',server:{port:0,watch:null,hmr:false,host:'127.0.0.1'}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--disable-webgl']})
const errors=[]
const game=createGame()
const sku=(g,id)=>g.products.find(p=>p.base===id)
for(const id of ['mug','cookie','croissant'])assert.equal(setRefill(game,sku(game,id).id,id==='mug'?100:4),null)
assert.equal(openDay(game),null)
assert.equal(dismissOrder(game,game.orders[0].id),null)
assert.equal(closeDay(game),null)
const frames=process.env.FRAMES||'frames'
mkdirSync(frames,{recursive:true})
try{
 for(const [width,height] of [[1280,800],[393,810],[320,568],[667,375]]){
   const page=await browser.newPage({viewport:{width,height}})
   page.on('pageerror',e=>errors.push(e.message))
   await page.addInitScript(({key,game})=>localStorage.setItem(key,JSON.stringify({stage:'play',game})),{key,game})
   await page.goto(server.resolvedUrls.local[0])
   const forecast=page.locator('.morning')
   await forecast.waitFor()
   await page.evaluate(()=>document.fonts.ready)
   const receipt=await forecast.innerText()
   for(const line of ['$672.00','$426.00','butter','Skipped'])assert.ok(receipt.includes(line),receipt)
   assert.equal(await page.locator('.report').evaluate(el=>el.scrollWidth-el.clientWidth),0)
   await page.screenshot({path:frames+'/close-'+width+'.jpg',quality:94})
   for(const name of ['Ceramic mug tomorrow','Croissant tomorrow'])await page.getByRole('checkbox',{name}).uncheck()
   const update=await forecast.innerText()
   for(const line of ['$0.00','$1,098.00','On hold'])assert.ok(update.includes(line),update)
   assert.doesNotMatch(update,/butter|skipped/i)
   await page.getByRole('button',{name:'Start day 2'}).click()
   await forecast.waitFor({state:'detached'})
   const state=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
   assert.ok(validateGame(state))
   assert.equal(state.day,2)
   assert.equal(state.money,1098)
   assert.equal(sku(state,'cookie').stock,24)
   assert.equal(sku(state,'croissant').stock,0)
   assert.equal(sku(state,'mug').refill,100)
   await page.close()
   console.log(width,height,'receipt and day two reconciled')
 }
 function runShift(seed,...ids){
   const staffed=createGame(seed)
   for(const id of ids)assert.equal(hire(staffed,id),null)
   assert.equal(openDay(staffed),null)
   while(staffed.phase!=='report'){
     if(staffed.event)assert.equal(chooseEvent(staffed,staffed.event.options.findIndex(q=>!q.cost)),null)
     tick(staffed,1200)
   }
   return staffed
 }
 // Paying for supplies on another day can mask an operating loss.
 function example(ids,match) {
   for(let seed=1;seed<=60;seed++){
     const shop=runShift(seed,...ids)
     if(match(shop))return shop
   }
   throw Error('Missing closing scenario for '+ids.join(', '))
 }
 const staffed=example(['jo','sam','mei'],g=>margin(g.today)<0&&cashChange(g.today)>0)
 const day=staffed.today
 assert.ok(margin(day)<0&&cashChange(day)>0)
 const page=await browser.newPage({viewport:{width:390,height:844}})
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(({key,game})=>localStorage.setItem(key,JSON.stringify({stage:'play',game})),{key,game:staffed})
 await page.goto(server.resolvedUrls.local[0])
 const receipt=page.locator('.day-tape')
 for(const line of [money(day.wages),money(margin(day)),money(cashChange(day)),'Shifts overlap'])assert.ok((await receipt.innerText()).includes(line))
 const {shorter}=openingPlan(staffed)
 const details=await receipt.innerText()
 assert.ok(details.includes(shorter.name+'’s regular '+(shorter.start?'start':'finish')+' to '+timeLabel(shorter.hour)))
 assert.ok(details.includes(money(shorter.savings)+' on tomorrow’s wages.'))
 await receipt.locator('summary').click()
 assert.ok((await receipt.innerText()).includes(money(day.costOfGoods)))
 await receipt.locator('summary').click()
 await page.screenshot({path:frames+'/close-payroll.jpg',quality:94})
 await page.close()
 console.log('Wages, trading loss and positive cash flow reconciled')
 const sold=example(['jo'],g=>['mug','croissant','cookie'].every(id=>repeatCandidates(g).some(p=>p.id===id)))
 const expected=structuredClone(sold)
 assert.equal(nextDay(expected,undefined,new Set(['mug','croissant'])),null)
 for(const width of [1440,320]){
   const page=await browser.newPage({viewport:{width,height:width===320?568:850}})
   page.on('pageerror',e=>errors.push(e.message))
   await page.addInitScript(({key,game})=>localStorage.setItem(key,JSON.stringify({stage:'play',game})),{key,game:sold})
   await page.goto(server.resolvedUrls.local[0])
   const choices=page.locator('.repeats')
   await choices.waitFor()
   const cookie=choices.getByRole('checkbox',{name:'Chocolate chip cookie each morning'})
   assert.equal(await cookie.isChecked(),false)
   await cookie.check()
   await cookie.uncheck()
   for(const name of ['Croissant each morning','Ceramic mug each morning'])await choices.getByRole('checkbox',{name}).check()
   assert.ok((await page.locator('.opening-total').innerText()).includes(money(expected.money)))
   assert.equal(await page.locator('.report').evaluate(el=>el.scrollWidth-el.clientWidth),0)
   await page.screenshot({path:frames+'/close-repeat-'+width+'.jpg',quality:94})
   await page.getByRole('button',{name:'Start day 2'}).click()
   await choices.waitFor({state:'detached'})
   const state=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
   assert.ok(validateGame(state))
   assert.equal(state.money,expected.money)
   assert.deepEqual(state.products,expected.products)
   await page.close()
   console.log(width,'standing orders saved and fulfilled')
 }
 assert.deepEqual(errors,[])
}finally{
 await browser.close()
 await server.close()
}
