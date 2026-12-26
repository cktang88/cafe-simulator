// Busy counter with a scheduled relief worker, real assignments and a frozen clock.
// node --import tsx tools/live-hours.mjs
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {key} from '../src/state.ts'
import {
  bake, chooseEvent, closeDay, createGame, finishOrder, fixedCosts, hire, launchCampaign, openDay,
  schedule, serveOrder, setHours, setHouse, startOrder, tick, validateGame,
} from '../src/sim/index.ts'
import {liveShift} from '../src/management/liveShift.ts'
import {hoursForecast} from '../src/management/shiftPlan.ts'

const saved=value=>JSON.parse(JSON.stringify(value))
const g=createGame(12)
for(const [id,start,end,role] of [['jo',7,10,'barista'],['mei',10,13,'cashier'],['ria',12,15,'all-rounder']]){
  assert.equal(hire(g,id),null)
  assert.equal(schedule(g,id,start,end,role),null)
}
for(const c of ['office','social','flyers'])assert.equal(launchCampaign(g,c),null)
assert.equal(setHouse(g,{sharing:'open'}),null)
assert.equal(openDay(g),null)
while(g.time<546){
  if(g.event)assert.equal(chooseEvent(g,g.event.options.findIndex(o=>!o.cost)),null)
  tick(g,.7)
}
assert.ok(validateGame(g))
const {waiting,assignments,ticket}=liveShift(g)
const {order,quote}=assignments[0]
assert.ok(order&&quote&&ticket&&waiting.length>=3)
const output=process.env.FRAMES||'frames/live-hours'
await mkdir(output,{recursive:true})
const server=await createServer({
  logLevel:'error',cacheDir:'node_modules/.vite-live-hours',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false},
  plugins:[{name:'ledger-without-webgl',enforce:'pre',load(id){
    if(id.endsWith('/src/World.tsx'))return 'export function World(){return null} export { World as CupPreview }'
  }}],
})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--disable-webgl']})
try{
  const page=await browser.newPage({viewport:{width:1440,height:850},hasTouch:true,reducedMotion:'reduce'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const tap=name=>page.getByRole('button',{name,exact:typeof name==='string'}).last().tap()
  const read=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
  await page.addInitScript(({g,key})=>{
    localStorage.setItem('cd.sound','off')
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({stage:'play',game:g}))
  },{key,g})
  const capture=async(label,controls='')=>{
    await page.evaluate(async()=>{
      await document.fonts.ready
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
    })
    const width=page.viewportSize().width
    const problems=await page.evaluate(controls=>{
      const issues=[]
      for(const el of document.querySelectorAll('.live-hours,.live-hours section,.hours-now button,.traffic-hour,.hours-summary,.last-orders,.mg')){
        if(el.scrollWidth>el.clientWidth+1)issues.push('overflow '+el.className)
      }
      for(const el of controls?document.querySelectorAll(controls):[]){
        const {x,y,width,height}=el.getBoundingClientRect()
        if(y<0||y+height>innerHeight||!el.contains(document.elementFromPoint(x+width/2,y+height/2)))issues.push('blocked '+el.textContent)
        if(el.matches('button')&&(width<42||height<42))issues.push('small '+el.textContent)
      }
      return issues
    },controls)
    await page.screenshot({path:output+'/'+label+'-'+width+'.jpg',quality:94})
    assert.deepEqual(problems,[],width+' '+label+' '+problems)
  }
  const views=[[1440,850],[390,844],[320,568],[667,375],[568,320]]
  const begin=async()=>{
    await tap('Office')
    await tap('Hours')
    await page.locator('.live-hours').waitFor()
  }
  const replay=async game=>{
    assert.ok(validateGame(game))
    await page.evaluate(({game,key})=>localStorage.setItem(key,JSON.stringify({stage:'play',game})),{game,key})
    await page.reload()
    await begin()
    assert.deepEqual(await read(),saved(game))
  }
  await page.goto(server.resolvedUrls.local[0])
  await begin()
  const top=()=>page.locator('.desk .mg').evaluate(el=>el.scrollTop=0)
  const slider=page.getByRole('slider',{name:'Expected parties by hour'})
  const selected=async()=>Number(await slider.getAttribute('aria-valuenow'))
  const peak=hoursForecast(g,true).busiest.hour
  assert.equal(await selected(),peak)
  assert.equal(peak,12)
  assert.equal(await slider.getAttribute('aria-valuemin'),'9')
  assert.equal(await slider.getAttribute('aria-valuemax'),'14')
  assert.match(await slider.getAttribute('aria-valuetext'),/12 pm.*Busiest.*Mei.*Ria/)
  assert.equal(await page.locator('.live-hours select').count(),0)
  for(const [width,height] of views){
    await page.setViewportSize({width,height})
    await top()
    await capture('hours','.hours-now button,.traffic-hour button,.mg-chart')
    await tap(/Ask Jo to stay/)
    const terms=page.getByRole('group',{name:'Extra hour for Jo'})
    assert.match(await terms.innerText(),/Mei on shift/)
    assert.match(await terms.innerText(),/\$166/)
    assert.match(await terms.innerText(),/\$27 over budget/)
    await capture('review','.extra-terms button,.extra-terms strong')
    assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Cancel')
    await tap('Cancel')
    await page.waitForFunction(()=>document.activeElement.matches('.extra-hour'))
    assert.equal((await read()).staff[0].endHour,10)
    console.log(width,'handoff, ticket, pay confirmation and cancellation')
  }
  await slider.press('Home')
  assert.equal(await selected(),9)
  assert.match(await slider.getAttribute('aria-valuetext'),/By 10 am.*Jo/)
  await slider.press('ArrowLeft')
  assert.equal(await selected(),9)
  await tap('Next hour')
  assert.equal(await selected(),10)
  assert.match(await slider.getAttribute('aria-valuetext'),/Mei/)
  await tap('Previous hour')
  assert.equal(await selected(),9)
  await slider.press('End')
  assert.equal(await selected(),14)
  await slider.tap({position:{x:5,y:23}})
  assert.equal(await selected(),9)
  assert.deepEqual(await read(),saved(g))
  await tap(/Ask Jo to stay/)
  await tap('Add hour · $16')
  await page.waitForFunction(()=>document.activeElement.matches('.hours-staff'))
  const after=await read()
  assert.equal(after.staff[0].endHour,11)
  assert.equal(after.staff[0].extended,true)
  assert.deepEqual(after.orders,saved(g.orders))
  assert.equal(after.time,g.time)
  assert.equal(after.money,g.money)
  assert.ok(validateGame(after))
  await capture('extended')
  await tap(/^Review shifts/)
  await capture('team')
  await tap('Busy hours')
  await tap(new RegExp('Help.*'+ticket.customer))
  assert.equal(await page.locator('.ticket .speaker span').innerText(),ticket.customer)
  await page.reload()
  await begin()
  assert.equal(await page.locator('.extra-hour').count(),0)
  assert.match(await page.locator('.hours-staff').innerText(),/Jo until 11 am.*Mei joins/s)
  await slider.press('Home')
  await tap('Next hour')
  assert.match(await slider.getAttribute('aria-valuetext'),/Jo.*Mei/)
  console.log('Paid extra hour, live ticket, crew link, arrows, touch selection and reload passed')

  const shared=createGame(11)
  for(const id of ['jo','mei']){
    assert.equal(hire(shared,id),null)
    assert.equal(schedule(shared,id,7,8,'barista'),null)
  }
  assert.equal(openDay(shared),null)
  await replay(shared)
  await capture('compare')
  await tap('Compare extra hours')
  assert.equal(await page.locator('.extra-hour').count(),2)
  assert.deepEqual(await read(),saved(shared))

  const long=createGame(43)
  assert.equal(setHours(long,5,23),null)
  assert.equal(openDay(long),null)
  await replay(long)
  assert.equal(await slider.getAttribute('aria-valuemin'),'5')
  assert.equal(await slider.getAttribute('aria-valuemax'),'22')
  await capture('solo-long')
  await page.setViewportSize({width:320,height:568})
  await capture('solo-long')
  const quiet=createGame(6)
  assert.equal(setHours(quiet,21,22),null)
  assert.equal(openDay(quiet),null)
  await replay(quiet)
  await capture('last-hour')
  assert.equal(await slider.count(),0)
  assert.match(await page.locator('.last-call').innerText(),/Last hour/)
  while(quiet.phase==='open'&&quiet.nextArrival<quiet.closeHour*60){
    if(quiet.event)assert.equal(chooseEvent(quiet,quiet.event.options.findIndex(o=>!o.cost)),null)
    tick(quiet,.3)
  }
  assert.ok(quiet.nextArrival>=quiet.closeHour*60&&quiet.orders.length>0)
  await replay(quiet)
  await capture('last-guest')
  await tap('Close early')
  const confirm=page.getByRole('dialog',{name:'Close early?'})
  assert.match(await confirm.innerText(),/2 tickets/)
  await capture('close-early','.last-orders button')
  await tap('Keep open')
  await page.waitForFunction(()=>document.activeElement.textContent.trim()==='Close early',undefined,{timeout:3500})
  assert.deepEqual(await read(),saved(quiet))
  await tap('Close early')
  await tap('Close doors')
  await page.locator('.ledger').waitFor({state:'detached'})
  assert.equal((await read()).phase,'closing')
  const empty=structuredClone(quiet)
  assert.equal(closeDay(quiet),null)
  await replay(quiet)
  await capture('closing')
  assert.equal(await slider.count(),0)
  assert.equal(await page.locator('.extra-hour').count(),0)
  assert.match(await page.locator('.hours-now').innerText(),/Closing up/)
  assert.doesNotMatch(await page.locator('.live-hours').innerText(),/break even/)
  assert.equal(await page.locator('.closing-list button').count(),quiet.orders.length)
  await page.locator('.closing-list button').first().tap()
  assert.equal(await page.locator('.ticket .speaker span').innerText(),quiet.orders[0].customer)
  assert.equal((await read()).time,quiet.time)

  for(const o of [...empty.orders]){
    assert.equal(startOrder(empty,o.id),null)
    assert.equal(finishOrder(empty,o.id,.88),null)
    assert.equal(serveOrder(empty,o.id),null)
  }
  await replay(empty)
  await tap('Close panel')
  assert.equal(await page.locator('.next').innerText(),'No more walk-ins')
  await begin()
  await tap('Close early')
  assert.match(await confirm.innerText(),/No tickets left/)
  await tap('Close doors')
  await page.getByRole('dialog',{name:'Closing time'}).waitFor()
  const report=await read()
  assert.equal(report.phase,'report')
  assert.equal(report.today.served,2)
  assert.equal(report.today.rent,fixedCosts(empty).total)

  const early=createGame(18)
  assert.equal(hire(early,'jo'),null)
  assert.equal(openDay(early),null)
  assert.equal(bake(early,'cookie'),null)
  await replay(early)
  await tap('Close panel')
  await tap('Close early')
  const receipt=await confirm.innerText()
  assert.ok(receipt.includes('$'+fixedCosts(early).total.toFixed(2)))
  assert.match(receipt,/oven/)
  await capture('close-oven','.last-orders button')
  await page.setViewportSize({width:568,height:320})
  await capture('close-oven','.last-orders button')
  await page.keyboard.press('Escape')
  assert.deepEqual(await read(),saved(early))
  assert.deepEqual(errors,[])
  console.log('Solo, late shift, last guest, closing confirmation, fixed bills and oven warnings passed')
}finally{
  await browser.close()
  await server.close()
}
