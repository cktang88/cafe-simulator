// Node with tsx. Replay a real week of orders before checking refill notes.
import {strict as assert} from 'node:assert'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {fresh,key} from '../src/state.ts'
import {campaigns,chooseEvent,hire,launchCampaign,nextDay,openDay,restockQuote,schedule,setRefill,tick,validateGame} from '../src/sim/index.ts'
import {stockAdvice} from '../src/sim/parAdvice.ts'
const out=process.env.FRAMES||'frames/refill-review'
mkdirSync(out,{recursive:true})
const g=fresh(23).game
assert.equal(hire(g,'jo'),null)
assert.equal(hire(g,'mei'),null)
assert.equal(schedule(g,'mei',7,10,'cashier'),null)
for(const id of ['cookie','croissant'])assert.equal(setRefill(g,id,2),null)
assert.equal(setRefill(g,'mug',8),null)
while(g.day<8){
  for(const c of campaigns)if(!g.campaigns.some(x=>x.id===c.id))assert.equal(launchCampaign(g,c.id),null)
  assert.equal(openDay(g),null)
  while(g.phase!=='report'){
    if(g.event)assert.equal(chooseEvent(g,g.event.options.findIndex(o=>!o.cost)),null)
    tick(g,1200)
  }
  assert.equal(nextDay(g),null)
}
assert(validateGame(g))
const review=stockAdvice(g)
assert.ok(review.length>1)
const more=review.find(r=>r.hits>0)
const less=review.find(r=>!r.target)
assert.ok(more&&less)
const server=await createServer({cacheDir:'node_modules/.vite-refill',logLevel:'error',
  plugins:[{name:'skip-world',enforce:'pre',load(id){
    if(id.endsWith('/src/World.tsx'))return 'export function World(){return null} export {World as WalkPad,World as CupPreview}'
  }}],
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--disable-webgl','--disable-dev-shm-usage']})
try{
  const page=await browser.newPage({reducedMotion:'reduce'})
  page.setDefaultTimeout(24000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const saved=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
  const button=name=>page.getByRole('button',{name,exact:true}).last()
  const click=name=>button(name).click()
  const open=async()=>{
    const summary=page.locator('.target-review summary')
    await summary.click()
    await page.evaluate(()=>document.fonts.ready)
  }
  const show=async (name,action)=>{
    const control=button(action)
    await control.evaluate(el=>el.scrollIntoView({block:'center'}))
    const room=await control.evaluate(el=>{
      const {x,y,width,height}=el.getBoundingClientRect()
      const note=el.closest('.target-review')
      return [x>=-1,y>=-1,x+width<=innerWidth+1,y+height<=innerHeight+1,
        el.contains(document.elementFromPoint(x+width/2,y+height/2)),note.scrollWidth<=note.clientWidth+1]
    })
    assert.ok(room.every(Boolean),name+' '+room)
    await page.screenshot({path:out+'/'+name+'.jpg',quality:94})
  }
  await page.goto(server.resolvedUrls.local[0])
  for(const [w,h] of [[1280,760],[390,844],[320,568],[740,360]]){
    await page.setViewportSize({width:w,height:h})
    await page.evaluate(({key,g})=>{
      localStorage.setItem('cd.sound','off')
      localStorage.setItem(key,JSON.stringify({stage:'play',game:g}))
    },{key,g})
    await page.reload()
    await click('Stock')
    await click('Ads')
    const hint=page.locator('.ad-stock')
    assert.ok((await hint.innerText()).includes(more.item.name+' ran out · '+more.hits+' missed orders'))
    await hint.evaluate(el=>el.scrollIntoView({block:'center'}))
    assert.ok(await hint.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.querySelector('button').clientHeight>=40))
    await page.screenshot({path:out+'/ads-'+w+'.jpg',quality:94})
    await click('Review stock')
    assert.equal((await saved()).money,g.money)
    await open()
    for(let i=0;i<review.indexOf(more);i++)await click('Next target')
    const raise='Set target for '+more.item.name
    await show('stock-'+w,raise)
    await click(raise)
    assert.equal(await page.locator('.target-review details[open]').count(),0)
    const revised=await saved()
    assert.ok(validateGame(revised))
    assert.equal(revised.inventory[more.item.id].par,more.target)
    assert.equal(revised.money,g.money)
    assert.equal(restockQuote(revised),+(restockQuote(g)+more.increase).toFixed(2))
    await click('Visit stockroom')
    await click('Receiving desk')
    await open()
    const rest=stockAdvice(revised)
    for(let i=0;i<rest.findIndex(r=>r.item.id===less.item.id);i++)await click('Next target')
    const stop='Stop refilling '+less.item.name
    await show('receiving-'+w,stop)
    await click(stop)
    const held=await saved()
    assert.ok(validateGame(held))
    assert.equal(held.inventory[less.item.id].par,0)
    assert.equal(held.inventory[less.item.id].qty,g.inventory[less.item.id].qty)
    assert.equal(held.money,g.money)
    await page.reload()
    await click('Stock')
    const newOffer=stockAdvice(held).find(r=>r.hits>0)
    assert(newOffer)
    await page.locator('.supply-label').filter({hasText:newOffer.item.name}).first().click()
    await click('Inspect '+newOffer.item.name+' on the shelf')
    await open()
    const increase='Set target for '+newOffer.item.name
    await show('shelf-'+w,increase)
    await click(increase)
    const last=await saved()
    assert.ok(validateGame(last))
    assert.equal(last.money,g.money)
    assert.equal(last.inventory[newOffer.item.id].par,newOffer.target)
    console.log(w+' × '+h+' · stock, receiving, shelf and reload passed')
  }
  assert.deepEqual(errors,[])
}finally{
  await browser.close()
  await server.close()
}
