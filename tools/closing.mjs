// Reconcile the actual next-day state with the receipt at desktop & phone sizes.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {createGame,openDay,closeDay,dismissOrder,setRefill,validateGame} from '../src/sim/index.ts'
import {key} from '../src/state.ts'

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
mkdirSync('frames',{recursive:true})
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
   await page.screenshot({path:'frames/close-'+width+'.jpg',quality:94})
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
 assert.deepEqual(errors,[])
}finally{
 await browser.close()
 await server.close()
}
