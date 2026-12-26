// Try a shop that starts without a single chair, redo the seating plan and
// opening hours, and travel to the workrooms. WEBGL=1 checks the actual rooms.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {createGame,seats,setHouse,setHours,validateGame} from '../src/sim/index.ts'
import {key} from '../src/state.ts'

const {FRAMES,WEBGL}=process.env
if(FRAMES)mkdirSync(FRAMES,{recursive:true})
const game=createGame(42)
game.brand.name='Window & Willow House'
game.decor.layout.fill(null)
assert.equal(setHours(game,10,22),null)
assert.equal(setHouse(game,{service:'takeaway'}),null)
assert.ok(validateGame(game))
const server=await createServer({logLevel:'silent',cacheDir:'node_modules/.vite-navigation',
 server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
 args:['--disable-dev-shm-usage',WEBGL?'--enable-unsafe-swiftshader':'--disable-webgl']})
try{
 const errors=[]
 const page=await browser.newPage({hasTouch:true,reducedMotion:'reduce',viewport:{width:1312,height:808}})
 page.setDefaultTimeout(WEBGL?140000:45000)
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(({key,game})=>{
   localStorage.setItem(key,JSON.stringify({game,stage:'play'}))
   localStorage.setItem('cd.sound','off')
 },{key,game})
 const button=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first()
 const tap=name=>button(name).tap()
 const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)).game,key)
 const camera=async name=>{
   if(WEBGL)await page.locator('canvas.shown[data-view="'+name+'"]').waitFor()
   await page.evaluate(()=>document.fonts.ready)
 }
 async function check(width,height,stage){
   await page.setViewportSize({width,height})
   if(WEBGL)await page.waitForFunction(()=>{
     const canvas=document.querySelector('.viewport canvas.shown')
     return canvas&&Math.abs(canvas.width/canvas.height-innerWidth/innerHeight)<.01
   })
   await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
   const issues=await page.evaluate(()=>{
     const result=[]
     const all=[...document.querySelectorAll('.hud button,.dock button,.side-tools button,.pin,.behind button,.prepare button,.morning-link,.render-notice button')]
     const visible=all.filter(o=>o.getBoundingClientRect().width)
     const name=el=>el.getAttribute('aria-label')||el.title||el.innerText
     for(const [i,el] of visible.entries()){
       const b=el.getBoundingClientRect()
       const top=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)
       if(!el.contains(top))result.push(name(el)+' blocked by '+top?.className)
       if(b.left<0||b.right>innerWidth||b.top<0||b.bottom>innerHeight)result.push(name(el)+' off screen')
       if(el.closest('.behind')&&(b.width<36||b.height<30))result.push(name(el)+' too small')
       for(const other of visible.slice(i+1)){
         const r=other.getBoundingClientRect()
         const dx=Math.min(r.right,b.right)-Math.max(r.left,b.left)
         const dy=Math.min(r.bottom,b.bottom)-Math.max(r.top,b.top)
         if(dx>1&&dy>1)result.push(name(el)+' and '+name(other)+' overlap '+Math.round(dx)+'×'+Math.round(dy))
       }
     }
     return result
   })
   if(issues.length){
     errors.push([width,height,stage,...issues])
     console.error(errors.at(-1))
   }
   if(FRAMES)await page.screenshot({path:FRAMES+'/'+stage+'-'+width+'.jpg',quality:93})
 }
 await page.goto(server.resolvedUrls.local[0])
 if(!WEBGL)await tap('Dismiss 3D notice')
 await camera('floor')
 const seat=button('Seating')
 assert.match(await seat.getAttribute('aria-description'),/Add seats.*Takeaway only/)
 assert.equal(await page.locator('.pin').count(),0)
 const views=WEBGL?[[1312,808],[390,844]]:[[1600,900],[1312,808],[1024,600],[921,700],[768,1024],[761,561],
  [760,840],[541,690],[531,576],[540,690],[430,844],[390,844],[360,640],[320,568],[812,375],[741,375],[710,375],[667,375],[568,320],[540,320]]
 for(const size of views)await check(...size,'empty')
 await tap('Seating')
 await tap(/^Counter stool/)
 await tap(/^Place · /)
 await tap('Close panel')
 assert.equal(await seat.innerText(),'1 seat')
 await tap('Seating')
 await tap(/^Shared table/)
 await tap(/^Place · /)
 await tap('Close panel')
 assert.equal(await seat.innerText(),'5 seats')
 await tap(/^Set hours · 10:00 AM to 10:00 PM/)
 await tap(/^Breakfast/)
 await tap('Close panel')
 await button(/^Set hours · 6:00 AM to 12:00 PM/).waitFor()
 const saved=await read()
 assert.ok(validateGame(saved))
 assert.equal(saved.openHour,6)
 assert.equal(saved.closeHour,12)
 assert.equal(seats(saved),5)
 await camera('floor')
 for(const size of [...views].reverse())await check(...size,'furnished')
 for(const [name,room] of [['Espresso bar','bar'],['Tea station','tea'],['Kitchen','kitchen'],['Stockroom','stock']]){
   await tap(name)
   await button('Back to counter').waitFor()
   await camera(room)
   if(room==='bar'||room==='tea'){
     assert.equal(await page.locator('.pin').count(),0)
     assert.equal(await button('Equipment').getAttribute('aria-description'),'100% condition')
     assert.equal(await button('Drink recipes').isVisible(),true)
     assert.equal(await button('Test pour').isVisible(),true)
   }
   for(const size of WEBGL?[[1312,808],[390,844]]:[[1312,808],[761,561],[390,844],[320,568],[568,320]])
     await check(...size,room)
   if(!WEBGL&&(room==='bar'||room==='tea')){
     await tap('Equipment')
     await tap('Close panel')
     await tap('Drink recipes')
     await tap('Close panel')
     await tap(room==='tea'?'Matcha stock':'Coffee beans')
     const item=page.getByLabel('Ingredient',{exact:true})
     await item.waitFor()
     assert.equal(await item.inputValue(),room==='tea'?'matcha':'beans')
     await page.keyboard.press('Escape')
   }
   await tap('Back to counter')
   await seat.waitFor()
   await camera('floor')
 }
 assert.deepEqual(errors,[])
 console.log('Zero seats → one → five, takeaway, changed hours and all four workrooms passed in '+views.length+' layouts.')
}finally{
 await browser.close()
 await server.close()
}
