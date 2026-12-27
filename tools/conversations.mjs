// Browser coverage for human interaction without loading a 3D scene.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createGame,openDay,validateGame,setHouse,startOrder,tick,MINUTES_PER_SECOND} from '../src/sim/index.ts'
import {arrive} from '../src/sim/customers.ts'
import {missed,collectAt} from '../src/sim/checkout.ts'
const dir=process.env.FRAMES??'frames/talk'
mkdirSync(dir,{recursive:true})
const server=await createServer({server:{host:'127.0.0.1',port:0,watch:null,hmr:false},cacheDir:'node_modules/.vite-guest-lines'})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--disable-webgl']})
const page=await browser.newPage({viewport:{width:1412,height:785},reducedMotion:'reduce'})
const errors=[]
page.setDefaultTimeout(18000)
page.setDefaultNavigationTimeout(45000)
page.on('pageerror',e=>errors.push(e.message))
const button=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first()
const click=name=>button(name).click()
const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('cafedays.state.v1')).game)
const sizing=[[1440,900],[820,1160],[940,650],[393,844],[320,568],[667,375],[568,320]]
const capture=async(label)=>{
  await page.evaluate(()=>document.fonts.ready)
  const problems=await page.evaluate(()=>{
    const popup=document.querySelector('.counter-talk')
    const within=popup?'.counter-talk,.counter-talk button,.sheet,.talk-pause,.caller':'.ticket,.ticket-heading,.queue,.dialogue'
    const issues=[]
    for(const box of document.querySelectorAll(within))
      if(box.clientWidth&&box.scrollWidth>box.clientWidth+2)issues.push(box.className+' overflow by '+(box.scrollWidth-box.clientWidth))
    for(const button of document.querySelectorAll(popup?'.counter-talk button,.dismiss':'.speaker,.invite,.ticket button.wide,.queue-item')){
      const rect=button.getBoundingClientRect()
      if(rect.width<1)continue
      const {x,y,width,height}=rect
      if(y+height>innerHeight+2||x<0||x+width>innerWidth+2||y<0)issues.push(button.className+' outside')
      const top=document.elementFromPoint(x+width/2,y+height/2)
      if(!button.contains(top))issues.push(button.className+' blocked by '+top?.className)
    }
    const close=document.querySelector('.dismiss')?.getBoundingClientRect()
    if(close)for(const b of document.querySelectorAll('.replies button')){
      const r=b.getBoundingClientRect()
      if(r.left<close.right&&r.right>close.left&&r.top<close.bottom&&r.bottom>close.top)issues.push('Close overlaps '+b.textContent)
    }
    const resume=document.querySelector('.unpause')?.getBoundingClientRect()
    const seats=document.querySelector('.shift-status')?.getBoundingClientRect()
    if(!popup&&resume&&seats&&seats.width&&resume.top<seats.bottom&&resume.left<seats.right)issues.push('Resume overlaps occupancy')
    return issues
  })
  await page.screenshot({path:dir+'/'+label+'.jpg',quality:94})
  if(problems.length)errors.push([label,problems])
}
try{
  const g=createGame(727)
  assert.equal(setHouse(g,{service:'here'}),null)
  assert.equal(openDay(g),null)
  Object.assign(g.orders[0],{customer:'Alice',portrait:1,persona:'Student',quote:'I’m working through a reading list.'})
  assert.ok(validateGame(g))
  await page.addInitScript(g=>{
    localStorage.setItem('cd.sound','off')
    if(!localStorage.getItem('cafedays.state.v1'))localStorage.setItem('cafedays.state.v1',JSON.stringify({game:g,stage:'play'}))
  },g)
  await page.goto(server.resolvedUrls.local[0])
  await page.locator('.speaker').waitFor()
  await click('Dismiss 3D notice')
  for(const [width,height] of sizing){
    await page.setViewportSize({width,height})
    await capture('first-'+width)
    const subtitle=button('Reply to Alice')
    const hasLine=await subtitle.isVisible()
    const trigger=hasLine?subtitle:button('Talk to Alice')
    if(!hasLine){
      assert(await trigger.locator('small').isVisible())
      assert.equal(await trigger.getAttribute('aria-description'),g.orders[0].quote)
    }
    if(hasLine){
      assert.ok((await subtitle.boundingBox()).height>=40)
      assert.equal(await subtitle.getAttribute('aria-description'),g.orders[0].quote)
    }
    await trigger.click()
    await capture('choices-'+width)
    await page.keyboard.press('ArrowUp')
    assert(await button('Keep it brief').evaluate(b=>b===document.activeElement))
    await page.keyboard.press('ArrowDown')
    assert(await button('Small talk').evaluate(b=>b===document.activeElement))
    await page.keyboard.press('Escape')
    await page.waitForFunction(()=>document.activeElement?.matches('.speaker,.invite'))
    assert.ok(await trigger.evaluate(b=>b===document.activeElement))
  }
  await page.keyboard.press('t')
  await button('Small talk').waitFor()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await capture('answer')
  const before=await state()
  assert.ok(before.orders[0].engaged)
  assert.equal(before.time,g.time)
  await click('Back to the counter')
  await page.reload()
  await page.setViewportSize({width:390,height:844})
  await click('Talk to Alice')
  assert.equal(await page.locator('.counter-talk blockquote').innerText(),'“'+before.orders[0].answer+'”')
  assert.equal(await button('Small talk').count(),0)
  await click('Back to the counter')
  await click('Quick prep')
  if(await button('Resume').count())await button('Resume').first().click()
  await click('Serve Alice')
  const after=await state()
  assert.ok(validateGame(after))
  assert.equal(after.visits.Alice.reply,'chat')
  assert.equal(after.guests.length,1)
  assert.equal(after.today.served,1)
  const second=createGame(525)
  openDay(second)
  let long
  for(let i=0;i<1200;i++){
    second.orders=[]
    arrive(second)
    const o=second.orders[0]
    if(o&&o.items.length===3&&o.modifier){long=o;break}
  }
  assert.ok(long)
  for(const [i,item] of long.items.entries())item.name=['Lemon pomegranate pistachio tea','Spiced pistachio biscuit','Recycled canvas market tote'][i]
  assert.ok(validateGame(second))
  await page.evaluate(game=>localStorage.setItem('cafedays.state.v1',JSON.stringify({game,stage:'play'})),second)
  await page.reload()
  await click('Dismiss 3D notice')
  for(const [width,height] of sizing){
    await page.setViewportSize({width,height})
    await capture('rush-'+width)
    await click(/^Talk to /)
    await capture('check-'+width)
    await page.keyboard.press('Escape')
  }
  await click(/^Talk to /)
  await click('Read it back')
  assert.equal((await state()).orders[0].reply,'confirm')
  // A guest who didn't hear their name isn't standing at the register.
  // This is a real missed call at drink completion, not a forced flag.
  const rush=createGame(18)
  setHouse(rush,{service:'takeaway'})
  openDay(rush)
  rush.orders=[]
  delete rush.approaching
  arrive(rush)
  const order=rush.orders[0]
  order.activity='call'
  assert.equal(startOrder(rush,order.id),null)
  tick(rush,(order.readyAt-rush.time+3.2)/MINUTES_PER_SECOND)
  assert(missed(rush,order)&&validateGame(rush))
  await page.evaluate(game=>localStorage.setItem('cafedays.state.v1',JSON.stringify({game,stage:'play'})),rush)
  await page.reload()
  await click('Dismiss 3D notice')
  await click('Talk to '+order.customer)
  const modal=page.locator('.counter-talk')
  const call=modal.getByRole('button',{name:'Call '+order.customer+' again'})
  assert.equal(await button('Small talk').count(),0)
  await call.waitFor()
  for(const [width,height] of [[1200,750],[390,844],[568,320]]){
    await page.setViewportSize({width,height})
    await capture('recall-'+width)
  }
  await page.keyboard.press('ArrowDown')
  assert(await call.evaluate(b=>b===document.activeElement))
  await page.keyboard.press('Enter')
  await modal.getByText('Coming to the counter',{exact:false}).waitFor()
  await capture('coming')
  const onWay=await state()
  const called=onWay.orders[0]
  assert.equal(called.calledBackAt,rush.time)
  assert.equal(called.reply,undefined)
  assert(collectAt(called)<collectAt(order))
  assert.equal(onWay.today.served,0)
  await click('Back to the counter')
  await page.reload()
  await click('Talk to '+order.customer)
  assert.equal(await call.count(),0)
  assert.equal(await button('Small talk').count(),0)
  const returning=await state()
  tick(returning,(collectAt(called)-returning.time+.1)/MINUTES_PER_SECOND)
  assert.equal(returning.today.served,1)
  assert.equal(returning.today.sales,order.total)
  assert.ok(validateGame(returning))
  assert.deepEqual(errors,[])
  console.log('Seven sizes, a long three-item readback, small talk, missed name, recall, reload, serving, keyboard and touch-sized actions passed.')
}finally{console.log(JSON.stringify(errors));await browser.close();await server.close()}
