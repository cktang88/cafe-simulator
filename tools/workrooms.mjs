// Real in-game room switches and the kitchen clock. WEBGL=1 also verifies
// the stock and oven camera moves with Three.js and the shared renderer.
import {chromium} from 'playwright'
import {preview} from 'vite'
import {addProduct,createGame,validateGame} from '../src/sim/index.ts'
import {key} from '../src/state.ts'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const server=await preview({build:{outDir:process.env.DIST||'dist'},preview:{host:'127.0.0.1',port:0,open:false}})
const live=!!process.env.WEBGL
const remote=live&&!process.env.RESTORE&&!process.env.LOCAL
const frames=process.env.FRAMES||'frames'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage',live?'--enable-unsafe-swiftshader':'--disable-webgl']})
const page=await browser.newPage({viewport:{width:+process.env.W||1220,height:+process.env.H||740}})
const errors=[]
const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first().click()
const read=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
const camera=async room=>{
 if(live){
   const start=Date.now()
   await page.locator('canvas.shown[data-view="'+room+'"]').waitFor()
   console.log(room,'submitted',Date.now()-start,'ms')
 }
 await page.evaluate(()=>document.fonts.ready)
}
const shot=async name=>{
 if(live){
   const bay={dairy:'dairy',morning:'bench',bench:'bench',rolling:'bench',dough:'oven',baked:'oven'}[name]
   if(bay)await page.locator('canvas.shown[data-bay="'+bay+'"]:not([aria-busy])').waitFor()
 }
 await page.waitForTimeout(live?480:220)
 await page.screenshot({path:frames+'/workroom-'+(live?'live-':'')+name+'.jpg',quality:92})
}
page.setDefaultTimeout(live?160000:25000)
page.on('pageerror',e=>errors.push(e.message))
page.on('response',r=>{if(r.status()>=400)errors.push(r.url().slice(-80))})
mkdirSync(frames,{recursive:true})
try{
 if(live){
   page.on('console',msg=>{if(/INVALID_OPERATION|INVALID_VALUE|WebGL:.*error|shader error/i.test(msg.text()))errors.push(msg.text().slice(0,300))})
   await page.addInitScript(()=>{
     const transfer=HTMLCanvasElement.prototype.transferControlToOffscreen
     HTMLCanvasElement.prototype.transferControlToOffscreen=function(...args){
       if(this.closest('.viewport'))window.worlds++
       return transfer.apply(this,args)
     }
     const add=HTMLCanvasElement.prototype.addEventListener
     window.worlds=0
     HTMLCanvasElement.prototype.addEventListener=function(name,...args){
       if(name==='webglcontextcreationerror'&&this.closest('.viewport'))window.worlds++
       return add.call(this,name,...args)
     }
   })
 }
 const game=createGame(14)
 // A valid custom recipe and one expiring lot exercise the shortcut from
 // the receiving desk all the way through the actual morning oven.
 assert.equal(addProduct(game,{base:'bun',flavor:'berry',topping:'nuts',temp:null,
   name:'Orchard morning bun',price:6,color:'#efe4ce'}),null)
 const custom=game.products.at(-1).id
 game.inventory.butter.lots[0].expires=game.day+1
 assert.ok(validateGame(game))
 await page.addInitScript(({key,game})=>localStorage.setItem(key,JSON.stringify({game,stage:'play'})),{key,game})
 await page.goto(server.resolvedUrls.local[0]+(remote?'':'?renderer=local'))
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
 await click('Receiving desk')
 await click(/Butter/)
 await shot('butter')
 await click('Use 150 g for Orchard morning bun')
 await camera('kitchen')
 assert.equal(await page.getByLabel('Pastry').inputValue(),custom)
 await click('Roll the buns')
 await shot('morning')
 assert.equal((await read()).inventory.butter.qty,1000)
 await click('Bake now')
 const baked=await read()
 assert.equal(baked.money,cash-7.6)
 assert.equal(baked.inventory.butter.qty,850)
 assert.equal(baked.products.find(p=>p.id===custom).stock,6)
 assert.ok(validateGame(baked))
 await page.keyboard.press('Escape')
 await click('Back to counter')
 await camera('floor')
 await click('Open café')
 await click('Bakery')
 await click('Bake Chocolate chip cookie')
 await click('Shape by hand')
 await camera('kitchen')
 await page.locator('.clock-held').waitFor()
 assert.equal(await page.getByLabel('Pastry').inputValue(),'cookie')
 await page.getByLabel('Pastry').selectOption('croissant')
 if(live){
   const bench=page.getByRole('button',{name:'Drag to roll croissants'})
   await bench.waitFor()
   const rect=await bench.boundingBox()
   const x=rect.x+rect.width*.52,y=rect.y+rect.height*.74
   await page.mouse.move(x,y)
   await page.mouse.down()
   await page.mouse.move(x,y-rect.height*.31,{steps:4})
   await shot('rolling')
   await page.mouse.move(x,y-rect.height*.65,{steps:3})
   await page.mouse.up()
   await page.getByRole('button',{name:'Carry to oven'}).waitFor()
 }else await click('Roll croissants')
 await click('Shape again')
 await page.getByLabel('Pastry').selectOption('cookie')
 await click('Press cookies')
 await shot('bench')
 assert.equal((await read()).batches.length,0)
 await click('Carry to oven')
 await click('Pause')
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
 if(live){
   assert.deepEqual(errors,[])
   assert.equal(await page.locator('.viewport canvas.shown').getAttribute('data-renderer'),remote?'worker':'local')
   assert.equal(await page.evaluate(()=>window.worlds),1,'All rooms should use one WebGLRenderer')
   if(process.env.RESTORE){
     const view=page.locator('.viewport canvas')
     await view.evaluate(el=>{
       const ext=el.getContext('webgl2').getExtension('WEBGL_lose_context')
       window.ext=ext
       ext.loseContext()
     })
     await page.locator('.viewport canvas:not(.shown)').waitFor()
     await page.waitForTimeout(220)
     await page.evaluate(()=>window.ext.restoreContext())
     await camera('floor')
     assert.equal(await page.evaluate(()=>window.worlds),2)
     await shot('restored')
     console.log('Restored world after WebGL loss')
   }
 }
 assert.deepEqual(errors,[])
 console.log('Stock delivered, clock held, kitchen live, baked, pulled and returned to counter')
}finally{
 await browser.close()
 await server.close()
}
