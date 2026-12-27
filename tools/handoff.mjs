// node --import tsx tools/handoff.mjs
// Set FRAMES to save review frames and WEBGL=1 to include the shop.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {createGame,openDay,startBatch,tick,MINUTES_PER_SECOND,validateGame} from '../src/sim/index.ts'
import {arrive} from '../src/sim/customers.ts'
import {collectAt} from '../src/sim/checkout.ts'
import {key} from '../src/state.ts'

const {FRAMES,WEBGL}=process.env
if(FRAMES)await mkdir(FRAMES,{recursive:true})
// Three ready orders spanning both channels with a window before the
// earliest automatic collection. A fourth order stays open at the till.
const game=createGame(475)
assert.equal(openDay(game),null)
for(let i=0;i<15&&game.orders.length<5;i++)arrive(game)
const [third,reading,firstUp,late]=game.orders
assert(third.takeaway&&!firstUp.takeaway)
// The order with the first predicted collection stays pinned, regardless
// of how long its guest was willing to wait in the line at the register.
const checks=[firstUp,late,third]
const original=[...game.orders]
game.orders=[...checks,...game.orders.filter(o=>!checks.includes(o))]
assert.equal(startBatch(game,firstUp.id),null)
tick(game,(firstUp.batchAt-game.time+.001)/MINUTES_PER_SECOND)
// Reading a different receipt must not affect the promised call order.
game.orders=original
tick(game,(Math.max(...checks.map(o=>o.readyAt))-game.time)/MINUTES_PER_SECOND)
assert(checks.every(o=>o.status==='ready'))
assert(checks.every(o=>o.paid===o.total))
assert(collectAt(firstUp)<collectAt(third)&&collectAt(third)<collectAt(late))
assert(collectAt(firstUp)-game.time>1)
assert(validateGame(game))

