// node --import tsx tools/policies.mjs
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {strict as assert} from 'node:assert'
import {createGame,defaultHouse,validateGame,openDay,finishOrder,startOrder,serveOrder,setHouse} from '../src/sim/index.ts'
import {leaveTables} from '../src/sim/house.ts'
import {mkdirSync} from 'node:fs'
const server=await createServer({cacheDir:'node_modules/.vite-rules',server:{port:0,watch:null,hmr:false,host:'127.0.0.1'}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--disable-webgl']})
const errors=[]
const page=await browser.newPage({viewport:{width:1366,height:800},reducedMotion:'reduce'})
page.setDefaultTimeout(8500)
page.on('pageerror',e=>errors.push(e.message))
page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
const click=name=>page.getByRole('button',{name,exact:true}).last().click()
const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('cafedays.state.v1')).game)
const check=async(w,h,s='plan')=>{
  await page.setViewportSize({width:w,height:h})
  await page.evaluate(()=>document.fonts.ready)
  const problems=await page.evaluate(()=>{
    const found=[]
    for(const el of document.querySelectorAll('.desk,.desk .mg,.rule-line,.rules,.service-pages,.table-note,.rule-line button')){
      if(el.clientWidth+2<el.scrollWidth)found.push(el.className+' overflows '+(el.scrollWidth-el.clientWidth))
      if(el.tagName==='BUTTON'&&el.getBoundingClientRect().height<39)found.push('Small '+el.textContent)
    }
    document.querySelector('.desk .mg').scrollTop=0
    return found
  })
  assert.deepEqual(problems,[])
  await page.screenshot({path:'frames/policies/'+s+w+'.jpg',quality:95})
}
mkdirSync('frames/policies',{recursive:true})
try{
  const game=createGame(702)
  await page.addInitScript(game=>{
    localStorage.setItem('sound','off')
    if(!localStorage.getItem('cafedays.state.v1'))localStorage.setItem('cafedays.state.v1',JSON.stringify({game,stage:'play'}))
  },game)
  await page.goto(server.resolvedUrls.local[0])
  await click('Office')
  await click('Hours')
  await click('House rules')
  await click('Dine in')
  await click('45 min')
  await click('Outside')
  await click('Off-peak')
  await click('Keep it low')
  await click('Ask first')
  assert.equal((await read()).house.sharing,'open')
  await click('Private')
  assert.equal((await read()).house.sharing,'private')
  await click('Communal')
  const plan=await read()
  assert.deepEqual(plan.house,{...defaultHouse,service:'here',tables:45,calls:'outside',laptops:'offPeak',sound:'quiet',sharing:'shared'})
  await click('Self-return')
  assert.equal((await read()).house.clearing,'return')
  await click('Table service')
  assert.equal((await read()).house.clearing,'team')
  await click('25% off')
  assert.equal((await read()).house.complaints,'credit')
  assert.ok(validateGame(plan))
  for(const [w,h] of [[1366,800],[1060,640],[883,568],[744,940],[390,844],[320,568],[667,375]])await check(w,h)
  await click('To go')
  assert.equal(await page.locator('.rule-line').count(),2)
  await click('Close panel')
  await click('Open café')
  // In short landscape the status strip yields space to the ticket.
  await click('Office')
  await click('Hours')
  await click('House rules')
  const live=await read()
  assert.ok(live.orders[0].takeaway)
  assert.equal(live.orders[0].ingredients.cups,1)
  await click('Both')
  assert.equal((await read()).house.complaints,'credit')
  await click('Remake')
  assert.equal((await read()).house.complaints,'remake')
  assert.equal(await page.locator('.rule-line').count(),Object.keys(defaultHouse).length)
  assert.equal((await read()).orders[0].takeaway,true)
  await page.setViewportSize({width:390,height:844})
  await page.reload()
  await page.getByTitle('Seating and house rules').click()
  assert.equal((await read()).house.tables,45)
  setHouse(game,{service:'here'})
  assert.equal(openDay(game),null)
  const o=game.orders[0]
  o.activity='laptop'
  assert.equal(startOrder(game,o.id),null)
  assert.equal(finishOrder(game,o.id,.77),null)
  assert.equal(serveOrder(game,o.id),null)
  assert.ok(validateGame(game))
  await page.evaluate(game=>localStorage.setItem('cafedays.state.v1',JSON.stringify({game,stage:'play'})),game)
  await page.reload()
  await page.getByTitle('Seating and house rules').click()
  await page.getByText(/Working/).first().waitFor()
  await check(1270,754,'active')
  game.guests[0].until=game.time
  leaveTables(game)
  assert.ok(game.clearing?.length&&validateGame(game))
  await page.evaluate(game=>localStorage.setItem('cafedays.state.v1',JSON.stringify({game,stage:'play'})),game)
  await page.reload()
  await page.getByTitle('Seating and house rules').click()
  const pickup=page.getByRole('group',{name:'Tables being cleared'}).getByRole('button').first()
  await pickup.waitFor()
  for(const [w,h] of [[1200,754],[390,844],[320,568]])await check(w,h,'clear')
  await pickup.click()
  const clean=await read()
  assert.equal(clean.clearing,undefined)
  assert.ok(validateGame(clean))
  assert.deepEqual(clean.today,game.today)
  assert.deepEqual(errors,[])
  console.log('House rules survive reload, preserve existing tickets and change new service. Layout checks passed at eight sizes including turnover.')
}finally{await browser.close();await server.close()}
