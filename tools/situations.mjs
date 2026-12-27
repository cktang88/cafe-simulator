// Inspect decisions during service without rendering the 3D room.
// FRAMES=frames/events node --import tsx tools/situations.mjs
import {strict as assert} from 'node:assert'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {buyStock,createGame,openDay,chooseEvent,validateGame} from '../src/sim/index.ts'
import {triggerIncident} from '../src/sim/events.ts'
import {callOutFixture} from './economy/callOutFixture.ts'
import {key} from '../src/state.ts'

function example(id,funds=39){
  if(id==='sick'){
    const g=callOutFixture(funds===105)
    g.money=g.event.options[0].cost+15
    return g
  }
  const g=createGame(482)
  assert.equal(openDay(g),null)
  g.money=funds
  if(id==='creator')g.budget=62
  if(id==='oat-drop'){
    g.inventory.oat.qty=g.inventory.oat.lots[0].qty=370
    if(funds===99)assert.equal(buyStock(g,'oat',1),null)
  }
  if(id==='cooler')g.inventory.milk.qty=g.inventory.milk.lots[0].qty=1210
  for(let i=0;i<200;i++){
    g.recentIncidents=[]
    g.seed=(i*2654435761)>>>0
    triggerIncident(g)
    if(g.event?.id===id){
      assert(validateGame(g))
      return g
    }
  }
  throw Error('No incident '+id)
}
const {FRAMES}=process.env
if(FRAMES)await mkdir(FRAMES,{recursive:true})
const app=await createServer({logLevel:'silent',cacheDir:'node_modules/.vite-situations',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false},plugins:[{name:'events-only',enforce:'pre',load(id){
    if(id.endsWith('/src/World.tsx'))return 'export function World(){return null} export { World as WalkPad, World as CupPreview }'
  }}]})
let browser
try{
  await app.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
    args:['--disable-dev-shm-usage','--disable-webgl']})
  const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true,reducedMotion:'reduce'})
  page.setDefaultTimeout(25_000)
  const issues=[]
  page.on('pageerror',e=>issues.push(e.message))
  const state=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
  const dialog=page.locator('.situation')
  const sizes=[[1440,900],[768,561],[390,844],[320,568],[667,375],[568,320]]
  async function review(id){
    for(const [width,height] of sizes){
      await page.setViewportSize({width,height})
      await page.evaluate(()=>document.fonts.ready)
      const errors=await dialog.evaluate(el=>{
        const problems=[]
        if(el.scrollHeight>el.clientHeight+1)problems.push('scroll by '+(el.scrollHeight-el.clientHeight))
        for(const item of el.querySelectorAll('h2,p,button,strong,small')){
          if(item.scrollWidth>item.clientWidth+1&&item.clientWidth)problems.push('overflow '+item.innerText)
          if(item.tagName!=='BUTTON')continue
          const {x,y,width,height}=item.getBoundingClientRect()
          if(height<42)problems.push('small '+item.innerText)
          if(!item.contains(document.elementFromPoint(x+width*.5,y+height*.5)))problems.push('blocked '+item.innerText)
        }
        return problems
      })
      if(errors.length)issues.push([id,width,...errors])
      if(FRAMES)await page.screenshot({path:FRAMES+'/'+id+'-'+width+'.jpg',quality:94})
    }
  }
  await page.addInitScript(()=>localStorage.setItem('cd.sound','off'))
  await page.goto(app.resolvedUrls.local[0])
  for(const [id,funds,option] of [['sick',39,0],['sick',105,0],['cooler',0,1],['tea-run',110,0],['creator',26,1],['oat-drop',52,0],['oat-drop',99,1]]){
    const g=example(id,funds)
    await page.evaluate(({key,g})=>localStorage.setItem(key,JSON.stringify({game:g,stage:'play'})),{key,g})
    await page.reload()
    await dialog.waitFor()
    assert(await dialog.evaluate(el=>el===document.activeElement))
    await page.keyboard.press('Enter')
    await review(id+(funds===105?'-returning':funds===99?'-prepaid':''))
    const choices=dialog.getByRole('button')
    assert.equal(await choices.count(),2)
    assert.equal((await state()).time,g.time)
    const bill=dialog.locator('.incident-charge')
    if(id==='cooler'){
      assert(await choices.first().isDisabled())
      assert.match(await bill.innerText(),/\$6 short/)
    }
    if(id==='oat-drop'){
      assert.match(await choices.last().innerText(),funds===99?/Already paid · 1 L due 7:30 AM/:/Order in Stock.*Due 7:30 AM/)
    }
    if(id==='sick')assert.match(await bill.innerText(),/\$15 left/)
    if(funds===105){
      assert.match(await bill.innerText(),/\$39.38 overtime at close/)
      assert.match(await bill.innerText(),/\$24.38 over budget/)
    }
    if(id==='creator')assert.match(await bill.innerText(),/\$4 over budget/)
    if(id==='tea-run')assert.equal(await bill.count(),0)
    await page.keyboard.press('ArrowDown')
    assert(await choices.nth(id==='cooler'?1:0).evaluate(b=>b===document.activeElement))
    assert.deepEqual((await state()).event,g.event)
    if(id==='sick'||id==='creator'||id==='oat-drop')await choices.nth(option).tap()
    else await page.keyboard.press('Enter')
    const expected=structuredClone(g)
    assert.equal(chooseEvent(expected,option),null)
    const actual=await state()
    assert.deepEqual(actual,JSON.parse(JSON.stringify(expected)))
    assert(validateGame(actual))
    assert.equal(await dialog.count(),0)
    console.log(id,'ok')
  }
  assert.deepEqual(issues,[])
}finally{
  await browser?.close()
  await app.close()
}
