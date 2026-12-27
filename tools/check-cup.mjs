// node --import tsx tools/check-cup.mjs
// WEBGL=1 also exercises the speaking character in a real Three.js scene.
// WEBGL=1 TICKETS=1 limits a camera review to the two pickup shots.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {createGame,openDay,setHouse,startOrder,finishOrder,validateGame} from '../src/sim/index.ts'
import {bookPickup} from '../src/sim/customers.ts'
import {collectAt} from '../src/sim/checkout.ts'
import {MINUTES_PER_SECOND} from '../src/sim/catalog.ts'
import {amountDue,spoken} from '../src/sim/cupCheck.ts'
import {respond} from '../src/sim/dialogue.ts'
import {preparation} from '../src/sim/preparation.ts'

const live=process.env.WEBGL==='1'
const ticketsOnly=live&&process.env.TICKETS==='1'
const dir=process.env.FRAMES||'frames/check-cup'
mkdirSync(dir,{recursive:true})
const server=await createServer({logLevel:'silent',server:{host:'127.0.0.1',port:0,watch:null,hmr:false},
  cacheDir:'node_modules/.vite-check-cup',plugins:live?[{name:'cup-actors',enforce:'pre',transform(source,id){
    if(id.endsWith('/world/venue.ts'))return source.replace('const lens=new Lens(canvas,quality)','const lens=window.__cupLens=new Lens(canvas,quality)')
  }}]:[]})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--disable-dev-shm-usage',live?'--enable-unsafe-swiftshader':'--disable-webgl']})
