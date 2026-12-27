// Eight simultaneous orders, a paid pickup and an interrupted prep.
// FRAMES=frames/queue node --import tsx tools/service-queue.mjs
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {createGame,money,openDay,startOrder,finishOrder,validateGame} from '../src/sim/index.ts'
import {arrive} from '../src/sim/customers.ts'
import {key} from '../src/state.ts'

const game=createGame(1)
assert.equal(openDay(game),null)
for(let j=0;j<24&&game.orders.length<8;j++)arrive(game)
const line=game.orders
assert.equal(line.length,8)
assert.equal(startOrder(game,line[1].id),null)
assert.equal(finishOrder(game,line[1].id,.93),null)
// A paid guest stays for pickup even if the line once looked long.
assert.equal(startOrder(game,line[3].id),null)
assert(validateGame(game))

const {FRAMES}=process.env
if(FRAMES)await mkdir(FRAMES,{recursive:true})
const sizes=[[1440,900],[1080,620],[820,1024],[768,561],[667,375],[568,320],[390,844],[360,740],[320,620],[320,568]]
const server=await createServer({logLevel:'silent',cacheDir:'node_modules/.vite-queue',
 server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
let browser
try{
 await server.listen()
 browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
   args:['--disable-dev-shm-usage','--disable-webgl']})
 const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true,reducedMotion:'reduce'})
 const issues=[]
 page.on('pageerror',e=>issues.push(e.message))
 page.setDefaultTimeout(10000)
 await page.addInitScript(({key,game})=>{
    localStorage.setItem('cd.sound','off')
    localStorage.setItem(key,JSON.stringify({stage:'play',game}))
 },{key,game})
 const button=name=>page.getByRole('button',{name,exact:true})
 const chosen=page.locator('.ticket .speaker span')
 const read=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
 const shot=async name=>{
    if(FRAMES)await page.screenshot({path:FRAMES+'/'+name+'.jpg',quality:93})
 }
 const settle=()=>page.evaluate(async()=>{
   await document.fonts.ready
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
 })
 async function access(label){
   await settle()
   const errors=await page.evaluate(()=>{
      const problems=[]
      const rail=document.querySelector('.queue-roll').getBoundingClientRect()
      const captions=document.querySelectorAll('.dialogue').length
      if(captions!==1)problems.push(['captions',captions])
      const ticket=document.querySelector('.ticket')
      const selected=document.querySelector('.queue-item[aria-pressed=true]').getBoundingClientRect()
      if(selected.y<rail.y-1||selected.bottom>rail.bottom+1)
        problems.push(['queue',selected.y,selected.bottom,rail.y,rail.bottom])
      if(ticket.scrollHeight>ticket.clientHeight+1)problems.push(['receipt cut',ticket.scrollHeight-ticket.clientHeight])
      for(const el of document.querySelectorAll('.hud button,.handoff,.queue-item[aria-pressed=true],.ticket button,.speaker,.invite,.shift-status button,.unpause')){
        const b=el.getBoundingClientRect()
        if(!b.width)continue
        const at=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)
        if(!el.contains(at))problems.push([el.className,at?.className])
        if(b.left<-.5||b.top<-.5||b.bottom>innerHeight+.5||b.right>innerWidth+.5)problems.push(['outside',el.className])
      }
      if(innerHeight>innerWidth&&innerWidth<=760){
        const flip=document.querySelector('.flip-ticket').getBoundingClientRect()
        const play=document.querySelector('.pace').getBoundingClientRect()
        if(play.right>flip.left)problems.push(['clock',play.right,flip.left])
      }
      return problems
   })
   if(errors.length)issues.push([label,...errors])
 }
 await page.goto(server.resolvedUrls.local[0])
 await button('Dismiss 3D notice').tap()
 assert.equal(await chosen.innerText(),line[1].customer)
 assert.equal(await page.locator('.ticket .remaining[data-paid] span').innerText(),'PAID '+money(line[1].total))
 assert.equal(await page.locator('.queue-item[data-state=ready] em').count(),0)
 assert(!/\d+s\b/.test(await page.locator('.ticket .remaining').innerText()))
 for(const [width,height] of sizes){
   const id=width+'-'+height
   await page.setViewportSize({width,height})
   await settle()
   const flip=height>width&&width<=760
   if(flip)assert(await button('Next ticket').isVisible())
   // Wrap the end of the queue and select each ticket once.
   for(let i=2;i<=9;i++){
     if(flip)await button('Next ticket').tap()
     else await page.keyboard.press('ArrowDown')
     assert.equal(await chosen.innerText(),line[i%8].customer)
     await access(id+'-'+i)
     if(i===3||i===7)await shot(id+'-'+i)
     if(i===7){
       const request=button('Decline order'),keep=button('Keep order')
       await request.press('Enter')
       assert(await keep.evaluate(b=>b===document.activeElement))
       await access(id+'-decline')
       await shot(id+'-decline')
       await page.keyboard.press('Escape')
       assert(await request.evaluate(b=>b===document.activeElement))
       assert.equal(await page.locator('.overlay').count(),0)
     }
   }
   console.log(id,'eight tickets checked')
 }
 await button('Serve '+line[1].customer).tap()
 await page.keyboard.press('ArrowDown')
 assert.equal(await chosen.innerText(),line[2].customer)
 await button('Decline order').tap()
 await page.evaluate(()=>document.activeElement.blur())
 await page.keyboard.press('Enter')
 await button('Decline order').waitFor()
 assert.equal((await read()).time,game.time)
 assert.equal((await read()).today.lost,game.today.lost)
 await page.keyboard.press('ArrowUp')
 assert.equal(await chosen.innerText(),line[0].customer)
 assert.equal(await page.locator('.take-line').count(),1)
 await button(line[3].customer+' · In prep').tap()
 assert.equal(await chosen.innerText(),line[3].customer)
 await page.keyboard.press('ArrowDown')
 await page.locator('.queue-item[aria-pressed=true]').focus()
 await page.keyboard.press('ArrowUp')
 assert(await page.locator('.queue-item[aria-pressed=true]').evaluate(el=>el===document.activeElement))
 assert.equal(await page.getByRole('progressbar',{name:'Preparation'}).getAttribute('aria-valuenow'),'0')
 await button('Resume preparation').tap()
 await button('Serve '+line[3].customer).waitFor()
 await page.locator('.pace button').first().tap()
 await button('Serve '+line[3].customer).tap()
 const final=await read()
 assert(validateGame(final))
 assert.equal(final.today.served,2)
 assert(!final.orders.some(o=>o.id===line[3].id))
 await button('Decline order').tap()
 await button('Decline').tap()
 const refused=await read()
 assert.equal(refused.today.lostByReason.Declined,(final.today.lostByReason.Declined??0)+1)
 assert.equal(refused.today.served,2)
 assert.deepEqual(refused.inventory,final.inventory)
 assert(validateGame(refused))
 assert.deepEqual(issues,[])
 console.log('Arrow navigation, ticket cycling, safe decline, paid pickup and resumed service passed')
}finally{
 await browser?.close()
 await server.close()
}
