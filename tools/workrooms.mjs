// Real in-game room switches and the kitchen clock. WEBGL=1 also verifies
// the stock and oven camera moves with Three.js and the shared renderer.
import {chromium} from 'playwright'
import {preview} from 'vite'
import {createGame,validateGame} from '../src/sim/index.ts'
import {key} from '../src/state.ts'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const server=await preview({preview:{host:'127.0.0.1',port:0,open:false}})
const live=!!process.env.WEBGL
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage',live?'--enable-unsafe-swiftshader':'--disable-webgl']})
const page=await browser.newPage({viewport:{width:1220,height:740}})
const errors=[]
const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click()
const read=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
const camera=async room=>{
 if(live)await page.locator('canvas.shown[data-view="'+room+'"]').waitFor()
 await page.evaluate(()=>document.fonts.ready)
}
const shot=async name=>{
 await page.waitForTimeout(live?2200:220)
 await page.screenshot({path:'frames/workroom-'+(live?'live-':'')+name+'.jpg',quality:92})
}
page.setDefaultTimeout(live?160000:25000)
page.on('pageerror',e=>errors.push(e.message))
page.on('response',r=>{if(r.status()>=400)errors.push(r.url().slice(-80))})
mkdirSync('frames',{recursive:true})
try{
 await page.addInitScript(({key,game})=>localStorage.setItem(key,JSON.stringify({game,stage:'play'})),{key,game:createGame(14)})
 await page.goto(server.resolvedUrls.local[0])
 await camera('floor')
 await click('Stockroom')
 await camera('stock')
 await click('Cold storage')
 await page.getByText('On the shelf').waitFor()
 await page.keyboard.press('1')
 await page.keyboard.press('w')
 assert.equal(await page.locator('.desk,.walk-pad').count(),0)
 await shot('dairy')
 const cash=(await read()).money
 await click('More packs')
 await click('Receive 4,000 ml · $7.60')
 assert.equal((await read()).money,cash-7.6)
 await page.keyboard.press('Escape')
 await click('Back to counter')
 await camera('floor')
 await click('Open café')
 await click('Bakery')
 await click('Visit kitchen →')
 await camera('kitchen')
 await page.locator('.clock-held').waitFor()
 await click('Oven')
 await click('Pause')
 await page.getByLabel('Pastry').selectOption('cookie')
 await click('Prepare tray')
 await shot('dough')
 await click('Slide in & start')
 const begin=await read()
 assert.equal(begin.batches.length,1)
 const count=begin.products.find(p=>p.base==='cookie').stock
 await click('Resume')
 await page.getByRole('button',{name:/Open door/}).waitFor({timeout:35000})
 await click('Pause')
 await click(/Open door/)
 await shot('baked')
 await click('Pull to cooling rack')
 await page.locator('.clock-held').waitFor()
 const g=await read()
 assert.ok(g.time>=begin.batches[0].readyAt)
 assert.equal(g.batches.length,0)
 assert.equal(g.products.find(p=>p.base==='cookie').stock,count+6)
 assert.ok(validateGame(g))
 await shot('rack')
 await click('Oven')
 await click('Prepare tray')
 await page.getByTitle('Finances',{exact:true}).click()
 await click('Close panel')
 assert.equal(await page.locator('.boh-pad').count(),0)
 await click('Back to counter')
 await camera('floor')
 assert.equal((await read()).batches.length,0)
 assert.deepEqual(errors,[])
 console.log('Stock delivered, clock held, kitchen live, baked, pulled and returned to counter')
}finally{
 await browser.close()
 await server.close()
}
