// node --import tsx tools/check-gear.mjs
// FRAMES=frames/gear adds responsive views of installation and servicing.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {createGame,equipmentCatalog,serviceEquipment,upgradeEquipment,validateGame} from '../src/sim/index.ts'
import {key} from '../src/state.ts'

const {FRAMES}=process.env
if(FRAMES)await mkdir(FRAMES,{recursive:true})
const game=createGame(1)
game.money=5500
for(const unit of Object.values(game.equipment))unit.condition=34
assert(validateGame(game))
const app=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-check-gear',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
let browser
try{
  await app.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--disable-dev-shm-usage','--disable-webgl']})
  const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true,reducedMotion:'reduce'})
  page.setDefaultTimeout(15000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(r.status()>=400&&r.url().includes('/art/gear/'))errors.push(r.url())})
  await page.addInitScript(({key,game})=>{
    localStorage.setItem('cd.sound','off')
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({stage:'play',game}))
  },{key,game})
  await page.goto(app.resolvedUrls.local[0])
  const read=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
  const button=name=>page.getByRole('button',{name,exact:true})
  const cards=page.locator('.mg-gear')
  const sizes=[[1440,900],[1100,800],[880,655],[740,557],[390,844],[320,568]]
  async function review(label){
    for(const [width,height] of sizes){
      await page.setViewportSize({width,height})
      const issues=await page.evaluate(async()=>{
        await document.fonts.ready
        await Promise.all([...document.querySelectorAll('.mg-gear img')].map(img=>img.decode()))
        const failures=[]
        for(const el of document.querySelectorAll('.mg,.mg-gear,.mg-gear-photo,.mg-gear button')){
          if(el.scrollWidth>el.clientWidth+1)failures.push(el.className+' clipped by '+(el.scrollWidth-el.clientWidth)+'px')
        }
        return failures
      })
      if(issues.length)errors.push([label,width,issues])
      if(FRAMES)await page.screenshot({path:FRAMES+'/'+label+'-'+width+'.jpg',quality:94})
    }
    await page.setViewportSize({width:1440,height:900})
  }
  await button('Dismiss 3D notice').tap()
  await button('Office').tap()
  await button('Gear').tap()
  await cards.first().waitFor()
  for(let i=0;i<3;i++)assert.match(await cards.nth(i).locator('.mg-gear-photo img').getAttribute('src'),/-1-service.webp$/)
  await review('worn')
  for(const [i,{id}] of equipmentCatalog.entries()){
    const card=cards.nth(i)
    await card.getByRole('button',{name:/^Service/}).tap()
    assert.equal(serviceEquipment(game,id),null)
    assert.equal((await read()).money,game.money)
    assert.match(await card.locator('.mg-gear-photo img').getAttribute('src'),/-1.webp$/)
  }
  await review('clean')
  for(let level=1;level<=2;level++){
    for(const [i,{id}] of equipmentCatalog.entries()){
      const card=cards.nth(i)
      await card.getByRole('button',{name:/^Preview/}).tap()
      assert((await card.locator('.mg-gear-photo img').getAttribute('src')).endsWith('-'+(level+1)+'.webp'))
      assert.equal((await read()).equipment[id].level,level-1)
      await card.getByRole('button',{name:/^Upgrade/}).tap()
      await card.getByRole('button',{name:'Cancel'}).tap()
      assert.equal((await read()).money,game.money)
      await card.getByRole('button',{name:/^Upgrade/}).tap()
    }
    if(level===1)await review('confirm')
    for(const [i,{id}] of equipmentCatalog.entries()){
      const card=cards.nth(i)
      await card.getByRole('button',{name:/^Install/}).tap()
      assert.equal(upgradeEquipment(game,id),null)
      assert.equal((await read()).money,game.money)
      assert.equal((await read()).equipment[id].level,level)
      assert.match(await card.locator('.mg-gear-photo img').getAttribute('alt'),/^Installed/)
    }
    await review('installed-'+(level+1))
  }
  assert.deepEqual(errors,[])
  assert(validateGame(await read()))
  console.log('All nine installed models, three services and six upgrade previews and purchases verified across six widths.')
}finally{
  await browser?.close()
  await app.close()
}
