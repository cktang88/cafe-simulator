// Fast interface regression check. For integrated WebGL tests use tools/view.mjs.
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {existsSync,mkdirSync} from 'node:fs'
import {createGame,openDay,tick,chooseEvent,validateGame} from '../src/sim/index.ts'

const server=await preview({preview:{host:'127.0.0.1',port:0,open:false}})
const browser=await chromium.launch({executablePath:process.env.CHROME||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox','--disable-webgl']})
const page=await browser.newPage({viewport:{width:1440,height:900}})
const errors=[]
const route=server.resolvedUrls.local[0]
page.on('pageerror',e=>errors.push(e.message.slice(0,200)))
page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url().slice(-80))})
const click=name=>page.getByRole('button',{name,exact:true}).first().click()
async function loadGame(game){
 assert(validateGame(game),'QA game must be a valid save')
 await page.evaluate(g=>sessionStorage.setItem('layout',JSON.stringify({game:g,stage:'play'})),game)
 await page.reload()
 await page.locator('.hud').waitFor()
 await page.evaluate(()=>document.fonts.ready)
}
async function snap(name,w,h){
 await page.setViewportSize({width:w,height:h})
 await page.waitForTimeout(320)
 await page.screenshot({path:'frames/hud-'+name+'.jpg',quality:94})
 const issue=await page.evaluate(()=>{
   const buttons=[...document.querySelectorAll('.hud button,.dock button,.pin,.side-tools button,.prepare button,.ticket .wide,.ticket .decline')].filter(o=>o.getBoundingClientRect().width)
   const issues=[]
   for(const b of buttons){
     const r=b.getBoundingClientRect()
     const top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
     if(!b.contains(top))issues.push([b.title||b.textContent,'blocked by '+top?.className])
     if(r.x<0||r.y<0||r.right>innerWidth||r.bottom>innerHeight)issues.push([b.title||b.textContent,'outside'])
   }
   return issues
 })
 console.log(name,JSON.stringify(issue))
 for(const problem of issue)errors.push([name,problem])
}
mkdirSync('frames',{recursive:true})
try{
 await page.addInitScript(()=>{
  if(sessionStorage.layout) {
   localStorage.setItem('cafedays.state.v1',sessionStorage.layout)
   sessionStorage.removeItem('layout')
  }
 })
 await page.goto(route)
 await loadGame(createGame(14))
 await snap('day',1440,900)
 await snap('dayphone',390,844)
 await snap('dayland',844,390)
 await snap('daytablet',820,1160)
 await snap('daysmall',320,620)
 await page.setViewportSize({width:1366,height:768})
 await click('Open café')
 await snap('order',1366,768)
 await snap('phone',390,844)
 await snap('tablet',820,1160)
 await snap('small',320,620)
 await snap('land',844,390)
 // Find a naturally occurring order with a drink, pastry and merch.
 const game=createGame(296)
 openDay(game)
 let mixed
 for(let i=0;i<1300&&game.phase==='open';i++){
   if(game.event)chooseEvent(game,game.event.options.findIndex(o=>o.cost<=game.money))
   tick(game,.5)
   mixed=game.orders.find(o=>o.items.length>=3)
   if(mixed)break
 }
 if(mixed){
   game.orders.unshift(...game.orders.splice(game.orders.indexOf(mixed),1))
   await loadGame(game)
   await snap('rush',1280,720)
   await snap('rushphone',390,844)
   await snap('rushsmall',320,620)
 }
 assert.deepEqual(errors,[])
}finally{
 await browser.close();await server.close()
}
