// npm run build && node --import tsx tools/watch-bar.mjs
// Restore paused shifts so the same booking can be compared on both WebGL paths.
import {strict as assert} from 'node:assert'
import {mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {preview} from 'vite'
import {chromium} from 'playwright'
import {fresh,key,decodeSave} from '../src/state.ts'
import {hire,openDay,tick,editProduct,upgradeEquipment,startBatch,startOrder,validateGame,MINUTES_PER_SECOND} from '../src/sim/index.ts'
import {startShift} from '../src/sim/featured.ts'
import {arrive} from '../src/sim/customers.ts'
import {pouring} from '../src/sim/barFlow.ts'

function steamed(){
  const save=fresh(42)
  const g=save.game
  for(const id of ['jo','mei'])assert.equal(hire(g,id),null)
  assert.equal(startShift(g),null)
  for(let i=0;i<150&&g.orders[0].status==='waiting';i++)tick(g,.05/MINUTES_PER_SECOND)
  const o=g.orders[0]
  assert.equal(o.assigned,'jo')
  const j=o.bar.find(j=>j.tool==='steam')
  tick(g,((j.from+j.to)/2-g.time)/MINUTES_PER_SECOND)
  return g
}

function owner([seed,tool,phase,station,cup]){
  const g=fresh(seed).game
  if(station==='motor'){
    for(const p of g.products)assert.equal(editProduct(g,p.id,{enabled:p.id==='smoothie-iced'}),null)
  }else if(cup!==undefined){
    g.money=3500
    for(let i=0;i<2;i++)assert.equal(upgradeEquipment(g,'espresso'),null)
  }
  assert.equal(startShift(g),null)
  if(seed)arrive(g)
  const o=g.orders.at(-1)
  if(station==='payment'){
    assert.equal(startBatch(g,g.orders[0].id),null)
    tick(g,(o.checkoutAt-g.time)*phase/MINUTES_PER_SECOND)
    return g
  }
  assert.equal(startOrder(g,o.id),null)
  assert.equal(o.assigned,'player')
  if(cup!==undefined)assert.equal(o.party,3)
  const j=o.bar.findLast(k=>k.tool===tool&&(cup===undefined||k.cup===cup))
  tick(g,(j.from+(j.to-j.from)*phase-g.time)/MINUTES_PER_SECOND)
  return g
}

function rush(){
  const g=fresh(1).game
  g.money=3500
  for(let i=0;i<2;i++)assert.equal(upgradeEquipment(g,'espresso'),null)
  assert.equal(openDay(g),null)
  for(let j=0;j<24&&g.orders.length<6;j++)arrive(g)
  assert.equal(startBatch(g,g.orders[0].id),null)
  tick(g,(g.orders[0].batchAt-g.time+.0001)/MINUTES_PER_SECOND)
  const jobs=g.orders.slice(0,3).map(o=>o.bar.find(j=>j.tool==='group'))
  const midpoint=(Math.max(...jobs.map(j=>j.from))+Math.min(...jobs.map(j=>j.to)))/2
  tick(g,(midpoint-g.time)/MINUTES_PER_SECOND)
  assert.deepEqual(pouring(g),g.orders.slice(0,3))
  return g
}

const {CHROME,FRAMES,DIST,MODE,SCENE,PHONE}=process.env
const out=resolve(FRAMES||'frames/watch-bar')
await mkdir(out,{recursive:true})
const server=await preview({build:{outDir:DIST||'dist'},preview:{host:'127.0.0.1',port:0,open:false}})
const browser=await chromium.launch({executablePath:CHROME||'/usr/bin/chromium',
  args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
const errors=[]
try{
  for(const name of SCENE?SCENE.split(','):['steamed','rush']){
    const mode=MODE||(name==='rush'?'local':'worker')
    const firstPerson={
      pay:[2,'till',.79,'payment'],
      croissant:[44,'pack',.54,'case'],cookie:[9,'pack',.64,'middle'],
      milk:[0,'stage',.61,'groups'],ice:[5,'assemble',.49,'bench'],
      round:[80,'steam',.43,'groups',1],smoothie:[88,'stage',.4,'motor',2],
    }[name]
    const game=firstPerson?owner(firstPerson):name==='rush'?rush():steamed()
    assert(validateGame(game))
    const station=firstPerson?firstPerson[3]:name==='rush'?'groups':'espresso'
    const page=await browser.newPage({viewport:{width:1000,height:620}})
    page.setDefaultTimeout(120000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(/INVALID_OPERATION|INVALID_VALUE|GL:.*error|shader error/i.test(m.text()))errors.push(m.text().slice(0,240))})
    await page.addInitScript(({key,game})=>{
      localStorage.setItem(key,JSON.stringify({game,stage:'play'}))
      localStorage.setItem('cd.sound','off')
    },{key,game})
    const start=Date.now()
    const check=async(label,station)=>{
      const selector='.viewport canvas.shown[data-renderer='+mode+'][data-view=floor][data-station="'+station+'"]:not([aria-busy])'
      await page.locator(selector).waitFor()
      await page.evaluate(()=>document.fonts.ready)
      const name=station?'Back to counter':'Watch bar'
      await page.getByRole('button',{name,exact:true}).waitFor()
      if(game.orders[0].assigned==='jo'){
        const line=page.locator('.ticket .making strong')
        assert.equal(await line.innerText(),'Lead · Jo Silva')
        assert(await line.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&
          el.getBoundingClientRect().right<el.nextElementSibling.getBoundingClientRect().left))
      }
      const collision=await page.evaluate(()=>{
        const tools=document.querySelector('.side-tools').getBoundingClientRect()
        const shift=document.querySelector('.shift-status').getBoundingClientRect()
        return tools.left<shift.right&&shift.left<tools.right&&shift.top<tools.bottom&&tools.top<shift.bottom
      })
      assert(!collision,'The clock and camera controls must stay separate')
      if(station&&page.viewportSize().width<761&&await page.locator('.ticket .start-clock').isVisible()){
        const resume=page.getByRole('button',{name:'Resume preparation',exact:true})
        assert(await resume.evaluate(el=>{
          const r=el.getBoundingClientRect()
          return r.height>=40&&el.contains(document.elementFromPoint(r.left+.5*r.width,r.top+.5*r.height))
        }),'Keep the direct Resume action in the receipt')
        assert(!await page.locator('.unpause').isVisible(),'The duplicate shortcut would cover the blender')
      }
      const conversation=page.locator('.dialogue .invite')
      if(await conversation.isVisible()){
        assert(await conversation.evaluate(el=>{
          const r=el.getBoundingClientRect()
          return el.contains(document.elementFromPoint(r.left+.5*r.width,r.top+.5*r.height))
        }),'Preserve the direct conversation shortcut over the worktop')
      }
      const save=decodeSave(await page.evaluate(k=>localStorage.getItem(k),key))
      assert.equal(save.game.time,game.time)
      assert.deepEqual(save.game.orders,game.orders)
      await page.screenshot({path:resolve(out,mode+'-'+station+'-'+label+'.jpg'),quality:94})
      console.log(mode,label,station||'counter',((Date.now()-start)/1000).toFixed(1))
    }
    const gripFiles=new Set()
    page.on('response',r=>{
      if(r.ok()&&/\/bar\/(grip|service)\.mesh$/.test(r.url()))gripFiles.add(r.url())
    })
    await page.goto(server.resolvedUrls.local[0]+'?renderer='+mode)
    await check(name+'-arrival','')
    if(name==='round'||name==='smoothie'){
      const ticket=page.locator('.queue-item').nth(1)
      await ticket.click()
      await ticket.and(page.locator('[aria-pressed=true]')).waitFor()
    }
    await page.getByRole('button',{name:'Watch bar',exact:true}).click()
    await check(name+'-watch',station)
    if(firstPerson)assert.equal(gripFiles.size,2,'Operator grips loaded on demand')
    if(name==='rush'){
      await page.locator('.queue-item').nth(2).click()
      await page.locator('.queue-item').nth(2).and(page.locator('[aria-pressed=true]')).waitFor()
      await check('third-group',station)
    }
    await page.keyboard.press('Escape')
    await check(name+'-restored','')
    if(PHONE&&(name==='steamed'||firstPerson)){
      await page.setViewportSize({width:390,height:844})
      await page.keyboard.press('v')
      await check(name+'-phone',station)
      await page.getByRole('button',{name:'Back to counter',exact:true}).click()
      await check(name+'-restored-phone','')
    }
    await page.close()
  }
  assert.deepEqual(errors,[])
}finally{
  await browser.close()
  await server.close()
}
