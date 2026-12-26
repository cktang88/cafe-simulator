// The last customer has just been served. Check the total, tip and
// guest's reaction without relying on a fast browser or fixed pace.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createGame,openDay,startOrder,finishOrder,validateGame,money} from '../src/sim/index.ts'
import {key} from '../src/state.ts'

const dir=process.env.FRAMES
if(dir)mkdirSync(dir,{recursive:true})
const game=createGame(10)
assert.equal(openDay(game),null)
const order=game.orders[0]
order.customer='Jeanette B.'
order.portrait=12
order.items[0].price=order.total=99.99
assert.equal(startOrder(game,order.id),null)
assert.equal(finishOrder(game,order.id,1),null)
assert.ok(validateGame(game))
const server=await createServer({logLevel:'silent',cacheDir:'node_modules/.vite-receipt',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--disable-dev-shm-usage','--disable-webgl']})
try{
 const errors=[]
 const page=await browser.newPage({hasTouch:true,reducedMotion:'reduce'})
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(({key,game})=>{
   localStorage.setItem(key,JSON.stringify({game,stage:'play'}))
   localStorage.setItem('cd.sound','off')
 },{key,game})
 await page.goto(server.resolvedUrls.local[0])
 const tap=name=>page.getByRole('button',{name,exact:true}).first().tap()
 await tap('Dismiss 3D notice')
 await page.evaluate(()=>document.fonts.ready)
 await page.clock.install({time:new Date('2026-05-19T08:12:00Z')})
 await page.clock.pauseAt(new Date('2026-05-19T08:12:01Z'))
 await tap('Serve '+order.customer)
 const saved=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).game,key)
 assert.equal(saved.today.served,1)
 assert.ok(validateGame(saved))
 const receipt=page.locator('.service-toast.sale')
 assert.equal(await receipt.locator('b').innerText(),'Served '+order.customer)
 assert.ok(saved.today.tips>=10)
 assert.deepEqual(await receipt.locator('small span').allInnerTexts(),[
   String(saved.today.ratings[0]),money(saved.today.sales),'+'+money(saved.today.tips)+' tip',
 ])
 await page.clock.runFor(200)
 await page.clock.fastForward(7800)
 assert.equal(await page.locator('.farewell b').textContent(),order.customer)
 for(const [width,height] of [[1440,900],[921,702],[820,1090],[761,563],[667,375],[568,320],[390,844],[360,740],[320,568]]){
   await page.setViewportSize({width,height})
   await page.clock.runFor(165)
   const issues=await page.evaluate(()=>{
     const result=[]
     for(const el of document.querySelectorAll('.farewell,.service-toast.sale')){
       const b=el.getBoundingClientRect()
       if(el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1)result.push(el.className+' clipped by '+(el.scrollWidth-el.clientWidth)+'×'+(el.scrollHeight-el.clientHeight))
       if(b.left<0||b.right>innerWidth||b.top<0||b.bottom>innerHeight)result.push(el.className+' off screen')
       for(const other of document.querySelectorAll('.hud button,.next,.dock button,.unpause,.side-tools button,.shift-status')){
         const r=other.getBoundingClientRect()
         if(r.width&&r.left<b.right&&r.right>b.left&&r.top<b.bottom&&r.bottom>b.top)
           result.push(el.className+' overlaps '+other.className)
       }
     }
     return result
   })
   if(issues.length)errors.push([width,height,...issues])
   if(dir)await page.screenshot({path:dir+'/payment-'+width+'.jpg',quality:94})
 }
 await page.clock.runFor(3600)
 assert.equal(await page.locator('.farewell,.service-toast.sale').count(),0)
 assert.deepEqual(errors,[])
 console.log('Receipt cleared after 3.5 s of visible frames. Guest and tip fit nine views through a 7.8 s stall.')
}finally{
 await browser.close()
 await server.close()
}
