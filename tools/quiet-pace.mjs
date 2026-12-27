// Touch through the clock preference on a live save, with GPU disabled.
// FRAMES=frames/quiet node --import tsx tools/quiet-pace.mjs
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {createGame,finishOrder,serveOrder,startOrder,validateGame} from '../src/sim/index.ts'
import {startShift} from '../src/sim/featured.ts'
import {key} from '../src/state.ts'

const dir=process.env.FRAMES
if(dir)await mkdir(dir,{recursive:true})
const game=createGame(42)
assert.equal(startShift(game),null)
const [o]=game.orders
assert.equal(startOrder(game,o.id),null)
assert.equal(finishOrder(game,o.id,.94),null)
assert.equal(serveOrder(game,o.id),null)
game.nextArrival=game.time+13
game.nextIncident=game.time+20
assert(validateGame(game))
const host=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-quiet',server:{port:0,host:'127.0.0.1',hmr:false,watch:null}})
let browser
try{
  await host.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--disable-webgl','--disable-dev-shm-usage']})
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const button=name=>page.getByRole('button',{name,exact:true})
  const shot=label=>dir&&page.screenshot({path:dir+'/'+label+'.jpg'})
  await page.addInitScript(({key,game})=>{
    localStorage.setItem('cd.sound','off')
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({stage:'play',game}))
  },{key,game})
  await page.goto(host.resolvedUrls.local[0])
  await button('Settings').tap()
  const option=button('Speed up quiet time')
  assert.equal(await option.getAttribute('aria-pressed'),'false')
  await option.tap()
  assert.equal(await option.getAttribute('aria-pressed'),'true')
  await shot('setting')
  await button('Done').tap()
  await page.reload()
  const auto=button('Turn off quiet time speedup')
  await page.locator('.unpause').tap()
  await auto.waitFor()
  await shot('fast')
  assert.match(await page.locator('.next').innerText(),/Next guest in [789]s/)
  for(const [width,height] of [[320,568],[667,375],[1280,720]]){
    await page.setViewportSize({width,height})
    const hit=await auto.evaluate(b=>{
      const r=b.getBoundingClientRect()
      return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
    })
    assert(hit,width+'px clock action')
    await shot('fast-'+width)
  }
  await auto.tap()
  await button('Skip quiet time').waitFor()
  assert.equal(await page.evaluate(()=>localStorage.getItem('cd.quiet')),'normal')
  await button('Settings').tap()
  assert.equal(await option.getAttribute('aria-pressed'),'false')
  await option.tap()
  await button('Done').tap()
  await auto.waitFor()
  await auto.waitFor({state:'hidden'})
  const label=await page.locator('.next').innerText()
  assert.match(label,/Next guest in [123]s/)
  await page.locator('.ticket').waitFor()
  assert.equal(await page.locator('.pace button').last().textContent(),'1×')
  await shot('next')
  assert.deepEqual(errors,[])
  console.log('Quiet time keeps its preference, yields for the next customer and returns to 1×',label)
}finally{await browser?.close();await host.close()}
