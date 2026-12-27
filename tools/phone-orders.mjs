// node --import tsx tools/phone-orders.mjs
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {atRegister,heldPayments} from '../src/sim/checkout.ts'
import {chooseEvent,createGame,formatTime,MINUTES_PER_SECOND,openDay,tick,validateGame} from '../src/sim/index.ts'
import {triggerIncident} from '../src/sim/events.ts'
import {key} from '../src/state.ts'

const {FRAMES}=process.env
if(FRAMES)await mkdir(FRAMES,{recursive:true})
const g=createGame(482)
openDay(g)
for(let i=0;i<200;i++){
  g.recentIncidents=[]
  g.seed=(i*2654435761)>>>0
  triggerIncident(g)
  if(g.event.id==='tea-run')break
}
assert.equal(g.event.id,'tea-run')
const event=structuredClone(g)
assert.equal(chooseEvent(g,0),null)
const [walk,caller]=g.orders
assert(atRegister(walk)&&!atRegister(caller))
const stored=structuredClone(g)
tick(stored,(caller.pickupAt-g.time-.2)/MINUTES_PER_SECOND)
assert.equal(stored.orders[1].status,'packed')
const due=structuredClone(stored)
tick(due,.25)
assert.equal(due.orders[1].status,'ready')

const app=await createServer({cacheDir:'node_modules/.vite-phones',logLevel:'error',
 server:{host:'127.0.0.1',port:0,watch:null,hmr:false},
 plugins:[{name:'phones-without-webgl',enforce:'pre',load(id){
   if(id.endsWith('/src/World.tsx'))return 'export function World(){return null} export { World as CupPreview }'
 }}]})
await app.listen()
let browser
try{
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--disable-webgl']})
  const page=await browser.newPage({hasTouch:true,reducedMotion:'reduce'})
  const problems=[]
  page.on('pageerror',e=>problems.push(e.message))
  const read=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
  await page.addInitScript(({key,event})=>{
    localStorage.setItem('cd.sound','off')
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({stage:'play',game:event}))
  },{key,event})
  const load=async game=>{
    assert(validateGame(game))
    await page.evaluate(({key,game})=>localStorage.setItem(key,JSON.stringify({stage:'play',game})),{key,game})
    await page.reload()
  }
  async function verify(label){
    for(const [width,height] of [[1440,810],[390,844],[320,568],[568,320]]){
      await page.setViewportSize({width,height})
      const clipped=await page.evaluate(async()=>{
        await document.fonts.ready
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
        return [...document.querySelectorAll('.ticket .remaining,.ticket .accepted,.ticket button,.situation .choice,.ticket .total,.queue-item[aria-pressed="true"]')].flatMap(el=>{
          const rect=el.getBoundingClientRect()
          if(!rect.height)return []
          return el.scrollWidth>el.clientWidth+1||rect.left< -1||rect.right>innerWidth+1||!el.closest('.situation')&&rect.bottom>innerHeight+1?
            [el.className+' '+el.innerText+' '+el.scrollWidth+'/'+el.clientWidth]:[]
        })
      })
      if(clipped.length)problems.push([label,width,clipped])
      if(FRAMES)await page.screenshot({path:FRAMES+'/'+label+'-'+width+'.jpg',quality:93})
    }
  }
  await page.goto(app.resolvedUrls.local[0])
  await page.getByText('After yoga',{exact:true}).waitFor()
  const when=formatTime(caller.pickupAt)
  assert((await page.locator('.situation').innerText()).includes(when))
  await verify('offer')
  await page.locator('.situation .choice').first().tap()
  await page.locator('.queue-item').nth(1).tap()
  assert.equal((await read()).orders[1].pickupAt,caller.pickupAt)
  const ticket=page.locator('.ticket')
  for(const [label,game] of [['Scheduled',g],['Packed',stored],['Ready',due]]){
    if(game!==g){
      await load(game)
      await page.locator('.queue-item').nth(1).tap()
    }
    assert.equal(await ticket.locator('.speaker span').innerText(),caller.customer)
    assert((await ticket.innerText()).includes(when))
    assert.equal(heldPayments(await read()),0)
    assert.equal(await ticket.locator('.decline').count(),0)
    if(game!==due){
      assert.match(await ticket.innerText(),/Pay at pickup/i)
      assert.equal(await ticket.locator('.serve').count(),0)
      await page.keyboard.press('Enter')
      assert.equal((await read()).today.served,0)
    }
    await verify(label)
  }
  await ticket.locator('.serve').tap()
  const done=await read()
  assert(validateGame(done))
  assert.equal(done.today.sales,caller.total)
  assert.equal(done.orders.length,1)
  assert.equal(done.orders[0].customer,walk.customer)
  assert.deepEqual(problems,[])
  console.log('Phone offer, separate register, scheduled prep, packed reload, payment and receipt passed at four sizes.')
}finally{
  await browser?.close()
  await app.close()
}
