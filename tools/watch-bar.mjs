// npm run build && node --import tsx tools/watch-bar.mjs
// Restore paused shifts so the same booking can be compared on both WebGL paths.
import {strict as assert} from 'node:assert'
import {mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {preview} from 'vite'
import {chromium} from 'playwright'
import {fresh,key,decodeSave} from '../src/state.ts'
import {hire,openDay,tick,upgradeEquipment,startBatch,validateGame,MINUTES_PER_SECOND} from '../src/sim/index.ts'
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
  for(const name of SCENE?[SCENE]:['steamed','rush']){
    const mode=MODE||(name==='rush'?'local':'worker')
    const game=name==='rush'?rush():steamed()
    assert(validateGame(game))
    const station=name==='rush'?'groups':'espresso'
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
      const save=decodeSave(await page.evaluate(k=>localStorage.getItem(k),key))
      assert.equal(save.game.time,game.time)
      assert.deepEqual(save.game.orders,game.orders)
      await page.screenshot({path:resolve(out,mode+'-'+station+'-'+label+'.jpg'),quality:94})
      console.log(mode,label,station||'counter',((Date.now()-start)/1000).toFixed(1))
    }
    await page.goto(server.resolvedUrls.local[0]+'?renderer='+mode)
    await check(name+'-arrival','')
    await page.getByRole('button',{name:'Watch bar',exact:true}).click()
    await check(name+'-watch',station)
    if(name==='rush'){
      await page.locator('.queue-item').nth(2).click()
      await page.locator('.queue-item').nth(2).and(page.locator('[aria-pressed=true]')).waitFor()
      await check('third-group',station)
    }
    await page.keyboard.press('Escape')
    await check(name+'-restored','')
    if(PHONE&&name==='steamed'){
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