const app=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-handoff',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
let browser
try{
  await app.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
    args:['--disable-dev-shm-usage',WEBGL?'--enable-unsafe-swiftshader':'--disable-webgl']})
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'})
  page.setDefaultTimeout(WEBGL?240000:18000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const button=name=>page.getByRole('button',{name,exact:true})
  const save=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
  const capture=async name=>{
    if(FRAMES)await page.screenshot({path:FRAMES+'/'+name+'.jpg',quality:93})
  }
  await page.addInitScript(({key,game})=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({stage:'play',game}))
    localStorage.setItem('cd.sound','off')
  },{key,game})
  await page.goto(app.resolvedUrls.local[0])
  if(WEBGL)await page.locator('canvas.shown[data-view=floor]').waitFor()
  else await button('Dismiss 3D notice').tap()
  await page.evaluate(()=>document.fonts.ready)
  const pin=page.locator('.handoff'),selected=page.locator('.speaker span')
  const serves=o=>'Serve '+o.customer
  await button(reading.customer+' · waiting').tap()
  assert.equal(await pin.getAttribute('aria-label'),serves(firstUp))
  assert.match(await pin.getAttribute('aria-description'),/For here · Paid/)
  assert.equal(await pin.getAttribute('data-urgent'),null)
  for(const [width,height] of [[1440,900],[768,1024],[667,375],[568,320],[390,844],[320,568]]){
    await page.setViewportSize({width,height})
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
    const issues=await page.evaluate(()=>{
      const problems=[]
      for(const b of document.querySelectorAll('.handoff,.queue-item[aria-pressed=true],.ticket button.wide,.unpause,.shift-status button,.speaker')){
        const {x,y,width,height}=b.getBoundingClientRect()
        if(!width)continue
        if(b.matches('.handoff')&&(width<90||height<44))problems.push('small handoff')
        if(b.matches('.shift-status button,.speaker')&&(width<43||height<35))problems.push('small '+b.title)
        if(!b.contains(document.elementFromPoint(x+width/2,y+height/2)))problems.push('blocked '+b.className)
      }
      const roll=document.querySelector('.queue-roll')
      if(roll.clientHeight<44||roll.scrollWidth>roll.clientWidth+1)problems.push('queue clipped')
      return problems
    })
    assert.deepEqual(issues,[],width+'×'+height+' '+issues)
    await capture('ready-'+width)
  }

  for(const [name,tab] of [['Seating and house rules','House rules'],['Team on duty','Your team']]){
    await button(name).tap()
    await page.getByText(tab,{exact:true}).first().waitFor()
    await button('Close panel').tap()
    assert.equal(await selected.innerText(),reading.customer)
  }

  // Reaching the end of the queue must not displace the handoff.
  const target=await pin.boundingBox()
  await page.locator('.queue-roll').evaluate(q=>q.scrollTop=q.scrollHeight)
  assert.deepEqual(await pin.boundingBox(),target)
  await capture('scrolled')
  const place=async()=>page.touchscreen.tap(target.x+target.width/2,target.y+target.height/2)
  if(!WEBGL){
    // Keep time deterministic even on slow CI hosts.
    await page.clock.install({time:new Date('2026-01-01T08:00:00Z')})
    await page.clock.pauseAt(new Date('2026-01-01T08:00:02Z'))
    await page.locator('.unpause').dispatchEvent('click')
    await page.clock.runFor(380)
    assert.equal(await pin.getAttribute('data-urgent'),null)
    assert(!/\d+s\b/.test(await pin.innerText()))
    await capture('pickup')
    await button('Change speed').dispatchEvent('click')
    assert.match(await pin.getAttribute('aria-description'),/Paid/)
    await button('Pause').dispatchEvent('click')
    assert.equal(await pin.getAttribute('data-urgent'),null)
  }
  await place()
  assert.equal(await selected.innerText(),reading.customer)
  assert.equal(await pin.getAttribute('aria-label'),serves(third))
  const first=await save()
  assert.equal(first.today.served,1)
  assert.equal(first.today.sales,firstUp.total)
  assert.equal(first.today.dining.here,1)
  assert.equal(first.guests[0].customer,firstUp.customer)
  assert(!first.orders.some(o=>o.id===firstUp.id))
  assert(validateGame(first))
  if(!WEBGL){
    // Keep the message visible while rotating. A sale must never cover
    // the next collection, pause button, clock, or guest portrait.
    const toast=page.locator('.service-toast')
    assert((await toast.innerText()).includes('Served '+firstUp.customer))
    for(const [width,height] of [[1440,900],[920,610],[768,1024],[667,375],[568,320],[390,844],[320,568]]){
      await page.setViewportSize({width,height})
      await page.clock.runFor(150)
      const overlap=await toast.evaluate(el=>{
        const b=el.getBoundingClientRect(),hits=[]
        if(b.top<0||b.left<0||b.bottom>innerHeight||b.right>innerWidth)hits.push('off screen')
        if(el.clientHeight+1<el.scrollHeight)hits.push('text clipped')
        for(const other of document.querySelectorAll('.hud button,.ticket,.queue-item,.handoff,.unpause,.shift-status,.side-tools,.dialogue')){
          const r=other.getBoundingClientRect()
          if(r.width&&r.left<b.right&&r.right>b.left&&r.top<b.bottom&&r.bottom>b.top)
            hits.push(other.className)
        }
        return hits
      })
      await capture('served-'+width)
      assert.deepEqual(overlap,[],width+'×'+height+' '+overlap)
    }
    await page.clock.resume()
  }

  await button(serves(third)).press('Enter')
  await button(serves(late)).tap()
  assert.equal(await selected.innerText(),reading.customer)
  assert.equal(await pin.count(),0)
  const paid=await save()
  assert.equal(paid.time,first.time)
  assert.equal(paid.today.served,3)
  assert.equal(paid.today.sales,firstUp.total+third.total+late.total)
  assert.equal(paid.today.dining.away,Number(third.takeaway)+Number(late.takeaway))
  assert.deepEqual(paid.inventory,game.inventory)
  assert(validateGame(paid))
  await page.reload()
  await page.locator('.speaker').waitFor()
  assert.equal(await pin.count(),0)
  assert.equal((await save()).money,paid.money)
  assert.deepEqual(errors,[])
  console.log('Three handoffs in order of collection. Correct seated and to-go sales, selection, pause, save and touch access in six sizes.')
}finally{
  await browser?.close()
  await app.close()
}