const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:live?'no-preference':'reduce'})
page.setDefaultTimeout(live?210000:40000)
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
const button=name=>page.getByRole('button',{name,exact:true}).first()
const click=name=>button(name).click()
const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('cafedays.state.v1')).game)
const speak=()=>page.locator('.counter-talk blockquote').innerText()
const scene=async()=>{
  if(live)await page.locator('.shown[data-view="floor"]').first().waitFor()
  else await click('Dismiss 3D notice')
}
const capture=async label=>{
  await page.evaluate(()=>document.fonts.ready)
  if(live){
    // The room can be ready before a particular guest's rig. Wait for
    // that guest, any phone rotation, the camera and their eyes to settle.
    await page.waitForFunction(label=>{
      const l=window.__cupLens
      if(!l||Math.abs(l.camera.aspect-innerWidth/innerHeight)>.01)return false
      const name=document.querySelector('#counter-speaker,.ticket .speaker span')?.textContent
      const actor=l.actors.children.find(a=>a.userData.customer===name&&a.userData.member===0)
      if(label.startsWith('ticket')&&l.camera.position.x<0)return false
      if(!actor?.visible||actor.userData.activity!=='waiting'||actor.userData.checking!==!!document.querySelector('#counter-speaker'))return false
      const face=actor.getObjectByName('actor_head')
      const read=key=>face.morphTargetInfluences[face.morphTargetDictionary[key]]
      const smile=read('smile')+read('bigSmile')
      return label==='remaking'?actor.userData.cupConcern<.4:
        actor.userData.cupConcern===1&&smile<.19&&read('brow')>.24&&actor.userData.cupGlance<.05
    },label)
    await page.evaluate(async()=>{
      const gl=window.__cupLens.renderer.getContext()
      const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
      if(!fence)return
      gl.flush()
      while(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)await new Promise(resolve=>requestAnimationFrame(resolve))
      gl.deleteSync(fence)
    })
  }
  const issues=await page.evaluate(()=>{
    const inside=!!document.querySelector('.counter-talk')
    const targets=inside?'.counter-talk button,.dismiss':'.check-cup,.as-is,.ticket .speaker,.ticket .serve'
    const checks=[]
    for(const b of document.querySelectorAll(targets)){
      const {x,y,width,height}=b.getBoundingClientRect()
      if(!width||!height)continue
      const top=document.elementFromPoint(x+width/2,y+height/2)
      if(x<0||x+width>innerWidth+1||y<0||y+height>innerHeight+1)checks.push(b.textContent+' outside screen')
      if(!b.contains(top))checks.push(b.textContent+' behind '+top?.className)
    }
    for(const b of document.querySelectorAll(inside?'.sheet,.counter-talk,.counter-talk button,.talk-pause':'.ticket,.total,.adjusted,.check-cup')){
      if(b.clientWidth&&b.scrollWidth>b.clientWidth+2)checks.push(b.className+' overflow by '+(b.scrollWidth-b.clientWidth))
    }
    if(inside){
      const close=document.querySelector('.dismiss').getBoundingClientRect()
      for(const b of document.querySelectorAll('.counter-talk blockquote,.replies button')){
        const box=b.getBoundingClientRect()
        if(box.right>close.left&&box.top<close.bottom&&box.bottom>close.top)checks.push('Dismiss overlaps '+b.textContent)
      }
    }
    return checks
  })
  if(issues.length)errors.push([label,issues])
  await page.screenshot({path:dir+'/'+label+'.jpg',quality:92})
}
async function check(){
  const g=createGame(40)
  assert.equal(setHouse(g,{service:'takeaway'}),null)
  assert.equal(openDay(g),null)
  const o=g.orders[0],p=g.products.find(p=>p.id===o.items[0].productId)
  assert.equal(respond(g,o.id,'confirm'),null)
  assert.equal(startOrder(g,o.id),null)
  assert.equal(finishOrder(g,o.id,.75,preparation(p,o).map(s=>s.action==='steam'?24:s.target)),null)
  assert.equal(o.concern,'cool')
  assert(bookPickup(g,'matcha'))
  assert(validateGame(g))
  const disabled=structuredClone(g)
  const milk=disabled.inventory.milk
  milk.lots[0].qty=milk.qty=g.orders[1].ingredients.milk
  assert(validateGame(disabled))

  await page.addInitScript(game=>{
    localStorage.setItem('cd.sound','off')
    if(!localStorage.getItem('cafedays.state.v1'))localStorage.setItem('cafedays.state.v1',JSON.stringify({game,stage:'play'}))
  },g)
  await page.goto(server.resolvedUrls.local[0]+'?renderer=local')
  await scene()
  const sizes=live?[[1440,900],[393,844]]:[[1440,900],[940,650],[820,1160],[393,844],[320,568],[667,375],[568,320]]
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height})
    await capture('ticket-'+width)
    if(ticketsOnly)continue
    await click('Check drink')
    if(live)await page.locator('.shown[data-speaker="'+o.customer+'"]').first().waitFor()
    assert.equal(await speak(),'“'+spoken('cool')+'”')
    await capture('choices-'+width)
    await click('Back to the order')
    assert.equal((await state()).time,g.time)
  }

  if(ticketsOnly){
    assert.deepEqual(errors,[])
    console.log('Pickup framing at both ticket sizes passed.')
    return
  }

  if(!live){
    // The express handoff and Enter used to bypass a guest's complaint.
    // Both must offer a decision before charging the original ticket.
    await page.setViewportSize({width:390,height:844})
    await page.locator('.queue-item').last().click()
    const pin=button('Check '+o.customer+'’s drink')
    await pin.press('Enter')
    assert.equal(await speak(),'“'+spoken('cool')+'”')
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('.ticket .speaker span').innerText(),o.customer)
    assert.equal((await state()).today.served,0)
    await page.evaluate(()=>document.activeElement.blur())
    await page.keyboard.press('Enter')
    assert.equal(await speak(),'“'+spoken('cool')+'”')
    assert.equal((await state()).time,g.time)
    await page.keyboard.press('Escape')
    await button('Talk to '+o.customer).press('Enter')
    await page.keyboard.press('Escape')
    await page.waitForFunction(()=>document.activeElement?.matches('.speaker'))
  }
  await page.keyboard.press('t')
  await click('Remake one drink')
  const fixed=await state()
  assert(validateGame(fixed))
  assert.equal(fixed.orders[0].remedy,'remake')
  assert.equal(fixed.orders[0].status,'making')
  assert.equal(fixed.orders[0].reply,'confirm')
  assert.equal(fixed.inventory.cups.qty,g.inventory.cups.qty-1)
  assert.equal(fixed.time,g.time)
  assert.equal(await page.locator('#counter-speaker').innerText(),o.customer)
  await capture('remaking')
  await click('Back to the counter')
  if(!live){
    await page.reload()
    await scene()
    assert.deepEqual(await state(),fixed)
    // The real pickup window is shorter than a congested browser's
    // click retry. Drive the clock up to the lift, pause, then use an
    // ordinary pointer click to verify the actual mobile hit target.
    await page.clock.install({time:new Date('2026-01-01T08:00:00Z')})
    await page.clock.pauseAt(new Date('2026-01-01T08:00:02Z'))
    await click('Resume')
    const ready=Math.ceil((fixed.orders[0].readyAt-fixed.time)*1000/MINUTES_PER_SECOND)+250
    await page.clock.runFor(ready)
    await button('Pause').click()
    await capture('replacement-ready')
    await page.clock.resume()
  }else{
    await click('Resume')
  }
  await click('Serve '+o.customer)
  const sold=await state()
  assert(validateGame(sold))
  assert.equal(sold.today.sales,o.total)
  assert.equal(sold.today.served,1)
  assert.equal(sold.visits[o.customer].remedy,'remake')

  if(!live){
    // A guest who comes over on their own must receive the same
    // replacement and pay for the original order only once.
    await page.evaluate(game=>localStorage.setItem('cafedays.state.v1',JSON.stringify({game,stage:'play'})),fixed)
    await page.reload()
    await scene()
    await page.clock.pauseAt(new Date('2026-01-01T09:00:00Z'))
    await click('Resume')
    await page.clock.runFor(Math.ceil((collectAt(fixed.orders[0])-fixed.time)*1000/MINUTES_PER_SECOND)+300)
    await button('Pause').click()
    await page.clock.resume()
    const collected=await state()
    assert(validateGame(collected))
    assert.equal(collected.today.served,1)
    assert.equal(collected.today.sales,sold.today.sales)
    assert.equal(collected.today.waste,sold.today.waste)
    assert.equal(collected.visits[o.customer].remedy,'remake')
    assert.equal(collected.inventory.cups.qty,sold.inventory.cups.qty)

    // Leave the last milk on hand for the next guest in line.
    await page.evaluate(game=>localStorage.setItem('cafedays.state.v1',JSON.stringify({game,stage:'play'})),disabled)
    await page.reload()
    await scene()
    await click('Check drink')
    assert(await button('Remake one drink').isDisabled())
    await page.keyboard.press('ArrowDown')
    assert.ok(await button('Take 25% off one drink').evaluate(b=>b===document.activeElement))
    await capture('last-milk')
    await page.keyboard.press('Escape')
    await click('Talk to '+o.customer)
    await click('Take 25% off one drink')
    await capture('credit')
    const discounted=await state()
    assert(validateGame(discounted))
    assert.deepEqual(discounted.inventory,disabled.inventory)
    await click('Back to the counter')
    await page.reload()
    await scene()
    assert.equal(await button('Check drink').count(),0)
    for(const [width,height] of sizes){
      await page.setViewportSize({width,height})
      await capture('discount-'+width)
      assert.equal(await page.locator('.ticket .total b').innerText(),'$3.56')
    }
    await click('Serve '+o.customer)
    const paid=await state()
    assert(validateGame(paid))
    assert.equal(paid.today.sales,amountDue(discounted.orders[0]))
    assert.equal(paid.visits[o.customer].remedy,'credit')
    assert.equal(paid.today.served,1)
    await page.evaluate(game=>localStorage.setItem('cafedays.state.v1',JSON.stringify({game,stage:'play'})),g)
    await page.reload()
    await scene()
    await click('Serve anyway')
    const declined=await state()
    assert.equal(declined.today.sales,o.total)
    assert.equal(declined.today.served,1)
    assert.equal(declined.visits[o.customer].concern,'cool')
    assert.equal(declined.visits[o.customer].remedy,undefined)
  }
  assert.deepEqual(errors,[])
  console.log(live?'3D speaker, gestures and handoff passed.':
    'Seven sizes, clock, prior readback, blocked remake, one-cup credit, reload and both handoffs passed.')
}
try{await check()}finally{if(errors.length)console.error(errors);await browser.close();await server.close()}
