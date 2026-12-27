// Play from the identity editor through the first close and a saved morning.
// DIST=dist WEBGL=1 node --import tsx tools/play-day.mjs uses the real build.
import {chromium} from 'playwright'
import {preview} from 'vite'
import {mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {fresh,key,decodeSave} from '../src/state.ts'

const live=!!process.env.WEBGL
const out=resolve(process.env.FRAMES||'frames/day')
mkdirSync(out,{recursive:true})
const server=await preview({build:{outDir:process.env.DIST||'dist'},preview:{host:'127.0.0.1',port:0,open:false}})
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--disable-dev-shm-usage',live?'--enable-unsafe-swiftshader':'--disable-webgl']})
const page=await browser.newPage({viewport:{width:+process.env.W||1280,height:+process.env.H||760}})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
page.on('console',m=>{if(/INVALID_OPERATION|INVALID_VALUE|GL:.*error|shader error/i.test(m.text()))errors.push(m.text().slice(0,500))})
page.setDefaultTimeout(25000)
const start=Date.now()
const stamp=(...args)=>console.log(((Date.now()-start)/1000).toFixed(1)+'s',...args)
const button=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first()
const click=async name=>{await button(name).click();stamp(name)}
const read=async()=>{
  const save=decodeSave(await page.evaluate(k=>localStorage.getItem(k),key))
  assert.ok(save,'live save is valid')
  return save.game
}
async function shot(label){
  await page.evaluate(()=>document.fonts.ready)
  // An expensive WebGL frame can delay the first modal opacity tick.
  await page.evaluate(async()=>{
    const modal=document.querySelector('.overlay')
    if(modal)await Promise.allSettled(modal.getAnimations().map(a=>a.finished))
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
  })
  await page.waitForTimeout(220)
  await page.screenshot({path:out+'/'+label+'.jpg',quality:94,timeout:60000})
}
async function render(speaker=''){
  if(!live)return
  const canvas=page.locator('.viewport canvas.shown[data-view=floor]:not([aria-busy])')
  await canvas.waitFor({timeout:180000})
  assert.equal(await canvas.getAttribute('data-renderer'),process.env.LOCAL?'local':'worker')
  if(speaker){
    await page.waitForFunction(name=>document.querySelector('.viewport canvas.shown')?.dataset.speaker===name,speaker,{timeout:120000})
  }
  stamp('3D',speaker||'floor')
}
try{
  await page.addInitScript(({key,shop})=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(shop))
    localStorage.setItem('cd.sound','off')
  },{key,shop:fresh(42)})
  await page.goto(server.resolvedUrls.local[0]+(process.env.LOCAL?'?renderer=local':''))
  await page.getByLabel('Café name',{exact:true}).fill('Wild Thyme')
  await click('wheat logo')
  await shot('01-brand')
  await click('Set up menu')
  await click('Matcha & tea')
  if(live)await page.locator('.viewport canvas').evaluate(canvas=>window.original=canvas)
  await shot('02-menu')
  await click('Enter café')
  if(!live)await click('Dismiss 3D notice')
  else assert.ok(await page.locator('.viewport canvas').evaluate(canvas=>window.original===canvas),'keep one canvas through setup')
  await render()
  await shot('03-before')
  await click('Open café')
  await click('Change speed')
  await page.keyboard.press('Space')
  assert.equal(await button('Change speed').innerText(),'2×')
  await page.locator('.pace button[aria-label=Resume]').waitFor()
  // Moving focus with Tab restores standard button keyboard activation.
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  assert.equal(await button('Change speed').innerText(),'4×')
  await click('Change speed')
  await click('Change speed')
  await page.keyboard.press('Space')
  await page.locator('.pace button[aria-label=Pause]').waitFor()
  await click(/^Talk to /)
  await button('Read it back').waitFor()
  const ticket=(await read()).orders[0]
  await render(ticket.customer)
  await shot('04-listening')
  await click('Read it back')
  assert.equal((await read()).orders[0].reply,'confirm')
  await shot('05-confirm')
  await click('Back to the counter')
  await page.keyboard.press('Enter')
  assert.equal((await read()).orders[0].assigned,'player')
  const serve=page.locator('.ticket button.serve')
  await serve.waitFor()
  await serve.click()
  const served=await read()
  assert.ok(served.today.served>=1)
  if(live){
    // The sale can finish while the graphics queue is still presenting
    // a frame of the drink in prep. Wait for the register to clear.
    await page.waitForFunction(id=>{
      const receipt=document.querySelector('.viewport canvas.shown')?.dataset.receipt
      return receipt&&!receipt.startsWith(id+'/')
    },ticket.id,{timeout:60000})
    stamp('Receipt after serving',await page.locator('.viewport canvas.shown').getAttribute('data-receipt'))
  }
  await shot('06-handoff')
  if(process.env.EARLY){
    await click('Close early')
    await click('Close doors')
    for(let tries=0;tries<8;tries++){
      const shop=await read()
      if(shop.phase==='report')break
      if(shop.orders[0]?.status==='waiting')await click('Quick prep')
      await serve.click()
    }
  }else{
    // Play the actual hour on the animation clock. No state injection
    // between logo selection, the break, and the following morning.
    assert(served.today.featured)
    const breakTime=page.getByRole('dialog',{name:'Your hour at the bar'})
    await click('Change speed')
    for(let i=0;i<65&&!await breakTime.isVisible();i++){
      const action=page.locator('.ticket .take-line,.ticket button[aria-label="Quick prep"],.ticket button.serve,.ticket button.take-orders,.ticket button.recall:not(:disabled),button[aria-label="Skip quiet time"]').first()
      await breakTime.or(action).first().waitFor({timeout:90000})
      if(await breakTime.isVisible())break
      if(!await action.isVisible())continue
      const label=await action.getAttribute('aria-label',{timeout:2500}).catch(()=>null)
      if(label==='Skip quiet time'){
        await action.click({timeout:3000}).catch(()=>{})
      }else{
        // Prefer the same keyboard shortcuts in the software GL replay.
        // The ticket can change while the compositor is drawing a frame.
        const canPay=await page.locator('.ticket .take-line,.ticket .take-orders,.ticket [aria-label="Quick prep"]').count()
        const key=canPay?'a':'Enter'
        stamp('Counter',label??'ticket',key)
        await page.keyboard.press(key)
        await page.waitForTimeout(180)
      }
    }
    await breakTime.waitFor({timeout:90000})
    await shot('06b-the-hour')
    await page.locator('.hour-break').screenshot({path:out+'/06c-forecast.jpg',animations:'disabled',quality:94})
    const sample=await read()
    assert.equal(sample.time,sample.today.featured.end)
    assert(sample.today.served>1)
    assert.equal(sample.today.lostByReason['Timed out']??0,0)
    await click('Simulate to close')
    await button('Start day 2').waitFor()
    const close=await read()
    assert(close.today.featured.simulated)
    assert.equal(close.today.featured.served,sample.today.served)
    assert(close.today.served>sample.today.served)
    assert.equal(close.today.lostByReason['Timed out']??0,0)
    stamp('Served',sample.today.served,'live and',close.today.served,'by close')
  }
  await button('Start day 2').waitFor()
  await shot('07-bills')
  await click('Start day 2')
  await click('Team')
  await page.getByRole('article',{name:'Jo Silva'}).getByRole('button',{name:/^Hire/}).click()
  await shot('08-hire')
  await click('Close panel')
  const next=await read()
  assert.equal(next.day,2)
  assert.ok(next.staff[0].hired)
  assert.equal(next.brand.name,'Wild Thyme')
  assert.ok(next.history[0].served>=1)
  await page.reload()
  await button('Open café').waitFor()
  const restored=await read()
  assert.deepEqual(restored,next,'one saved morning across reload')
  await render()
  await shot('09-reopened')
  assert.deepEqual(errors,[])
  stamp('Saved',restored.brand.name,'day',restored.day,'with',restored.money,'cash and',restored.staff[0].name)
}catch(error){
  console.error(errors)
  console.error((await page.locator('body').innerText()).slice(0,650))
  await shot('failed').catch(()=>{})
  throw error
}finally{
  await browser.close()
  await server.close()
}
