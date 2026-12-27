// node --import tsx tools/check-first-shift.mjs
// Follow the initial setup through the first handoff without a GL context.
import {strict as assert} from 'node:assert'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {createGame,fixedCosts,money,validateGame} from '../src/sim/index.ts'
import {key} from '../src/state.ts'

const server=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-first-shift',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
const {FRAMES}=process.env
if(FRAMES)await mkdir(FRAMES,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--disable-dev-shm-usage','--disable-webgl']})
try{
  await server.listen()
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'})
  page.setDefaultTimeout(60000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const game=createGame(42)
  await page.addInitScript(({key,game})=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({stage:'identity',game}))
    localStorage.setItem('cd.sound','off')
  },{key,game})
  await page.goto(server.resolvedUrls.local[0]+(process.env.LOCAL?'?renderer=local':''))
  const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)).game,key)
  const button=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first()
  const tap=name=>button(name).tap()
  const shot=async(name)=>{
    if(!FRAMES)return
    await page.evaluate(()=>document.fonts.ready)
    await page.screenshot({path:FRAMES+'/'+name+'.jpg',quality:94})
  }
  await page.getByLabel('Café name',{exact:true}).fill('Wild Thyme')
  await tap('wheat logo')
  await tap('Set up menu')
  await tap('Matcha & tea')
  assert.equal(await page.locator('.starter-proof[open]').count(),0)
  assert.equal(await button('Matcha & tea').getAttribute('aria-pressed'),'true')
  await tap('Undo Matcha & tea')
  assert.equal(await button('House blend').getAttribute('aria-pressed'),'true')
  await tap('Matcha & tea')
  await tap('Enter café')
  await tap('Dismiss 3D notice')
  const dialog=page.getByRole('dialog',{name:'Your first shift'})
  const sizes=[[1440,900],[768,1024],[390,844],[320,568],[667,375],[568,320]]
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height})
    if(height<560)assert.ok(await page.locator('.pocket-guide').isVisible())
    await shot('entry-'+width)
    await tap(width>height&&height<560?'How to play':/First shift guide/)
    await dialog.waitFor()
    assert.match(await dialog.innerText(),/test pour at Espresso or Tea/i)
    assert.match(await dialog.innerText(),/one hour/i)
    await dialog.getByRole('img',{name:'Matcha tonic',exact:true,includeHidden:true}).waitFor({state:'attached'})
    for(const label of ['Service','Rush','Floor','Office']){
      await dialog.getByRole('button',{name:label,exact:true}).tap()
      const lesson=await dialog.innerText()
      if(label==='Service'){
        assert.match(lesson,/Quick prep/)
        assert.match(lesson,/Make by hand/)
        assert.match(lesson,/Tap Serve/)
      }
      if(label==='Rush'){
        assert.match(lesson,/Take all \(A\)/)
        assert.match(lesson,/Start 2/)
        assert.match(lesson,/Call again/)
      }
      await shot(label+'-'+width)
      const issues=await dialog.evaluate(el=>{
        const list=[]
        for(const part of el.querySelectorAll('p,h2,button,.shift-guide')){
          if(part.scrollWidth>part.clientWidth+1)list.push('width '+part.className)
          if(part.matches('button')){
            const b=part.getBoundingClientRect()
            if(!part.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)))
              list.push('blocked '+part.innerText)
          }
        }
        if(el.scrollHeight>el.clientHeight+1)list.push('height '+(el.scrollHeight-el.clientHeight))
        return list
      })
      if(issues.length)errors.push({width,label,issues})
    }
    assert.ok((await dialog.innerText()).includes(money(fixedCosts(game).total)))
    await tap('Back to café')
    await dialog.waitFor({state:'hidden'})
  }
  await page.setViewportSize({width:390,height:844})
  // A shop open for exactly one hour reaches closing directly.
  const hours=async value=>{
    await tap(/^Set hours/)
    await page.getByRole('combobox',{name:'Close',exact:true}).selectOption(String(value))
    await tap('Close panel')
  }
  await hours(game.openHour+1)
  assert.equal(await button('Full day').count(),0)
  await tap(/First shift guide/)
  await dialog.waitFor()
  assert.match(await dialog.innerText(),/closes after one hour/i)
  assert.doesNotMatch(await dialog.innerText(),/simulate to close/i)
  await tap('Back to café')
  await hours(game.closeHour)
  await tap('Open café')
  await tap('Pause')
  for(const [width,height] of [[320,568],[568,320],[667,375],[844,390],[390,844]]){
    await page.setViewportSize({width,height})
    await shot('first-order-'+width)
    assert.match(await page.locator('.ticket .remaining').innerText(),/Prep takes payment/)
    const issues=await page.evaluate(()=>{
      const faults=[]
      const controls=document.querySelectorAll('.hud .pace button,.hud .tools button,.ticket button.wide,.side-tools button')
      for(const el of controls){
        const r=el.getBoundingClientRect()
        const label=el.getAttribute('aria-label')
        if(Math.min(r.width,r.height)<30)faults.push('small '+label)
        if(!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))faults.push('blocked '+label)
      }
      const slip=document.querySelector('.ticket')
      if(slip.scrollHeight>slip.clientHeight+1)faults.push('receipt cut')
      const clip=document.querySelector('.check-clip').getBoundingClientRect()
      const money=document.querySelector('.stats').getBoundingClientRect()
      if(clip.top<money.bottom)faults.push('clip touches balance')
      return faults
    })
    assert.deepEqual(issues,[],width+'x'+height+' '+issues)
  }
  await tap('Resume')
  await page.keyboard.press('h')
  await dialog.getByText('Meet your guest').waitFor()
  await shot('service-open')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Enter')
  await page.locator('.ticket button.serve').waitFor()
  assert.match(await page.locator('.ticket .remaining').innerText(),/Name called/)
  await page.keyboard.press('Enter')
  const played=await read()
  assert.equal(played.today.served,1)
  assert.ok(validateGame(played))
  assert.deepEqual(errors,[])
  console.log('Custom identity, opening menu, guide, and keyboard service passed across six viewports')
}finally{
  await browser.close()
  await server.close()
}
