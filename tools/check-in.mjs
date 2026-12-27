// Test seated service through Hours and rules even on a machine without WebGL.
// WEBGL=1 node --import tsx tools/check-in.mjs also checks camera handoff.
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {createGame,openDay,validateGame,setHouse,finishOrder,startOrder,serveOrder} from '../src/sim/index.ts'
import {attend,tableContext,tableOffer} from '../src/sim/tableTalk.ts'
import {arrive} from '../src/sim/customers.ts'
const live=!!process.env.WEBGL
const dir=process.env.FRAMES??'frames/check-in'
mkdirSync(dir,{recursive:true})
const app=await createServer({cacheDir:'node_modules/.vite-check-in'+(live?'-live':''),logLevel:'silent',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
await app.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--disable-dev-shm-usage',live?'--enable-unsafe-swiftshader':'--disable-webgl']})
function service(seed,partyCount){
  const g=createGame(seed)
  // Fill a busy room using ordinary tickets, prices, stock and real seats.
  g.decor.layout.fill('bistro')
  setHouse(g,{service:'here'})
  assert.equal(openDay(g),null)
  for(let attempt=0;attempt<100&&g.guests.length<partyCount;attempt++){
    if(!g.orders.length)arrive(g)
    const o=g.orders[0]
    if(o){
      assert.equal(startOrder(g,o.id),null)
      assert.equal(finishOrder(g,o.id,.86),null)
      assert.equal(serveOrder(g,o.id),null)
    }
  }
  if(g.guests.length!==partyCount)return
  // A fifth chair is outside the lower-detail cast budget. Find an
  // accepting pastry customer beyond it without changing the live save.
  const other=g.guests.slice(4).find(q=>{
    const sample=structuredClone(g)
    const quote=tableOffer(g,q)
    return quote&&attend(sample,q.customer,'pastry',quote)===null&&sample.money>g.money
  })
  if(!other)return
  const solo=g.guests.find(q=>q!==other&&q.party===1&&!q.pastry)
  const social=live?undefined:g.guests.find(q=>q!==other&&q.party>1&&tableOffer(g,q)&&tableContext(g,q).chat.topic!==undefined)
  const friends=g.guests.find(q=>q!==other&&q!==social&&q.party>1)
  if(solo&&friends&&(live||social))return {g,solo,friends,other,social}
}
try{
  // Changes to arrivals can affect which guests want a pastry. Search a
  // bounded, reproducible set of visits instead of forcing a guest to buy.
  const partyCount=live?6:10
  let fixture
  for(let seed=702;!fixture&&seed<866;seed++)fixture=service(seed,partyCount)
  assert.ok(fixture,'Expected a solo guest, a group and a separate pastry buyer')
  const {g,solo,friends,other,social}=fixture
  const offer=tableOffer(g,other)
  solo.activity='laptop'
  solo.until=g.time+154
  assert.ok(validateGame(g))
  const page=await browser.newPage({viewport:{width:live?980:1290,height:live?660:800},reducedMotion:'reduce',hasTouch:true})
  page.setDefaultTimeout(live?170000:30000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  const action=name=>page.getByRole('button',{name,exact:true}).last()
  const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('cafedays.state.v1')).game)
  const first=()=>page.getByTitle('Seating and house rules').click()
  const visit=q=>action('Check on '+q.customer)
  const stayed=q=>action('Review visit with '+q.customer)
  const modal=page.locator('.modal .sheet')
  const shot=async name=>{
    await page.evaluate(()=>document.fonts.ready)
    const issues=await page.evaluate(()=>{
      const out=[]
      const sel=document.querySelector('.counter-talk')?'.modal .sheet,.counter-talk,.replies button':
        '.desk .mg,.rule-line,.rules,.service-pages,.table-note,.who,.who button'
      for(const box of document.querySelectorAll(sel)){
        if(box.scrollWidth>box.clientWidth+2)out.push('Overflow '+box.className)
        if(box.matches('button')&&box.clientHeight<40)out.push('Small tap target '+box.textContent)
      }
      return out
    })
    if(issues.length)errors.push([name,issues])
    await page.screenshot({path:dir+'/'+name+'.jpg',quality:93})
  }
  await page.addInitScript(game=>{
    localStorage.setItem('cd.sound','off')
    if(!localStorage.getItem('cafedays.state.v1'))localStorage.setItem('cafedays.state.v1',JSON.stringify({stage:'play',game}))
  },g)
  await page.goto(app.resolvedUrls.local[0])
  if(live)await page.locator('.viewport .shown').waitFor()
  await first()
  const who=page.getByRole('group',{name:'Seated guests'})
  await who.waitFor()
  assert.equal(await who.getByRole('button').count(),partyCount)
  const layout=live?[[980,660]]:[[1290,800],[960,630],[768,1024],[390,844],[320,568],[667,375],[568,320]]
  for(const [width,height] of layout){
    await page.setViewportSize({width,height})
    await page.evaluate(()=>{
      document.querySelector('.mg').scrollTop=0
      document.querySelector('.who').scrollTop=0
    })
    await shot('tables-'+width)
    if(social){
      await visit(social).tap()
      await modal.waitFor()
      const chat=tableContext(g,social).chat
      assert.equal(await action('Small talk').getAttribute('aria-description'),chat.question)
      assert.equal(await modal.locator('.replies button').count(),4)
      await shot('group-'+width)
      for(const [i,tap] of (await modal.locator('.replies button').all()).entries()){
        const visible=await tap.evaluate(b=>{
          const {x,y,width,height}=b.getBoundingClientRect()
          return b.contains(document.elementFromPoint(x+width/2,y+height/2))
        })
        if(!visible)errors.push(['group-'+width,'Blocked reply '+i])
      }
      await page.keyboard.press('Escape')
      await who.waitFor()
      await page.waitForFunction(()=>document.activeElement?.closest('.who'))
      assert.equal(await visit(social).evaluate(b=>b===document.activeElement),true)
    }
    await visit(solo).scrollIntoViewIfNeeded()
    await visit(solo).tap()
    await modal.waitFor()
    if(live)await page.waitForFunction(name=>document.querySelector('.shown')?.dataset.speaker===name,solo.customer)
    assert.equal(await who.isVisible(),false)
    if(!live&&height>560)assert.equal(await page.locator('.counter-talk img').isVisible(),true)
    await shot('visit-'+width)
    await page.keyboard.press('Escape')
    await who.waitFor()
    await page.waitForFunction(()=>document.activeElement?.closest('.who'))
    assert.equal(await visit(solo).evaluate(b=>b===document.activeElement),true)
    assert.equal(await visit(solo).evaluate(b=>{
      const {x,y,width,height}=b.getBoundingClientRect()
      return b.contains(document.elementFromPoint(x+width/2,y+height/2))
    }),true)
  }
  if(!live)await page.setViewportSize({width:390,height:844})
  await page.keyboard.press('Enter')
  await action('Bring water').waitFor()
  await page.keyboard.press('ArrowDown')
  assert.ok(await action('Bring water').evaluate(b=>b===document.activeElement))
  await page.keyboard.press('Enter')
  await action('Back to the tables').click()
  await stayed(solo).click()
  assert.equal(await action('Bring water').count(),0)
  await action('Back to the tables').click()
  if(social){
    await visit(social).click()
    await action('Small talk').click()
    await action('Back to the tables').waitFor()
    assert.equal(await modal.locator('blockquote').innerText(),'“'+tableContext(g,social).chat.answer+'”')
    await action('Back to the tables').click()
  }
  await visit(friends).click()
  await action('Keep it quiet').click()
  await action('Back to the tables').click()
  await visit(other).click()
  await page.locator('.counter-talk img').waitFor()
  await action('Offer pastry').click()
  await action('Back to the tables').click()
  await stayed(other).click()
  assert.equal(await action('Offer pastry').count(),0)
  await action('Back to the tables').click()
  await action('To go').click()
  assert.equal(await who.getByRole('button').count(),partyCount)
  const result=await saved()
  assert.ok(validateGame(result))
  assert.equal(result.guests.find(q=>q.customer===solo.customer).attention.kind,'water')
  assert.equal(result.guests.find(q=>q.customer===friends.customer).lowVoices,true)
  assert.equal(result.today.served,g.today.served)
  assert.equal(result.money,Math.round(100*(g.money+offer.price))/100)
  assert.equal(result.guests.find(q=>q.customer===other.customer).pastry,offer.id)
  assert.equal(result.products.find(q=>q.id===offer.id).stock,offer.stock-1)
  assert.equal(result.time,g.time)
  if(!live){
    await page.reload()
    await first()
    await stayed(social).click()
    await modal.waitFor()
    const chat=tableContext(g,social).chat
    assert.equal(await modal.locator('blockquote').innerText(),'“'+chat.answer+'”')
    assert.equal(await action('Small talk').count(),0)
    assert.equal(result.visits[social.customer].topic,chat.topic)
    assert.equal(result.visits[social.customer].conversations,1)
    await action('Back to the tables').click()
    await stayed(solo).click()
    assert.equal(await action('Offer pastry').count(),0)
    await action('Back to the tables').click()
    await action('Close panel').click()
    assert.ok(await action('Resume').isVisible())
    await action('Resume').click()
    await first()
    await action('Both').click()
    const start=(await saved()).time
    await stayed(other).click()
    await page.waitForTimeout(850)
    await page.keyboard.press('Escape')
    await action('To go').click()
    assert.equal((await saved()).time,start)
    await action('Close panel').click()
    await page.waitForFunction(held=>JSON.parse(localStorage.getItem('cafedays.state.v1')).game.time>held,start)
  }
  if(!live){
    // A brief noisy patch is still reversible after a reload. Use the
    // speakers to quiet the room before the reader decides to go.
    const rush=createGame(7)
    setHouse(rush,{service:'here'})
    openDay(rush)
    const order=rush.orders[0]
    order.activity='read'
    startOrder(rush,order.id)
    finishOrder(rush,order.id,1)
    serveOrder(rush,order.id)
    const reader=rush.guests[0]
    const score=rush.today.ratings[0]
    rush.guests.push(...['Rowan','Milan'].map((customer,i)=>({
      customer,portrait:i,activity:'chat',party:i?2:3,until:rush.time+45,
    })))
    setHouse(rush,{music:'lively'})
    assert.ok(reader.noiseAt&&validateGame(rush))
    await page.addInitScript(game=>localStorage.setItem('cafedays.state.v1',JSON.stringify({stage:'play',game})),rush)
    await page.reload()
    await first()
    await visit(reader).waitFor()
    assert.match(await visit(reader).getAttribute('aria-description'),/Distracted by noise/)
    const note=page.locator('.house-mix .mix-feedback')
    assert.match(await note.innerText(),/softer music/)
    for(const [width,height] of [[1200,720],[360,680],[568,320]]){
      await page.setViewportSize({width,height})
      await note.scrollIntoViewIfNeeded()
      await shot('noise-'+width)
    }
    await visit(reader).click()
    assert.equal(await action('Offer pastry').count(),0)
    await page.locator('.table-visit').getByText('Distracted by noise',{exact:true}).waitFor()
    for(const [width,height] of [[1200,720],[360,680],[568,320]]){
      await page.setViewportSize({width,height})
      await shot('distracted-'+width)
    }
    await shot('distracted')
    // Checking in needn't commit to a permanent change. The same
    // suggestion should still work after the guest says yes.
    const soft=modal.getByRole('button',{name:'Soft music',exact:true})
    await soft.waitFor()
    await action('Small talk').click()
    assert.equal((await saved()).house.music,'lively')
    await shot('quiet-request')
    await soft.click()
    assert.match(await modal.locator('blockquote').innerText(),/better|think again/)
    await shot('quiet-again')
    await action('Back to the tables').click()
    assert.equal(await page.getByRole('group',{name:'Music'}).getByRole('button',{name:'Soft'}).getAttribute('aria-pressed'),'true')
    assert.doesNotMatch(await stayed(reader).getAttribute('aria-description'),/Distracted by noise/)
    const calm=await saved()
    assert.equal(calm.house.music,'soft')
    assert.equal(calm.guests[0].noiseAt,undefined)
    assert.equal(calm.guests[0].until,reader.until)
    assert.equal(calm.today.ratings[0],score)
    assert.equal(calm.time,rush.time)
  }
  assert.deepEqual(errors,[])
  console.log('All parties accessible. Water, conversation, volume, pastry, return focus, clock and single-visit limits passed.',layout.length,live?'live WebGL view.':'fallback sizes.')
}finally{
  await browser.close()
  await app.close()
}
