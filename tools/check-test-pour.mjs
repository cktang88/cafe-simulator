// Open a real shop, try the bar, taste an early brew, improve it, then make
// sure an order of the same recipe receives the time saving on the clock.
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {mkdirSync} from 'node:fs'
import {createGame,validateGame} from '../src/sim/index.ts'
import {key} from '../src/state.ts'

const {FRAMES,WEBGL,LOCAL}=process.env
if(FRAMES)mkdirSync(FRAMES,{recursive:true})
const server=await createServer({logLevel:'silent',cacheDir:'node_modules/.vite-test-pour',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--disable-dev-shm-usage',WEBGL?'--enable-unsafe-swiftshader':'--disable-webgl']})
try{
 const errors=[]
 const first=Date.now()
 const page=await browser.newPage({viewport:{width:1312,height:808},hasTouch:true,reducedMotion:'reduce'})
 page.setDefaultTimeout(WEBGL?150000:65000)
 page.on('pageerror',e=>errors.push(e.message))
 if(WEBGL)page.on('console',m=>{if(/fallback|renderer|webgl|warning|error|worker/i.test(m.text()))console.log(m.text().slice(0,130))})
 const game=createGame(42)
 const latte=game.products.find(p=>p.id==='latte-hot')
 latte.name='Rosemary, honey and orange latte'
 assert.ok(validateGame(game))
 await page.addInitScript(({key,game})=>{
   localStorage.setItem(key,JSON.stringify({game,stage:'play'}))
   localStorage.setItem('cd.sound','off')
 },{key,game})
 const button=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first()
 const tap=name=>button(name).tap()
 const dialog=page.locator('dialog.tasting-book')
 const panel=page.locator('.tasting-slip')
 const sheet=async(name)=>{
   await panel.waitFor()
   await page.evaluate(()=>document.fonts.ready)
   const sizes=WEBGL?[[1312,808]]:[[1312,808],[812,375],[568,320],[390,844],[320,568]]
   for(const [width,height] of sizes){
     await page.setViewportSize({width,height})
     const issues=await dialog.evaluate(el=>{
       const list=[]
       for(const item of el.querySelectorAll('h2,h3,p,button,li,.tasting-slip,footer')){
         if(item.scrollWidth>item.clientWidth+2)list.push(item.tagName+' too wide '+item.innerText)
         if(item.matches('button')){
           const b=item.getBoundingClientRect()
           if(!item.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)))list.push('blocked '+item.innerText)
         }
       }
       if(el.scrollHeight>el.clientHeight+1)list.push('too tall by '+(el.scrollHeight-el.clientHeight))
       return list
     })
     if(issues.length){errors.push([name,width,issues]);console.error(errors.at(-1))}
     if(FRAMES)await page.screenshot({path:FRAMES+'/'+name+'-'+width+'.jpg',quality:94})
   }
 }
 const read=async()=>{
   const g=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).game,key)
   assert.ok(validateGame(g))
   return g
 }
 async function brew(onTime,name){
   await tap(/^Brew ·/)
   for(let index=0;index<5;index++){
     await page.locator('.prep-action:enabled').waitFor()
     if(WEBGL)await page.locator('.manual-scene canvas').waitFor()
     if(FRAMES)await page.screenshot({path:FRAMES+'/'+name+'-step-'+index+'.jpg',quality:94})
     await page.evaluate(onTime=>new Promise((done,reject)=>{
       const timer=setTimeout(()=>reject(Error('Prep gauge did not move')),45000)
       const goal=document.querySelector('.range-goal')
       const aim=parseFloat(goal.style.left)+parseFloat(goal.style.width)/2
       function whenReady(){
         const x=parseFloat(document.querySelector('.range-point').style.transform?.split('(')[1])
         if(onTime?Math.abs(x-aim)<4:x<5){
           document.querySelector('.prep-action').click()
           clearTimeout(timer);done()
         }else requestAnimationFrame(whenReady)
       }
       requestAnimationFrame(whenReady)
     }),onTime)
     await page.waitForFunction(n=>!document.querySelector('.hands')||
       document.querySelector('.prep-stages')?.getAttribute('aria-label')?.startsWith('Step '+n+' of '),index+2)
     if(!await page.locator('.hands').count())break
   }
   await panel.waitFor()
 }
 const camera=async room=>{
   if(!WEBGL)return
   const start=Date.now()
   if(FRAMES)await page.screenshot({path:FRAMES+'/before-'+room+'-'+start+'.jpg',quality:94})
   const shown=page.locator('canvas.shown[data-view="'+room+'"]')
   await shown.waitFor()
   console.log(room,await shown.getAttribute('data-renderer'),Date.now()-start,'ms after action',Date.now()-first,'ms from launch')
   if(FRAMES)await page.screenshot({path:FRAMES+'/after-'+room+'-'+start+'.jpg',quality:94})
 }
 await page.goto(server.resolvedUrls.local[0]+(LOCAL?'?renderer=local':''))
 if(!WEBGL)await tap('Dismiss 3D notice')
 await camera('floor')
 await tap('Espresso bar')
 await camera('bar')
 await tap('Test pour')
 await page.getByLabel('Test recipe').selectOption(latte.id)
 await sheet('latte')
 await page.keyboard.press('d')
 await page.keyboard.press('1')
 await panel.waitFor()
 await brew(true,'latte')
 await sheet('dialed')
 assert.equal(await panel.locator('h2').innerText(),'Dialed in')
 await tap(/^Feature today/)
 const placed=async()=> (await read()).products.find(p=>p.id===latte.id)
 assert.equal((await placed()).daySpecial,'listed')
 await tap(/^On the board until close/)
 assert.equal((await placed()).special,false)
 await tap(/^Feature today/)
 assert.equal((await placed()).price,latte.price)
 const after=await read()
 assert.equal(after.today.tasting.espresso,latte.id)
 assert.equal(after.inventory.beans.qty,game.inventory.beans.qty-18)
 assert.equal(after.inventory.milk.qty,game.inventory.milk.qty-210)
 assert.equal(after.today.waste,latte.cost)
 assert.equal(after.money,game.money)
 assert.equal(after.today.served,0)
 await tap('Back to bar')
 await tap('Back to counter')
 await camera('floor')
 await tap('Tea station')
 await camera('tea')
 await tap('Test pour')
 assert.equal(await page.getByLabel('Test recipe').inputValue(),'matcha-iced')
 await sheet('matcha')
 await brew(false,'matcha')
 await sheet('adjust')
 assert.equal(await panel.locator('h2').innerText(),'Taste & adjust')
 await tap('Test another')
 await tap(/^Brew ·/)
 await page.locator('.hands').waitFor()
 await page.keyboard.press('Escape')
 await dialog.waitFor({state:'detached'})
 await button('Test pour').waitFor()
 const final=await read()
 assert.equal(final.today.tasting.cups,3)
 assert.equal(final.today.tasting.espresso,latte.id)
 assert.equal(final.today.tasting.prep,undefined)
 assert.equal(final.inventory.matcha.qty,game.inventory.matcha.qty-6)
 await tap('Back to counter')
 await camera('floor')
 await tap('Open café')
 await button('Quick prep').waitFor()
 await page.locator('.dialed').waitFor()
 if(FRAMES)await page.screenshot({path:FRAMES+'/ticket.jpg',quality:94})
 await tap('Quick prep')
 const started=await read()
 assert.equal(started.orders[0].duration,3.15)
 assert.deepEqual(errors,[])
 console.log('Two bars, one successful recipe, a miss, interrupted pour and the first dialed ticket passed.')
}finally{
 await browser.close()
 await server.close()
}
